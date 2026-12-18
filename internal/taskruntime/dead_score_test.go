package taskruntime

import (
	"context"
	"slices"
	"testing"
	"time"

	"github.com/leothevan2444/moji/internal/storage"
	"github.com/leothevan2444/moji/pkg/qbittorrent"
)

func TestComputeDeadScoreScenariosAndGating(t *testing.T) {
	now := time.Date(2026, 12, 18, 12, 0, 0, 0, time.UTC)

	// 1. Sub-minute stall -> 0.
	if score, reasons := computeDeadScore(59, deadEnvSnapshot{envScore: 55, hasEnv: true}); score != 0 || len(reasons) != 0 {
		t.Fatalf("expected 0 for <60s stall, got score=%d reasons=%v", score, reasons)
	}

	// 2. Cold-start 10m download with 0 seeds & 0 availability -> gated low (< 10).
	coldEnv := evaluateDeadEnv(qbittorrent.Torrent{
		State:        qbittorrent.TorrentStateStalledDL,
		NumSeeds:     0,
		NumComplete:  0,
		Availability: 0,
		Progress:     0,
		SeenComplete: 0,
	}, now)
	coldScore, _ := computeDeadScore(10*60, coldEnv)
	if coldScore <= 0 || coldScore >= 10 {
		t.Fatalf("expected gated low cold-start score in (0,10), got %d", coldScore)
	}

	// 3. 4h stalled metadata (metaDL, 0 seeds, never seen complete) -> high score (>= 65).
	metaEnv := evaluateDeadEnv(qbittorrent.Torrent{
		State:        qbittorrent.TorrentStateMetaDL,
		NumSeeds:     0,
		NumComplete:  0,
		Availability: -1,
		SeenComplete: 0,
	}, now)
	metaScore, metaReasons := computeDeadScore(4*3600, metaEnv)
	if metaScore < 65 {
		t.Fatalf("expected high metaDL score >= 65, got %d", metaScore)
	}
	if !slices.Contains(metaReasons, DeadReasonMetaStalled) || !slices.Contains(metaReasons, DeadReasonNoSeeds) {
		t.Fatalf("unexpected metaDL reasons: %v", metaReasons)
	}

	// 4. 36h stalled partial torrent (98% done, availability=0.98, 0 seeds, never seen complete) -> >= 85.
	partialEnv := evaluateDeadEnv(qbittorrent.Torrent{
		State:        qbittorrent.TorrentStateStalledDL,
		NumSeeds:     0,
		NumComplete:  0,
		Availability: 0.98,
		Progress:     0.98,
		SeenComplete: 0,
	}, now)
	partialScore, partialReasons := computeDeadScore(36*3600, partialEnv)
	if partialScore < 85 {
		t.Fatalf("expected severe dead partial score >= 85, got %d", partialScore)
	}
	for _, want := range []string{DeadReasonStalled, DeadReasonNoSeeds, DeadReasonNoCompleteCopy, DeadReasonNeverSeenComplete} {
		if !slices.Contains(partialReasons, want) {
			t.Fatalf("missing reason %s in %v", want, partialReasons)
		}
	}

	// 5. Healthy tracker seeds (NumComplete=5, Availability=1.5, recently seen) stalled 4h -> moderate/low (< 25).
	healthyEnv := evaluateDeadEnv(qbittorrent.Torrent{
		State:        qbittorrent.TorrentStateStalledDL,
		NumSeeds:     0,
		NumComplete:  5,
		Availability: 1.5,
		Progress:     0.2,
		SeenComplete: now.Add(-2 * time.Hour).Unix(),
	}, now)
	healthyScore, _ := computeDeadScore(4*3600, healthyEnv)
	if healthyScore >= 25 {
		t.Fatalf("expected modest score < 25 when tracker has reachable full copy, got %d", healthyScore)
	}
}

