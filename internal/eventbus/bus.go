package eventbus

import (
	"context"
	"sync"
	"sync/atomic"
)

type Stats struct {
	Subscribers int
	Published   uint64
	Dropped     uint64
	Sequence    uint64
}

type Hooks[T any] struct {
	OnSubscribe   func(id uint64)
	OnUnsubscribe func(id uint64)
	OnDrop        func(id uint64, event T)
	OnPublish     func(event T)
	OnClose       func(stats Stats, disconnected int)
}

type Config[T any] struct {
	BufferSize int
	Clone      func(T) T
	Hooks      Hooks[T]
}

type SubscribeOptions[T any] struct {
	Initial    func(sequence uint64) (T, bool)
	OnOverflow func(sequence uint64) (T, bool)
}

type subscriber[T any] struct {
	channel    chan T
	done       chan struct{}
	onOverflow func(sequence uint64) (T, bool)
}

// Bus provides an in-memory fan-out channel bus with non-blocking delivery.
type Bus[T any] struct {
	mu          sync.RWMutex
	subscribers map[uint64]subscriber[T]
	nextID      atomic.Uint64
	sequence    atomic.Uint64
	published   atomic.Uint64
	dropped     atomic.Uint64
	bufferSize  int
	closed      bool
	clone       func(T) T
	hooks       Hooks[T]
}

func New[T any](cfg Config[T]) *Bus[T] {
	bufferSize := cfg.BufferSize
	if bufferSize <= 0 {
		bufferSize = 1
	}
	return &Bus[T]{
		subscribers: make(map[uint64]subscriber[T]),
		bufferSize:  bufferSize,
		clone:       cfg.Clone,
		hooks:       cfg.Hooks,
	}
}

func (b *Bus[T]) Subscribe(ctx context.Context) <-chan T {
	return b.SubscribeWithOptions(ctx, SubscribeOptions[T]{})
}

func (b *Bus[T]) SubscribeWithOptions(ctx context.Context, opts SubscribeOptions[T]) <-chan T {
	channel := make(chan T, b.bufferSize)
	if ctx == nil {
		ctx = context.Background()
	}

	b.mu.Lock()
	if b.closed {
		close(channel)
		b.mu.Unlock()
		return channel
	}
	id := b.nextID.Add(1)
	sub := subscriber[T]{
		channel:    channel,
		done:       make(chan struct{}),
		onOverflow: opts.OnOverflow,
	}
	b.subscribers[id] = sub
	if opts.Initial != nil {
		if initial, ok := opts.Initial(b.sequence.Load()); ok {
			channel <- initial
		}
	}
	b.mu.Unlock()

	if b.hooks.OnSubscribe != nil {
		b.hooks.OnSubscribe(id)
	}

	go func() {
		select {
		case <-ctx.Done():
			b.unsubscribe(id)
		case <-sub.done:
		}
	}()
	return channel
}

func (b *Bus[T]) unsubscribe(id uint64) {
	b.mu.Lock()
	sub, ok := b.subscribers[id]
	if ok {
		delete(b.subscribers, id)
		close(sub.done)
		close(sub.channel)
	}
	b.mu.Unlock()

	if ok && b.hooks.OnUnsubscribe != nil {
		b.hooks.OnUnsubscribe(id)
	}
}

func (b *Bus[T]) Publish(event T) {
	b.PublishWith(func(uint64) T { return event })
}

func (b *Bus[T]) PublishWith(build func(sequence uint64) T) {
	// Exclusive lock preserves monotonic sequence order across concurrent sends
	// and keeps overflow drain-and-resync atomic with subscriber removal.
	b.mu.Lock()
	if b.closed {
		b.mu.Unlock()
		return
	}
	seq := b.sequence.Add(1)
	next := build(seq)
	b.published.Add(1)

	var droppedIDs []uint64
	for id, sub := range b.subscribers {
		delivery := next
		if b.clone != nil {
			delivery = b.clone(next)
		}
		select {
		case sub.channel <- delivery:
		default:
			b.dropped.Add(1)
			if sub.onOverflow != nil {
				if resync, ok := sub.onOverflow(seq); ok {
					drainChannel(sub.channel)
					sub.channel <- resync
				}
			}
			if b.hooks.OnDrop != nil {
				droppedIDs = append(droppedIDs, id)
			}
		}
	}
	b.mu.Unlock()

	for _, id := range droppedIDs {
		b.hooks.OnDrop(id, next)
	}
	if b.hooks.OnPublish != nil {
		b.hooks.OnPublish(next)
	}
}

func drainChannel[T any](ch chan T) {
	for {
		select {
		case <-ch:
		default:
			return
		}
	}
}

func (b *Bus[T]) Close() {
	b.mu.Lock()
	if b.closed {
		b.mu.Unlock()
		return
	}
	b.closed = true
	disconnected := len(b.subscribers)
	for id, sub := range b.subscribers {
		delete(b.subscribers, id)
		close(sub.done)
		close(sub.channel)
	}
	b.mu.Unlock()

	if b.hooks.OnClose != nil {
		b.hooks.OnClose(b.Stats(), disconnected)
	}
}

func (b *Bus[T]) Stats() Stats {
	b.mu.RLock()
	subscribers := len(b.subscribers)
	b.mu.RUnlock()
	return Stats{
		Subscribers: subscribers,
		Published:   b.published.Load(),
		Dropped:     b.dropped.Load(),
		Sequence:    b.sequence.Load(),
	}
}

func (b *Bus[T]) SubscriberCount() int {
	b.mu.RLock()
	defer b.mu.RUnlock()
	return len(b.subscribers)
}

func (b *Bus[T]) Sequence() uint64 {
	b.mu.RLock()
	defer b.mu.RUnlock()
	return b.sequence.Load()
}

func (b *Bus[T]) Dropped() uint64 {
	return b.dropped.Load()
}
