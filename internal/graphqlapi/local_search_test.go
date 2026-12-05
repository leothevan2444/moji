package graphqlapi

import (
	"context"
	"errors"
	"path/filepath"
	"strings"
	"testing"

	"github.com/leothevan2444/moji/internal/downloader"
	"github.com/leothevan2444/moji/internal/graphqlapi/model"
	"github.com/leothevan2444/moji/internal/taskruntime"
	"github.com/leothevan2444/moji/pkg/qbittorrent"
	stashgql "github.com/leothevan2444/moji/pkg/stash/graphql"
)

func TestLocalSearchDownloadsOnlyManagedTagAndPresent(t *testing.T) {
	ctx := context.Background()
	q := &apiDownloadClient{torrents: []qbittorrent.Torrent{
		{Hash: strings.Repeat("a", 40), Name: "Match tagged", Tags: "other, moji", Progress: .5},
		{Hash: strings.Repeat("b", 40), Name: "Match linked but untagged"},
		{Hash: strings.Repeat("c", 40), Name: "Match similar tag", Tags: "moji-extra"},
		{Hash: strings.Repeat("d", 40), Name: "Match second tagged", Tags: "moji"},
	}}
	tasks := &fakeTaskRuntime{listTasks: []*taskruntime.Task{
		{ID: "linked", TorrentHash: strings.Repeat("b", 40)},
		{ID: "gone", Code: "Match gone", TorrentHash: strings.Repeat("e", 40)},
	}}
	service, err := downloader.New(q, tasks, filepath.Join(t.TempDir(), "search.db"), newDownloaderSettings(t))
	if err != nil {
		t.Fatal(err)
	}
	defer service.Close()
	if err = service.Refresh(ctx); err != nil {
		t.Fatal(err)
	}
	r := &queryResolver{Resolver: &Resolver{Downloader: service}}
	page, size := 2, 1
	result, err := r.LocalSearch(ctx, "  MATCH  ", model.LocalSearchSourceDownloads, &page, &size)
	if err != nil || result.Total != 2 || len(result.Items) != 1 || result.Items[0].ID != strings.Repeat("d", 40) {
		t.Fatalf("tag scope/paging failed: %+v %v", result, err)
	}
	if !strings.Contains(result.Items[0].Href, "torrent=") {
		t.Fatal("missing torrent destination")
	}
	q.torrents = nil
	// A search reads the independent cached observation; it never queries qB.
	result, err = r.LocalSearch(ctx, "match", model.LocalSearchSourceDownloads, nil, nil)
	if err != nil || result.Total != 2 {
		t.Fatalf("search unexpectedly refreshed qB: %+v %v", result, err)
	}
}

type localSearchRuntime struct {
	workspaceGraphQLRuntime
	input taskruntime.TaskPageInput
}

func (r *localSearchRuntime) TaskPage(_ context.Context, input taskruntime.TaskPageInput) (taskruntime.TaskPage, error) {
	r.input = input
	return taskruntime.TaskPage{TotalCount: 25, Items: []*taskruntime.Task{{ID: "task/1", Code: "DEMO-1", Stage: taskruntime.TaskStageDownloading, StageStatus: taskruntime.TaskStageStatusRunning, Progress: .6}}}, nil
}
func TestLocalSearchTasksReuseWorkspaceAndStateProjection(t *testing.T) {
	runtime := &localSearchRuntime{}
	r := &queryResolver{Resolver: &Resolver{TaskRuntime: runtime}}
	page, size := 3, 6
	result, err := r.LocalSearch(context.Background(), " Demo ", model.LocalSearchSourceTasks, &page, &size)
	if err != nil {
		t.Fatal(err)
	}
	if runtime.input.Search != "Demo" || runtime.input.Page != 3 || runtime.input.PageSize != 6 || runtime.input.Sort != "CREATED" {
		t.Fatalf("wrong workspace query: %+v", runtime.input)
	}
	item := result.Items[0]
	if result.Total != 25 || item.Href != "/tasks/task%2F1" || item.Task == nil || item.Task.Stage != model.TaskStageDownloading || item.Detail != "" {
		t.Fatalf("wrong task projection: %+v", item)
	}
}

