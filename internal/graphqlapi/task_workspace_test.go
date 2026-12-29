package graphqlapi

import (
	"context"
	"testing"
	"time"

	"github.com/leothevan2444/moji/internal/graphqlapi/model"
	"github.com/leothevan2444/moji/internal/storage"
	"github.com/leothevan2444/moji/internal/taskruntime"
	"github.com/leothevan2444/moji/internal/tracker"
	"github.com/leothevan2444/moji/pkg/qbittorrent"
)

type workspaceGraphQLRuntime struct {
	fakeTaskRuntime
	store *taskruntime.EventingTaskStore
}

func (r *workspaceGraphQLRuntime) TaskPage(ctx context.Context, in taskruntime.TaskPageInput) (taskruntime.TaskPage, error) {
	return r.store.TaskPage(ctx, in)
}
func (r *workspaceGraphQLRuntime) AttentionQueue(ctx context.Context) (taskruntime.TaskPage, error) {
	return r.store.AttentionQueue(ctx)
}
func (r *workspaceGraphQLRuntime) HomeTaskSnapshot(ctx context.Context) (taskruntime.HomeTaskSnapshot, error) {
	return r.store.HomeTaskSnapshot(ctx)
}
func (r *workspaceGraphQLRuntime) TaskDetailSnapshot(ctx context.Context, id string) (taskruntime.TaskDetailSnapshot, error) {
	return r.store.TaskDetailSnapshot(ctx, id)
}
func TestTaskWorkspaceGraphQLSnapshots(t *testing.T) {
	ctx := context.Background()
	manager, err := storage.OpenManager(ctx, storage.DefaultManagerOptions(t.TempDir()))
	if err != nil {
		t.Fatal(err)
	}
	defer manager.Close()
	bus := taskruntime.NewTaskEventBus(8)
	defer bus.Close()
	store, err := taskruntime.NewEventingTaskStore(taskruntime.NewRelationalTaskStore(manager.Core, manager.Runtime, manager.Observations), bus)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now().UTC()
	for _, id := range []string{"one", "two"} {
		if err := store.Create(ctx, &taskruntime.Task{ID: id, Source: taskruntime.TaskSourceManual, Code: id, Stage: taskruntime.TaskStageSourcing, StageStatus: taskruntime.TaskStageStatusBlocked, CreatedAt: now, UpdatedAt: now}); err != nil {
			t.Fatal(err)
		}
	}
	resolver := NewResolver(nil, &workspaceGraphQLRuntime{store: store}, nil, "test")
	var result struct {
		Data struct {
			Page struct {
				Items []struct {
					ID, Version string
					Revision    int64
				}
				FilterCounts                     model.TaskFilterCounts
				Sequence, TotalCount, TotalPages int
				StreamID                         string
			} `json:"taskPage"`
			Queue struct {
				Items    []struct{ ID string }
				Sequence int
			} `json:"taskAttentionQueue"`
			Detail struct {
				Task     *struct{ ID string }
				Sequence int
			} `json:"taskDetailSnapshot"`
			Home struct {
				Total, Attention int
				AttentionTasks   []struct{ ID string }
			} `json:"homeTaskSnapshot"`
		}
		Errors []any
	}
	executeGraphQLInto(t, resolver, `{taskPage(input:{pageSize:1,page:2}){items{id version revision} totalCount totalPages sequence streamId filterCounts{total active waiting completed attention}} taskAttentionQueue{items{id} sequence} taskDetailSnapshot(id:"missing"){task{id} sequence} homeTaskSnapshot{total attention attentionTasks{id}}}`, &result)
	if len(result.Errors) > 0 {
		t.Fatalf("GraphQL errors: %+v", result.Errors)
	}
	p := result.Data.Page
	if p.FilterCounts.Total != 2 || p.FilterCounts.Attention != 2 || p.TotalCount != 2 || p.TotalPages != 2 || p.Sequence != 2 || p.StreamID == "" || len(p.Items) != 1 || p.Items[0].ID != "two" || p.Items[0].Revision != 1 || p.Items[0].Version == "" {
		t.Fatalf("page contract: %+v", p)
	}
	if len(result.Data.Queue.Items) != 2 || result.Data.Queue.Sequence != 2 || result.Data.Detail.Task != nil || result.Data.Detail.Sequence != 2 || result.Data.Home.Attention != 2 {
		t.Fatalf("independent snapshots: %+v", result.Data)
	}
}

