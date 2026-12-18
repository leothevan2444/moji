package graphqlapi

import (
	"context"
	"time"
)

func derefString(raw *string) string {
	if raw == nil {
		return ""
	}
	return *raw
}

func nilIfEmpty(value string) *string {
	if value == "" {
		return nil
	}
	return &value
}

func nonNilStrings(values []string) []string {
	if len(values) == 0 {
		return []string{}
	}
	out := make([]string, len(values))
	copy(out, values)
	return out
}

func formatOptionalTime(t *time.Time) *string {
	if t == nil {
		return nil
	}
	formatted := formatTime(*t)
	return &formatted
}

func formatOptionalTimeNano(value *time.Time) *string {
	if value == nil {
		return nil
	}
	formatted := value.UTC().Format(time.RFC3339Nano)
	return &formatted
}

// coalesceSubscription forwards upstream events onto a buffered-1 channel,
// dropping stale unread items so slow clients cannot block shutdown.
func coalesceSubscription[In, Out any](ctx context.Context, events <-chan In, unsubscribe func(), mapFn func(In) Out) <-chan Out {
	out := make(chan Out, 1)
	go func() {
		defer close(out)
		defer unsubscribe()
		for {
			select {
			case <-ctx.Done():
				return
			case event, ok := <-events:
				if !ok {
					return
				}
				item := mapFn(event)
				select {
				case <-out:
				default:
				}
				out <- item
			}
		}
	}()
	return out
}
