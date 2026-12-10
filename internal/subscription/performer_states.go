package subscription

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/leothevan2444/moji/internal/performer"
)

type PerformerSubscriptionState struct {
	PerformerID                string
	Exists, Subscribed         bool
	LastCheckedAt, NextCheckAt *time.Time
	PendingReviewCount         *int
	Activity                   ActivityState
}

type performerMembershipReader interface {
	PerformerSubscriptionFlagsByIDs(context.Context, []string) (map[string]map[string]any, error)
}

// PerformerSubscriptionStates reads live Stash membership once, then local check
// projections. It never reads release history, scenes, images or StashBox.
func (s *Service) PerformerSubscriptionStates(ctx context.Context, ids []string) ([]PerformerSubscriptionState, error) {
	if len(ids) > MaxPerformerBatchSize {
		return nil, fmt.Errorf("%w: maximum is %d", ErrPerformerBatchTooLarge, MaxPerformerBatchSize)
	}
	wanted := make([]string, 0, len(ids))
	seen := map[string]bool{}
	for _, raw := range ids {
		id := strings.TrimSpace(raw)
		if id == "" || seen[id] {
			continue
		}
		seen[id] = true
		wanted = append(wanted, id)
	}
	out := make([]PerformerSubscriptionState, 0, len(wanted))
	if len(wanted) == 0 {
		return out, nil
	}
	reader, ok := s.stash.(performerMembershipReader)
	if !ok {
		return nil, fmt.Errorf("performer membership reader is not configured")
	}
	flags, err := reader.PerformerSubscriptionFlagsByIDs(ctx, wanted)
	if err != nil {
		return nil, err
	}
	stored, err := s.store.GetCheckStates(ctx, wanted)
	if err != nil {
		return nil, err
	}
	states := make(map[string]*PerformerState, len(wanted))
	for _, state := range stored {
		states[state.PerformerID] = state
	}
	for _, id := range wanted {
		if states[id] == nil {
			states[id] = &PerformerState{PerformerID: id}
		}
	}
	s.applyLatestCheckOutcomes(states)
	reviews, reviewErr := s.reviews.PendingReviewCounts(ctx)
	for _, id := range wanted {
		fields, exists := flags[id]
		item := PerformerSubscriptionState{PerformerID: id, Exists: exists, Subscribed: exists && performer.IsSubscribed(fields, s.customFieldKey)}
		if exists {
			state := states[id]
			item.Activity = state.Activity
			item.LastCheckedAt = copyTime(state.LastCheckedAt)
			if item.Subscribed {
				item.NextCheckAt = copyTime(state.Activity.NextCheckAt)
			}
			if reviewErr == nil {
				count := reviews[id]
				item.PendingReviewCount = &count
			}
		}
		out = append(out, item)
	}
	return out, nil
}
