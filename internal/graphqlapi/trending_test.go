package graphqlapi

import (
	"context"
	"errors"
	"fmt"
	"github.com/leothevan2444/moji/internal/discovery"
	"github.com/leothevan2444/moji/internal/film"
	"github.com/leothevan2444/moji/internal/graphqlapi/model"
	"testing"
)

type trendingSourceStub struct {
	DiscoveryService
	refreshes []bool
}

func (s *trendingSourceStub) Trending(_ context.Context, _ string, page, size int, refresh bool) (discovery.TrendingPage, error) {
	s.refreshes = append(s.refreshes, refresh)
	return discovery.TrendingPage{BatchID: "ranking", Items: []discovery.Scene{{SceneID: "scene", StashBoxEndpoint: "https://source.example/graphql"}}, Page: page, PageSize: size, TotalCount: 1}, nil
}

type trendingTasksStub struct {
	TaskFlowService
	reads int
}

func (s *trendingTasksStub) FilmTaskIDs(_ context.Context, films []film.Snapshot) (map[string]string, error) {
	s.reads++
	id := ""
	if s.reads > 1 {
		id = "new-task"
	}
	return map[string]string{films[0].Key(): id}, nil
}
func TestTrendingRefreshBypassesRankingCacheAndAlwaysReadsTaskLinks(t *testing.T) {
	source := &trendingSourceStub{}
	tasks := &trendingTasksStub{}
	resolver := &Resolver{Discovery: source, TaskFlow: tasks}
	input := model.TrendingScenesInput{}
	first, err := resolver.Query().TrendingScenes(context.Background(), input)
	if err != nil || first.Items[0].TaskID != nil || first.BatchID != "ranking" {
		t.Fatal(first, err)
	}
	second, err := resolver.Query().TrendingScenes(context.Background(), input)
	if err != nil || second.Items[0].TaskID == nil || *second.Items[0].TaskID != "new-task" {
		t.Fatal("task links cached", second, err)
	}
	if _, err = resolver.Mutation().RefreshTrendingScenes(context.Background(), input); err != nil {
		t.Fatal(err)
	}
	if tasks.reads != 3 || len(source.refreshes) != 3 || source.refreshes[0] || source.refreshes[1] || !source.refreshes[2] {
		t.Fatal("wrong refresh policy", tasks.reads, source.refreshes)
	}
}

type trendingLibraryStub struct {
	calls  int
	exists bool
	err    error
}

func (s *trendingLibraryStub) SceneLibraryIDs(_ context.Context, endpoint string, ids []string) (map[string]string, error) {
	s.calls++
	if endpoint != "https://source.example/graphql" || len(ids) != 1 || ids[0] != "scene" {
		return nil, fmt.Errorf("wrong library identities")
	}
	id := ""
	if s.exists {
		id = "local-scene"
	}
	return map[string]string{"scene": id}, s.err
}
func TestTrendingLibraryStatusIsReadAgainWithoutUsingTaskCompletion(t *testing.T) {
	library := &trendingLibraryStub{}
	resolver := &Resolver{Discovery: &trendingSourceStub{}, SceneLibrary: library}
	first, err := resolver.Query().TrendingScenes(context.Background(), model.TrendingScenesInput{})
	if err != nil || first.Items[0].InLibrary == nil || *first.Items[0].InLibrary {
		t.Fatal("unexpected initial library state", first, err)
	}
	library.exists = true
	next, err := resolver.Query().TrendingScenes(context.Background(), model.TrendingScenesInput{})
	if err != nil || next.Items[0].InLibrary == nil || !*next.Items[0].InLibrary || library.calls != 2 {
		t.Fatal("library state cached", next, err)
	}
	library.err = errors.New("stash unavailable")
	if _, err = resolver.Query().TrendingScenes(context.Background(), model.TrendingScenesInput{}); err == nil {
		t.Fatal("lookup failure reported as absent")
	}
}

type discoveryActionSourceStub struct{ DiscoveryService }

func (s *discoveryActionSourceStub) Search(context.Context, string, int, discovery.Sort) (discovery.Page, error) {
	return discovery.Page{Items: []discovery.Scene{{Key: "stashbox-search:source:scene", SceneID: "scene", StashBoxEndpoint: "https://source.example/graphql"}}}, nil
}

func TestSearchProjectsCurrentTaskAndRealStashSceneLink(t *testing.T) {
	resolver := &Resolver{Discovery: &discoveryActionSourceStub{}, TaskFlow: &trendingTasksStub{reads: 1}, SceneLibrary: &trendingLibraryStub{exists: true}, RuntimeSettings: &SettingsSnapshot{Stash: StashSettingsSnapshot{URL: "https://user:secret@stash.example/base?apikey=private"}}}
	result, err := resolver.Query().DiscoverScenes(context.Background(), model.DiscoverScenesInput{Query: "film"})
	if err != nil {
		t.Fatal(err)
	}
	item := result.Items[0]
	if item.TaskID == nil || *item.TaskID != "new-task" || item.InLibrary == nil || !*item.InLibrary || item.StashSceneURL == nil || *item.StashSceneURL != "https://stash.example/base/scenes/local-scene" {
		t.Fatalf("incorrect scene actions: %+v", item)
	}
	resolver.SceneLibrary = &trendingLibraryStub{err: errors.New("stash unavailable")}
	if _, err = resolver.Query().DiscoverScenes(context.Background(), model.DiscoverScenesInput{Query: "film"}); err == nil {
		t.Fatal("library failure was treated as absence")
	}
}

type discoveryReleaseStateStub struct {
	SubscriptionService
	upcomingKeys []string
	reviewKeys   []string
}

func (s *discoveryReleaseStateStub) UpcomingReleaseStates(_ context.Context, keys []string) (map[string]string, error) {
	s.upcomingKeys = keys
	return map[string]string{keys[0]: "WAITING"}, nil
}
func (s *discoveryReleaseStateStub) ReviewReleaseStates(_ context.Context, films []film.Snapshot) (map[string]string, error) {
	for _, f := range films {
		s.reviewKeys = append(s.reviewKeys, f.Key())
	}
	return map[string]string{films[0].Key(): "PENDING"}, nil
}
func TestDiscoveryReleaseActionsUseCanonicalIdentities(t *testing.T) {
	reader := &discoveryReleaseStateStub{}
	resolver := &Resolver{PerformerSubscription: reader}
	item := &model.DiscoveredScene{Key: "stashbox-search:source:scene", StashBoxEndpoint: "https://source.example/graphql", SceneID: "scene"}
	if err := resolver.attachDiscoveredSceneActions(context.Background(), []*model.DiscoveredScene{item}); err != nil {
		t.Fatal(err)
	}
	if len(reader.upcomingKeys) != 1 || reader.upcomingKeys[0] != "stashbox:source:scene" || len(reader.reviewKeys) != 1 || reader.reviewKeys[0] != (film.Snapshot{Endpoint: item.StashBoxEndpoint, SceneID: item.SceneID}).Key() || item.UpcomingState == nil || *item.UpcomingState != "WAITING" || item.ReviewStatus == nil || *item.ReviewStatus != "PENDING" {
		t.Fatalf("wrong release projection: %+v / %+v", item, reader)
	}
}