type librarySearchFake struct {
	filter         stashgql.FindFilterType
	scenes, actors int
}

func (f *librarySearchFake) SearchLibraryScenes(ctx context.Context, filter stashgql.FindFilterType) (*stashgql.SearchLibraryScenes, error) {
	f.filter = filter
	f.scenes++
	if _, ok := ctx.Deadline(); !ok {
		return nil, errors.New("missing deadline")
	}
	return &stashgql.SearchLibraryScenes{FindScenes: stashgql.SearchLibraryScenes_FindScenes{Count: 35, Scenes: []*stashgql.SearchLibraryScenes_FindScenes_Scenes{{ID: "1", Title: searchString("Scene"), Code: searchString("CODE-1"), Paths: stashgql.SearchLibraryScenes_FindScenes_Scenes_Paths{Screenshot: searchString("image")}}}}}, nil
}
func (f *librarySearchFake) SearchLibraryPerformers(ctx context.Context, filter stashgql.FindFilterType) (*stashgql.SearchLibraryPerformers, error) {
	f.filter = filter
	f.actors++
	return &stashgql.SearchLibraryPerformers{FindPerformers: stashgql.SearchLibraryPerformers_FindPerformers{Count: 1, Performers: []*stashgql.SearchLibraryPerformers_FindPerformers_Performers{{ID: "1", Name: "Actor"}}}}, nil
}
func TestLocalSearchLibraryBoundedProjectionAndDestinations(t *testing.T) {
	fake := &librarySearchFake{}
	r := &queryResolver{Resolver: &Resolver{LibrarySearch: fake, RuntimeSettings: &SettingsSnapshot{Stash: StashSettingsSnapshot{URL: "https://user:secret@stash.example/library/graphql?apikey=secret"}}, LibrarySearchImage: func(_ context.Context, raw string) string { return "/proxy/" + raw }}}
	page, size := 2, 3
	scenes, err := r.LocalSearch(context.Background(), " Query ", model.LocalSearchSourceScenes, &page, &size)
	if err != nil {
		t.Fatal(err)
	}
	if *fake.filter.Q != "Query" || *fake.filter.Page != 2 || *fake.filter.PerPage != 3 || fake.actors != 0 {
		t.Fatalf("unbounded/unrelated query: %+v", fake)
	}
	scene := scenes.Items[0]
	if scenes.Total != 35 || scene.Href != "https://stash.example/library/scenes/1" || !scene.External || scene.Image == nil || *scene.Image != "/proxy/image" {
		t.Fatalf("wrong scene projection: %+v", scene)
	}
	actors, err := r.LocalSearch(context.Background(), "Actor", model.LocalSearchSourcePerformers, nil, nil)
	if err != nil || actors.Items[0].Href != "/performers/1" || actors.Items[0].External || fake.scenes != 1 {
		t.Fatalf("actor destination: %+v %v", actors, err)
	}
	for _, source := range []model.LocalSearchSource{model.LocalSearchSourceTasks, model.LocalSearchSourceDownloads, model.LocalSearchSourceScenes, model.LocalSearchSourcePerformers} {
		result, err := r.LocalSearch(context.Background(), " ", source, nil, nil)
		if err != nil || result.Total != 0 {
			t.Fatalf("empty query must not call sources: %+v %v", result, err)
		}
	}
	if fake.scenes != 1 || fake.actors != 1 {
		t.Fatal("empty search called upstream")
	}
	page = 0
	if _, err = r.LocalSearch(context.Background(), "query", model.LocalSearchSourceScenes, &page, nil); classifyError(err) != "LOCAL_SEARCH_UNAVAILABLE" {
		t.Fatalf("missing safe error code: %v", err)
	}
}
