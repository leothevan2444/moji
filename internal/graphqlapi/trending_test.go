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

func (s *trendingLibraryStub) ScenesInLibrary(_ context.Context, endpoint string, ids []string) (map[string]bool, error) {
	s.calls++
	if endpoint != "https://source.example/graphql" || len(ids) != 1 || ids[0] != "scene" {
		return nil, fmt.Errorf("wrong library identities")
	}
	return map[string]bool{"scene": s.exists}, s.err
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
