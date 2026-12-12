package taskruntime

import (
	"context"
	"testing"
	"time"

	"github.com/leothevan2444/moji/pkg/qbittorrent"
)

func TestStoresTrackProgressAndIgnorePolling(t *testing.T) {
	for _, kind := range []string{"memory", "relational"} {
		t.Run(kind, func(t *testing.T) {
			ctx := context.Background()
			var (
				store interface {
					Create(context.Context, *Task) error
					Update(context.Context, *Task) error
					Find(context.Context, string) (*Task, error)
				}
				storageDir string
				closeStore func()
			)
			switch kind {
			case "memory":
				store = NewMemoryTaskStore()
			case "relational":
				storageDir = t.TempDir()
				s, _, c := openRelationalStore(t, storageDir)
				store, closeStore = s, c
			}
			clock := time.Date(2026, 10, 19, 1, 0, 0, 0, time.UTC)
			task := &Task{ID: "progress", Stage: TaskStageDownloading, StageStatus: TaskStageStatusRunning, CreatedAt: clock, UpdatedAt: clock}
			if err := store.Create(ctx, task); err != nil {
				t.Fatal(err)
			}
			if task.LastProgressAt == nil || !task.LastProgressAt.Equal(clock) {
				t.Fatal("creation was not recorded")
			}
			steps := []struct {
				name    string
				mutate  func(*Task)
				changed bool
				updates bool
			}{
				{"unchanged download poll", func(*Task) {}, false, false},
				{"download progress", func(x *Task) { x.Progress = .2 }, true, true},
				{"downloader state", func(x *Task) { x.QBittorrentState = "stalledDL" }, true, true},
				{"unchanged stalled poll", func(*Task) {}, false, false},
				{"stage", func(x *Task) { setTaskStage(x, TaskStageScanning, TaskStageStatusRunning) }, true, true},
				{"normalize initial scan", func(x *Task) { x.StashIngestPhase = StashIngestScan }, false, true},
				{"ingest phase", func(x *Task) { x.StashIngestPhase = StashIngestGenerate }, true, true},
				{"unchanged job poll", func(*Task) {}, false, false},
				{"blocked", func(x *Task) {
					setTaskStage(x, TaskStageScanning, TaskStageStatusBlocked)
					x.StageErrorCode = "FAILED"
					x.StageErrorMessage = "unavailable"
				}, true, true},
				{"same error again", func(*Task) {}, false, false},
				{"different failure", func(x *Task) { x.StageErrorMessage = "missing scene" }, true, true},
				{"retry", func(x *Task) { setTaskStage(x, TaskStageScanning, TaskStageStatusRunning); clearTaskStageError(x) }, true, true},
				{"complete", func(x *Task) { setTaskStage(x, TaskStageCompleted, TaskStageStatusDone) }, true, true},
				{"metadata refresh", func(x *Task) { x.TorrentName = "metadata" }, false, true},
			}
			expected := clock
			expectedUpdated := clock
			for _, step := range steps {
				clock = clock.Add(time.Minute)
				step.mutate(task)
				task.UpdatedAt = clock
				if err := store.Update(ctx, task); err != nil {
					t.Fatal(err)
				}
				if step.changed {
					expected = clock
				}
				if kind == "memory" || step.updates {
					expectedUpdated = clock
				}
				if task.LastProgressAt == nil || !task.LastProgressAt.Equal(expected) {
					t.Fatalf("%s: response timestamp %v expected %v", step.name, task.LastProgressAt, expected)
				}
				stored, err := store.Find(ctx, task.ID)
				if err != nil || stored.LastProgressAt == nil || !stored.LastProgressAt.Equal(expected) || !stored.UpdatedAt.Equal(expectedUpdated) {
					t.Fatalf("%s: persisted task %+v %v", step.name, stored, err)
				}
				copy := cloneTask(stored)
				*copy.LastProgressAt = clock.Add(time.Hour)
				if !stored.LastProgressAt.Equal(expected) {
					t.Fatal("progress timestamp shared across clones")
				}
			}
			switch store.(type) {
			case *RelationalTaskStore:
				closeStore()
				reopened, _, _ := openRelationalStore(t, storageDir)
				store = reopened
			}
			restored, err := store.Find(ctx, task.ID)
			if err != nil || restored.LastProgressAt == nil || !restored.LastProgressAt.Equal(expected) {
				t.Fatalf("progress timestamp lost on restart: %+v %v", restored, err)
			}
		})
	}
}

