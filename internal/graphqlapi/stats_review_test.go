package graphqlapi

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/jmoiron/sqlx"
	"github.com/leothevan2444/moji/internal/cardigann"
	"github.com/leothevan2444/moji/internal/config"
	"github.com/leothevan2444/moji/internal/graphqlapi/model"
	"github.com/leothevan2444/moji/internal/indexer"
	"github.com/leothevan2444/moji/internal/indexeradmin"
	"github.com/leothevan2444/moji/internal/indexerdefs"
	"github.com/leothevan2444/moji/internal/mediafiles"
	"github.com/leothevan2444/moji/internal/metadata"
	"github.com/leothevan2444/moji/internal/stats"
	"github.com/leothevan2444/moji/internal/storage"
	"github.com/leothevan2444/moji/internal/subscription"
	"github.com/leothevan2444/moji/internal/taskruntime"
	"github.com/leothevan2444/moji/internal/tracker"
	"github.com/leothevan2444/moji/pkg/qbittorrent"
	"github.com/leothevan2444/moji/pkg/stash"
)

type statsTaskRuntime struct {
	fakeTaskRuntime
	service *taskruntime.Service
}

func (r *statsTaskRuntime) TaskReview(ctx context.Context, days int, now time.Time, loc *time.Location) (taskruntime.TaskReview, error) {
	return r.service.TaskReview(ctx, days, now, loc)
}

