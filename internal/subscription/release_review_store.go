package subscription

import (
	"context"
	"encoding/json"
	"github.com/jmoiron/sqlx"
	"github.com/leothevan2444/moji/internal/film"
	"strings"
	"time"
)

type ReleaseReviewStore interface {
	PendingReviewCounts(context.Context) (map[string]int, error)
	GetReleaseReview(context.Context, string) (*ReleaseReview, error)
	ListReleaseReviews(context.Context) ([]ReleaseReview, error)
	PutReleaseReviews(context.Context, []ReleaseReview) error
}

func cloneReleaseReview(r ReleaseReview) ReleaseReview {
	r.Film = nil
	r.TaskID = ""
	r.InLibrary = false
	r.Performers = append([]ReviewPerformer(nil), r.Performers...)
	r.PerformerNames = append([]string(nil), r.PerformerNames...)
	return r
}
func (s *MemoryStore) ListReleaseReviews(context.Context) ([]ReleaseReview, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := []ReleaseReview{}
	for _, r := range s.reviews {
		out = append(out, cloneReleaseReview(r))
	}
	return out, nil
}
func (s *MemoryStore) PutReleaseReviews(_ context.Context, rows []ReleaseReview) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.reviews == nil {
		s.reviews = map[string]ReleaseReview{}
	}
	for _, r := range rows {
		s.reviews[r.Key] = cloneReleaseReview(r)
	}
	return nil
}

// Metadata only; mutable decisions, task links and errors have no JSON duplicate.
type reviewSnapshot struct {
	Code, Title, Date, URL, ImageURL string
	PerformerCount                   int
	PerformerNames                   []string
	Classification                   ReleaseClassification
}

func (s *SQLiteStore) ListReleaseReviews(ctx context.Context) ([]ReleaseReview, error) {
	return s.listReviews(ctx, "")
}
func (s *SQLiteStore) GetReleaseReview(ctx context.Context, key string) (*ReleaseReview, error) {
	rows, err := s.listReviews(ctx, "WHERE release_key=?", key)
	if err != nil || len(rows) == 0 {
		return nil, err
	}
	return &rows[0], nil
}
func (s *SQLiteStore) listReviews(ctx context.Context, where string, args ...any) ([]ReleaseReview, error) {
	var rows []struct {
		Key          string `db:"release_key"`
		Endpoint     string `db:"source_endpoint"`
		SceneID      string `db:"source_scene_id"`
		Status       ReviewStatus
		Reason       string
		Snapshot     string `db:"snapshot_json"`
		Created      string `db:"created_at"`
		Updated      string `db:"updated_at"`
		ErrorCode    string `db:"error_code"`
		ErrorMessage string `db:"error_message"`
	}
	if err := s.db.SelectContext(ctx, &rows, `SELECT * FROM subscription_release_reviews `+where+` ORDER BY created_at DESC,release_key`, args...); err != nil {
		return nil, err
	}
	var actors []struct {
		Key  string `db:"release_key"`
		ID   string `db:"performer_id"`
		Name string
	}
	if err := s.db.SelectContext(ctx, &actors, `SELECT release_key,performer_id,name FROM subscription_review_performers `+where+` ORDER BY release_key,position`, args...); err != nil {
		return nil, err
	}
	byKey := map[string][]ReviewPerformer{}
	for _, a := range actors {
		byKey[a.Key] = append(byKey[a.Key], ReviewPerformer{ID: a.ID, Name: a.Name})
	}
	out := make([]ReleaseReview, 0, len(rows))
	for _, row := range rows {
		var v reviewSnapshot
		if err := json.Unmarshal([]byte(row.Snapshot), &v); err != nil {
			return nil, err
		}
		created, err := time.Parse(time.RFC3339Nano, row.Created)
		if err != nil {
			return nil, err
		}
		updated, err := time.Parse(time.RFC3339Nano, row.Updated)
		if err != nil {
			return nil, err
		}
		out = append(out, ReleaseReview{RecordedRelease: RecordedRelease{Key: row.Key, Source: "stash-box:" + row.Endpoint, Code: v.Code, Title: v.Title, Date: v.Date, URL: v.URL, SeenAt: created, PerformerCount: v.PerformerCount, PerformerNames: v.PerformerNames, Classification: v.Classification, DecisionReason: row.Reason}, SceneID: row.SceneID, ImageURL: v.ImageURL, Status: row.Status, UpdatedAt: updated, Error: row.ErrorMessage, FailureCode: row.ErrorCode, Performers: byKey[row.Key]})
	}
	return out, nil
}
func (s *SQLiteStore) PutReleaseReviews(ctx context.Context, rows []ReleaseReview) error {
	return s.withWrite(ctx, func(tx *sqlx.Tx) error { return s.putReviewsTx(ctx, tx, rows) })
}
func (s *SQLiteStore) putReviewsTx(ctx context.Context, tx *sqlx.Tx, rows []ReleaseReview) error {
	for _, r := range rows {
		v := reviewSnapshot{Code: r.Code, Title: r.Title, Date: r.Date, URL: r.URL, ImageURL: r.ImageURL, PerformerCount: r.PerformerCount, PerformerNames: r.PerformerNames, Classification: r.Classification}
		raw, err := json.Marshal(v)
		if err != nil {
			return err
		}
		endpoint := film.Endpoint(strings.TrimPrefix(r.Source, "stash-box:"))
		if endpoint == "" || r.SceneID == "" {
			return film.ErrRequired
		}
		updated := r.UpdatedAt
		if updated.IsZero() {
			updated = r.SeenAt
		}
		result, err := tx.ExecContext(ctx, `INSERT INTO subscription_release_reviews(release_key,source_endpoint,source_scene_id,status,reason,snapshot_json,created_at,updated_at,error_code,error_message) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(source_endpoint,source_scene_id) DO UPDATE SET status=excluded.status,reason=excluded.reason,snapshot_json=excluded.snapshot_json,updated_at=excluded.updated_at,error_code=excluded.error_code,error_message=excluded.error_message WHERE status IS NOT excluded.status OR reason IS NOT excluded.reason OR snapshot_json IS NOT excluded.snapshot_json OR updated_at IS NOT excluded.updated_at OR error_code IS NOT excluded.error_code OR error_message IS NOT excluded.error_message`, r.Key, endpoint, r.SceneID, r.Status, r.DecisionReason, string(raw), formatTimestamp(r.SeenAt), formatTimestamp(updated), r.FailureCode, r.Error)
		if err != nil {
			return err
		}
		for i, a := range r.Performers {
			if _, err = tx.ExecContext(ctx, `INSERT INTO subscription_review_performers(release_key,performer_id,name,position) VALUES(?,?,?,?) ON CONFLICT(release_key,performer_id) DO UPDATE SET name=excluded.name,position=excluded.position WHERE name IS NOT excluded.name OR position IS NOT excluded.position`, r.Key, a.ID, a.Name, i); err != nil {
				return err
			}
		}
		count, err := result.RowsAffected()
		if err != nil {
			return err
		}
		if count > 0 && s.core != nil {
			payload, err := json.Marshal(struct {
				Status            ReviewStatus
				Reason, ErrorCode string
			}{r.Status, r.DecisionReason, r.FailureCode})
			if err != nil {
				return err
			}
			if _, err = tx.ExecContext(ctx, `INSERT INTO audit_events(subject_id,event_type,level,message,payload_json,created_at) VALUES(?,'release-review','info','release review decision',?,?)`, r.Key, string(payload), formatTimestamp(updated)); err != nil {
				return err
			}
		}
	}
	return nil
}

