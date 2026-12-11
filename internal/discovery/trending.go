package discovery

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/leothevan2444/moji/internal/metadata"
	stashboxpkg "github.com/leothevan2444/moji/pkg/stashbox"
	stashboxgraphql "github.com/leothevan2444/moji/pkg/stashbox/graphql"
)

var ErrTrendingUnavailable = errors.New("TRENDING_UNAVAILABLE")

type TrendingPage struct {
	BatchID                    string
	Items                      []Scene
	Source                     *MatchedSource
	Page, PageSize, TotalCount int
}

// Keep each site's upstream ranking intact and fetch only the requested page.
func (s *Service) Trending(ctx context.Context, endpoint string, page, pageSize int, refresh bool) (TrendingPage, error) {
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 24
	}
	out := TrendingPage{Items: []Scene{}, Page: page, PageSize: pageSize}
	if s.metadata == nil {
		return out, ErrTrendingUnavailable
	}
	boxes := s.metadata.Endpoints()
	if endpoint == "" && len(boxes) > 0 {
		endpoint = boxes[0].Endpoint
	}
	for _, box := range boxes {
		if metadata.NormalizeEndpoint(box.Endpoint) != metadata.NormalizeEndpoint(endpoint) {
			continue
		}
		client, ok := s.metadata.Get(box.Endpoint)
		if !ok || client == nil {
			return out, ErrTrendingUnavailable
		}
		source, ok := client.(interface {
			QueryTrendingScenesPage(context.Context, stashboxgraphql.SceneQueryInput) (stashboxpkg.TrendingPage, error)
		})
		if !ok {
			return out, ErrTrendingUnavailable
		}
		endpointKey := metadata.NormalizeEndpoint(box.Endpoint)
		key := fmt.Sprintf("%s\x00%d\x00%d", endpointKey, page, pageSize)
		s.trendingMu.Lock()
		state := s.trendingSources[endpointKey]
		if state == nil {
			state = &trendingSourceState{gate: make(chan struct{}, 1)}
			state.gate <- struct{}{}
			s.trendingSources[endpointKey] = state
		}
		observedBatch := state.id
		s.trendingMu.Unlock()
		// Serialize reads per source: waiters reuse the completed page, while
		// an older in-flight page cannot repopulate a refreshed ranking.
		select {
		case <-ctx.Done():
			return out, ctx.Err()
		case <-state.gate:
		}
		defer func() { state.gate <- struct{}{} }()
		if err := ctx.Err(); err != nil {
			return out, err
		}
		s.trendingMu.Lock()
		fresh := s.now().Before(state.expires)
		if entry, hit := s.trendingCache[key]; hit && fresh && (!refresh || state.id != observedBatch) {
			s.trendingMu.Unlock()
			return s.trendingResponse(ctx, entry.page, box), nil
		}
		s.trendingMu.Unlock()
		result, err := source.QueryTrendingScenesPage(ctx, stashboxgraphql.SceneQueryInput{Page: page, PerPage: pageSize, Sort: stashboxgraphql.SceneSortEnumTrending, Direction: stashboxgraphql.SortDirectionEnumDesc})
		if err != nil {
			return out, ErrTrendingUnavailable
		}
		out.TotalCount = result.Count
		for _, raw := range result.Scenes {
			if raw != nil {
				out.Items = append(out.Items, trendingScene(raw, box))
			}
		}
		s.trendingMu.Lock()
		now := s.now()
		newBatch := refresh || !now.Before(state.expires)
		if newBatch {
			state.id, state.expires = uuid.NewString(), now.Add(trendingTTL)
		}
		for k, entry := range s.trendingCache {
			if !now.Before(entry.expires) || (newBatch && strings.HasPrefix(k, endpointKey+"\x00")) {
				delete(s.trendingCache, k)
			}
		}
		if _, exists := s.trendingCache[key]; !exists && len(s.trendingCache) >= maxTrendingPages {
			var oldest string
			var expires time.Time
			for k, entry := range s.trendingCache {
				if oldest == "" || entry.expires.Before(expires) {
					oldest, expires = k, entry.expires
				}
			}
			delete(s.trendingCache, oldest)
		}
		out.BatchID = state.id
		s.trendingCache[key] = trendingEntry{page: out, expires: state.expires}
		s.trendingMu.Unlock()
		out = s.trendingResponse(ctx, out, box)
		return out, nil
	}
	return out, ErrTrendingUnavailable
}

const trendingTTL = 30 * time.Minute
const maxTrendingPages = 64

type trendingSourceState struct {
	gate    chan struct{}
	id      string
	expires time.Time
}

type trendingEntry struct {
	page    TrendingPage
	expires time.Time
}

// Proxy URLs and local task associations are not part of the cached ranking.
func (s *Service) trendingResponse(ctx context.Context, page TrendingPage, box metadata.StashBoxEndpoint) TrendingPage {
	page.Source = &MatchedSource{Name: box.Name, Endpoint: box.Endpoint}
	page.Items = append([]Scene{}, page.Items...)
	for i := range page.Items {
		page.Items[i].StashBoxName = box.Name
		if s.images != nil {
			page.Items[i].ImageURL = s.images(ctx, box.Endpoint, page.Items[i].ImageURL)
		}
	}
	return page
}

func trendingScene(raw *stashboxgraphql.TrendingSceneFragment, box metadata.StashBoxEndpoint) Scene {
	item := Scene{Key: "stashbox-search:" + metadata.EndpointKey(box.Endpoint) + ":" + raw.ID, SceneID: raw.ID, StashBoxEndpoint: box.Endpoint, StashBoxName: box.Name, Title: value(raw.Title), Code: value(raw.Code), Date: value(raw.Date), DurationSeconds: raw.Duration, DerivedQuery: value(raw.Code), PerformerNames: []string{}}
	if raw.Studio != nil {
		item.StudioName = strings.TrimSpace(raw.Studio.Name)
	}
	for _, image := range raw.Images {
		if image != nil && image.URL != "" {
			item.ImageURL = image.URL
			break
		}
	}
	for _, url := range raw.Urls {
		if url != nil && url.URL != "" {
			item.URL = url.URL
			break
		}
	}
	for _, appearance := range raw.Performers {
		if appearance != nil && strings.TrimSpace(appearance.Performer.Name) != "" {
			item.PerformerNames = append(item.PerformerNames, strings.TrimSpace(appearance.Performer.Name))
		}
	}
	return item
}
