package subscription

import (
	"context"
	"log/slog"

	"github.com/leothevan2444/moji/internal/eventbus"
)

type PerformerSubscriptionEventType string

const (
	PerformerSubscriptionEventCreated PerformerSubscriptionEventType = "CREATED"
	PerformerSubscriptionEventUpdated PerformerSubscriptionEventType = "UPDATED"
	PerformerSubscriptionEventDeleted PerformerSubscriptionEventType = "DELETED"
)

type PerformerSubscriptionEvent struct {
	Sequence    int
	Type        PerformerSubscriptionEventType
	PerformerID string
	State       *SubscribedPerformer
}

type PerformerSubscriptionEventSource interface {
	Subscribe(ctx context.Context) <-chan *PerformerSubscriptionEvent
}

type PerformerSubscriptionEventPublisher interface {
	Publish(event *PerformerSubscriptionEvent)
}

type PerformerSubscriptionEventBusStats = eventbus.Stats

type PerformerSubscriptionEventBus struct {
	bus *eventbus.Bus[*PerformerSubscriptionEvent]
}

func NewPerformerSubscriptionEventBus(bufferSize int) *PerformerSubscriptionEventBus {
	if bufferSize <= 0 {
		bufferSize = 16
	}
	return &PerformerSubscriptionEventBus{
		bus: eventbus.New(eventbus.Config[*PerformerSubscriptionEvent]{
			BufferSize: bufferSize,
			Clone:      clonePerformerSubscriptionEvent,
			Hooks: eventbus.Hooks[*PerformerSubscriptionEvent]{
				OnSubscribe: func(id uint64) {
					slog.Info("performer subscription events: subscriber connected", "subscriber_id", id)
				},
				OnUnsubscribe: func(id uint64) {
					slog.Info("performer subscription events: subscriber disconnected", "subscriber_id", id)
				},
				OnDrop: func(id uint64, event *PerformerSubscriptionEvent) {
					slog.Warn("performer subscription events: event dropped because subscriber buffer is full", "subscriber_id", id, "sequence", event.Sequence, "performer_id", event.PerformerID)
				},
				OnPublish: func(event *PerformerSubscriptionEvent) {
					slog.Info("performer subscription events: event published", "sequence", event.Sequence, "type", event.Type, "performer_id", event.PerformerID)
				},
				OnClose: func(stats eventbus.Stats, disconnected int) {
					slog.Info("performer subscription events: shutdown summary", "published", stats.Published, "dropped", stats.Dropped, "sequence", stats.Sequence, "disconnected", disconnected)
				},
			},
		}),
	}
}

func (b *PerformerSubscriptionEventBus) Subscribe(ctx context.Context) <-chan *PerformerSubscriptionEvent {
	return b.bus.Subscribe(ctx)
}

func (b *PerformerSubscriptionEventBus) Publish(event *PerformerSubscriptionEvent) {
	if event == nil || event.PerformerID == "" {
		return
	}
	b.bus.PublishWith(func(seq uint64) *PerformerSubscriptionEvent {
		next := clonePerformerSubscriptionEvent(event)
		next.Sequence = int(seq)
		return next
	})
}

func (b *PerformerSubscriptionEventBus) Close() {
	b.bus.Close()
}

func (b *PerformerSubscriptionEventBus) Stats() PerformerSubscriptionEventBusStats {
	return b.bus.Stats()
}

func clonePerformerSubscriptionEvent(event *PerformerSubscriptionEvent) *PerformerSubscriptionEvent {
	if event == nil {
		return nil
	}
	next := *event
	if event.State != nil {
		state := cloneSubscribedPerformer(*event.State)
		next.State = &state
	}
	return &next
}

func cloneSubscribedPerformer(item SubscribedPerformer) SubscribedPerformer {
	next := item
	next.Performer.AliasList = append([]string(nil), item.Performer.AliasList...)
	if item.LastCheckedAt != nil {
		checked := *item.LastCheckedAt
		next.LastCheckedAt = &checked
	}
	next.RecentReleases = append([]RecordedRelease(nil), item.RecentReleases...)
	for index := range next.RecentReleases {
		next.RecentReleases[index].PerformerNames = append([]string(nil), item.RecentReleases[index].PerformerNames...)
	}
	return next
}