// ReviewReleaseStates is a bounded, local projection for visible performer cards.
func (s *Service) ReviewReleaseStates(ctx context.Context, targets []film.Snapshot) (map[string]string, error) {
	if reader, ok := s.reviews.(interface {
		ReviewStates(context.Context, []film.Snapshot) (map[string]string, error)
	}); ok {
		return reader.ReviewStates(ctx, targets)
	}
	rows, err := s.reviews.ListReleaseReviews(ctx)
	if err != nil {
		return nil, err
	}
	wanted := map[string]bool{}
	for _, f := range targets {
		wanted[f.Key()] = true
	}
	out := map[string]string{}
	for _, r := range rows {
		key := reviewFilm(r).Key()
		if wanted[key] {
			out[key] = string(r.Status)
		}
	}
	return out, nil
}
func (s *SQLiteStore) ReviewStates(ctx context.Context, targets []film.Snapshot) (map[string]string, error) {
	out := map[string]string{}
	for start := 0; start < len(targets); start += 100 {
		clauses := []string{}
		args := []any{}
		for _, f := range targets[start:min(start+100, len(targets))] {
			clauses = append(clauses, "(source_endpoint=? AND source_scene_id=?)")
			args = append(args, film.Endpoint(f.Endpoint), f.SceneID)
		}
		var rows []struct {
			Endpoint string `db:"source_endpoint"`
			SceneID  string `db:"source_scene_id"`
			Status   string
		}
		if err := s.db.SelectContext(ctx, &rows, `SELECT source_endpoint,source_scene_id,status FROM subscription_release_reviews WHERE `+strings.Join(clauses, " OR "), args...); err != nil {
			return nil, err
		}
		for _, r := range rows {
			out[(film.Snapshot{Endpoint: r.Endpoint, SceneID: r.SceneID}).Key()] = r.Status
		}
	}
	return out, nil
}

func (s *MemoryStore) GetReleaseReview(_ context.Context, key string) (*ReleaseReview, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	r, ok := s.reviews[key]
	if !ok {
		return nil, nil
	}
	r = cloneReleaseReview(r)
	return &r, nil
}

// PendingReviewCounts aggregates only the state and actor relationship needed by
// actor summaries; it does not hydrate film snapshots.
func (s *SQLiteStore) PendingReviewCounts(ctx context.Context) (map[string]int, error) {
	var rows []struct {
		ID    string `db:"performer_id"`
		Count int    `db:"count"`
	}
	err := s.db.SelectContext(ctx, &rows, `SELECT p.performer_id,count(*) AS count FROM subscription_review_performers p JOIN subscription_release_reviews r USING(release_key) WHERE r.status='PENDING' GROUP BY p.performer_id`)
	if err != nil {
		return nil, err
	}
	out := make(map[string]int, len(rows))
	for _, r := range rows {
		out[r.ID] = r.Count
	}
	return out, nil
}
func (s *MemoryStore) PendingReviewCounts(context.Context) (map[string]int, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := map[string]int{}
	for _, r := range s.reviews {
		if r.Status != ReviewPending {
			continue
		}
		seen := map[string]bool{}
		for _, a := range r.Performers {
			if !seen[a.ID] {
				out[a.ID]++
				seen[a.ID] = true
			}
		}
	}
	return out, nil
}
