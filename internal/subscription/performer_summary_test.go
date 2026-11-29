package subscription

import (
	"context"
	"fmt"
	"github.com/leothevan2444/moji/internal/film"
	"github.com/leothevan2444/moji/internal/performer"
	"github.com/leothevan2444/moji/internal/taskruntime"
	stashgraphql "github.com/leothevan2444/moji/pkg/stash/graphql"
	"testing"
	"time"
)

type actorSummaryReadStore struct {
	*MemoryStore
	countReads, snapshotReads, checkReads, actorReads int
}

func (s *actorSummaryReadStore) PendingReviewCounts(ctx context.Context) (map[string]int, error) {
	s.countReads++
	return s.MemoryStore.PendingReviewCounts(ctx)
}
func (s *actorSummaryReadStore) ListReleaseReviews(ctx context.Context) ([]ReleaseReview, error) {
	s.snapshotReads++
	return s.MemoryStore.ListReleaseReviews(ctx)
}
func (s *actorSummaryReadStore) GetCheckStates(ctx context.Context, ids []string) ([]*PerformerState, error) {
	s.checkReads++
	return s.MemoryStore.GetCheckStates(ctx, ids)
}
func (s *actorSummaryReadStore) Get(ctx context.Context, id string) (*PerformerState, error) {
	s.actorReads++
	return s.MemoryStore.Get(ctx, id)
}

func summaryReviewRecords() []ReleaseReview {
	rows := []ReleaseReview{}
	for i, status := range []ReviewStatus{ReviewPending, ReviewPending, ReviewApproved, ReviewRejected, ReviewResolved, ReviewPending} {
		r := reviewTestRecord(fmt.Sprintf("summary-%d", i), status)
		r.Performers = []ReviewPerformer{{ID: "p0", Name: "One"}}
		if i == 0 {
			r.Performers = append(r.Performers, ReviewPerformer{ID: "p1", Name: "Two"})
		}
		if i == 5 {
			r.Performers = []ReviewPerformer{{ID: "unsubscribed", Name: "Unsubscribed"}}
		}
		rows = append(rows, r)
	}
	return rows
}

func TestActorSummariesBatchReadsAndRetainCounts(t *testing.T) {
	ctx := context.Background()
	store := &actorSummaryReadStore{MemoryStore: NewMemoryStore()}
	if err := store.PutReleaseReviews(ctx, summaryReviewRecords()); err != nil {
		t.Fatal(err)
	}
	failed := historyTestRecord("automatic-failure", historyFailed)
	failed.Performers = []ReviewPerformer{{ID: "p0"}}
	failed.Decision = ReleaseDecisionDownloaded
	if err := store.PutReleaseHistory(ctx, []releaseHistory{failed}); err != nil {
		t.Fatal(err)
	}
	now := time.Now().UTC()
	actors := []performer.Performer{}
	for i := 0; i < 65; i++ {
		id := fmt.Sprintf("p%d", i)
		checked := now.Add(-time.Duration(i) * time.Hour)
		lastError := ""
		if i == 2 {
			lastError = "source unavailable"
		}
		if err := store.Put(ctx, &PerformerState{PerformerID: id, LastCheckedAt: &checked, LastError: lastError}); err != nil {
			t.Fatal(err)
		}
		actors = append(actors, performer.Performer{ID: id, Name: id, Subscribed: true})
	}
	actors = append(actors, performer.Performer{ID: "unsubscribed", Name: "Unsubscribed"})
	service, err := newServiceForTest(&fakeStashClient{performers: map[string]*stashgraphql.PerformerFragment{}}, nil, nil, store)
	if err != nil {
		t.Fatal(err)
	}
	rows, err := service.BuildSubscribedPerformers(ctx, actors)
	if err != nil {
		t.Fatal(err)
	}
	if len(rows) != 65 || rows[0].Performer.ID != "p0" || rows[1].Performer.ID != "p1" {
		t.Fatalf("changed subscription membership or check ordering: %+v", rows)
	}
	if rows[0].ReviewReleaseCount != 2 || rows[0].PendingReleaseCount != 3 || rows[1].ReviewReleaseCount != 1 || rows[1].PendingReleaseCount != 1 || rows[2].ReviewReleaseCount != 0 || rows[2].LastError != "source unavailable" {
		t.Fatalf("changed summary counts or check state: %+v", rows[:3])
	}
	if !rows[0].LastCheckedAt.Equal(now) {
		t.Fatal("lost last check time")
	}
	if store.countReads != 1 || store.checkReads != 1 || store.snapshotReads != 0 || store.actorReads != 0 {
		t.Fatalf("actor summaries performed repeated or heavyweight reads: counts=%d checks=%d snapshots=%d actors=%d", store.countReads, store.checkReads, store.snapshotReads, store.actorReads)
	}
}

func TestPendingReviewCountsMatchMemoryAndSQLite(t *testing.T) {
	ctx := context.Background()
	sqlite, _ := managedSubscriptionStore(t)
	for name, store := range map[string]ReleaseReviewStore{"memory": NewMemoryStore(), "sqlite": sqlite} {
		t.Run(name, func(t *testing.T) {
			if err := store.PutReleaseReviews(ctx, summaryReviewRecords()); err != nil {
				t.Fatal(err)
			}
			counts, err := store.PendingReviewCounts(ctx)
			if err != nil {
				t.Fatal(err)
			}
			if len(counts) != 3 || counts["p0"] != 2 || counts["p1"] != 1 || counts["unsubscribed"] != 1 {
				t.Fatalf("wrong pending-only per-film counts: %+v", counts)
			}
		})
	}
}

type reviewTaskLookupCounter struct {
	*reviewTestTasks
	lookups int
}

func (s *reviewTaskLookupCounter) FilmTaskIDs(_ context.Context, films []film.Snapshot) (map[string]string, error) {
	s.lookups++
	wanted := map[string]bool{}
	for _, f := range films {
		wanted[f.Key()] = true
	}
	out := map[string]string{}
	for _, task := range s.tasks {
		if task.Film != nil && wanted[task.Film.Key()] {
			out[task.Film.Key()] = task.ID
		}
	}
	return out, nil
}
func TestReviewCountResolvesAllPendingFilmsWithOneLookup(t *testing.T) {
	ctx := context.Background()
	store := NewMemoryStore()
	rows := []ReleaseReview{}
	for i := 0; i < 150; i++ {
		rows = append(rows, reviewTestRecord(fmt.Sprintf("pending-%d", i), ReviewPending))
	}
	if err := store.PutReleaseReviews(ctx, rows); err != nil {
		t.Fatal(err)
	}
	target := reviewFilm(rows[149])
	tasks := &reviewTaskLookupCounter{reviewTestTasks: &reviewTestTasks{tasks: []*taskruntime.Task{{ID: "existing", Code: target.Code, Film: &target}}}}
	service := reviewTestService(t, store, tasks.reviewTestTasks)
	service.SetTaskCreator(tasks)
	counts, err := service.PendingReviewPerformerCounts(ctx)
	if err != nil || counts["p1"] != 149 || tasks.lookups != 1 {
		t.Fatalf("wrong resolution or repeated task lookup: counts=%v lookups=%d err=%v", counts, tasks.lookups, err)
	}
	resolved, err := store.GetReleaseReview(ctx, rows[149].Key)
	if err != nil || resolved.Status != ReviewResolved {
		t.Fatalf("lost durable resolution: %+v %v", resolved, err)
	}
}
