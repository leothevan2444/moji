package stash

import (
	"context"
	"github.com/leothevan2444/moji/pkg/stash/graphql"
)

// Search only requests the bounded projection needed by the aggregate search.
func (c *Client) SearchLibraryScenes(ctx context.Context, filter graphql.FindFilterType) (*graphql.SearchLibraryScenes, error) {
	return c.resolve().SearchLibraryScenes(ctx, filter)
}

func (c *Client) SearchLibraryPerformers(ctx context.Context, filter graphql.FindFilterType) (*graphql.SearchLibraryPerformers, error) {
	return c.resolve().SearchLibraryPerformers(ctx, filter)
}
