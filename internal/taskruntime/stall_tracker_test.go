package taskruntime

import (
	"context"
	"testing"
	"time"

	"github.com/leothevan2444/moji/internal/storage"
	"github.com/leothevan2444/moji/pkg/qbittorrent"
)

func TestStallTrackerCountingExemptProgressGapAndRestart(t *testing.T) {
	ctx := context.Background()
	dir := t.TempDir()
	manager, err := storage.OpenManager(ctx, storage.DefaultManagerOptions(dir))
	if err != nil {
		t.Fatal(err)
	}

	now := time.Date(2026, 12, 17, 10, 0, 0, 0, time.UTC)
	clock := func() time.Time { return now }

	bus := NewTaskEventBus(16)
	defer bus.Close()
	rawStore := NewRelationalTaskStore(manager.Core, manager.Runtime, manager.Observations)
	store, err := NewEventingTaskStore(rawStore, bus, WithTaskEventClock(clock))
	if err != nil {
		t.Fatal(err)
	}
	svc, err := NewService(fakeTracker{}, &fakeTorrentAdder{}, store, WithClock(clock))
	if err != nil {
		t.Fatal(err)
	}

	events := bus.Subscribe(ctx)

	task := &Task{
		ID:          "stall-1",
		Source:      TaskSourceManual,
		Code:        "STALL-001",
		Stage:       TaskStageDownloading,
		StageStatus: TaskStageStatusRunning,
		TorrentHash: "hash-a",
		Progress:    0.1,
		CreatedAt:   now,
		UpdatedAt:   now,
	}
	if err := store.Create(ctx, task); err != nil {
		t.Fatal(err)
	}
	<-events // CREATED

	obs := func(state qbittorrent.TorrentState, completed int64, progress float64) {
		t.Helper()
		if err := svc.ObserveTorrentStates(ctx, []qbittorrent.Torrent{{
			Hash:      "hash-a",
			Tags:      "moji",
			State:     state,
			Progress:  progress,
			Completed: completed,
		}}); err != nil {
			t.Fatal(err)
		}
	}

	// 1. Start stalledDL at T=0 with 1 MiB completed.
	obs(qbittorrent.TorrentStateStalledDL, 1<<20, 0.1)
	<-events // UPDATED (qB state "" -> stalledDL)
	got, err := svc.FindTask(ctx, task.ID)
	if err != nil {
		t.Fatal(err)
	}
	if got.StallSeconds != 0 || !got.StallCounting {
		t.Fatalf("expected active counting from 0s, got %+v", got)
	}

	// 2. Advance 10s (within 60s gap) -> 10s, still counting, no task event published for steady stall.
	now = now.Add(10 * time.Second)
	obs(qbittorrent.TorrentStateStalledDL, 1<<20, 0.1)
	got, _ = svc.FindTask(ctx, task.ID)
	if got.StallSeconds != 10 || !got.StallCounting {
		t.Fatalf("expected 10s counting, got %+v", got)
	}
	select {
	case ev := <-events:
		t.Fatalf("unexpected task event during steady stall: %+v", ev)
	default:
	}

	// 3. Real-time query adds elapsed time since last observation without polling.
	now = now.Add(25 * time.Second)
	got, _ = svc.FindTask(ctx, task.ID)
	if got.StallSeconds != 35 || !got.StallCounting {
		t.Fatalf("expected live overlay 35s, got %+v", got)
	}

	// 4. Observation gap > 60s (e.g. 90s since lastObservedAt=T+10s -> T+100s) settles at lastObservedAt (10s) and starts new segment at T+100s.
	now = now.Add(65 * time.Second) // T+100s (90s after T+10s)
	obs(qbittorrent.TorrentStateStalledDL, 1<<20, 0.1)
	got, _ = svc.FindTask(ctx, task.ID)
	if got.StallSeconds != 10 || !got.StallCounting {
		t.Fatalf("expected gap excluded (10s), got %+v", got)
	}

	// 5. Advance 50s in new segment -> 60s total. Then qB5 stoppedDL exempts and settles 60s.
	now = now.Add(50 * time.Second) // T+150s
	obs(qbittorrent.TorrentStateStalledDL, 1<<20, 0.1)
	now = now.Add(5 * time.Second) // T+155s (paused/stopped)
	obs(qbittorrent.TorrentState("stoppedDL"), 1<<20, 0.1)
	got, _ = svc.FindTask(ctx, task.ID)
	if got.StallSeconds != 60 || got.StallCounting {
		t.Fatalf("expected settled 60s paused, got %+v", got)
	}

	// 6. While paused for 1 hour, stallSeconds stays frozen at 60s.
	now = now.Add(time.Hour)
	obs(qbittorrent.TorrentStatePausedDL, 1<<20, 0.1)
	got, _ = svc.FindTask(ctx, task.ID)
	if got.StallSeconds != 60 || got.StallCounting {
		t.Fatalf("expected frozen 60s while paused, got %+v", got)
	}

	// 7. Resume metaDL and advance 16 minutes (triggers 15m checkpoint).
	obs(qbittorrent.TorrentStateMetaDL, 1<<20, 0.1)
	for i := 0; i < 32; i++ {
		now = now.Add(30 * time.Second)
		obs(qbittorrent.TorrentStateMetaDL, 1<<20, 0.1)
	}
	got, _ = svc.FindTask(ctx, task.ID)
	if got.StallSeconds != 60+16*60 || !got.StallCounting {
		t.Fatalf("expected 1020s after 16m metaDL, got %+v", got)
	}

	// 8. Graceful shutdown flushes active segment and reopen recovers without counting downtime.
	svc.FlushStallTracking(ctx)
	if err := manager.Close(); err != nil {
		t.Fatal(err)
	}

	now = now.Add(2 * time.Hour) // 2h downtime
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

	// Even before first qB observation after restart, persisted 1020s is visible and not counting.
	beforePoll, _ := svc2.FindTask(ctx, task.ID)
	if beforePoll.StallSeconds != 1020 || beforePoll.StallCounting {
		t.Fatalf("expected persisted 1020s before first poll, got %+v", beforePoll)
	}

	// First observation after restart resumes counting from 1020s (downtime excluded).
	if err := svc2.ObserveTorrentStates(ctx, []qbittorrent.Torrent{{
		Hash:      "hash-a",
		Tags:      "moji",
		State:     qbittorrent.TorrentStateStalledDL,
		Progress:  0.1,
		Completed: 1 << 20,
	}}); err != nil {
		t.Fatal(err)
	}
	now = now.Add(40 * time.Second)
	afterRestart, _ := svc2.FindTask(ctx, task.ID)
	if afterRestart.StallSeconds != 1060 || !afterRestart.StallCounting {
		t.Fatalf("expected 1060s after restart resume, got %+v", afterRestart)
	}

	// 9. Small progress (< 256 KiB) does NOT reset stall; >= 256 KiB DOES reset.
	if err := svc2.ObserveTorrentStates(ctx, []qbittorrent.Torrent{{
		Hash:      "hash-a",
		Tags:      "moji",
		State:     qbittorrent.TorrentStateDownloading,
		Progress:  0.1,
		Completed: (1 << 20) + (128 << 10),
	}}); err != nil {
		t.Fatal(err)
	}
	stillStalled, _ := svc2.FindTask(ctx, task.ID)
	if stillStalled.StallSeconds != 1060 || !stillStalled.StallCounting {
		t.Fatalf("expected <256KiB progress to keep stall, got %+v", stillStalled)
	}

	if err := svc2.ObserveTorrentStates(ctx, []qbittorrent.Torrent{{
		Hash:      "hash-a",
		Tags:      "moji",
		State:     qbittorrent.TorrentStateDownloading,
		Progress:  0.15,
		Completed: (1 << 20) + (300 << 10),
	}}); err != nil {
		t.Fatal(err)
	}
	reset, _ := svc2.FindTask(ctx, task.ID)
	if reset.StallSeconds != 0 || reset.StallCounting {
		t.Fatalf("expected >=256KiB progress to reset stall, got %+v", reset)
	}
}