func TestDownloadPollingDoesNotAdvanceProgressClock(t *testing.T) {
	ctx := context.Background()
	clock := time.Date(2026, 10, 19, 2, 0, 0, 0, time.UTC)
	store := NewMemoryTaskStore()
	task := &Task{ID: "sync-progress", Code: "ABCD-123", TorrentHash: "hash", Stage: TaskStageDownloading, StageStatus: TaskStageStatusRunning, CreatedAt: clock, UpdatedAt: clock}
	if err := store.Create(ctx, task); err != nil {
		t.Fatal(err)
	}
	qbt := &fakeTorrentAdder{torrents: []qbittorrent.Torrent{{Tags: "moji", Hash: "hash", Name: "ABCD-123", Progress: .5, State: qbittorrent.TorrentStateDownloading}}}
	service, err := NewService(fakeTracker{}, qbt, store, WithClock(func() time.Time { return clock }))
	if err != nil {
		t.Fatal(err)
	}
	clock = clock.Add(time.Minute)
	first, err := service.SyncProgress(ctx)
	if err != nil {
		t.Fatal(err)
	}
	progressAt := *first[0].LastProgressAt
	clock = clock.Add(time.Minute)
	second, err := service.SyncProgress(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if !second[0].UpdatedAt.Equal(first[0].UpdatedAt) || !second[0].LastProgressAt.Equal(progressAt) {
		t.Fatal("unchanged downloader poll changed progress clock")
	}
	qbt.torrents[0].Progress = .6
	clock = clock.Add(time.Minute)
	third, err := service.SyncProgress(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if !third[0].LastProgressAt.Equal(clock) {
		t.Fatal("new downloader progress was not recorded")
	}
}

func TestIngestPollingOnlyAdvancesProgressOnPhaseChanges(t *testing.T) {
	ctx := context.Background()
	clock := time.Date(2026, 10, 19, 3, 0, 0, 0, time.UTC)
	store := NewMemoryTaskStore()
	task := &Task{ID: "ingest-progress", Code: "ABCD-123", Stage: TaskStageScanning, StageStatus: TaskStageStatusRunning, StashIngestPhase: StashIngestScan, StashScanJobID: "scan-1", StashScanPath: "/library/ABCD-123.mp4", CreatedAt: clock, UpdatedAt: clock}
	if err := store.Create(ctx, task); err != nil {
		t.Fatal(err)
	}
	initial := clock
	scanner := readyIngestScanner()
	scanner.jobs["scan-1"].Status = "RUNNING"
	service, err := NewService(fakeTracker{}, &fakeTorrentAdder{}, store, WithClock(func() time.Time { return clock }))
	if err != nil {
		t.Fatal(err)
	}
	clock = clock.Add(time.Minute)
	first := advanceIngest(t, service, scanner)
	if !first.UpdatedAt.Equal(clock) || !first.LastProgressAt.Equal(initial) {
		t.Fatal("unchanged Stash polling refreshed progress time")
	}
	clock = clock.Add(time.Minute)
	scanner.jobs["scan-1"].Status = "FINISHED"
	second := advanceIngest(t, service, scanner)
	if second.StashIngestPhase != StashIngestGenerate || !second.LastProgressAt.Equal(clock) {
		t.Fatal("phase transition did not refresh progress time")
	}
}
