package graphqlapi

import (
	"context"
	"math"
	"time"

	"github.com/leothevan2444/moji/internal/discovery"
	"github.com/leothevan2444/moji/internal/film"
	"github.com/leothevan2444/moji/internal/graphqlapi/model"
)

func (r *Resolver) trendingScenes(ctx context.Context, input model.TrendingScenesInput, refresh bool) (*model.TrendingSceneConnection, error) {
	source, ok := r.Discovery.(interface {
		Trending(context.Context, string, int, int, bool) (discovery.TrendingPage, error)
	})
	if !ok {
		return nil, discovery.ErrTrendingUnavailable
	}
	ctx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	page, err := source.Trending(ctx, derefString(input.Endpoint), normalizePage(input.Page), normalizePageSize(input.PageSize), refresh)
	if err != nil {
		return nil, err
	}
	result := &model.TrendingSceneConnection{BatchID: page.BatchID, Items: []*model.DiscoveredScene{}, Source: discoveredSourceToModel(page.Source), Page: page.Page, PageSize: page.PageSize, TotalCount: page.TotalCount, TotalPages: int(math.Ceil(float64(page.TotalCount) / float64(page.PageSize)))}
	films := make([]film.Snapshot, 0, len(page.Items))
	for _, item := range page.Items {
		result.Items = append(result.Items, discoveredSceneToModel(item))
		films = append(films, film.Snapshot{Endpoint: item.StashBoxEndpoint, SceneID: item.SceneID})
	}
	if tasks, ok := r.TaskFlow.(interface {
		FilmTaskIDs(context.Context, []film.Snapshot) (map[string]string, error)
	}); ok {
		links, err := tasks.FilmTaskIDs(ctx, films)
		if err != nil {
			return nil, err
		}
		for i, item := range result.Items {
			item.TaskID = nilIfEmpty(links[films[i].Key()])
		}
	}
	if r.SceneLibrary != nil && len(films) > 0 {
		ids := make([]string, len(films))
		for i, film := range films {
			ids[i] = film.SceneID
		}
		matches, err := r.SceneLibrary.ScenesInLibrary(ctx, films[0].Endpoint, ids)
		if err != nil {
			return nil, err
		}
		for i, item := range result.Items {
			inLibrary := matches[films[i].SceneID]
			item.InLibrary = &inLibrary
		}
	}
	return result, nil
}
