package main

import (
	"context"
	"testing"
	"time"

	"github.com/leothevan2444/moji/internal/taskruntime"
)

type independentPhaseService struct {
	fakeProgressSyncService
	slowDownload bool
	slowStarted  chan context.Context
	fastCalls    chan context.Context
	slowStopped  chan struct{}
}

func (s *independentPhaseService) run(ctx context.Context, download bool) ([]*taskruntime.Task, error) {
	if download == s.slowDownload {
		s.slowStarted <- ctx
		<-ctx.Done()
		close(s.slowStopped)
		return nil, ctx.Err()
	}
	select {
	case s.fastCalls <- ctx:
	case <-ctx.Done():
	}
	return nil, nil
}
func (s *independentPhaseService) SyncProgress(ctx context.Context) ([]*taskruntime.Task, error) {
	return s.run(ctx, true)
}
func (s *independentPhaseService) TriggerStashScans(ctx context.Context, _ taskruntime.StashScanner) ([]*taskruntime.Task, error) {
	return s.run(ctx, false)
}

func TestTaskSyncPhasesScheduleIndependently(t *testing.T) {
	for _, slowDownload := range []bool{true, false} {
		name := "slow-ingest"
		if slowDownload {
			name = "slow-download"
		}
		t.Run(name, func(t *testing.T) {
			ctx, cancel := context.WithCancel(context.Background())
			defer cancel()
			s := &independentPhaseService{slowDownload: slowDownload, slowStarted: make(chan context.Context, 1), fastCalls: make(chan context.Context, 4), slowStopped: make(chan struct{})}
			done := startTaskSyncWorker(ctx, s, &fakeConfiguredStashService{}, func() time.Duration { return 5 * time.Millisecond })
			var slowCtx context.Context
			select {
			case slowCtx = <-s.slowStarted:
			case <-time.After(time.Second):
				t.Fatal("slow phase did not start")
			}
			// The other phase must run repeatedly while the first call remains blocked.
			for i := 0; i < 2; i++ {
				select {
				case fastCtx := <-s.fastCalls:
					if fastCtx == slowCtx {
						t.Fatal("phases share a timeout context")
					}
					deadline, ok := fastCtx.Deadline()
					if !ok || time.Until(deadline) < 28*time.Second {
						t.Fatal("phase did not receive its own 30 second budget")
					}
				case <-time.After(time.Second):
					t.Fatal("slow phase blocked the other phase's schedule")
				}
			}
			cancel()
			select {
			case <-done:
			case <-time.After(time.Second):
				t.Fatal("workers did not stop with application")
			}
			select {
			case <-s.slowStopped:
			default:
				t.Fatal("worker completion did not wait for slow phase")
			}
		})
	}
}