func TestDeadScorePauseFreezeProgressResetAndRestart(t *testing.T) {
	ctx := context.Background()
	dir := t.TempDir()
	manager, err := storage.OpenManager(ctx, storage.DefaultManagerOptions(dir))
	if err != nil {
		t.Fatal(err)
	}

	now := time.Date(2026, 12, 18, 10, 0, 0, 0, time.UTC)
	clock := func() time.Time { return now }
	rawStore := NewRelationalTaskStore(manager.Core, manager.Runtime, manager.Observations)
	svc, err := NewService(fakeTracker{}, &fakeTorrentAdder{}, rawStore, WithClock(clock))
	if err != nil {
		t.Fatal(err)
	}

	task := &Task{
		ID:          "dead-1",
		Source:      TaskSourceManual,
		Code:        "DEAD-001",
		Stage:       TaskStageDownloading,
		StageStatus: TaskStageStatusRunning,
		TorrentHash: "hash-dead",
		Progress:    0.5,
		CreatedAt:   now,
		UpdatedAt:   now,
	}
	if err := rawStore.Create(ctx, task); err != nil {
		t.Fatal(err)
	}

	// Accumulate 4h of stalledDL with reachable seeds (NumComplete=4, Availability=1.2, SeenComplete recent).
	poll := func(state qbittorrent.TorrentState, seeds, complete int64, avail float64, seenComplete int64, completedBytes int64) {
		t.Helper()
		if err := svc.ObserveTorrentStates(ctx, []qbittorrent.Torrent{{
			Hash:         "hash-dead",
			Tags:         "moji",
			State:        state,
			Progress:     0.5,
			Completed:    completedBytes,
			NumSeeds:     seeds,
			NumComplete:  complete,
			Availability: avail,
			SeenComplete: seenComplete,
		}}); err != nil {
			t.Fatal(err)
		}
	}

	recentSeen := now.Add(-1 * time.Hour).Unix()
	poll(qbittorrent.TorrentStateStalledDL, 1, 4, 1.2, recentSeen, 1<<20)
	for i := 0; i < 4*60*2; i++ { // 4h in 30s steps
		now = now.Add(30 * time.Second)
		poll(qbittorrent.TorrentStateStalledDL, 1, 4, 1.2, recentSeen, 1<<20)
	}
	activeTask, err := svc.FindTask(ctx, task.ID)
	if err != nil {
		t.Fatal(err)
	}
	activeScore := activeTask.DeadScore
	if activeScore <= 0 || activeScore >= 30 {
		t.Fatalf("expected modest score before pause, got %d (%v)", activeScore, activeTask.DeadReasons)
	}

	// Pause torrent: qB reports NumSeeds=0, NumComplete=0, Availability=0, SeenComplete=0.
	// Dead score MUST freeze at activeScore instead of inflating!
	now = now.Add(30 * time.Second)
	poll(qbittorrent.TorrentStatePausedDL, 0, 0, 0, 0, 1<<20)
	pausedTask, _ := svc.FindTask(ctx, task.ID)
	if pausedTask.DeadScore != activeScore || pausedTask.StallCounting {
		t.Fatalf("expected frozen score %d while paused, got %d (counting=%v)", activeScore, pausedTask.DeadScore, pausedTask.StallCounting)
	}

	// Flush and reopen across restart: frozen score and reasons must survive.
	svc.FlushStallTracking(ctx)
	if err := manager.Close(); err != nil {
		t.Fatal(err)
	}
	now = now.Add(time.Hour)
	manager2, err := storage.OpenManager(ctx, storage.DefaultManagerOptions(dir))
	if err != nil {
		t.Fatal(err)
	}
	defer manager2.Close()

	rawStore2 := NewRelationalTaskStore(manager2.Core, manager2.Runtime, manager2.Observations)
	svc2, err := NewService(fakeTracker{}, &fakeTorrentAdder{}, rawStore2, WithClock(clock))
	if err != nil {
		t.Fatal(err)
	}
	afterRestart, _ := svc2.FindTask(ctx, task.ID)
	if afterRestart.DeadScore != activeScore || !slices.Equal(afterRestart.DeadReasons, pausedTask.DeadReasons) {
		t.Fatalf("expected score %d after restart, got %d (%v)", activeScore, afterRestart.DeadScore, afterRestart.DeadReasons)
	}

	// Effective download progress (>= 256 KiB) clears dead score & reasons.
	if err := svc2.ObserveTorrentStates(ctx, []qbittorrent.Torrent{{
		Hash:         "hash-dead",
		Tags:         "moji",
		State:        qbittorrent.TorrentStateDownloading,
		Progress:     0.6,
		Completed:    (1 << 20) + (512 << 10),
		NumSeeds:     2,
		NumComplete:  4,
		Availability: 1.5,
		SeenComplete: now.Unix(),
	}}); err != nil {
		t.Fatal(err)
	}
	progressed, _ := svc2.FindTask(ctx, task.ID)
	if progressed.DeadScore != 0 || len(progressed.DeadReasons) != 0 {
		t.Fatalf("expected dead score cleared after progress, got %d (%v)", progressed.DeadScore, progressed.DeadReasons)
	}
}

