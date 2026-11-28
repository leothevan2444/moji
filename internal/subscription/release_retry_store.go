package subscription

import (
	"context"
	"sort"
	"time"
)

type releaseRetryStore interface {
	DueReleaseRetries(context.Context, time.Time, int) ([]releaseHistory, error)
	GetReleaseHistory(context.Context, string) (*releaseHistory, error)
}

func (s *MemoryStore) GetReleaseHistory(_ context.Context, key string) (*releaseHistory, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	r, ok := s.releaseHistory[key]
	if !ok {
		return nil, nil
	}
	r = cloneHistory(r)
	return &r, nil
}
func (s *MemoryStore) DueReleaseRetries(ctx context.Context, now time.Time, limit int) ([]releaseHistory, error) {
	rows, err := s.ListReleaseHistory(ctx)
	if err != nil {
		return nil, err
	}
	out := []releaseHistory{}
	for _, r := range rows {
		if r.Status == historyFailed && r.NextRetryAt != nil && !r.NextRetryAt.After(now) {
			out = append(out, r)
		}
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].NextRetryAt.Equal(*out[j].NextRetryAt) {
			return out[i].Key < out[j].Key
		}
		return out[i].NextRetryAt.Before(*out[j].NextRetryAt)
	})
	return out[:min(max(limit, 0), len(out))], nil
}

func (s *SQLiteStore) GetReleaseHistory(ctx context.Context, key string) (*releaseHistory, error) {
	rows, err := s.listHistory(ctx, "WHERE release_key=?", key)
	if err != nil || len(rows) == 0 {
		return nil, err
	}
	return &rows[0], nil
}
func (s *SQLiteStore) DueReleaseRetries(ctx context.Context, now time.Time, limit int) ([]releaseHistory, error) {
	return s.listHistory(ctx, `WHERE status='failed' AND julianday(json_extract(processing_json,'$.NextRetryAt'))<=julianday(?) ORDER BY json_extract(processing_json,'$.NextRetryAt'),release_key LIMIT ?`, formatTimestamp(now), min(max(limit, 0), 32))
}
