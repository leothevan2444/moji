package discovery

import (
	"context"
	"errors"
	"fmt"
	"sync/atomic"
	"testing"
	"time"

	"github.com/leothevan2444/moji/internal/metadata"
	"github.com/leothevan2444/moji/pkg/stash"
	stashboxpkg "github.com/leothevan2444/moji/pkg/stashbox"
	box "github.com/leothevan2444/moji/pkg/stashbox/graphql"
)

func TestTrendingPreservesSourceRankingAndBoundsEachPage(t *testing.T) {
	calls := 0
	client := testStashBoxClient{trending: func(_ context.Context, input box.SceneQueryInput) (stashboxpkg.TrendingPage, error) {
		calls++
		if input.Sort != box.SceneSortEnumTrending || input.Direction != box.SortDirectionEnumDesc || input.Page != 2 || input.PerPage != 12 {
			t.Fatalf("wrong upstream page: %+v", input)
		}
		return stashboxpkg.TrendingPage{Count: 40, Scenes: []*box.TrendingSceneFragment{{ID: "second"}, {ID: "first"}}}, nil
	}}
	registry := metadata.NewRegistry(testClientFactory{client: client})
	registry.Replace([]stash.StashBoxEndpoint{{Name: "Source", Endpoint: "https://box.example/graphql"}})
	service := NewService(metadata.NewService(nil, registry), nil, nil)
	page, err := service.Trending(context.Background(), "", 2, 12, false)
	if err != nil || calls != 1 || page.TotalCount != 40 || page.Source.Endpoint != "https://box.example/graphql" || page.Items[0].SceneID != "second" || page.Items[1].SceneID != "first" {
		t.Fatalf("ranking lost: %+v %v", page, err)
	}
	if _, err = service.Trending(context.Background(), "https://unconfigured.example/graphql", 2, 12, false); !errors.Is(err, ErrTrendingUnavailable) || calls != 1 {
		t.Fatal("unconfigured source was queried")
	}
}

func TestTrendingReportsAnUnavailableSourceWithoutFallback(t *testing.T) {
	calls := 0
	client := testStashBoxClient{trending: func(context.Context, box.SceneQueryInput) (stashboxpkg.TrendingPage, error) {
		calls++
		return stashboxpkg.TrendingPage{}, errors.New("upstream query not supported")
	}}
	registry := metadata.NewRegistry(testClientFactory{client: client})
	registry.Replace([]stash.StashBoxEndpoint{{Endpoint: "https://one.example/graphql"}, {Endpoint: "https://two.example/graphql"}})
	service := NewService(metadata.NewService(nil, registry), nil, nil)
	if _, err := service.Trending(context.Background(), "https://one.example/graphql", 1, 24, false); !errors.Is(err, ErrTrendingUnavailable) || calls != 1 {
		t.Fatal("unavailable source silently switched ranking")
	}
}

func trendingTestService(t *testing.T, fetch func(context.Context, box.SceneQueryInput) (stashboxpkg.TrendingPage, error)) *Service {
	t.Helper()
	registry := metadata.NewRegistry(testClientFactory{client: testStashBoxClient{trending: fetch}})
	registry.Replace([]stash.StashBoxEndpoint{{Name: "One", Endpoint: "https://one.example/graphql"}, {Name: "Two", Endpoint: "https://two.example/graphql"}})
	return NewService(metadata.NewService(nil, registry), nil, nil)
}

func TestTrendingCachesSixHoursAndSeparatesSourcesAndPages(t *testing.T) {
	calls := 0
	service := trendingTestService(t, func(context.Context, box.SceneQueryInput) (stashboxpkg.TrendingPage, error) {
		calls++
		return stashboxpkg.TrendingPage{Scenes: []*box.TrendingSceneFragment{{ID: fmt.Sprint(calls)}}}, nil
	})
	now := time.Date(2026, 12, 2, 0, 0, 0, 0, time.UTC)
	service.now = func() time.Time { return now }
	read := func(endpoint string, page, size int, refresh bool) TrendingPage {
		t.Helper()
		p, err := service.Trending(context.Background(), endpoint, page, size, refresh)
		if err != nil {
			t.Fatal(err)
		}
		return p
	}
	first := read("", 1, 12, false)
	now = now.Add(6*time.Hour - time.Nanosecond)
	if got := read("https://ONE.example/graphql", 1, 12, false); got.Items[0].SceneID != first.Items[0].SceneID || calls != 1 {
		t.Fatal("fresh cache missed")
	}
	now = now.Add(time.Nanosecond)
	if got := read("", 1, 12, false); got.Items[0].SceneID == first.Items[0].SceneID || calls != 2 {
		t.Fatal("expired cache reused")
	}
	read("https://two.example/graphql", 1, 12, false)
	read("", 2, 12, false)
	read("", 1, 24, false)
	if calls != 5 {
		t.Fatal("sources or page sizes shared a cache entry", calls)
	}
	read("", 1, 12, true)
	if got := read("", 1, 12, false); got.Items[0].SceneID != "6" || calls != 6 {
		t.Fatal("manual refresh did not replace cache")
	}
	read("", 2, 12, false)
	if calls != 7 {
		t.Fatal("refresh retained an old later page", calls)
	}
	read("https://two.example/graphql", 1, 12, false)
	if calls != 7 {
		t.Fatal("refresh cleared another source", calls)
	}

}

