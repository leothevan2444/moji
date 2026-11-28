package subscription

import (
	"context"
	"encoding/json"
	"github.com/jmoiron/sqlx"
	"time"
)

type releaseHistoryStore interface {
	ListReleaseHistory(context.Context) ([]releaseHistory, error)
	PutReleaseHistory(context.Context, []releaseHistory) error
}

func cloneHistory(r releaseHistory) releaseHistory {
	r.Film = nil
	r.Performers = append([]ReviewPerformer(nil), r.Performers...)
	r.PerformerNames = append([]string(nil), r.PerformerNames...)
	r.NextRetryAt = copyTime(r.NextRetryAt)
	return r
}
func (s *MemoryStore) ListReleaseHistory(context.Context) ([]releaseHistory, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := []releaseHistory{}
	for _, r := range s.releaseHistory {
		out = append(out, cloneHistory(r))
	}
	return out, nil
}
func (s *MemoryStore) PutReleaseHistory(_ context.Context, rows []releaseHistory) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.releaseHistory == nil {
		s.releaseHistory = map[string]releaseHistory{}
	}
	for _, r := range rows {
		s.releaseHistory[r.Key] = cloneHistory(r)
	}
	return nil
}

// Details contains only processing information absent from the normalized entity columns.
type historyDetails struct {
	SceneID, ImageURL  string
	Error, FailureCode string
	RetryAttempts      int
	NextRetryAt        *time.Time
	Performers         []ReviewPerformer
}

func (s *SQLiteStore) ListReleaseHistory(ctx context.Context) ([]releaseHistory, error) {
	return s.listHistory(ctx, "ORDER BY release_key")
}
func (s *SQLiteStore) listHistory(ctx context.Context, suffix string, args ...any) ([]releaseHistory, error) {
	var rows []struct {
		sqliteReleaseRow
		Details string `db:"processing_json"`
	}
	err := s.db.SelectContext(ctx, &rows, `SELECT release_key,status,source,title,code,release_date,url,task_id,performer_count,performer_names,classification,decision,decision_reason,seen_at,processing_json FROM subscription_release_entities `+suffix, args...)
	if err != nil {
		return nil, err
	}
	out := make([]releaseHistory, 0, len(rows))
	for _, row := range rows {
		status, base, err := row.toRecordedRelease()
		if err != nil {
			return nil, err
		}
		var d historyDetails
		if err = json.Unmarshal([]byte(row.Details), &d); err != nil {
			return nil, err
		}
		state := historyPending
		switch {
		case status == "processed" && base.TaskID != "":
			state = historyDownloaded
		case status == "processed":
			state = historyInLibrary
		case status == "failed":
			state = historyFailed
		case base.Decision == ReleaseDecisionBlocked:
			state = historySkipped
		}
		out = append(out, releaseHistory{RecordedRelease: base, SceneID: d.SceneID, ImageURL: d.ImageURL, Status: state, Error: d.Error, FailureCode: d.FailureCode, RetryAttempts: d.RetryAttempts, NextRetryAt: d.NextRetryAt, Performers: d.Performers})
	}
	return out, nil
}
func (s *SQLiteStore) PutReleaseHistory(ctx context.Context, rows []releaseHistory) error {
	return s.withWrite(ctx, func(tx *sqlx.Tx) error { return s.putHistoryTx(ctx, tx, rows) })
}
func (s *SQLiteStore) putHistoryTx(ctx context.Context, tx *sqlx.Tx, rows []releaseHistory) error {
	for _, r := range rows {
		status := "pending"
		if r.Status == historyDownloaded || r.Status == historyInLibrary {
			status = "processed"
		} else if r.Status == historyFailed {
			status = "failed"
		}
		id, err := upsertReleaseEntity(ctx, tx, status, r.RecordedRelease, time.Now().UTC(), true)
		if err != nil {
			return err
		}
		d := historyDetails{SceneID: r.SceneID, ImageURL: r.ImageURL, Error: r.Error, FailureCode: r.FailureCode, RetryAttempts: r.RetryAttempts, NextRetryAt: r.NextRetryAt, Performers: r.Performers}
		raw, err := json.Marshal(d)
		if err != nil {
			return err
		}
		if _, err = tx.ExecContext(ctx, `UPDATE subscription_release_entities SET processing_json=? WHERE id=? AND processing_json IS NOT ?`, string(raw), id, string(raw)); err != nil {
			return err
		}
	}
	return nil
}