func TestStatsReviewGraphQLQueriesAndValidation(t *testing.T) {
	ctx := context.Background()
	manager, err := storage.OpenManager(ctx, storage.DefaultManagerOptions(t.TempDir()))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := manager.Close(); err != nil {
			t.Error(err)
		}
	})

	relTasks := taskruntime.NewRelationalTaskStore(manager.Core, manager.Runtime, manager.Observations)
	qbClient := qbittorrent.NewClient(func() qbittorrent.Config { return qbittorrent.Config{} })
	taskService, err := taskruntime.NewService(tracker.NewJackettService(nil), qbClient, relTasks)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now().UTC()
	shanghai, err := time.LoadLocation("Asia/Shanghai")
	if err != nil {
		t.Fatal(err)
	}
	planBytes, err := json.Marshal(mediafiles.Plan{
		Confirmed: true,
		Files: []mediafiles.File{
			{Index: 0, Path: "a.mp4", Size: 2_000_000_000, Kind: mediafiles.Main, Selected: true},
			{Index: 1, Path: "a.srt", Size: 50_000, Kind: mediafiles.Subtitle, Selected: true},
			{Index: 2, Path: "sample.mp4", Size: 100_000_000, Kind: mediafiles.Discard, Selected: false},
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	sourcing1 := now.Add(-4 * time.Hour)
	download1 := now.Add(-2 * time.Hour)
	ingest1 := now.Add(-1 * time.Hour)
	if err := relTasks.Create(ctx, &taskruntime.Task{
		ID: "sub-auto", Source: taskruntime.TaskSourceSubscription, SourcingMode: "AUTO", Code: "SUB-1",
		Stage: taskruntime.TaskStageCompleted, StageStatus: taskruntime.TaskStageStatusDone,
		Candidate:           taskruntime.Candidate{Size: 9999999},
		FilePlanJSON:        string(planBytes),
		SourcingCompletedAt: &sourcing1, DownloadCompletedAt: &download1, IngestCompletedAt: &ingest1,
		CreatedAt: now.Add(-5 * time.Hour), UpdatedAt: ingest1,
	}); err != nil {
		t.Fatal(err)
	}
	ingest2 := now.Add(-30 * time.Minute)
	if err := relTasks.Create(ctx, &taskruntime.Task{
		ID: "manual-1", Source: taskruntime.TaskSourceManual, SourcingMode: "USER_SELECTED", Code: "MAN-1",
		Stage: taskruntime.TaskStageCompleted, StageStatus: taskruntime.TaskStageStatusDone,
		Candidate:         taskruntime.Candidate{Size: 1_500_000_000},
		IngestCompletedAt: &ingest2,
		CreatedAt:         now.Add(-90 * time.Minute), UpdatedAt: ingest2,
	}); err != nil {
		t.Fatal(err)
	}
	if err := relTasks.Create(ctx, &taskruntime.Task{
		ID: "blocked-1", Source: taskruntime.TaskSourceSearch, Code: "BLK-1",
		Stage: taskruntime.TaskStageScanning, StageStatus: taskruntime.TaskStageStatusBlocked, StageErrorCode: "STASH_IDENTIFY_FAILED",
		CreatedAt: now.Add(-3 * time.Hour), UpdatedAt: now,
	}); err != nil {
		t.Fatal(err)
	}
	nextWait := now.Add(time.Hour)
	for _, tc := range []struct {
		id  string
		age time.Duration
	}{
		{"wait-day", 3 * time.Hour},
		{"wait-week", 3 * 24 * time.Hour},
		{"wait-month", 12 * 24 * time.Hour},
		{"wait-old", 40 * 24 * time.Hour},
	} {
		if err := relTasks.Create(ctx, &taskruntime.Task{
			ID: tc.id, Source: taskruntime.TaskSourceSubscription, Code: strings.ToUpper(tc.id),
			Stage: taskruntime.TaskStageSourcing, StageStatus: taskruntime.TaskStageStatusPending, SourcingNextCheckAt: &nextWait,
			CreatedAt: now.Add(-tc.age), UpdatedAt: now,
		}); err != nil {
			t.Fatal(err)
		}
	}

	subStore := subscription.NewManagedStore(manager.Core)
	ts := now.Format(time.RFC3339Nano)
	if err := manager.Core.WithWrite(ctx, func(tx *sqlx.Tx) error {
		if _, err := tx.ExecContext(ctx, `
INSERT INTO subscription_release_entities(release_key,status,code,decision,seen_at,created_at,updated_at) VALUES
 ('k1','processed','C-1','DOWNLOADED',?,?,?),
 ('k2','pending','C-2','QUEUED',?,?,?),
 ('k3','pending','C-3','BLOCKED',?,?,?),
 ('k4','pending','C-4','',?,?,?),
 ('k5','processed','C-5','',?,?,?)`,
			ts, ts, ts, ts, ts, ts, ts, ts, ts, ts, ts, ts, ts, ts, ts,
		); err != nil {
			return err
		}
		_, err := tx.ExecContext(ctx, `
INSERT INTO subscription_release_reviews(release_key,source_endpoint,source_scene_id,status,reason,snapshot_json,created_at,updated_at) VALUES
 ('k2','https://sb.test','s2','APPROVED','solo_behavior_review','{}',?,?),
 ('k3','https://sb.test','s3','REJECTED','vr_behavior_review','{}',?,?)`,
			ts, ts, ts, ts,
		)
		return err
	}); err != nil {
		t.Fatal(err)
	}
	finishedAt := now.Add(-10 * time.Minute)
	if err := subStore.SaveCheckRun(ctx, subscription.CheckRun{
		ID: "chk-1", Trigger: "SCHEDULED", Scope: "ALL", Status: "PARTIAL",
		StartedAt: now.Add(-20 * time.Minute), FinishedAt: &finishedAt,
		Items: []subscription.CheckItem{
			{PerformerID: "p1", Name: "P1", Status: "SUCCEEDED"},
			{PerformerID: "p2", Name: "P2", Status: "INTERRUPTED"},
			{PerformerID: "p3", Name: "P3", Status: "SKIPPED"},
		},
	}); err != nil {
		t.Fatal(err)
	}
	stashClient := stash.NewClient(func() stash.Config { return stash.Config{} })
	subService, err := subscription.NewService(stashClient, metadata.NewService(nil, nil), nil, subStore)
	if err != nil {
		t.Fatal(err)
	}

	sampleStore := stats.NewLibrarySampleStore(manager.Core)
	todayLocal := now.In(shanghai).Format("2006-01-02")
	if err := sampleStore.Upsert(ctx, stats.LibrarySample{
		Date: todayLocal, SceneCount: 80, ScenesBytes: 400_000_000_000, ScenesDurationSeconds: 18000, PerformerCount: 15,
		SampledAt: ts,
	}); err != nil {
		t.Fatal(err)
	}

	cfgPath := filepath.Join(t.TempDir(), "config.yaml")
	if err := os.WriteFile(cfgPath, []byte("config_version: 3\nindexers:\n  jackett:\n    enabled: false\n"), 0600); err != nil {
		t.Fatal(err)
	}
	cfgStore, err := config.OpenStore(cfgPath)
	if err != nil {
		t.Fatal(err)
	}
	plan := &cardigann.Plan{Digest: "d", Definition: cardigann.Definition{ID: "demo", Name: "Demo Site", Links: []string{"https://demo.invalid/"}}}
	admin := indexeradmin.NewService(cfgStore, managementDefinitions{bundle: &indexerdefs.Bundle{Manifest: indexerdefs.Manifest{Revision: strings.Repeat("a", 40)}, Plans: map[string]*cardigann.Plan{"demo": plan}}}, nil)
	enabled := true
	defID := "demo"
	saved, err := admin.SaveBuiltin(ctx, "", cfgStore.Revision(), indexeradmin.BuiltinPatch{Definition: &defID, Enabled: &enabled})
	if err != nil {
		t.Fatal(err)
	}
	diagStore, err := indexer.NewDiagnosticStore(manager)
	if err != nil {
		t.Fatal(err)
	}
	admin.SetStatisticsReader(diagStore)
	if err := diagStore.Record(ctx, indexer.Diagnostic{
		Executed: true, InstanceID: saved.Instance.ID, Name: "Demo Site", Operation: indexer.HealthSearch,
		StartedAt: now.Add(-2 * time.Hour), FinishedAt: now.Add(-2*time.Hour + 500*time.Millisecond),
		ElapsedKnown: true, Report: indexer.SiteReport{CorrelationID: "c-ok", Elapsed: 500 * time.Millisecond},
	}); err != nil {
		t.Fatal(err)
	}
	if err := diagStore.Record(ctx, indexer.Diagnostic{
		Executed: true, InstanceID: saved.Instance.ID, Name: "Demo Site", Operation: indexer.HealthSearch,
		StartedAt: now.Add(-time.Hour), FinishedAt: now.Add(-time.Hour + 1500*time.Millisecond),
		ElapsedKnown: true, Report: indexer.SiteReport{CorrelationID: "c-fail", Code: indexer.ErrTransport.Error(), Elapsed: 1500 * time.Millisecond},
	}); err != nil {
		t.Fatal(err)
	}

	resolver := NewResolver(nil, &statsTaskRuntime{service: taskService}, nil, "test")
	resolver.PerformerSubscription = subService
	resolver.LibrarySamples = sampleStore
	resolver.HomeIndexers = admin
	resolver.Timezone = func() string { return "Asia/Shanghai" }

	var invalidResp struct {
		Errors []struct {
			Extensions struct{ Code string }
		}
	}
	executeDefinitionGraphQLInto(t, resolver, `{ taskReview(days: 15) { deliveredCount } }`, &invalidResp)
	if len(invalidResp.Errors) != 1 || invalidResp.Errors[0].Extensions.Code != ErrorStatsRangeInvalid {
		t.Fatalf("expected STATS_RANGE_INVALID, got %+v", invalidResp.Errors)
	}

	var resp struct {
		Errors []any
		Data   struct {
			Task         model.TaskReview         `json:"taskReview"`
			Subscription model.SubscriptionReview `json:"subscriptionReview"`
			Library      model.LibraryGrowth      `json:"libraryGrowth"`
			Indexers     model.IndexerReview      `json:"indexerReview"`
		}
	}
	executeGraphQLInto(t, resolver, `{
  taskReview(days: 30) {
    timezone deliveredCount deliveredBytes subscriptionCompleted subscriptionAutomatic
    days { date manual search subscription bytes }
    durations {
      total { sampleCount medianSeconds p90Seconds }
      sourcing { sampleCount medianSeconds p90Seconds }
      downloading { sampleCount medianSeconds p90Seconds }
      delivering { sampleCount medianSeconds p90Seconds }
    }
    blockedReasons { stage code count }
    waiting { count underDay underWeek underMonth overMonth }
  }
  subscriptionReview(days: 30) {
    discovered autoQueued sentToReview policySkipped undecided reviewApproved reviewRejected
    checkRuns checkSucceeded checkFailed checkSkipped checkCoverageStartedAt
  }
  libraryGrowth(days: 30) {
    firstSampledOn
    samples { date sceneCount scenesBytes scenesDurationSeconds performerCount }
  }
  indexerReview(days: 30) {
    windowStartedAt windowEndedAt statisticsErrorCode
    sites { instanceId name searches successRate averageElapsedMs }
  }
}`, &resp)
	if len(resp.Errors) > 0 {
		t.Fatalf("unexpected GraphQL errors: %+v", resp.Errors)
	}

	tr := resp.Data.Task
	if tr.Timezone != "Asia/Shanghai" || len(tr.Days) != 30 || tr.DeliveredCount != 2 {
		t.Fatalf("unexpected task review summary: %+v", tr)
	}
	wantBytes := float64(2_000_000_000 + 50_000 + 1_500_000_000)
	if tr.DeliveredBytes != wantBytes || tr.SubscriptionCompleted != 1 || tr.SubscriptionAutomatic != 1 {
		t.Fatalf("unexpected task review bytes/auto: %+v", tr)
	}
	if tr.Durations.Total == nil || tr.Durations.Total.SampleCount != 2 || tr.Durations.Sourcing == nil || tr.Durations.Sourcing.SampleCount != 1 {
		t.Fatalf("unexpected task review durations: %+v", tr.Durations)
	}
	if len(tr.BlockedReasons) != 1 || tr.BlockedReasons[0].Stage != "SCANNING" || tr.BlockedReasons[0].Code != "STASH_IDENTIFY_FAILED" || tr.BlockedReasons[0].Count != 1 {
		t.Fatalf("unexpected blocked reasons: %+v", tr.BlockedReasons)
	}
	if tr.Waiting.Count != 4 || tr.Waiting.UnderDay != 1 || tr.Waiting.UnderWeek != 1 || tr.Waiting.UnderMonth != 1 || tr.Waiting.OverMonth != 1 {
		t.Fatalf("unexpected waiting buckets: %+v", tr.Waiting)
	}

	sr := resp.Data.Subscription
	if sr.Discovered != 4 || sr.AutoQueued != 1 || sr.SentToReview != 1 || sr.PolicySkipped != 1 || sr.Undecided != 1 || sr.ReviewApproved != 1 || sr.ReviewRejected != 1 {
		t.Fatalf("unexpected subscription decisions/reviews: %+v", sr)
	}
	if sr.CheckRuns != 1 || sr.CheckSucceeded != 1 || sr.CheckFailed != 1 || sr.CheckSkipped != 1 || sr.CheckCoverageStartedAt == nil {
		t.Fatalf("unexpected subscription checks: %+v", sr)
	}

	lg := resp.Data.Library
	if lg.FirstSampledOn == nil || *lg.FirstSampledOn != todayLocal || len(lg.Samples) != 1 || lg.Samples[0].SceneCount != 80 {
		t.Fatalf("unexpected library growth: %+v", lg)
	}

	ir := resp.Data.Indexers
	startT, _ := time.Parse(time.RFC3339Nano, ir.WindowStartedAt)
	endT, _ := time.Parse(time.RFC3339Nano, ir.WindowEndedAt)
	if diff := endT.Sub(startT); diff < 13*24*time.Hour || diff > 15*24*time.Hour {
		t.Fatalf("expected 14-day capped window for 30d indexer review, got %v", diff)
	}
	if ir.StatisticsErrorCode != "" || len(ir.Sites) != 1 || ir.Sites[0].Searches != 2 || ir.Sites[0].SuccessRate == nil || *ir.Sites[0].SuccessRate != 50 || ir.Sites[0].AverageElapsedMs == nil || *ir.Sites[0].AverageElapsedMs != 1000 {
		t.Fatalf("unexpected indexer review: %+v", ir)
	}
}

func TestStatsReviewEmptyAndZeroNullContracts(t *testing.T) {
	ctx := context.Background()
	manager, err := storage.OpenManager(ctx, storage.DefaultManagerOptions(t.TempDir()))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := manager.Close(); err != nil {
			t.Error(err)
		}
	})

	relTasks := taskruntime.NewRelationalTaskStore(manager.Core, manager.Runtime, manager.Observations)
	qbClient := qbittorrent.NewClient(func() qbittorrent.Config { return qbittorrent.Config{} })
	taskService, err := taskruntime.NewService(tracker.NewJackettService(nil), qbClient, relTasks)
	if err != nil {
		t.Fatal(err)
	}
	subStore := subscription.NewManagedStore(manager.Core)
	stashClient := stash.NewClient(func() stash.Config { return stash.Config{} })
	subService, err := subscription.NewService(stashClient, metadata.NewService(nil, nil), nil, subStore)
	if err != nil {
		t.Fatal(err)
	}
	sampleStore := stats.NewLibrarySampleStore(manager.Core)

	cfgPath := filepath.Join(t.TempDir(), "config.yaml")
	if err := os.WriteFile(cfgPath, []byte("config_version: 3\nindexers:\n  jackett:\n    enabled: false\n"), 0600); err != nil {
		t.Fatal(err)
	}
	cfgStore, err := config.OpenStore(cfgPath)
	if err != nil {
		t.Fatal(err)
	}
	plan := &cardigann.Plan{Digest: "d", Definition: cardigann.Definition{ID: "idle", Name: "Idle Site", Links: []string{"https://idle.invalid/"}}}
	admin := indexeradmin.NewService(cfgStore, managementDefinitions{bundle: &indexerdefs.Bundle{Manifest: indexerdefs.Manifest{Revision: strings.Repeat("a", 40)}, Plans: map[string]*cardigann.Plan{"idle": plan}}}, nil)
	enabled := true
	defID := "idle"
	if _, err := admin.SaveBuiltin(ctx, "", cfgStore.Revision(), indexeradmin.BuiltinPatch{Definition: &defID, Enabled: &enabled}); err != nil {
		t.Fatal(err)
	}
	diagStore, err := indexer.NewDiagnosticStore(manager)
	if err != nil {
		t.Fatal(err)
	}
	admin.SetStatisticsReader(diagStore)

	resolver := NewResolver(nil, &statsTaskRuntime{service: taskService}, nil, "test")
	resolver.PerformerSubscription = subService
	resolver.LibrarySamples = sampleStore
	resolver.HomeIndexers = admin

	var resp struct {
		Errors []any
		Data   struct {
			Task         model.TaskReview         `json:"taskReview"`
			Subscription model.SubscriptionReview `json:"subscriptionReview"`
			Library      model.LibraryGrowth      `json:"libraryGrowth"`
			Indexers     model.IndexerReview      `json:"indexerReview"`
		}
	}
	executeGraphQLInto(t, resolver, `{
  taskReview(days: 7) {
    deliveredCount deliveredBytes days { date }
    durations { total { sampleCount } sourcing { sampleCount } downloading { sampleCount } delivering { sampleCount } }
    blockedReasons { stage }
    waiting { count }
  }
  subscriptionReview(days: 7) { discovered checkRuns checkCoverageStartedAt }
  libraryGrowth(days: 7) { firstSampledOn samples { date } }
  indexerReview(days: 7) { sites { instanceId searches successRate averageElapsedMs } }
}`, &resp)
	if len(resp.Errors) > 0 {
		t.Fatalf("unexpected errors: %+v", resp.Errors)
	}
	if len(resp.Data.Task.Days) != 7 || resp.Data.Task.DeliveredCount != 0 || resp.Data.Task.Durations.Total != nil || len(resp.Data.Task.BlockedReasons) != 0 {
		t.Fatalf("unexpected empty task review: %+v", resp.Data.Task)
	}
	if resp.Data.Subscription.Discovered != 0 || resp.Data.Subscription.CheckCoverageStartedAt != nil {
		t.Fatalf("unexpected empty subscription review: %+v", resp.Data.Subscription)
	}
	if resp.Data.Library.FirstSampledOn != nil || len(resp.Data.Library.Samples) != 0 {
		t.Fatalf("unexpected empty library growth: %+v", resp.Data.Library)
	}
	if len(resp.Data.Indexers.Sites) != 1 || resp.Data.Indexers.Sites[0].Searches != 0 || resp.Data.Indexers.Sites[0].SuccessRate != nil || resp.Data.Indexers.Sites[0].AverageElapsedMs != nil {
		t.Fatalf("0-search indexer site must return null rate/latency: %+v", resp.Data.Indexers.Sites)
	}
}