func TestTrendingFailuresAreNotCachedAndRefreshFailureKeepsValidRanking(t *testing.T) {
	calls := 0
	fail := true
	service := trendingTestService(t, func(context.Context, box.SceneQueryInput) (stashboxpkg.TrendingPage, error) {
		calls++
		if fail {
			return stashboxpkg.TrendingPage{}, errors.New("offline")
		}
		return stashboxpkg.TrendingPage{Scenes: []*box.TrendingSceneFragment{{ID: "known"}}}, nil
	})
	for range 2 {
		if _, err := service.Trending(context.Background(), "", 1, 12, false); !errors.Is(err, ErrTrendingUnavailable) {
			t.Fatal(err)
		}
	}
	fail = false
	if _, err := service.Trending(context.Background(), "", 1, 12, false); err != nil {
		t.Fatal(err)
	}
	fail = true
	if _, err := service.Trending(context.Background(), "", 1, 12, true); !errors.Is(err, ErrTrendingUnavailable) {
		t.Fatal(err)
	}
	got, err := service.Trending(context.Background(), "", 1, 12, false)
	if err != nil || got.Items[0].SceneID != "known" || calls != 4 {
		t.Fatal("failure poisoned valid cache", got, err, calls)
	}
}

func TestTrendingCoalescesReadersAndWaitingCallerCanCancel(t *testing.T) {
	var calls atomic.Int32
	entered := make(chan struct{})
	release := make(chan struct{})
	service := trendingTestService(t, func(ctx context.Context, _ box.SceneQueryInput) (stashboxpkg.TrendingPage, error) {
		if calls.Add(1) == 1 {
			close(entered)
		}
		select {
		case <-release:
			return stashboxpkg.TrendingPage{Count: 1}, nil
		case <-ctx.Done():
			return stashboxpkg.TrendingPage{}, ctx.Err()
		}
	})
	leader := make(chan error, 1)
	go func() { _, err := service.Trending(context.Background(), "", 1, 12, false); leader <- err }()
	<-entered
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := service.Trending(ctx, "", 1, 12, false); !errors.Is(err, context.Canceled) {
		t.Fatal("waiter ignored cancellation", err)
	}
	const readers = 16
	ready := make(chan struct{}, readers)
	results := make(chan error, readers)
	for range readers {
		go func() {
			ready <- struct{}{}
			_, err := service.Trending(context.Background(), "", 1, 12, false)
			results <- err
		}()
	}
	for range readers {
		<-ready
	}
	close(release)
	if err := <-leader; err != nil {
		t.Fatal(err)
	}
	for range readers {
		if err := <-results; err != nil {
			t.Fatal(err)
		}
	}
	if calls.Load() != 1 {
		t.Fatal("duplicate upstream requests", calls.Load())
	}
}

func TestTrendingCacheIsBoundedAndDoesNotStoreProxyURLs(t *testing.T) {
	calls := 0
	service := trendingTestService(t, func(context.Context, box.SceneQueryInput) (stashboxpkg.TrendingPage, error) {
		calls++
		return stashboxpkg.TrendingPage{Scenes: []*box.TrendingSceneFragment{{ID: "scene", Images: []*box.TrendingSceneFragment_Images{{URL: "https://images.example/cover.jpg"}}}}}, nil
	})
	proxies := 0
	service.images = func(_ context.Context, _, url string) string {
		proxies++
		if url != "https://images.example/cover.jpg" {
			t.Error("proxied URL was cached", url)
		}
		return "proxy"
	}
	for page := 1; page <= maxTrendingPages+1; page++ {
		if _, err := service.Trending(context.Background(), "", page, 12, false); err != nil {
			t.Fatal(err)
		}
	}
	if len(service.trendingCache) != maxTrendingPages {
		t.Fatal("unbounded cache", len(service.trendingCache))
	}
	if _, err := service.Trending(context.Background(), "", maxTrendingPages+1, 12, false); err != nil {
		t.Fatal(err)
	}
	if calls != maxTrendingPages+1 || proxies != maxTrendingPages+2 {
		t.Fatal("hit refetched upstream or skipped proxy", calls, proxies)
	}
}

