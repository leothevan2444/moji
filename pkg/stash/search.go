package stash

import (
	"context"
	"github.com/leothevan2444/moji/pkg/stash/graphql"
)

// Search only requests the bounded projection needed by the aggregate search.
func (c *Client) SearchLibraryScenes(ctx context.Context, filter graphql.FindFilterType, performerIDs []string) (*graphql.SearchLibraryScenes, error) {
	var sceneFilter *graphql.SceneFilterType
	if filter.Q != nil && *filter.Q != "" && len(performerIDs) > 0 {
		query := *filter.Q
		filter.Q = nil
		sceneFilter = &graphql.SceneFilterType{Title: &graphql.StringCriterionInput{Value: query, Modifier: graphql.CriterionModifierIncludes}, Or: &graphql.SceneFilterType{Code: &graphql.StringCriterionInput{Value: query, Modifier: graphql.CriterionModifierIncludes}, Or: &graphql.SceneFilterType{Performers: &graphql.MultiCriterionInput{Value: performerIDs, Modifier: graphql.CriterionModifierIncludes}}}}
	}
	return c.resolve().SearchLibraryScenes(ctx, filter, sceneFilter)
}

func (c *Client) SearchLibraryPerformers(ctx context.Context, filter graphql.FindFilterType) (*graphql.SearchLibraryPerformers, error) {
	return c.resolve().SearchLibraryPerformers(ctx, filter)
}
