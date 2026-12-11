package stats

import (
	"context"
	"log/slog"
	"time"

	"github.com/leothevan2444/moji/internal/eventbus"
)

type ExternalService string

const (
	ExternalServiceStash       ExternalService = "STASH"
	ExternalServiceJackett     ExternalService = "JACKETT"
	ExternalServiceQBittorrent ExternalService = "QBITTORRENT"
)

type ServiceStatusEvent struct {
	Sequence   int
	Services   []ExternalService
	ObservedAt time.Time
}

type ServiceStatusEventSource interface {
	Subscribe(ctx context.Context) <-chan *ServiceStatusEvent
}

type ServiceStatusEventPublisher interface {
	Publish(event *ServiceStatusEvent)
}

type ServiceStatusEventBus struct {
	bus *eventbus.Bus[*ServiceStatusEvent]
}

type ServiceStatusEventBusStats = eventbus.Stats

func NewServiceStatusEventBus(bufferSize int) *ServiceStatusEventBus {
	if bufferSize <= 0 {
		bufferSize = 8
	}
	return &ServiceStatusEventBus{
		bus: eventbus.New(eventbus.Config[*ServiceStatusEvent]{
			BufferSize: bufferSize,
			Clone:      cloneServiceStatusEvent,
			Hooks: eventbus.Hooks[*ServiceStatusEvent]{
				OnSubscribe: func(id uint64) {
					slog.Info("service status events: subscriber connected", "subscriber_id", id)
				},
				OnUnsubscribe: func(id uint64) {
					slog.Info("service status events: subscriber disconnected", "subscriber_id", id)
				},
				OnDrop: func(id uint64, event *ServiceStatusEvent) {
					slog.Warn("service status events: event dropped because subscriber buffer is full", "subscriber_id", id, "sequence", event.Sequence)
				},
				OnPublish: func(event *ServiceStatusEvent) {
					slog.Debug("service status events: event published", "sequence", event.Sequence, "services", event.Services)
				},
				OnClose: func(stats eventbus.Stats, disconnected int) {
					slog.Info("service status events: shutdown summary", "published", stats.Published, "dropped", stats.Dropped, "sequence", stats.Sequence, "disconnected", disconnected)
				},
			},
		}),
	}
}

func (b *ServiceStatusEventBus) Subscribe(ctx context.Context) <-chan *ServiceStatusEvent {
	return b.bus.Subscribe(ctx)
}

func (b *ServiceStatusEventBus) Publish(event *ServiceStatusEvent) {
	if event == nil || len(event.Services) == 0 {
		return
	}
	b.bus.PublishWith(func(seq uint64) *ServiceStatusEvent {
		next := cloneServiceStatusEvent(event)
		next.Sequence = int(seq)
		if next.ObservedAt.IsZero() {
			next.ObservedAt = time.Now().UTC()
		}
		return next
	})
}

func (b *ServiceStatusEventBus) Close() {
	b.bus.Close()
}

func (b *ServiceStatusEventBus) Stats() ServiceStatusEventBusStats {
	return b.bus.Stats()
}

func (b *ServiceStatusEventBus) SubscriberCount() int {
	return b.bus.SubscriberCount()
}

func cloneServiceStatusEvent(event *ServiceStatusEvent) *ServiceStatusEvent {
	if event == nil {
		return nil
	}
	next := *event
	next.Services = append([]ExternalService(nil), event.Services...)
	return &next
}
