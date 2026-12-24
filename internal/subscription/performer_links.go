package subscription

import (
	"context"
	"strings"

	stashgraphql "github.com/leothevan2444/moji/pkg/stash/graphql"
)

// PerformerLink associates a release performer name with a Stash library performer ID when known.
type PerformerLink struct {
	Name             string
	StashPerformerID string
}

// matchStashPerformerLinks resolves Stash library IDs for every performer on a release,
// matching against all Stash performers (not only subscribed ones) by primary name first
// and alias_list second, falling back to recorded subscribed performers if Stash is unreachable.
func matchStashPerformerLinks(
	performerNames []string,
	recorded []ReviewPerformer,
	stashActors []*stashgraphql.PerformerFragment,
) []PerformerLink {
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
		if id := byPrimaryName[key]; id != "" {
			return id
		}
		if id := byAlias[key]; id != "" {
			return id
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
// for a batch of performer name lists in a single AllPerformers lookup.
func (s *Service) ResolvePerformerLinksBatch(ctx context.Context, nameLists [][]string) [][]PerformerLink {
	out := make([][]PerformerLink, len(nameLists))
	if len(nameLists) == 0 {
		return out
	}
	var stashActors []*stashgraphql.PerformerFragment
	hasAnyName := false
	for _, list := range nameLists {
		if len(list) > 0 {
			hasAnyName = true
			break
		}
	}
	if hasAnyName && s != nil && s.stash != nil {
		if actors, err := s.stash.AllPerformers(ctx); err == nil {
			stashActors = actors
		}
	}
	for i, list := range nameLists {
		out[i] = matchStashPerformerLinks(list, nil, stashActors)
	}
	return out
}
