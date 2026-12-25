package graphqlapi

import (
	"context"
	"errors"
	"github.com/leothevan2444/moji/internal/film"
	localsearch "github.com/leothevan2444/moji/internal/search"
	"github.com/leothevan2444/moji/internal/storage"
	"path/filepath"
	"strings"
	"testing"
	"time"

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
	if item.Image == nil || *item.Image != "/api/tasks/task%2F1/cover" {
		t.Fatalf("expected task cover URL in local task search, got %+v", item.Image)
	}
}

type librarySearchFake struct {
	filter         stashgql.FindFilterType
	scenes, actors int
}

func (f *librarySearchFake) SearchLibraryScenes(ctx context.Context, filter stashgql.FindFilterType, actorIDs []string) (*stashgql.SearchLibraryScenes, error) {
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
	if *fake.filter.Q != "Query" || *fake.filter.Page != 2 || *fake.filter.PerPage != 3 || fake.actors != 1 {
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
	if fake.scenes != 1 || fake.actors != 2 {
		t.Fatal("empty search called upstream")
	}
	page = 0
	if _, err = r.LocalSearch(context.Background(), "query", model.LocalSearchSourceScenes, &page, nil); classifyError(err) != "LOCAL_SEARCH_UNAVAILABLE" {
		t.Fatalf("missing safe error code: %v", err)
	}
}

type completedFilmSearchRuntime struct{ workspaceGraphQLRuntime }

func (*completedFilmSearchRuntime) TaskPage(_ context.Context, in taskruntime.TaskPageInput) (taskruntime.TaskPage, error) {
	return taskruntime.TaskPage{Items: []*taskruntime.Task{{ID: "task/1", Code: "ABC-123", Stage: taskruntime.TaskStageCompleted, StageStatus: taskruntime.TaskStageStatusDone}}}, nil
}

type filmSearchLibrary struct{ fail bool }

func (s filmSearchLibrary) SceneLibraryIDs(context.Context, string, []string) (map[string]string, error) {
	if s.fail {
		return nil, errors.New("offline")
	}
	return map[string]string{}, nil
}
func TestFilmSearchDoesNotInferLibraryMembershipAndSurvivesLibraryFailure(t *testing.T) {
	ctx := context.Background()
	manager, err := storage.OpenManager(ctx, storage.DefaultManagerOptions(t.TempDir()))
	if err != nil {
		t.Fatal(err)
	}
	defer manager.Close()
	task := &taskruntime.Task{ID: "task/1", Code: "ABC-123", Film: &film.Snapshot{Endpoint: "https://box.example/graphql", SceneID: "film", Code: "ABC-123", Title: "Film title", Performers: []film.Person{{ID: "actor", Name: "Actor"}}}, SourcingMode: "AUTO", Stage: taskruntime.TaskStageCompleted, StageStatus: taskruntime.TaskStageStatusDone, CreatedAt: time.Now(), UpdatedAt: time.Now()}
	store := taskruntime.NewRelationalTaskStore(manager.Core, manager.Runtime, manager.Observations)
	if err = store.Create(ctx, task); err != nil {
		t.Fatal(err)
	}
	resolver := &queryResolver{Resolver: &Resolver{TaskRuntime: &completedFilmSearchRuntime{}, LocalSearchReader: &localsearch.Reader{DB: manager.Core.Reader}, SceneLibrary: filmSearchLibrary{}}}
	page, err := resolver.LocalSearch(ctx, "Actor", model.LocalSearchSourceFilms, nil, nil)
	if err != nil || page.Total != 1 || len(page.Items) != 1 {
		t.Fatalf("film read: %+v %v", page, err)
	}
	item := page.Items[0]
	if item.StashHref != nil || item.Task == nil || item.Task.Stage != model.TaskStageCompleted || item.TaskHref == nil {
		t.Fatalf("library inferred from completion or task link lost: %+v", item)
	}
	if item.Image == nil || *item.Image != "/api/tasks/task%2F1/cover" {
		t.Fatalf("expected task cover URL for task film, got %+v", item.Image)
	}
	resolver.Resolver.SceneLibrary = filmSearchLibrary{fail: true}
	page, err = resolver.LocalSearch(ctx, "Actor", model.LocalSearchSourceFilms, nil, nil)
	if err != nil || len(page.Items) != 1 || len(page.Issues) != 1 || page.Issues[0] != "SCENES" {
		t.Fatalf("library failure discarded local results: %+v %v", page, err)
	}
}

type actorUnavailableSearch struct{ librarySearchFake }

func (*actorUnavailableSearch) SearchLibraryPerformers(context.Context, stashgql.FindFilterType) (*stashgql.SearchLibraryPerformers, error) {
	return nil, errors.New("actor mapping offline")
}
func TestSceneSearchSurvivesActorLookupFailure(t *testing.T) {
	source := &actorUnavailableSearch{}
	r := &queryResolver{Resolver: &Resolver{LibrarySearch: source, RuntimeSettings: &SettingsSnapshot{Stash: StashSettingsSnapshot{URL: "https://stash.example/graphql"}}}}
	result, err := r.LocalSearch(context.Background(), "Film", model.LocalSearchSourceScenes, nil, nil)
	if err != nil || len(result.Items) != 1 || source.scenes != 1 || len(result.Issues) != 1 || result.Issues[0] != "PERFORMERS" {
		t.Fatalf("actor failure blocked film lookup: %+v %v", result, err)
	}
}
