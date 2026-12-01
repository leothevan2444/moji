package subscription

import (
	"context"
	"errors"

	"github.com/jmoiron/sqlx"
	"github.com/leothevan2444/moji/internal/performer"
)

type ReleaseWorkSummary struct {
	PendingCount  int
	UpcomingCount *int
}
type releaseCountStore interface {
	PendingReviewTotal(context.Context) (int, error)
	UpcomingTotal(context.Context, []string) (int, error)
}

// Home counts read local aggregates and current subscription flags, never film snapshots.
func (s *Service) ReleaseWorkSummary(ctx context.Context) (ReleaseWorkSummary, error) {
	store, ok := s.store.(releaseCountStore)
	if !ok {
		return ReleaseWorkSummary{}, errors.New("subscription: release count store unavailable")
	}
	pending, err := store.PendingReviewTotal(ctx)
	if err != nil {
		return ReleaseWorkSummary{}, err
	}
	result := ReleaseWorkSummary{PendingCount: pending}
	flags, err := s.stash.PerformerSubscriptionFlags(ctx)
	if err != nil {
		return result, nil
	}
	ids := []string{}
	for _, f := range flags {
		if f != nil && performer.IsSubscribed(f.CustomFields, s.customFieldKey) {
			ids = append(ids, f.ID)
		}
	}
	count, err := store.UpcomingTotal(ctx, ids)
	if err != nil {
		return result, err
	}
	result.UpcomingCount = &count
	return result, nil
}
func (s *SQLiteStore) PendingReviewTotal(ctx context.Context) (int, error) {
	var n int
	err := s.db.GetContext(ctx, &n, "SELECT count(*) FROM subscription_release_reviews WHERE status='PENDING'")
	return n, err
}
func (s *SQLiteStore) UpcomingTotal(ctx context.Context, ids []string) (int, error) {
	if len(ids) == 0 {
		return 0, nil
	}
	q, args, err := sqlx.In(`SELECT count(*) FROM subscription_upcoming_releases u WHERE state!='HANDED_OFF' AND EXISTS(SELECT 1 FROM subscription_upcoming_performers p WHERE p.release_key=u.release_key AND p.performer_id IN (?))`, ids)
	if err != nil {
		return 0, err
	}
	var n int
	err = s.db.GetContext(ctx, &n, q, args...)
	return n, err
}
func (s *MemoryStore) PendingReviewTotal(context.Context) (int, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	n := 0
	for _, r := range s.reviews {
		if r.Status == ReviewPending {
			n++
		}
	}
	return n, nil
}
func (s *MemoryStore) UpcomingTotal(_ context.Context, ids []string) (int, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	active := map[string]bool{}
	for _, id := range ids {
		active[id] = true
	}
	n := 0
	for _, r := range s.upcoming {
		if r.State == "HANDED_OFF" {
			continue
		}
		for _, a := range r.Performers {
			if active[a.ID] {
				n++
				break
			}
		}
	}
	return n, nil
}