func TestStallTrackerCrashRecoveryAndCompletionReset(t *testing.T) {
	ctx := context.Background()
	dir := t.TempDir()
	manager, err := storage.OpenManager(ctx, storage.DefaultManagerOptions(dir))
	if err != nil {
		t.Fatal(err)
	}

	now := time.Date(2026, 12, 17, 12, 0, 0, 0, time.UTC)
	clock := func() time.Time { return now }
	rawStore := NewRelationalTaskStore(manager.Core, manager.Runtime, manager.Observations)
	if _, err := NewService(fakeTracker{}, &fakeTorrentAdder{}, rawStore, WithClock(clock)); err != nil {
		t.Fatal(err)
	}

	task := &Task{
		ID:          "crash-1",
		Source:      TaskSourceManual,
		Code:        "CRASH-001",
		Stage:       TaskStageDownloading,
		StageStatus: TaskStageStatusRunning,
		TorrentHash: "hash-c",
		Progress:    0.2,
		CreatedAt:   now,
		UpdatedAt:   now,
	}
	if err := rawStore.Create(ctx, task); err != nil {
		t.Fatal(err)
	}

	// Simulate an active segment persisted at checkpoint without FlushStallTracking (unclean crash).
	started := formatDurableTime(now.Add(-20 * time.Minute))
	last := formatDurableTime(now.Add(-5 * time.Minute))
	manager.Observations.UpdateStall(task.ID, 512<<10, 100, &started, &last, formatDurableTime(now))
	if err := manager.Observations.FlushAll(ctx); err != nil {
		t.Fatal(err)
	}
	if err := manager.Close(); err != nil {
		t.Fatal(err)
	}

	// Reopen 30 minutes later: should recover 100 + 15*60 = 1000s, excluding crash downtime.
	now = now.Add(30 * time.Minute)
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
	recovered, _ := svc2.FindTask(ctx, task.ID)
	if recovered.StallSeconds != 1000 || recovered.StallCounting {
		t.Fatalf("expected crash recovery 1000s, got %+v", recovered)
	}

	// Observing uploading/completed progress=1 clears stall.
	if err := svc2.ObserveTorrentStates(ctx, []qbittorrent.Torrent{{
		Hash:      "hash-c",
		Tags:      "moji",
		State:     qbittorrent.TorrentStateUploading,
		Progress:  1,
		Completed: 2 << 20,
	}}); err != nil {
		t.Fatal(err)
	}
	done, _ := svc2.FindTask(ctx, task.ID)
	if done.StallSeconds != 0 || done.StallCounting {
		t.Fatalf("expected completed torrent to clear stall, got %+v", done)
	}
}

