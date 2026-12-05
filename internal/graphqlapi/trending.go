package graphqlapi

import (
	"context"
	"math"
	"strings"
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
	for _, item := range page.Items {
		result.Items = append(result.Items, discoveredSceneToModel(item))
	}
	if err := r.attachDiscoveredSceneActions(ctx, result.Items); err != nil {
		return nil, err
	}
	return result, nil
}

// Project current local state separately from the cached remote catalog.
func (r *Resolver) attachDiscoveredSceneActions(ctx context.Context, items []*model.DiscoveredScene) error {
	films := make([]film.Snapshot, len(items))
	byEndpoint := map[string][]string{}
	for i, item := range items {
		films[i] = film.Snapshot{Endpoint: item.StashBoxEndpoint, SceneID: item.SceneID}
		byEndpoint[item.StashBoxEndpoint] = append(byEndpoint[item.StashBoxEndpoint], item.SceneID)
	}
	if len(items) == 0 {
		return nil
	}
	if tasks, ok := r.TaskFlow.(interface {
		FilmTaskIDs(context.Context, []film.Snapshot) (map[string]string, error)
	}); ok {
		links, err := tasks.FilmTaskIDs(ctx, films)
		if err != nil {
			return err
		}
		for i, item := range items {
			item.TaskID = nilIfEmpty(links[films[i].Key()])
		}
	}
	settings := r.RuntimeSettings
	if r.SettingsEditor != nil {
		settings = r.SettingsEditor.Snapshot()
	}
	if r.SceneLibrary != nil {
		for endpoint, ids := range byEndpoint {
			matches, err := r.SceneLibrary.SceneLibraryIDs(ctx, endpoint, ids)
			if err != nil {
				return err
			}
			for _, item := range items {
				if item.StashBoxEndpoint != endpoint {
					continue
				}
				id := matches[item.SceneID]
				exists := id != ""
				item.InLibrary = &exists
				if exists && settings != nil {
					item.StashSceneURL = stashTaskSceneURL(settings.Stash.URL, id)
				}
			}
		}
	}
	if reader, ok := r.PerformerSubscription.(interface {
		UpcomingReleaseStates(context.Context, []string) (map[string]string, error)
	}); ok {
		keys := make([]string, len(items))
		for i, item := range items {
			keys[i] = strings.Replace(item.Key, "stashbox-search:", "stashbox:", 1)
		}
		states, err := reader.UpcomingReleaseStates(ctx, keys)
		if err != nil {
			return err
		}
		for _, item := range items {
			item.UpcomingState = nilIfEmpty(states[strings.Replace(item.Key, "stashbox-search:", "stashbox:", 1)])
		}
	}
	if reader, ok := r.PerformerSubscription.(interface {
		ReviewReleaseStates(context.Context, []film.Snapshot) (map[string]string, error)
	}); ok {
		states, err := reader.ReviewReleaseStates(ctx, films)
		if err != nil {
			return err
		}
		for i, item := range items {
			item.ReviewStatus = nilIfEmpty(states[films[i].Key()])
		}
	}
	return nil
}
