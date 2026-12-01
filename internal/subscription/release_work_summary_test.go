package subscription

import (
	"context"
	"errors"
	"testing"
)

func TestReleaseWorkCountsUseFilmIdentityAndActiveSubscriptions(t *testing.T) {
	ctx := context.Background()
	sqlite, _ := managedSubscriptionStore(t)
	for name, store := range map[string]Store{"memory": NewMemoryStore(), "sqlite": sqlite} {
		t.Run(name, func(t *testing.T) {
			reviews := store.(ReleaseReviewStore)
			if err := reviews.PutReleaseReviews(ctx, []ReleaseReview{reviewTestRecord("pending", ReviewPending), reviewTestRecord("rejected", ReviewRejected)}); err != nil {
				t.Fatal(err)
			}
			upcoming := store.(UpcomingStore)
			for key, state := range map[string]string{"future": "WAITING", "unknown": "UNCONFIRMED", "handoff": "HANDOFF_PENDING", "done": "HANDED_OFF", "inactive": "WAITING"} {
				actors := []ReviewPerformer{{ID: "p1"}, {ID: "p2"}}
				if key == "inactive" {
					actors = []ReviewPerformer{{ID: "not-subscribed"}}
				}
				if err := upcoming.PutUpcoming(ctx, &UpcomingRelease{Release: Release{Key: key, Code: "ABC-123"}, State: state, Performers: actors}); err != nil {
					t.Fatal(err)
				}
			}
			service := reviewTestService(t, store, &reviewTestTasks{})
			result, err := service.ReleaseWorkSummary(ctx)
			if err != nil || result.PendingCount != 1 || result.UpcomingCount == nil || *result.UpcomingCount != 3 {
				t.Fatalf("summary=%+v err=%v", result, err)
			}
			service.stash = &homeSummaryStash{err: errors.New("offline")}
			result, err = service.ReleaseWorkSummary(ctx)
			if err != nil || result.PendingCount != 1 || result.UpcomingCount != nil {
				t.Fatalf("offline must retain known count, not invent zero: %+v %v", result, err)
			}
		})
	}
}

func TestReviewWorkspaceViewsCountsSortAndExactIdentity(t *testing.T) {
	ctx := context.Background()
	store := NewMemoryStore()
	service := reviewTestService(t, store, &reviewTestTasks{})
	pending := reviewTestRecord("source-a", ReviewPending)
	pending.Code = "ABC-2"
	retry := reviewTestRecord("source-b", ReviewApproved)
	retry.Code = "ABC-10"
	retry.Error = "admission failed"
	history := reviewTestRecord("history", ReviewRejected)
	history.Code = "ABC-1"
	other := reviewTestRecord("different-reason", ReviewPending)
	other.DecisionReason = "group_behavior_review"
	if err := store.PutReleaseReviews(ctx, []ReleaseReview{pending, retry, history, other}); err != nil {
		t.Fatal(err)
	}
	for view, want := range map[string]string{"PENDING": "source-a", "RETRY": "source-b", "HISTORY": "history"} {
		page, err := service.ListReleaseReviews(ctx, ReleaseReviewQuery{View: view, Status: "ALL", Reason: "vr_behavior_review"})
		if err != nil || len(page.Items) != 1 || page.Items[0].Key != want || page.PendingCount != 1 || page.FailedCount != 1 || page.HistoryCount != 1 {
			t.Fatalf("view %s: %+v %v", view, page, err)
		}
	}
	page, err := service.ListReleaseReviews(ctx, ReleaseReviewQuery{View: "ALL", Status: "ALL", Reason: "vr_behavior_review", Sort: "CODE", Direction: "ASC"})
	if err != nil || len(page.Items) != 3 || page.Items[0].Key != "history" || page.Items[1].Key != "source-a" {
		t.Fatalf("natural sorting: %+v %v", page, err)
	}
	page, err = service.ListReleaseReviews(ctx, ReleaseReviewQuery{Key: "source-b", View: "ALL", Status: "ALL"})
	if err != nil || len(page.Items) != 1 || page.Items[0].Key != "source-b" {
		t.Fatalf("exact key: %+v %v", page, err)
	}
}

func TestReviewPerformerMultiselectMatchesAnyActorWithoutDuplicatingFilms(t *testing.T) {
	ctx := context.Background()
	store := NewMemoryStore()
	service := reviewTestService(t, store, &reviewTestTasks{})
	one := reviewTestRecord("one", ReviewPending)
	shared := reviewTestRecord("shared", ReviewPending)
	shared.Performers = []ReviewPerformer{{ID: "p1"}, {ID: "p2"}}
	other := reviewTestRecord("other", ReviewPending)
	other.Performers = []ReviewPerformer{{ID: "p3"}}
	if err := store.PutReleaseReviews(ctx, []ReleaseReview{one, shared, other}); err != nil {
		t.Fatal(err)
	}
	for _, test := range []struct {
		ids  []string
		want int
	}{{[]string{"p1", "p2"}, 2}, {[]string{"p2"}, 1}, {nil, 3}, {[]string{"missing"}, 0}} {
		page, err := service.ListReleaseReviews(ctx, ReleaseReviewQuery{PerformerIDs: test.ids, Status: "ALL"})
		if err != nil || page.TotalCount != test.want || page.PendingCount != test.want {
			t.Fatalf("actors=%v total=%d pending=%d err=%v", test.ids, page.TotalCount, page.PendingCount, err)
		}
	}
}
