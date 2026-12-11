package batch

import (
	"context"
	"errors"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func TestNormalizeIDs(t *testing.T) {
	errEmpty := errors.New("empty")
	errTooLarge := errors.New("too large")

	got, err := NormalizeIDs([]string{" a ", "", "b", "a", " c "}, 5, errEmpty, errTooLarge)
	if err != nil {
		t.Fatalf("NormalizeIDs: %v", err)
	}
	if len(got) != 3 || got[0] != "a" || got[1] != "b" || got[2] != "c" {
		t.Fatalf("unexpected normalized slice: %#v", got)
	}

	if _, err := NormalizeIDs([]string{" ", ""}, 5, errEmpty, errTooLarge); !errors.Is(err, errEmpty) {
		t.Fatalf("expected errEmpty, got %v", err)
	}
	if _, err := NormalizeIDs([]string{"1", "2", "3"}, 2, errEmpty, errTooLarge); !errors.Is(err, errTooLarge) {
		t.Fatalf("expected errTooLarge, got %v", err)
	}
}

func TestRunPreservesOrderBoundsWorkersAndHandlesCancellation(t *testing.T) {
	var inFlight, maxObserved atomic.Int32
	items := []string{"a", "b", "c", "d", "e"}
	results := Run(context.Background(), items, 2, func(_ context.Context, item string) string {
		cur := inFlight.Add(1)
		for {
			prev := maxObserved.Load()
			if cur <= prev || maxObserved.CompareAndSwap(prev, cur) {
				break
			}
		}
		time.Sleep(10 * time.Millisecond)
		inFlight.Add(-1)
		return "ok:" + item
	}, nil)

	if maxObserved.Load() > 2 {
		t.Fatalf("worker bound exceeded: maxObserved=%d", maxObserved.Load())
	}
	for index, item := range items {
		if results[index] != "ok:"+item {
			t.Fatalf("unexpected result at %d: %q", index, results[index])
		}
	}

	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	cancelled := Run(ctx, []string{"x", "y"}, 2, func(context.Context, string) string {
		t.Fatal("work should not execute when context is already cancelled")
		return ""
	}, func(item string) string {
		return "cancelled:" + item
	})
	if len(cancelled) != 2 || cancelled[0] != "cancelled:x" || cancelled[1] != "cancelled:y" {
		t.Fatalf("unexpected cancelled results: %#v", cancelled)
	}
}

func TestKeyedLockerSerializesSameKeyAndReclaimsEntries(t *testing.T) {
	var locker KeyedLocker
	var activeSameKey atomic.Int32
	var parallelOtherKey atomic.Int32
	var wg sync.WaitGroup

	for range 4 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			unlock := locker.Lock(" same ")
			defer unlock()
			if activeSameKey.Add(1) != 1 {
				t.Errorf("concurrent access for same trimmed key")
			}
			time.Sleep(5 * time.Millisecond)
			activeSameKey.Add(-1)
		}()
	}

	otherEntered := make(chan struct{})
	unlockOther := locker.Lock("other")
	go func() {
		unlockSame := locker.Lock("same")
		parallelOtherKey.Store(1)
		close(otherEntered)
		unlockSame()
	}()
	select {
	case <-otherEntered:
	case <-time.After(time.Second):
		t.Fatal("different key blocked on 'other'")
	}
	unlockOther()
	wg.Wait()

	if parallelOtherKey.Load() != 1 {
		t.Fatal("expected different keys to execute concurrently")
	}
	locker.mu.Lock()
	remaining := len(locker.locks)
	locker.mu.Unlock()
	if remaining != 0 {
		t.Fatalf("expected all lock entries to be reclaimed, got %d", remaining)
	}
}
