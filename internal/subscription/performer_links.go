package subscription

import (
	"context"
	"strings"
	"time"

	stashgraphql "github.com/leothevan2444/moji/pkg/stash/graphql"
)

const performerLinkCacheTTL = 30 * time.Second

// PerformerLink associates a release performer name with a Stash library performer ID when known.
type PerformerLink struct {
	Name             string
	StashPerformerID string
}

type performerLinkIndex struct {
	byPrimaryName map[string]string
	byAlias       map[string]string
	expiresAt     time.Time
}

func buildPerformerLinkIndex(stashActors []*stashgraphql.PerformerFragment, expiresAt time.Time) *performerLinkIndex {
	byPrimaryName := make(map[string]string, len(stashActors))
	byAlias := make(map[string]string, len(stashActors))
	for _, actor := range stashActors {
		if actor == nil {
			continue
		}
		id := strings.TrimSpace(actor.ID)
		if id == "" {
			continue
		}
		if name := normalizePerformerNameKey(actor.Name); name != "" {
			if _, exists := byPrimaryName[name]; !exists {
				byPrimaryName[name] = id
			}
		}
		for _, alias := range actor.AliasList {
			if key := normalizePerformerNameKey(alias); key != "" {
				if _, exists := byAlias[key]; !exists {
					byAlias[key] = id
				}
			}
		}
	}
	return &performerLinkIndex{
		byPrimaryName: byPrimaryName,
		byAlias:       byAlias,
		expiresAt:     expiresAt,
	}
}

func (s *Service) currentTime() time.Time {
	if s != nil && s.now != nil {
		return s.now()
	}
	return time.Now()
}

func (s *Service) cachePerformerLinkIndex(idx *performerLinkIndex) {
	if s == nil || idx == nil {
		return
	}
	s.performerLinkMu.Lock()
	s.performerLinkCache = idx
	s.performerLinkMu.Unlock()
}

func (s *Service) loadPerformerLinkIndex(ctx context.Context) *performerLinkIndex {
	if s == nil || s.stash == nil {
		return nil
	}
	now := s.currentTime()
	s.performerLinkMu.RLock()
	cached := s.performerLinkCache
	s.performerLinkMu.RUnlock()
	if cached != nil && now.Before(cached.expiresAt) {
		return cached
	}

	value, err, _ := s.performerLinkGroup.Do("all-performers", func() (any, error) {
		freshNow := s.currentTime()
		s.performerLinkMu.RLock()
		existing := s.performerLinkCache
		s.performerLinkMu.RUnlock()
		if existing != nil && freshNow.Before(existing.expiresAt) {
			return existing, nil
		}
		actors, fetchErr := s.stash.AllPerformers(ctx)
		if fetchErr != nil {
			return nil, fetchErr
		}
		idx := buildPerformerLinkIndex(actors, s.currentTime().Add(performerLinkCacheTTL))
		s.cachePerformerLinkIndex(idx)
		return idx, nil
	})
	if err != nil {
		// On transient upstream failure, retain last confirmed lookup index if available.
		if cached != nil {
			return cached
		}
		return nil
	}
	idx, _ := value.(*performerLinkIndex)
	return idx
}

// matchStashPerformerLinks resolves Stash library IDs for every performer on a release,
// matching against all Stash performers (not only subscribed ones) by primary name first
// and alias_list second, falling back to recorded subscribed performers if Stash is unreachable.
func matchStashPerformerLinks(
	performerNames []string,
	recorded []ReviewPerformer,
	stashActors []*stashgraphql.PerformerFragment,
) []PerformerLink {
	return matchStashPerformerLinksWithIndex(
		performerNames,
		recorded,
		buildPerformerLinkIndex(stashActors, time.Time{}),
	)
}

func matchStashPerformerLinksWithIndex(
	performerNames []string,
	recorded []ReviewPerformer,
	index *performerLinkIndex,
) []PerformerLink {
	recordedByName := make(map[string]string, len(recorded))
	for _, actor := range recorded {
		id := strings.TrimSpace(actor.ID)
		if id == "" {
			continue
		}
		if key := normalizePerformerNameKey(actor.Name); key != "" {
			if _, exists := recordedByName[key]; !exists {
				recordedByName[key] = id
			}
		}
	}

	resolveID := func(key string) string {
		if index != nil {
			if id := index.byPrimaryName[key]; id != "" {
				return id
			}
			if id := index.byAlias[key]; id != "" {
				return id
			}
		}
		return recordedByName[key]
	}

	out := make([]PerformerLink, 0, max(len(performerNames), len(recorded)))
	seenNames := make(map[string]bool, len(performerNames)+len(recorded))
	seenIDs := make(map[string]bool, len(recorded))

	for _, raw := range performerNames {
		name := strings.TrimSpace(raw)
		if name == "" {
			continue
		}
		key := normalizePerformerNameKey(name)
		if seenNames[key] {
			continue
		}
		seenNames[key] = true
		id := resolveID(key)
		if id != "" {
			seenIDs[id] = true
		}
		out = append(out, PerformerLink{Name: name, StashPerformerID: id})
	}

	for _, actor := range recorded {
		name := strings.TrimSpace(actor.Name)
		id := strings.TrimSpace(actor.ID)
		if name == "" {
			name = id
		}
		if name == "" {
			continue
		}
		key := normalizePerformerNameKey(name)
		if seenNames[key] || (id != "" && seenIDs[id]) {
			continue
		}
		seenNames[key] = true
		if id != "" {
			seenIDs[id] = true
		}
		out = append(out, PerformerLink{Name: name, StashPerformerID: id})
	}

	return out
}

func normalizePerformerNameKey(value string) string {
	return strings.ToLower(strings.TrimSpace(value))
}

// ResolvePerformerLinksBatch matches Stash library IDs (by primary name and alias_list)
// for a batch of performer name lists using a short-TTL cached lookup index.
func (s *Service) ResolvePerformerLinksBatch(ctx context.Context, nameLists [][]string) [][]PerformerLink {
	out := make([][]PerformerLink, len(nameLists))
	if len(nameLists) == 0 {
		return out
	}
	hasAnyName := false
	for _, list := range nameLists {
		if len(list) > 0 {
			hasAnyName = true
			break
		}
	}
	var index *performerLinkIndex
	if hasAnyName {
		index = s.loadPerformerLinkIndex(ctx)
	}
	for i, list := range nameLists {
		out[i] = matchStashPerformerLinksWithIndex(list, nil, index)
	}
	return out
}