func TestTrendingPagesShareSourceBatchAndExpireTogether(t *testing.T) {
	calls := 0
	service := trendingTestService(t, func(context.Context, box.SceneQueryInput) (stashboxpkg.TrendingPage, error) {
		calls++
		return stashboxpkg.TrendingPage{}, nil
	})
	now := time.Date(2026, 12, 2, 0, 0, 0, 0, time.UTC)
	service.now = func() time.Time { return now }
	read := func(endpoint string, page, size int, refresh bool) TrendingPage {
		t.Helper()
		value, err := service.Trending(context.Background(), endpoint, page, size, refresh)
		if err != nil {
			t.Fatal(err)
		}
		return value
	}
	first := read("", 1, 12, false)
	now = now.Add(10 * time.Minute)
	second := read("", 2, 12, false)
	resized := read("", 1, 24, false)
	other := read("https://two.example/graphql", 1, 12, false)
	if first.BatchID == "" || second.BatchID != first.BatchID || resized.BatchID != first.BatchID || other.BatchID == first.BatchID {
		t.Fatal("incorrect source batch IDs", first.BatchID, second.BatchID, resized.BatchID, other.BatchID)
	}
	now = now.Add(6*time.Hour - 10*time.Minute)
	expired := read("", 2, 12, false)
	if expired.BatchID == first.BatchID || calls != 5 {
		t.Fatal("later page extended source lifetime", expired.BatchID, calls)
	}
	restarted := read("", 1, 12, false)
	if restarted.BatchID != expired.BatchID || calls != 6 {
		t.Fatal("first page survived source expiry", restarted.BatchID, calls)
	}
	if got := read("https://two.example/graphql", 1, 12, false); got.BatchID != other.BatchID || calls != 6 {
		t.Fatal("another source expired early", got.BatchID, calls)
	}
	refreshed := read("", 1, 12, true)
	after := read("", 2, 12, false)
	if refreshed.BatchID == expired.BatchID || after.BatchID != refreshed.BatchID || calls != 8 {
		t.Fatal("manual refresh retained another batch", refreshed.BatchID, after.BatchID, calls)
	}
}

func TestTrendingRefreshWaitsForOlderSourceReadsAndCanCancel(t *testing.T) {
	entered := make(chan struct{})
	release := make(chan struct{})
	var pageReads atomic.Int32
	service := trendingTestService(t, func(ctx context.Context, input box.SceneQueryInput) (stashboxpkg.TrendingPage, error) {
		if input.Page == 2 && pageReads.Add(1) == 1 {
			close(entered)
			select {
			case <-release:
			case <-ctx.Done():
				return stashboxpkg.TrendingPage{}, ctx.Err()
			}
		}
		return stashboxpkg.TrendingPage{}, nil
	})
	initial, err := service.Trending(context.Background(), "", 1, 12, false)
	if err != nil {
		t.Fatal(err)
	}
	finished := make(chan TrendingPage, 1)
	go func() { page, _ := service.Trending(context.Background(), "", 2, 12, false); finished <- page }()
	<-entered
	ctx, cancel := context.WithTimeout(context.Background(), 25*time.Millisecond)
	defer cancel()
	if _, err = service.Trending(ctx, "", 1, 12, true); !errors.Is(err, context.DeadlineExceeded) {
		t.Fatal("refresh raced an older source read", err)
	}
	close(release)
	if previous := <-finished; previous.BatchID != initial.BatchID {
		t.Fatal("page changed the active batch")
	}
	refreshed, err := service.Trending(context.Background(), "", 1, 12, true)
	if err != nil {
		t.Fatal(err)
	}
	later, err := service.Trending(context.Background(), "", 2, 12, false)
	if err != nil || later.BatchID != refreshed.BatchID || refreshed.BatchID == initial.BatchID || pageReads.Load() != 2 {
		t.Fatal("old page survived refresh", later, err, pageReads.Load())
	}
}
