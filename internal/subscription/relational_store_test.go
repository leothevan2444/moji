package subscription

import (
	"context"
	"reflect"
	"sync"
	"testing"
	"time"

	"github.com/jmoiron/sqlx"
	"github.com/leothevan2444/moji/internal/storage"
)

func openManagedSubscriptionStore(t *testing.T, dir string) (*SQLiteStore, *storage.Manager, func()) {
	t.Helper()
	m, err := storage.OpenManager(context.Background(), storage.DefaultManagerOptions(dir))
	if err != nil {
		t.Fatal(err)
	}
	var once sync.Once
	closeFn := func() {
		once.Do(func() {
			if err := m.Close(); err != nil {
				t.Error(err)
			}
		})
	}
	t.Cleanup(closeFn)
	return NewManagedStore(m.Core), m, closeFn
}

func managedSubscriptionStore(t *testing.T) (*SQLiteStore, *storage.Manager) {
	t.Helper()
	s, m, _ := openManagedSubscriptionStore(t, t.TempDir())
	return s, m
}
func TestManagedSubscriptionDeltaAndIndependentDecisions(t *testing.T) {
	s, m := managedSubscriptionStore(t)
	ctx := context.Background()
	now := time.Now().UTC()
	state := &PerformerState{PerformerID: "actor", LastCheckedAt: &now, PendingReleases: []RecordedRelease{{Key: "release", Title: "movie", SeenAt: now}}}
	if err := s.Put(ctx, state); err != nil {
		t.Fatal(err)
	}
	if err := m.Core.WithWrite(ctx, func(tx *sqlx.Tx) error {
		_, err := tx.Exec(`CREATE TRIGGER forbid_link_delete BEFORE DELETE ON subscription_performer_releases BEGIN SELECT RAISE(ABORT,'link churn'); END; CREATE TRIGGER forbid_release_update BEFORE UPDATE ON subscription_release_entities BEGIN SELECT RAISE(ABORT,'release churn'); END;`)
		return err
	}); err != nil {
		t.Fatal(err)
	}
	if err := s.Put(ctx, state); err != nil {
		t.Fatal(err)
	}
	loaded, err := s.Get(ctx, "actor")
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(state, loaded) {
		t.Fatalf("roundtrip: %+v", loaded)
	}
	record := ReleaseReview{RecordedRelease: state.PendingReleases[0], Status: ReviewRejected, UpdatedAt: now, SceneID: "scene", Performers: []ReviewPerformer{{ID: "actor", Name: "name"}}}
	record.Source = "stash-box:https://example.org/graphql"
	if err := s.PutReleaseReviews(ctx, []ReleaseReview{record}); err != nil {
		t.Fatal(err)
	}
	if err := m.Core.WithWrite(ctx, func(tx *sqlx.Tx) error {
		_, err := tx.Exec(`DROP TRIGGER forbid_link_delete; DROP TRIGGER forbid_release_update;`)
		return err
	}); err != nil {
		t.Fatal(err)
	}
	if err := s.Delete(ctx, "actor"); err != nil {
		t.Fatal(err)
	}
	reviews, err := s.ListReleaseReviews(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if len(reviews) != 1 || !reflect.DeepEqual(reviews[0], record) {
		t.Fatalf("unsubscribe lost review: %+v", reviews)
	}
	var releases, links, audit int
	if err := m.Core.Reader.Get(&releases, "SELECT count(*) FROM subscription_release_entities"); err != nil {
		t.Fatal(err)
	}
	if err := m.Core.Reader.Get(&links, "SELECT count(*) FROM subscription_review_performers"); err != nil {
		t.Fatal(err)
	}
	if err := m.Core.Reader.Get(&audit, "SELECT count(*) FROM audit_events WHERE event_type='release-review'"); err != nil {
		t.Fatal(err)
	}
	if releases != 1 || links != 1 || audit != 1 {
		t.Fatalf("durable history: releases=%d links=%d audit=%d", releases, links, audit)
	}
}
func TestManagedCheckRunTypedItemsAndMembershipGuard(t *testing.T) {
	s, m := managedSubscriptionStore(t)
	ctx := context.Background()
	now := time.Now().UTC()
	run := CheckRun{ID: "run", Trigger: "MANUAL", Scope: "SELECTED", Status: "RUNNING", StartedAt: now, Items: []CheckItem{{PerformerID: "a", Name: "A", Status: "RUNNING", StartedAt: &now}, {PerformerID: "b", Name: "B", Status: "PENDING"}}}
	if err := s.SaveCheckRun(ctx, run); err != nil {
		t.Fatal(err)
	}
	if err := m.Core.WithWrite(ctx, func(tx *sqlx.Tx) error {
		_, err := tx.Exec(`CREATE TRIGGER forbid_unchanged_item BEFORE UPDATE ON subscription_check_items WHEN OLD.performer_id='b' BEGIN SELECT RAISE(ABORT,'unchanged item churn'); END;`)
		return err
	}); err != nil {
		t.Fatal(err)
	}
	run.Items[0].Status = "DONE"
	run.Items[0].FinishedAt = &now
	run.Items[0].Details = &CheckDetails{Version: 1, Phase: "FINISHED", CatalogStatus: "SUCCEEDED", CatalogPages: 2, CatalogScenes: 80, RetryTotal: 1, RetryAttempted: 1, RetryFailed: 1, Results: []CheckReleaseResult{{Key: "film", Code: "300MIUM-1437", Phase: "HISTORICAL_RETRY", Outcome: "FAILED", ErrorCode: "UPSTREAM_TEMPORARY", NextRetryAt: &now}}}
	if err := s.SaveCheckRun(ctx, run); err != nil {
		t.Fatal(err)
	}
	runs, err := s.LoadCheckRuns(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if len(runs) != 1 || !reflect.DeepEqual(runs[0], run) {
		t.Fatalf("check roundtrip: %+v", runs)
	}
	changed := cloneCheckRun(run)
	changed.Status = "DONE"
	changed.Items = changed.Items[:1]
	if err := s.SaveCheckRun(ctx, changed); err == nil {
		t.Fatal("membership change accepted")
	}
	runs, err = s.LoadCheckRuns(ctx)
	if err != nil || !reflect.DeepEqual(runs[0], run) {
		t.Fatalf("failed update was not atomic: %+v err=%v", runs, err)
	}
}

func TestManagedSubscriptionGetMissingReturnsNil(t *testing.T) {
	s, _ := managedSubscriptionStore(t)
	state, err := s.Get(context.Background(), "missing")
	if err != nil {
		t.Fatalf("Get failed: %v", err)
	}
	if state != nil {
		t.Fatalf("expected nil state for missing performer, got %#v", state)
	}
}

func TestManagedSubscriptionPutDropsMissingTaskReference(t *testing.T) {
	s, _ := managedSubscriptionStore(t)
	ctx := context.Background()
	now := time.Unix(600, 0).UTC()
	state := &PerformerState{
		PerformerID: "performer-1",
		PendingReleases: []RecordedRelease{
			{
				Key:            "release-1",
				Source:         "stash-box:test",
				Title:          "Title",
				Code:           "ABCD-123",
				TaskID:         "missing-task",
				SeenAt:         now,
				PerformerCount: 1,
				PerformerNames: []string{"Name"},
			},
		},
	}
	if err := s.Put(ctx, state); err != nil {
		t.Fatalf("Put failed: %v", err)
	}
	loaded, err := s.Get(ctx, "performer-1")
	if err != nil {
		t.Fatalf("Get failed: %v", err)
	}
	if loaded == nil || len(loaded.PendingReleases) != 1 {
		t.Fatalf("expected one pending release, got %#v", loaded)
	}
	if loaded.PendingReleases[0].TaskID != "" {
		t.Fatalf("expected missing task reference to be dropped, got %q", loaded.PendingReleases[0].TaskID)
	}
}
