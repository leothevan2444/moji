package batch

import (
	"context"
	"fmt"
	"strings"
	"sync"
)

// NormalizeIDs trims, deduplicates in input order, and validates item counts.
func NormalizeIDs(ids []string, maxSize int, errEmpty, errTooLarge error) ([]string, error) {
	seen := make(map[string]struct{}, len(ids))
	out := make([]string, 0, len(ids))
	for _, raw := range ids {
		id := strings.TrimSpace(raw)
		if id == "" {
			continue
		}
		if _, exists := seen[id]; exists {
			continue
		}
		seen[id] = struct{}{}
		out = append(out, id)
	}
	if len(out) == 0 {
		return nil, errEmpty
	}
	if maxSize > 0 && len(out) > maxSize {
		return nil, fmt.Errorf("%w: maximum is %d", errTooLarge, maxSize)
	}
	return out, nil
}

// Run executes work across a bounded worker pool and returns results aligned to items.
func Run[T any, R any](ctx context.Context, items []T, workers int, work func(context.Context, T) R, onCancel func(T) R) []R {
	if len(items) == 0 {
		return nil
	}
	if workers <= 0 {
		workers = 1
	}
	workerCount := min(workers, len(items))
	results := make([]R, len(items))
	jobs := make(chan int)
	var wg sync.WaitGroup

	for range workerCount {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for index := range jobs {
				if ctx != nil && ctx.Err() != nil {
					if onCancel != nil {
						results[index] = onCancel(items[index])
					}
					continue
				}
				results[index] = work(ctx, items[index])
			}
		}()
	}

	for index := range items {
		jobs <- index
	}
	close(jobs)
	wg.Wait()
	return results
}