func TestTaskWorkspaceStalledDurationSortAndFields(t *testing.T) {
	ctx := context.Background()
	manager, err := storage.OpenManager(ctx, storage.DefaultManagerOptions(t.TempDir()))
	if err != nil {
		t.Fatal(err)
	}
	defer manager.Close()
	bus := taskruntime.NewTaskEventBus(8)
	defer bus.Close()
	rawStore := taskruntime.NewRelationalTaskStore(manager.Core, manager.Runtime, manager.Observations)
	store, err := taskruntime.NewEventingTaskStore(rawStore, bus)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now().UTC()
	for i, id := range []string{"short", "long", "zero"} {
		if err := store.Create(ctx, &taskruntime.Task{
			ID:          id,
			Source:      taskruntime.TaskSourceManual,
			Code:        id,
			Stage:       taskruntime.TaskStageDownloading,
			StageStatus: taskruntime.TaskStageStatusRunning,
			Progress:    0.4,
			CreatedAt:   now.Add(time.Duration(i) * time.Minute),
			UpdatedAt:   now.Add(time.Duration(i) * time.Minute),
		}); err != nil {
			t.Fatal(err)
		}
	}
	manager.Observations.UpdateStall("short", 100, 120, nil, nil, now.Format(time.RFC3339Nano))
	manager.Observations.UpdateStall("long", 100, 900, nil, nil, now.Format(time.RFC3339Nano))

	resolver := NewResolver(nil, &workspaceGraphQLRuntime{store: store}, nil, "test")
	var result struct {
		Data struct {
			Page struct {
				Items []struct {
					ID            string
					StallSeconds  int64
					StallCounting bool
				}
			} `json:"taskPage"`
			Detail struct {
				Task *struct {
					ID            string
					StallSeconds  int64
					StallCounting bool
				}
			} `json:"taskDetailSnapshot"`
		}
		Errors []any
	}
	executeGraphQLInto(t, resolver, `{taskPage(input:{sort:STALLED_DURATION,direction:DESC,pageSize:10}){items{id stallSeconds stallCounting}} taskDetailSnapshot(id:"long"){task{id stallSeconds stallCounting}}}`, &result)
	if len(result.Errors) > 0 {
		t.Fatalf("GraphQL errors: %+v", result.Errors)
	}
	items := result.Data.Page.Items
	if len(items) != 3 || items[0].ID != "long" || items[0].StallSeconds != 900 || items[1].ID != "short" || items[1].StallSeconds != 120 || items[2].ID != "zero" || items[2].StallSeconds != 0 {
		t.Fatalf("unexpected STALLED_DURATION page order/fields: %+v", items)
	}
	if result.Data.Detail.Task == nil || result.Data.Detail.Task.StallSeconds != 900 || result.Data.Detail.Task.StallCounting {
		t.Fatalf("unexpected detail stall fields: %+v", result.Data.Detail.Task)
	}
}

func TestTaskWorkspaceDeadScoreSortAndFields(t *testing.T) {
	ctx := context.Background()
	manager, err := storage.OpenManager(ctx, storage.DefaultManagerOptions(t.TempDir()))
	if err != nil {
		t.Fatal(err)
	}
	defer manager.Close()
	bus := taskruntime.NewTaskEventBus(8)
	defer bus.Close()
	rawStore := taskruntime.NewRelationalTaskStore(manager.Core, manager.Runtime, manager.Observations)
	store, err := taskruntime.NewEventingTaskStore(rawStore, bus)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now().UTC()
	for i, id := range []string{"low", "high", "zero"} {
		if err := store.Create(ctx, &taskruntime.Task{
			ID:          id,
			Source:      taskruntime.TaskSourceManual,
			Code:        id,
			Stage:       taskruntime.TaskStageDownloading,
			StageStatus: taskruntime.TaskStageStatusRunning,
			Progress:    0.4,
			CreatedAt:   now.Add(time.Duration(i) * time.Minute),
			UpdatedAt:   now.Add(time.Duration(i) * time.Minute),
		}); err != nil {
			t.Fatal(err)
		}
	}
	manager.Observations.UpdateDownloadHealth("low", 100, 7200, nil, nil, 0, 12, false, "SEEDS_UNREACHABLE", now.Format(time.RFC3339Nano))
	manager.Observations.UpdateDownloadHealth("high", 100, 14400, nil, nil, 0, 55, true, "META_STALLED,NO_SEEDS,NEVER_SEEN_COMPLETE", now.Format(time.RFC3339Nano))

	resolver := NewResolver(nil, &workspaceGraphQLRuntime{store: store}, nil, "test")
	var result struct {
		Data struct {
			Page struct {
				Items []struct {
					ID          string
					DeadScore   int
					DeadReasons []string
				}
			} `json:"taskPage"`
			Detail struct {
				Task *struct {
					ID          string
					DeadScore   int
					DeadReasons []string
				}
			} `json:"taskDetailSnapshot"`
		}
		Errors []any
	}
	executeGraphQLInto(t, resolver, `{taskPage(input:{sort:DEAD_SCORE,direction:DESC,pageSize:10}){items{id deadScore deadReasons}} taskDetailSnapshot(id:"high"){task{id deadScore deadReasons}}}`, &result)
	if len(result.Errors) > 0 {
		t.Fatalf("GraphQL errors: %+v", result.Errors)
	}
	items := result.Data.Page.Items
	if len(items) != 3 || items[0].ID != "high" || items[0].DeadScore <= items[1].DeadScore || items[1].ID != "low" || items[2].ID != "zero" || items[2].DeadScore != 0 {
		t.Fatalf("unexpected DEAD_SCORE page order/fields: %+v", items)
	}
	if result.Data.Detail.Task == nil || result.Data.Detail.Task.DeadScore != items[0].DeadScore || len(result.Data.Detail.Task.DeadReasons) == 0 {
		t.Fatalf("unexpected detail dead fields: %+v", result.Data.Detail.Task)
	}
}

