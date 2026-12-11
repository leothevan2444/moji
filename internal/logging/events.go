package logging

import (
	"context"

	"github.com/leothevan2444/moji/internal/eventbus"
)

const defaultLogEventBufferSize = 64

type LogEvent struct {
	Sequence int
	Entry    Entry
}

type LogEventBusStats = eventbus.Stats

type LogEventSource interface {
	Subscribe(ctx context.Context) <-chan *LogEvent
}

func (l *Logger) Subscribe(ctx context.Context) <-chan *LogEvent {
	if l == nil {
		channel := make(chan *LogEvent)
		close(channel)
		return channel
	}
	return l.events.Subscribe(ctx)
}

func (l *Logger) publishEvent(event *LogEvent) {
	if l == nil || event == nil {
		return
	}
	l.events.Publish(event)
}

func (l *Logger) closeEventSubscribers() {
	if l == nil {
		return
	}
	l.events.Close()
}

func (l *Logger) SubscriberCount() int {
	if l == nil {
		return 0
	}
	return l.events.SubscriberCount()
}

func (l *Logger) DroppedEventCount() uint64 {
	if l == nil {
		return 0
	}
	return l.events.Dropped()
}

func (l *Logger) EventStats() LogEventBusStats {
	if l == nil {
		return LogEventBusStats{}
	}
	stats := l.events.Stats()
	l.mu.RLock()
	stats.Sequence = l.sequence
	l.mu.RUnlock()
	return stats
}

func cloneLogEvent(event *LogEvent) *LogEvent {
	if event == nil {
		return nil
	}
	next := *event
	return &next
}
