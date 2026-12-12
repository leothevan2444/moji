package taskruntime

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/leothevan2444/moji/internal/indexer"
)

func TestSourcingCompletionRequiresSuccessfulTorrentSubmission(t *testing.T) {
	for _, mode := range []string{"search"} {
		t.Run(mode, func(t *testing.T) {
			ctx := context.Background()
			clock := time.Date(2026, 10, 18, 3, 0, 0, 0, time.UTC)
			qbt := &fakeTorrentAdder{err: errors.New("downloader unavailable")}
			store := NewMemoryTaskStore()
			url := "magnet:?xt=urn:btih:6367C48DD193D56EA7B0BAAD25B19455E529F5EE&dn=ABCD-123"
			service, err := NewService(fakeTracker{results: []indexer.SelectionCandidate{{Title: "ABCD-123", MagnetURI: url, Seeders: 10}}}, qbt, store, WithClock(func() time.Time { return clock }), WithIDGenerator(func() string { return "sourcing" }))
			if err != nil {
				t.Fatal(err)
			}
			var task *Task
			switch mode {
			case "search":
				task, err = service.runSourcingFixture(ctx, DownloadRequest{Film: testFilm("ABCD-123"), Code: "ABCD-123"})
			case "manual":
				task, err = service.AddTorrentContext(ctx, AddTorrentRequest{URL: url})
			case "resolve":
				if err := store.Create(ctx, &Task{ID: "sourcing", Code: "ABCD-123", Stage: TaskStageSourcing, StageStatus: TaskStageStatusBlocked, CreatedAt: clock, UpdatedAt: clock}); err != nil {
					t.Fatal(err)
				}
				task, err = service.ResolveBlockedSourcingTask(ctx, "sourcing", ResolveBlockedSourcingRequest{URL: url})
			}
			if err == nil || task == nil || task.SourcingCompletedAt != nil {
				t.Fatalf("failed submission recorded a completion: %+v %v", task, err)
			}
			stored, err := store.Find(ctx, task.ID)
			if err != nil || stored.SourcingCompletedAt != nil {
				t.Fatalf("failed completion persisted: %+v %v", stored, err)
			}
			clock = clock.Add(time.Minute)
			qbt.err = nil
			task, err = service.RetryTask(ctx, task.ID, nil)
			if err != nil || task.SourcingCompletedAt == nil || !task.SourcingCompletedAt.Equal(clock) {
				t.Fatalf("successful retry missing completion: %+v %v", task, err)
			}
			completedAt := clock
			stored, _ = store.Find(ctx, task.ID)
			if stored.SourcingCompletedAt == nil || !stored.SourcingCompletedAt.Equal(completedAt) {
				t.Fatal("completion was not persisted")
			}
			copy := cloneTask(stored)
			*copy.SourcingCompletedAt = clock.Add(time.Hour)
			if !stored.SourcingCompletedAt.Equal(completedAt) {
				t.Fatal("completion pointer shared across clones")
			}
			// Resubmitting a previously accepted download must retain its original sourcing time.
			clock = clock.Add(time.Hour)
			blockTask(task, TaskStageErrorTorrentSubmit, "retry download", clock)
			if err := store.Update(ctx, task); err != nil {
				t.Fatal(err)
			}
			task, err = service.RetryTask(ctx, task.ID, nil)
			if err != nil || !task.SourcingCompletedAt.Equal(completedAt) {
				t.Fatalf("retry changed sourcing time: %+v %v", task, err)
			}
			setTaskStage(task, TaskStageSourcing, TaskStageStatusRunning)
			if task.SourcingCompletedAt != nil {
				t.Fatal("restarting sourcing retained an obsolete time")
			}
		})
	}
}
