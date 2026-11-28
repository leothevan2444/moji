package subscription

import (
	"context"
	"errors"
	"fmt"

	"testing"
	"time"

	"github.com/leothevan2444/moji/internal/film"
	"github.com/leothevan2444/moji/internal/metadata"
	"github.com/leothevan2444/moji/internal/taskruntime"
	stashgraphql "github.com/leothevan2444/moji/pkg/stash/graphql"
)

type reviewTestTasks struct {
	tasks    []*taskruntime.Task
	calls    int
	failCode string
}

func (f *reviewTestTasks) ListTasks(context.Context) ([]*taskruntime.Task, error) {
	return f.tasks, nil
}
func (f *reviewTestTasks) QueueSubscriptionRelease(_ context.Context, target film.Snapshot) (*taskruntime.Task, error) {
	code := target.Code
	f.calls++
	if code == f.failCode {
		return nil, errors.New("resource service unavailable")
	}
	task := &taskruntime.Task{ID: fmt.Sprintf("task-%d", f.calls), Code: code, Film: &target, Source: taskruntime.TaskSourceSubscription}
	f.tasks = append(f.tasks, task)
	return task, nil
}
func reviewTestRecord(key string, status ReviewStatus) ReleaseReview {
	return ReleaseReview{RecordedRelease: RecordedRelease{Key: key, Code: "ABC-123", Source: "stash-box:https://example.org/graphql", Title: "Movie", Decision: ReleaseDecisionQueued, DecisionReason: "vr_behavior_review", SeenAt: time.Date(2026, 10, 23, 0, 0, 0, 0, time.UTC)}, SceneID: key, Status: status, Performers: []ReviewPerformer{{ID: "p1", Name: "Actor"}}}
}
func reviewTestService(t *testing.T, store Store, tasks *reviewTestTasks) *Service {
	t.Helper()
	service, err := NewService(&fakeStashClient{performers: map[string]*stashgraphql.PerformerFragment{"p1": {ID: "p1", Name: "Actor", CustomFields: map[string]any{DefaultCustomFieldKey: true}}, "p2": {ID: "p2", Name: "Other", CustomFields: map[string]any{DefaultCustomFieldKey: true}}}}, metadata.NewService(nil, nil), tasks, store)
	if err != nil {
		t.Fatal(err)
	}
	return service
}

func historyTestRecord(key string, status historyStatus) releaseHistory {
	r := reviewTestRecord(key, ReviewPending)
	return releaseHistory{RecordedRelease: r.RecordedRelease, SceneID: r.SceneID, Status: status, Performers: r.Performers}
}

// A failed task admission must keep approval across restart without creating a
// background retry or changing the user's decision when a task later appears.
func TestManualApprovalDurableBeforeAdmissionAndTaskLinksAreDerived(t *testing.T) {
	ctx := context.Background()
	store, _ := managedSubscriptionStore(t)
	tasks := &reviewTestTasks{failCode: "ABC-123"}
	s := refreshTaskService(t, store, tasks, "ABC-123")
	r := reviewTestRecord("manual-abc", ReviewPending)
	r.SceneID = "ABC-123"
	if err := store.PutReleaseReviews(ctx, []ReleaseReview{r}); err != nil {
		t.Fatal(err)
	}
	result, err := s.ProcessReleaseReviews(ctx, []string{r.Key}, ReviewDownload)
	if err != nil || result.FailedCount != 1 {
		t.Fatalf("missing failure: %+v %v", result, err)
	}
	rows, _ := store.ListReleaseReviews(ctx)
	if rows[0].Status != ReviewApproved || rows[0].Error == "" || rows[0].TaskID != "" {
		t.Fatalf("approval lost or link persisted: %+v", rows)
	}
	tasks.failCode = ""
	result, err = s.ProcessReleaseReviews(ctx, []string{r.Key}, ReviewDownload)
	if err != nil || result.SucceededCount != 1 {
		t.Fatalf("retry: %+v %v", result, err)
	}
	page, err := s.ListReleaseReviews(ctx, ReleaseReviewQuery{Status: "ALL"})
	if err != nil || page.Items[0].TaskID == "" || page.Items[0].Status != ReviewApproved {
		t.Fatalf("live link missing: %+v %v", page, err)
	}
	rows, _ = store.ListReleaseReviews(ctx)
	if rows[0].TaskID != "" || rows[0].Error != "" {
		t.Fatalf("stored task link or stale failure: %+v", rows)
	}
	tasks.tasks = nil
	page, err = s.ListReleaseReviews(ctx, ReleaseReviewQuery{Status: "ALL"})
	if err != nil || page.Items[0].TaskID != "" || page.Items[0].Status != ReviewApproved {
		t.Fatalf("task deletion changed decision: %+v %v", page, err)
	}
	if err = s.ProcessDueReleaseRetries(ctx); err != nil || tasks.calls != 2 {
		t.Fatalf("manual approval retried automatically: %v calls=%d", err, tasks.calls)
	}
}

