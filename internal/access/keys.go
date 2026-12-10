package access

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"errors"
	"log/slog"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/leothevan2444/moji/internal/config"
)

var ErrKeyNotFound = errors.New("API key not found")

type APIKey struct {
	ID, Name, MaskedKey   string
	CreatedAt, LastUsedAt *time.Time
}
type CreatedAPIKey struct {
	Key    string
	APIKey APIKey
}

func matchingKey(cfg config.AccessConfig, key string) string {
	if key == "" || len(key) > 1024 || !cfg.Enabled() {
		return ""
	}
	hash := config.HashAPIKey(key)
	matched := ""
	for _, record := range cfg.APIKeys {
		if subtle.ConstantTimeCompare([]byte(hash), []byte(record.Hash)) == 1 {
			matched = record.ID
		}
	}
	return matched
}
func keyView(record config.APIKeyConfig) APIKey {
	view := APIKey{ID: record.ID, Name: record.Name, MaskedKey: record.Hint}
	if view.MaskedKey == "" {
		view.MaskedKey = "••••••••"
	}
	if !record.CreatedAt.IsZero() {
		at := record.CreatedAt
		view.CreatedAt = &at
	}
	return view
}
func (s *Service) Keys(ctx context.Context) ([]APIKey, error) {
	keys := s.current().APIKeys
	ids := make([]string, 0, len(keys))
	for _, key := range keys {
		ids = append(ids, key.ID)
	}
	used, err := s.usage.LastUsed(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make([]APIKey, 0, len(keys))
	for _, key := range keys {
		view := keyView(key)
		if at, ok := used[key.ID]; ok {
			view.LastUsedAt = &at
		}
		out = append(out, view)
	}
	return out, nil
}
func (s *Service) CreateKey(name string) (CreatedAPIKey, error) {
	if s.store == nil {
		return CreatedAPIKey{}, config.ErrInvalidSettings
	}
	key := "moji_" + rand.Text() + rand.Text()
	name = strings.TrimSpace(name)
	record := config.APIKeyConfig{ID: uuid.NewString(), Name: name, Hash: config.HashAPIKey(key), Hint: key[:9] + "…" + key[len(key)-4:], CreatedAt: time.Now().UTC()}
	_, err := s.store.EditAccessKeys(func(keys []config.APIKeyConfig) ([]config.APIKeyConfig, error) { return append(keys, record), nil })
	if err != nil {
		return CreatedAPIKey{}, err
	}
	return CreatedAPIKey{Key: key, APIKey: keyView(record)}, nil
}
func (s *Service) RenameKey(ctx context.Context, id, name string) (APIKey, error) {
	if s.store == nil {
		return APIKey{}, config.ErrInvalidSettings
	}
	name = strings.TrimSpace(name)
	var changed config.APIKeyConfig
	_, err := s.store.EditAccessKeys(func(keys []config.APIKeyConfig) ([]config.APIKeyConfig, error) {
		for i := range keys {
			if keys[i].ID == id {
				keys[i].Name = name
				changed = keys[i]
				return keys, nil
			}
		}
		return nil, ErrKeyNotFound
	})
	if err != nil {
		return APIKey{}, err
	}
	view := keyView(changed)
	used, err := s.usage.LastUsed(ctx, []string{id})
	if err != nil {
		return APIKey{}, err
	}
	if at, ok := used[id]; ok {
		view.LastUsedAt = &at
	}
	return view, nil
}
func (s *Service) DeleteKey(ctx context.Context, id string) error {
	if s.store == nil {
		return config.ErrInvalidSettings
	}
	_, err := s.store.EditAccessKeys(func(keys []config.APIKeyConfig) ([]config.APIKeyConfig, error) {
		for i := range keys {
			if keys[i].ID == id {
				return append(keys[:i], keys[i+1:]...), nil
			}
		}
		return nil, ErrKeyNotFound
	})
	if err != nil {
		return err
	}
	if err := s.usage.Delete(ctx, id); err != nil {
		slog.WarnContext(ctx, "deleted API key usage observation could not be removed", "key_id", id)
	}
	return nil
}