func TestWorkspaceDeadScoreSortAndZeroExclusion(t *testing.T) {
	ctx := context.Background()
	now := time.Date(2026, 12, 18, 15, 0, 0, 0, time.UTC)
	clock := func() time.Time { return now }

	for _, kind := range []string{"relational", "memory"} {
		t.Run(kind, func(t *testing.T) {
			var store TaskStore
			if kind == "relational" {
				s, _ := relationalStore(t)
				store = s
			} else {
				store = NewMemoryTaskStore()
			}
			svc, err := NewService(fakeTracker{}, &fakeTorrentAdder{}, store, WithClock(clock))
			if err != nil {
				t.Fatal(err)
			}

			items := []struct {
				id, hash string
				stage    TaskStage
				status   TaskStageStatus
			}{
				{"a", "ha", TaskStageDownloading, TaskStageStatusRunning},
				{"b", "hb", TaskStageDownloading, TaskStageStatusRunning},
				{"c", "hc", TaskStageDownloading, TaskStageStatusBlocked},
				{"d", "hd", TaskStageDownloading, TaskStageStatusRunning},
			}
			for i, item := range items {
				task := &Task{
					ID:          item.id,
					Source:      TaskSourceManual,
					Code:        "DEAD-" + item.id,
					Stage:       item.stage,
					StageStatus: item.status,
					TorrentHash: item.hash,
					Progress:    0.2,
					CreatedAt:   now.Add(time.Duration(i) * time.Minute),
					UpdatedAt:   now.Add(time.Duration(i) * time.Minute),
				}
				if item.status == TaskStageStatusBlocked {
					task.StageErrorCode = TaskStageErrorFileReview
					task.StageErrorMessage = "blocked"
				}
				if err := store.Create(ctx, task); err != nil {
					t.Fatal(err)
				}
			}

			// Poll b (metaDL, dead) and a (stalledDL with full copy) for 3h; c is BLOCKED -> score 0; d is paused -> score 0.
			// Zero-score tasks d and c break ties by CreatedAt DESC (d before c).
			runPoll := func() {
				if err := svc.ObserveTorrentStates(ctx, []qbittorrent.Torrent{
					{Hash: "ha", Tags: "moji", State: qbittorrent.TorrentStateStalledDL, Progress: 0.2, Completed: 1 << 20, NumSeeds: 1, NumComplete: 3, Availability: 1.5, SeenComplete: now.Unix()},
					{Hash: "hb", Tags: "moji", State: qbittorrent.TorrentStateMetaDL, Progress: 0.0, Completed: 0, NumSeeds: 0, NumComplete: 0, Availability: -1, SeenComplete: 0},
					{Hash: "hc", Tags: "moji", State: qbittorrent.TorrentStateStalledDL, Progress: 0.2, Completed: 1 << 20},
					{Hash: "hd", Tags: "moji", State: qbittorrent.TorrentStatePausedDL, Progress: 0.2, Completed: 1 << 20},
				}); err != nil {
					t.Fatal(err)
				}
			}
			runPoll()
			for i := 0; i < 3*60*2; i++ {
				now = now.Add(30 * time.Second)
				runPoll()
			}

			descPage, err := svc.TaskPage(ctx, TaskPageInput{Sort: "DEAD_SCORE", Direction: "DESC", PageSize: 10})
			if err != nil {
				t.Fatal(err)
			}
			gotDesc := ""
			for _, task := range descPage.Items {
				gotDesc += task.ID
			}
			if gotDesc != "badc" {
				t.Fatalf("DEAD_SCORE/DESC got %s want badc", gotDesc)
			}

			ascPage, err := svc.TaskPage(ctx, TaskPageInput{Sort: "DEAD_SCORE", Direction: "ASC", PageSize: 10})
			if err != nil {
				t.Fatal(err)
			}
			gotAsc := ""
			for _, task := range ascPage.Items {
				gotAsc += task.ID
			}
			if gotAsc != "abdc" {
				t.Fatalf("DEAD_SCORE/ASC got %s want abdc", gotAsc)
			}
		})
	}
}
