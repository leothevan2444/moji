package subscription

import (
	"context"
	"errors"
	"fmt"
	"reflect"
	"testing"
	"time"
)

type membershipStash struct {
	*fakeStashClient
	ids   []string
	calls int
	err   error
}

func (s *membershipStash) PerformerSubscriptionFlagsByIDs(_ context.Context, ids []string) (map[string]map[string]any, error) {
	s.calls++
	s.ids = ids
	return map[string]map[string]any{"p1": {DefaultCustomFieldKey: true}, "p2": {}}, s.err
}

func TestPerformerSubscriptionStatesBoundedLiveRead(t *testing.T) {
	ctx := context.Background()
	stash := &membershipStash{fakeStashClient: &fakeStashClient{}}
	store := NewMemoryStore()
	now := time.Now().UTC()
	if err := store.Put(ctx, &PerformerState{PerformerID: "p1", LastCheckedAt: &now, Activity: ActivityState{NextCheckAt: &now}}); err != nil {
		t.Fatal(err)
	}
	service, err := newServiceForTest(stash, nil, nil, store)
	if err != nil {
		t.Fatal(err)
	}
	rows, err := service.PerformerSubscriptionStates(ctx, []string{" p2 ", "p1", "p1", "missing", ""})
	if err != nil {
		t.Fatal(err)
	}
	if stash.calls != 1 || !reflect.DeepEqual(stash.ids, []string{"p2", "p1", "missing"}) {
		t.Fatalf("unexpected upstream calls: %d %#v", stash.calls, stash.ids)
	}
	if len(rows) != 3 || !rows[0].Exists || rows[0].Subscribed || !rows[1].Subscribed || rows[2].Exists || rows[2].Subscribed {
		t.Fatalf("unexpected states: %+v", rows)
	}
	if rows[1].LastCheckedAt == nil || rows[1].NextCheckAt == nil || rows[1].PendingReviewCount == nil || *rows[1].PendingReviewCount != 0 || rows[2].PendingReviewCount != nil {
		t.Fatalf("unexpected check state: %+v", rows)
	}
	if rows, err := service.PerformerSubscriptionStates(ctx, nil); err != nil || len(rows) != 0 || stash.calls != 1 {
		t.Fatalf("empty read: %v %v", rows, err)
	}
	oversized := make([]string, 101)
	for i := range oversized {
		oversized[i] = fmt.Sprint(i)
	}
	if _, err := service.PerformerSubscriptionStates(ctx, oversized); !errors.Is(err, ErrPerformerBatchTooLarge) || stash.calls != 1 {
		t.Fatalf("batch budget: %v", err)
	}
	stash.err = errors.New("Stash offline")
	if _, err := service.PerformerSubscriptionStates(ctx, []string{"p1"}); err == nil {
		t.Fatal("upstream failure became an unsubscribed snapshot")
	}
}
