package graphqlapi

import (
	"context"
	"errors"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/leothevan2444/moji/internal/downloader"
	"github.com/leothevan2444/moji/internal/film"
	"github.com/leothevan2444/moji/internal/graphqlapi/model"
	localsearch "github.com/leothevan2444/moji/internal/search"
	"github.com/leothevan2444/moji/internal/storage"
	"github.com/leothevan2444/moji/internal/taskruntime"
	"github.com/leothevan2444/moji/pkg/qbittorrent"
)

type workDownloadClient struct {
	*apiDownloadClient
	offline bool
}

func (c *workDownloadClient) GetTorrentList(ctx context.Context, options *qbittorrent.TorrentListOptions) ([]qbittorrent.Torrent, error) {
	if c.offline {
		return nil, errors.New("offline")
	}
	return c.apiDownloadClient.GetTorrentList(ctx, options)
}

type workProjectionRuntime struct {
	workspaceGraphQLRuntime
	calls int
	task  *taskruntime.Task
}

func (r *workProjectionRuntime) TaskPage(_ context.Context, in taskruntime.TaskPageInput) (taskruntime.TaskPage, error) {
	r.calls++
	out := taskruntime.TaskPage{Items: []*taskruntime.Task{}}
	for _, id := range in.IDs {
		if id == r.task.ID {
			out.Items = append(out.Items, r.task)
		}
	}
	return out, nil
}

func TestWorkSearchProjectsBothSidesAndPaginatesMergedRows(t *testing.T) {
	ctx := context.Background()
	manager, err := storage.OpenManager(ctx, storage.DefaultManagerOptions(t.TempDir()))
	if err != nil {
		t.Fatal(err)
	}
	defer manager.Close()
	hash := strings.Repeat("a", 40)
	now := time.Now().UTC()
	task := &taskruntime.Task{ID: "associated", Code: "OTHER-123", Film: &film.Snapshot{Endpoint: "https://box.example/graphql", SceneID: "film", Code: "OTHER-123", Title: "An unrelated title", Performers: []film.Person{{ID: "actor", Name: "Alice"}}}, TorrentHash: hash, SourcingMode: "AUTO", Stage: taskruntime.TaskStagePendingIngest, StageStatus: taskruntime.TaskStageStatusPending, CreatedAt: now, UpdatedAt: now}
	store := taskruntime.NewRelationalTaskStore(manager.Core, manager.Runtime, manager.Observations)
	if err = store.Create(ctx, task); err != nil {
		t.Fatal(err)
	}
	qbBase := &apiDownloadClient{torrents: []qbittorrent.Torrent{
		{Hash: hash, Name: "Match resource", Tags: "moji", State: "uploading", Progress: 1},
		{Hash: strings.Repeat("b", 40), Name: "Match orphan", Tags: "moji", State: "pausedDL", Progress: .2},
		{Hash: strings.Repeat("c", 40), Name: "Match not managed", Tags: "moji-extra"},
	}}
	qb := &workDownloadClient{apiDownloadClient: qbBase}
	download, err := downloader.New(qb, &fakeTaskRuntime{listTasks: []*taskruntime.Task{task}}, filepath.Join(t.TempDir(), "observations.db"), newDownloaderSettings(t))
	if err != nil {
		t.Fatal(err)
	}
	defer download.Close()
	if err = download.Refresh(ctx); err != nil {
		t.Fatal(err)
	}
	runtime := &workProjectionRuntime{task: task}
	r := &queryResolver{Resolver: &Resolver{TaskRuntime: runtime, Downloader: download, LocalSearchReader: &localsearch.Reader{DB: manager.Core.Reader}}}
	size, page := 1, 1
	found, err := r.LocalSearch(ctx, "match", model.LocalSearchSourceWork, &page, &size)
	if err != nil || found.Total != 2 || len(found.Items) != 1 {
		t.Fatalf("wrong merged page: %+v %v", found, err)
	}
	item := found.Items[0]
	if item.Title != "OTHER-123" || item.Detail != "Match resource" || item.TaskHref == nil || item.TorrentHref == nil || item.Href != *item.TaskHref || item.Task == nil || item.Task.Stage != model.TaskStagePendingIngest || item.Progress == nil || *item.Progress != 1 || runtime.calls != 1 {
		t.Fatalf("merged projection lost a side or loaded full tasks: %+v", item)
	}
	if item.Image == nil || *item.Image != "/api/tasks/associated/cover" {
		t.Fatalf("expected task cover URL on merged work item, got %+v", item.Image)
	}
	page = 2
	found, err = r.LocalSearch(ctx, "match", model.LocalSearchSourceWork, &page, &size)
	if err != nil || found.Total != 2 || len(found.Items) != 1 || found.Items[0].TaskHref != nil || found.Items[0].TorrentHref == nil || found.Items[0].Title != "Match orphan" {
		t.Fatalf("orphan lost or duplicate leaked into page two: %+v %v", found, err)
	}
	found, err = r.LocalSearch(ctx, "Alice", model.LocalSearchSourceWork, nil, nil)
	if err != nil || found.Total != 1 || found.Items[0].TorrentHref == nil || found.Items[0].Detail != "" {
		t.Fatalf("actor-only match did not carry associated torrent: %+v %v", found, err)
	}
	// An unavailable qB observation must preserve task matches while explicitly
	// marking the contribution as unknown rather than declaring no seed exists.
	qb.offline = true
	_ = download.Refresh(ctx)
	found, err = r.LocalSearch(ctx, "Alice", model.LocalSearchSourceWork, nil, nil)
	if err != nil || len(found.Items) != 1 || found.Items[0].TaskHref == nil || found.Items[0].TorrentHref != nil || len(found.Issues) == 0 || found.Issues[0] != "DOWNLOADS" {
		t.Fatalf("offline downloader discarded tasks: %+v %v", found, err)
	}
}