func TestTaskStashSceneURLPopulatedForAllStagesWithSceneID(t *testing.T) {
	ctx := context.Background()
	manager, err := storage.OpenManager(ctx, storage.DefaultManagerOptions(t.TempDir()))
	if err != nil {
		t.Fatal(err)
	}
	defer manager.Close()
	bus := taskruntime.NewTaskEventBus(8)
	defer bus.Close()
	store, err := taskruntime.NewEventingTaskStore(taskruntime.NewRelationalTaskStore(manager.Core, manager.Runtime, manager.Observations), bus)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now().UTC()
	if err := store.Create(ctx, &taskruntime.Task{
		ID:                "ingest-blocked",
		Source:            taskruntime.TaskSourceManual,
		Code:              "ABCD-001",
		Stage:             taskruntime.TaskStageScanning,
		StageStatus:       taskruntime.TaskStageStatusBlocked,
		StageErrorCode:    taskruntime.TaskStageErrorIngestVerify,
		StashSceneIDsJSON: `["42"]`,
		CreatedAt:         now,
		UpdatedAt:         now,
	}); err != nil {
		t.Fatal(err)
	}
	if err := store.Create(ctx, &taskruntime.Task{
		ID:          "no-scene",
		Source:      taskruntime.TaskSourceManual,
		Code:        "ABCD-002",
		Stage:       taskruntime.TaskStageSourcing,
		StageStatus: taskruntime.TaskStageStatusBlocked,
		CreatedAt:   now.Add(time.Minute),
		UpdatedAt:   now.Add(time.Minute),
	}); err != nil {
		t.Fatal(err)
	}
	qbClient := qbittorrent.NewClient(func() qbittorrent.Config { return qbittorrent.Config{} })
	trackerSvc := tracker.NewJackettService(func() tracker.JackettConfig { return tracker.JackettConfig{} })
	service, err := taskruntime.NewService(trackerSvc, qbClient, store)
	if err != nil {
		t.Fatal(err)
	}
	resolver := NewResolver(nil, service, nil, "test")
	resolver.RuntimeSettings = &SettingsSnapshot{
		Stash: StashSettingsSnapshot{Configured: true, URL: "http://stash.local:9999/graphql"},
	}

	var result struct {
		Data struct {
			Page struct {
				Items []struct {
					ID            string
					StashSceneURL *string
				}
			} `json:"taskPage"`
			Detail struct {
				Task *struct {
					ID            string
					StashSceneURL *string
				}
			} `json:"taskDetailSnapshot"`
			Home struct {
				AttentionTasks []struct {
					ID            string
					StashSceneURL *string
				}
			} `json:"homeTaskSnapshot"`
		}
		Errors []any
	}
	executeGraphQLInto(t, resolver, `{taskPage(input:{pageSize:10}){items{id stashSceneUrl}} taskDetailSnapshot(id:"ingest-blocked"){task{id stashSceneUrl}} homeTaskSnapshot{attentionTasks{id stashSceneUrl}}}`, &result)
	if len(result.Errors) > 0 {
		t.Fatalf("GraphQL errors: %+v", result.Errors)
	}
	const want = "http://stash.local:9999/scenes/42"
	if result.Data.Detail.Task == nil || result.Data.Detail.Task.StashSceneURL == nil || *result.Data.Detail.Task.StashSceneURL != want {
		t.Fatalf("expected detail stashSceneUrl %q, got %+v", want, result.Data.Detail.Task)
	}
	byID := map[string]*string{}
	for _, item := range result.Data.Page.Items {
		byID[item.ID] = item.StashSceneURL
	}
	if byID["ingest-blocked"] == nil || *byID["ingest-blocked"] != want {
		t.Fatalf("expected page stashSceneUrl %q, got %+v", want, byID["ingest-blocked"])
	}
	if byID["no-scene"] != nil {
		t.Fatalf("expected nil stashSceneUrl for task without scene ID, got %q", *byID["no-scene"])
	}
	foundHome := false
	for _, item := range result.Data.Home.AttentionTasks {
		if item.ID == "ingest-blocked" {
			foundHome = true
			if item.StashSceneURL == nil || *item.StashSceneURL != want {
				t.Fatalf("expected home attention stashSceneUrl %q, got %+v", want, item.StashSceneURL)
			}
		}
	}
	if !foundHome {
		t.Fatalf("expected ingest-blocked in homeTaskSnapshot.attentionTasks: %+v", result.Data.Home.AttentionTasks)
	}
}
