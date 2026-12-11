package eventbus

import (
	"context"
	"sync"
	"testing"
	"time"
)

type testItem struct {
	Sequence uint64
	Payload  string
	Tags     []string
}

func cloneTestItem(item *testItem) *testItem {
	if item == nil {
		return nil
	}
	next := *item
	next.Tags = append([]string(nil), item.Tags...)
	return &next
}

func TestBusBroadcastsClonedEventsAndTracksStats(t *testing.T) {
	var subscribed, unsubscribed, published []uint64
	var mu sync.Mutex

	bus := New(Config[*testItem]{
		BufferSize: 2,
		Clone:      cloneTestItem,
		Hooks: Hooks[*testItem]{
			OnSubscribe:   func(id uint64) { mu.Lock(); subscribed = append(subscribed, id); mu.Unlock() },
			OnUnsubscribe: func(id uint64) { mu.Lock(); unsubscribed = append(unsubscribed, id); mu.Unlock() },
			OnPublish:     func(item *testItem) { mu.Lock(); published = append(published, item.Sequence); mu.Unlock() },
		},
	})
	defer bus.Close()

	first := bus.Subscribe(context.Background())
	second := bus.Subscribe(context.Background())

	source := &testItem{Payload: "hello", Tags: []string{"a"}}
	bus.PublishWith(func(seq uint64) *testItem {
		next := cloneTestItem(source)
		next.Sequence = seq
		return next
	})

	evt1 := <-first
	evt2 := <-second
	evt1.Tags[0] = "mutated"
	if evt2.Tags[0] != "a" || evt1.Sequence != 1 || evt2.Sequence != 1 {
		t.Fatalf("unexpected cloned events: first=%+v second=%+v", evt1, evt2)
	}
	stats := bus.Stats()
	if stats.Subscribers != 2 || stats.Published != 1 || stats.Dropped != 0 || stats.Sequence != 1 {
		t.Fatalf("unexpected stats: %+v", stats)
	}
	mu.Lock()
	if len(subscribed) != 2 || len(published) != 1 || len(unsubscribed) != 0 {
		t.Fatalf("unexpected hooks: sub=%v pub=%v unsub=%v", subscribed, published, unsubscribed)
	}
	mu.Unlock()
}

func TestBusCancellationClosesChannelAndRemovesSubscriber(t *testing.T) {
	var unsubscribed []uint64
	var mu sync.Mutex

	bus := New(Config[*testItem]{
		BufferSize: 1,
		Hooks: Hooks[*testItem]{
			OnUnsubscribe: func(id uint64) { mu.Lock(); unsubscribed = append(unsubscribed, id); mu.Unlock() },
		},
	})
	defer bus.Close()

	ctx, cancel := context.WithCancel(context.Background())
	ch := bus.Subscribe(ctx)
	if bus.SubscriberCount() != 1 {
		t.Fatalf("expected 1 subscriber, got %d", bus.SubscriberCount())
	}
	cancel()

	select {
	case _, ok := <-ch:
		if ok {
			t.Fatal("expected channel to close")
		}
	case <-time.After(time.Second):
		t.Fatal("channel did not close after cancellation")
	}
	if bus.SubscriberCount() != 0 {
		t.Fatalf("expected 0 subscribers, got %d", bus.SubscriberCount())
	}
	mu.Lock()
	if len(unsubscribed) != 1 {
		t.Fatalf("expected OnUnsubscribe hook once, got %v", unsubscribed)
	}
	mu.Unlock()
}

func TestBusInitialAndOverflowResyncHooks(t *testing.T) {
	var droppedIDs []uint64
	bus := New(Config[*testItem]{
		BufferSize: 1,
		Clone:      cloneTestItem,
		Hooks: Hooks[*testItem]{
			OnDrop: func(id uint64, _ *testItem) { droppedIDs = append(droppedIDs, id) },
		},
	})
	defer bus.Close()

	ch := bus.SubscribeWithOptions(context.Background(), SubscribeOptions[*testItem]{
		Initial: func(seq uint64) (*testItem, bool) {
			return &testItem{Sequence: seq, Payload: "READY"}, true
		},
		OnOverflow: func(seq uint64) (*testItem, bool) {
			return &testItem{Sequence: seq, Payload: "RESYNC"}, true
		},
	})

	ready := <-ch
	if ready.Payload != "READY" || ready.Sequence != 0 {
		t.Fatalf("unexpected initial event: %+v", ready)
	}

	bus.PublishWith(func(seq uint64) *testItem { return &testItem{Sequence: seq, Payload: "ONE"} })
	bus.PublishWith(func(seq uint64) *testItem { return &testItem{Sequence: seq, Payload: "TWO"} })

	resync := <-ch
	if resync.Payload != "RESYNC" || resync.Sequence != 2 {
		t.Fatalf("expected resync event at seq 2, got %+v", resync)
	}
	if bus.Dropped() != 1 || len(droppedIDs) != 1 {
		t.Fatalf("expected 1 drop, dropped=%d ids=%v", bus.Dropped(), droppedIDs)
	}
}

func TestBusConcurrentPublishAndIdempotentClose(t *testing.T) {
	var closedCount, disconnectedTotal int
	bus := New(Config[int]{
		BufferSize: 128,
		Hooks: Hooks[int]{
			OnClose: func(_ Stats, disconnected int) {
				closedCount++
				disconnectedTotal += disconnected
			},
		},
	})

	ch := bus.Subscribe(context.Background())
	var wg sync.WaitGroup
	for g := range 4 {
		wg.Add(1)
		go func(base int) {
			defer wg.Done()
			for i := range 25 {
				bus.Publish(base*100 + i)
			}
		}(g)
	}
	wg.Wait()

	if stats := bus.Stats(); stats.Published != 100 || stats.Sequence != 100 || bus.Sequence() != 100 {
		t.Fatalf("unexpected concurrent stats: %+v", stats)
	}
	for range 100 {
		<-ch
	}

	bus.Close()
	bus.Close()
	if closedCount != 1 || disconnectedTotal != 1 {
		t.Fatalf("expected single close summary, count=%d disconnected=%d", closedCount, disconnectedTotal)
	}
	bus.Publish(999)
	if _, ok := <-ch; ok {
		t.Fatal("expected subscriber channel to be closed")
	}
	closedSub := bus.Subscribe(context.Background())
	if _, ok := <-closedSub; ok {
		t.Fatal("expected late subscriber channel to be closed immediately")
	}
}
