package stash

import (
	"context"
	gql "github.com/leothevan2444/moji/pkg/stash/graphql"
	"strings"
)

// SceneLibraryIDs resolves exact source identities with a bounded, lightweight
// query. Stash uses EQUALS as an OR across the supplied stash_ids.
// It does not infer availability from Moji task state or similar titles.
func (c *Client) SceneLibraryIDs(ctx context.Context, endpoint string, ids []string) (map[string]string, error) {
	matches := make(map[string]string)
	wanted := make(map[string]bool, len(ids))
	var remoteIDs []*string
	for _, id := range ids {
		if id = strings.TrimSpace(id); id != "" && !wanted[id] {
			wanted[id] = true
			value := id
			remoteIDs = append(remoteIDs, &value)
		}
	}
	if len(remoteIDs) == 0 {
		return matches, nil
	}
	const size = 100
	for page := 1; ; page++ {
		perPage := size
		result, err := c.resolve().SceneLibraryIdentities(ctx, gql.SceneFilterType{StashIdsEndpoint: &gql.StashIDsCriterionInput{Endpoint: &endpoint, StashIds: remoteIDs, Modifier: gql.CriterionModifierEquals}}, gql.FindFilterType{Page: &page, PerPage: &perPage})
		if err != nil {
			return nil, err
		}
		for _, scene := range result.FindScenes.Scenes {
			if scene == nil {
				continue
			}
			for _, identity := range scene.StashIds {
				if identity != nil && strings.EqualFold(strings.TrimSpace(identity.Endpoint), strings.TrimSpace(endpoint)) && wanted[identity.StashID] {
					if matches[identity.StashID] == "" {
						matches[identity.StashID] = scene.ID
					}
				}
			}
		}
		if len(matches) == len(wanted) || page*size >= result.FindScenes.Count || len(result.FindScenes.Scenes) == 0 {
			return matches, nil
		}
	}
}
