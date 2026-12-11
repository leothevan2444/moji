package config

import (
	"fmt"
	"math"
	"os"

	"github.com/leothevan2444/moji/internal/durablefile"
	"gopkg.in/yaml.v3"
)

// ApplyPatch merges a typed API patch into the latest persisted configuration
// while holding the same lock used by all other settings writers. Lists replace.
// It publishes neither memory nor disk state until validation and durable write succeed.
func (s *Store) ApplyPatch(patch map[string]any) (*Config, error) {
	if _, present := patchValue(patch, "tasks", "subscription_poll_interval_hours"); present {
		return nil, fmt.Errorf("%w: automatic check intervals are determined by activity", ErrInvalidSettings)
	}
	for _, section := range []string{"instances", "network"} {
		if _, present := patchValue(patch, "indexers", "builtin", section); present {
			return nil, fmt.Errorf("%w: use scoped indexer commands", ErrInvalidSettings)
		}
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.applyPatchLocked(patch)
}

type documentMutation struct {
	mutate         func(top *yaml.Node) error
	wrapParseError bool
	validate       func(cfg *Config) error
}

func (s *Store) mutateDocumentLocked(spec documentMutation) (*Config, error) {
	var root yaml.Node
	if err := yaml.Unmarshal(s.saved, &root); err != nil {
		return nil, err
	}
	top := documentNode(&root)
	if existingMapValue(top, "config_version") == nil {
		if err := canonicalizeConfigNode(top); err != nil {
			return nil, err
		}
	} else if err := normalizeIndexerNode(top); err != nil {
		return nil, err
	}
	if spec.mutate != nil {
		if err := spec.mutate(top); err != nil {
			return nil, err
		}
	}
	data, err := yaml.Marshal(&root)
	if err != nil {
		return nil, err
	}
	next, err := parseStore(s.path, data)
	if err != nil {
		if spec.wrapParseError {
			return nil, fmt.Errorf("%w: %v", ErrInvalidSettings, err)
		}
		return nil, err
	}
	if spec.validate != nil {
		if err := spec.validate(next.cfg); err != nil {
			return nil, fmt.Errorf("%w: %v", ErrInvalidSettings, err)
		}
	}
	if err := s.writeValidatedConfigLocked(next, data); err != nil {
		return nil, err
	}
	return cloneConfig(s.cfg), nil
}

func (s *Store) applyPatchLocked(patch map[string]any) (*Config, error) {
	return s.mutateDocumentLocked(documentMutation{
		mutate: func(top *yaml.Node) error {
			raw, err := yaml.Marshal(patch)
			if err != nil {
				return err
			}
			var delta yaml.Node
			if err := yaml.Unmarshal(raw, &delta); err != nil {
				return err
			}
			mergePatchNode(top, documentNode(&delta))
			return normalizeIndexerNode(top)
		},
		wrapParseError: true,
		validate: func(cfg *Config) error {
			return validatePatch(patch, cfg)
		},
	})
}

func (s *Store) writeValidatedConfigLocked(next *Store, data []byte) error {
	if err := durablefile.Write(s.path, data, 0600); err != nil {
		// Rename may have succeeded before a directory sync error. Match the actual
		// validated file while retaining the error, so the next CAS cannot use a
		// stale revision or overwrite an ambiguously completed edit.
		if raw, readErr := os.ReadFile(s.path); readErr == nil {
			if actual, parseErr := parseStore(s.path, raw); parseErr == nil {
				s.cfg, s.root, s.saved = actual.cfg, actual.root, actual.saved
				s.changedLocked()
			}
		}
		return err
	}
	s.cfg, s.root, s.saved = next.cfg, next.root, next.saved
	s.changedLocked()
	return nil
}

func mergePatchNode(target, patch *yaml.Node) {
	for i := 0; i+1 < len(patch.Content); i += 2 {
		key, value := patch.Content[i].Value, patch.Content[i+1]
		if value.Tag == "!!null" {
			continue
		}
		current := mapValue(target, key)
		if value.Kind == yaml.MappingNode {
			mergePatchNode(ensureMapValue(current), value)
		} else {
			*current = *value
		}
	}
}

func patchValue(patch map[string]any, keys ...string) (any, bool) {
	for i, key := range keys {
		value, ok := patch[key]
		if !ok || value == nil {
			return nil, false
		}
		if i == len(keys)-1 {
			return value, true
		}
		patch, ok = value.(map[string]any)
		if !ok {
			return nil, false
		}
	}
	return nil, false
}

func validatePatch(patch map[string]any, cfg *Config) error {
	checks := []struct {
		path     []string
		min, max int
	}{
		{[]string{"tasks", "sourcing_retry_interval_hours"}, 1, 168},
		{[]string{"tasks", "subscription_release_policy", "max_group_performer_count"}, 1, math.MaxInt},
		{[]string{"stash", "data_cache", "ttl_hours"}, 12, 360},
		{[]string{"system", "image_cache", "max_size_mb"}, 64, 20480},
		{[]string{"system", "image_cache", "retention_days"}, 1, 365},
	}
	for _, check := range checks {
		if _, ok := patchValue(patch, check.path...); ok && (patchNumber(patch, check.path...) < check.min || patchNumber(patch, check.path...) > check.max) {
			return fmt.Errorf("%v must be between %d and %d", check.path, check.min, check.max)
		}
	}
	if _, ok := patchValue(patch, "tasks", "task_processing_frequency"); ok {
		switch cfg.Automation.TaskProcessingFrequency {
		case "HIGH", "MEDIUM", "LOW":
		default:
			return fmt.Errorf("task processing frequency must be HIGH, MEDIUM or LOW")
		}
	}
	if action := cfg.Ingest.Transfer.Action; action != "" && action != "COPY" && action != "MOVE" {
		return fmt.Errorf("transfer action must be COPY or MOVE")
	}
	return validateSystemCalendar(cfg.System)
}

func patchNumber(patch map[string]any, keys ...string) int {
	value, _ := patchValue(patch, keys...)
	switch n := value.(type) {
	case float64:
		return int(n)
	case int:
		return n
	default:
		return 0
	}
}