type decisionSaveFailure struct{ *MemoryStore }

func (s *decisionSaveFailure) PutReleaseReviews(context.Context, []ReleaseReview) error {
	return errors.New("disk unavailable")
}
func TestManualDecisionSaveFailureDoesNotCreateTask(t *testing.T) {
	ctx := context.Background()
	base := NewMemoryStore()
	r := reviewTestRecord("one", ReviewPending)
	base.PutReleaseReviews(ctx, []ReleaseReview{r})
	tasks := &reviewTestTasks{}
	s := reviewTestService(t, &decisionSaveFailure{base}, tasks)
	result, err := s.ProcessReleaseReviews(ctx, []string{r.Key}, ReviewDownload)
	if err != nil || result.FailedCount != 1 || tasks.calls != 0 {
		t.Fatalf("unsaved decision admitted task: %+v %v calls=%d", result, err, tasks.calls)
	}
}
func TestManualReviewLocalCountsAndDecisionsSurviveExternalTask(t *testing.T) {
	ctx := context.Background()
	store := NewMemoryStore()
	tasks := &reviewTestTasks{}
	s := reviewTestService(t, store, tasks)
	pending := reviewTestRecord("pending", ReviewPending)
	pending.Code = "ONEVR-1"
	rejected := reviewTestRecord("rejected", ReviewRejected)
	rejected.Code = "OTHER-2"
	approved := reviewTestRecord("approved", ReviewApproved)
	approved.Error = "creation failed"
	store.PutReleaseReviews(ctx, []ReleaseReview{pending, rejected, approved})
	// Querying stored decisions does not call Stash: no live client is necessary.
	s.stash = nil
	yes := true
	page, err := s.ListReleaseReviews(ctx, ReleaseReviewQuery{Status: "ALL", Search: "one", VR: &yes})
	if err != nil || page.PendingCount != 1 || page.FailedCount != 0 || page.TotalCount != 1 {
		t.Fatalf("filter counts: %+v %v", page, err)
	}
	target := reviewFilm(rejected)
	tasks.tasks = []*taskruntime.Task{{ID: "external", Code: rejected.Code, Film: &target}}
	if err = s.SynchronizeReleaseReviewTasks(ctx); err != nil {
		t.Fatal(err)
	}
	rows, _ := store.ListReleaseReviews(ctx)
	for _, r := range rows {
		if r.Key == rejected.Key && r.Status != ReviewRejected {
			t.Fatal("external task overwrote rejection")
		}
	}
	target = reviewFilm(pending)
	tasks.tasks = append(tasks.tasks, &taskruntime.Task{ID: "external2", Code: pending.Code, Film: &target})
	if err = s.SynchronizeReleaseReviewTasks(ctx); err != nil {
		t.Fatal(err)
	}
	counts, _ := s.PendingReviewPerformerCounts(ctx)
	if counts["p1"] != 0 {
		t.Fatalf("resolved pending decision counted: %+v", counts)
	}
}
func TestReviewDoesNotImportActorHistoryOrAutomaticallySkippedReleases(t *testing.T) {
	ctx := context.Background()
	store := NewMemoryStore()
	tasks := &reviewTestTasks{}
	s := refreshTaskService(t, store, tasks, "ABC-123")
	s.SetReleasePolicy(ReleasePolicyConfig{})
	// A raw actor snapshot cannot create a manual decision.
	r := historyTestRecord("old", historyPending)
	store.Put(ctx, &PerformerState{PerformerID: "p1", PendingReleases: []RecordedRelease{r.RecordedRelease}})
	page, err := s.ListReleaseReviews(ctx, ReleaseReviewQuery{Status: "ALL"})
	if err != nil || page.TotalCount != 0 {
		t.Fatalf("imported old actor snapshot: %+v %v", page, err)
	}
}