func TestWorkspaceStalledDurationSortKeepsZeroLast(t *testing.T) {
	ctx := context.Background()
	now := time.Date(2026, 12, 17, 14, 0, 0, 0, time.UTC)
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

			for i, item := range []struct {
				id   string
				hash string
			}{{"a", "ha"}, {"b", "hb"}, {"c", "hc"}, {"d", "hd"}} {
				task := &Task{
					ID:          item.id,
					Source:      TaskSourceManual,
					Code:        "CODE-" + item.id,
					Stage:       TaskStageDownloading,
					StageStatus: TaskStageStatusRunning,
					TorrentHash: item.hash,
					Progress:    0.3,
					CreatedAt:   now.Add(time.Duration(i) * time.Minute),
					UpdatedAt:   now.Add(time.Duration(i) * time.Minute),
				}
				if err := store.Create(ctx, task); err != nil {
					t.Fatal(err)
				}
			}

			// Poll at <= 60s intervals so continuous segments accumulate: b=300s, a=120s, c=0s, d=0s.
			runPoll := func(stateA, stateB qbittorrent.TorrentState) {
				if err := svc.ObserveTorrentStates(ctx, []qbittorrent.Torrent{
					{Hash: "ha", Tags: "moji", State: stateA, Progress: 0.3, Completed: 1 << 20},
					{Hash: "hb", Tags: "moji", State: stateB, Progress: 0.3, Completed: 1 << 20},
					{Hash: "hc", Tags: "moji", State: qbittorrent.TorrentStatePausedDL, Progress: 0.3, Completed: 1 << 20},
					{Hash: "hd", Tags: "moji", State: qbittorrent.TorrentStatePausedDL, Progress: 0.3, Completed: 1 << 20},
				}); err != nil {
					t.Fatal(err)
				}
			}
			runPoll(qbittorrent.TorrentStatePausedDL, qbittorrent.TorrentStateStalledDL)
			for i := 0; i < 6; i++ {
				now = now.Add(30 * time.Second)
				runPoll(qbittorrent.TorrentStatePausedDL, qbittorrent.TorrentStateStalledDL)
			}
			for i := 0; i < 4; i++ {
				now = now.Add(30 * time.Second)
				runPoll(qbittorrent.TorrentStateStalledDL, qbittorrent.TorrentStateStalledDL)
			}

			descPage, err := svc.TaskPage(ctx, TaskPageInput{Sort: "STALLED_DURATION", Direction: "DESC", PageSize: 10})
			if err != nil {
				t.Fatal(err)
			}
			gotDesc := ""
			for _, item := range descPage.Items {
				gotDesc += item.ID
			}
			if gotDesc != "badc" {
				t.Fatalf("STALLED_DURATION/DESC got %s want badc", gotDesc)
			}

			ascPage, err := svc.TaskPage(ctx, TaskPageInput{Sort: "STALLED_DURATION", Direction: "ASC", PageSize: 10})
			if err != nil {
				t.Fatal(err)
			}
			gotAsc := ""
			for _, item := range ascPage.Items {
				gotAsc += item.ID
			}
			if gotAsc != "abdc" {
				t.Fatalf("STALLED_DURATION/ASC got %s want abdc", gotAsc)
			}
		})
	}
}
