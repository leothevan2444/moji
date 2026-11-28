package subscription

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"

	"github.com/jmoiron/sqlx"
)

func (s *SQLiteStore) saveTypedCheckRun(ctx context.Context, run CheckRun) error {
	return s.withWrite(ctx, func(tx *sqlx.Tx) error {
		var version int
		err := tx.GetContext(ctx, &version, "SELECT payload_version FROM subscription_check_runs WHERE id=?", run.ID)
		if err == nil && version != 1 {
			return errors.New("subscription: unsupported check payload version")
		}
		if err != nil && !errors.Is(err, sql.ErrNoRows) {
			return err
		}
		if _, err := tx.ExecContext(ctx, `INSERT INTO subscription_check_runs(id,trigger,scope,status,started_at,finished_at,error) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET status=excluded.status,finished_at=excluded.finished_at,error=excluded.error WHERE status IS NOT excluded.status OR finished_at IS NOT excluded.finished_at OR error IS NOT excluded.error`, run.ID, run.Trigger, run.Scope, run.Status, formatTimestamp(run.StartedAt), formatOptionalTimestamp(run.FinishedAt), run.Error); err != nil {
			return err
		}
		// Check item order is fixed at admission; changes indicate corrupt/stale input.
		var existing []string
		if err := tx.SelectContext(ctx, &existing, "SELECT performer_id FROM subscription_check_items WHERE run_id=? ORDER BY position", run.ID); err != nil {
			return err
		}
		if len(existing) > 0 {
			if len(existing) != len(run.Items) {
				return errors.New("subscription: check membership changed after admission")
			}
			for i, item := range run.Items {
				if existing[i] != item.PerformerID {
					return errors.New("subscription: check membership changed after admission")
				}
			}
		}
		for position, item := range run.Items {
			var details any
			if item.Details != nil {
				raw, err := json.Marshal(item.Details)
				if err != nil {
					return err
				}
				details = string(raw)
			}
			_, err := tx.ExecContext(ctx, `INSERT INTO subscription_check_items(run_id,performer_id,name,position,status,started_at,finished_at,error,details_json) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(run_id,performer_id) DO UPDATE SET name=excluded.name,status=excluded.status,started_at=excluded.started_at,finished_at=excluded.finished_at,error=excluded.error,details_json=excluded.details_json WHERE name IS NOT excluded.name OR status IS NOT excluded.status OR started_at IS NOT excluded.started_at OR finished_at IS NOT excluded.finished_at OR error IS NOT excluded.error OR details_json IS NOT excluded.details_json`, run.ID, item.PerformerID, item.Name, position, item.Status, formatOptionalTimestamp(item.StartedAt), formatOptionalTimestamp(item.FinishedAt), item.Error, details)
			if err != nil {
				return err
			}
		}
		// Retain admitted/incomplete work and the latest scheduled run.
		_, err = tx.ExecContext(ctx, `DELETE FROM subscription_check_runs WHERE status!='RUNNING' AND id NOT IN(SELECT id FROM subscription_check_runs ORDER BY started_at DESC LIMIT ?) AND id NOT IN(SELECT id FROM subscription_check_runs WHERE trigger='SCHEDULED' ORDER BY started_at DESC LIMIT 1)`, checkHistoryLimit)
		return err
	})
}
func (s *SQLiteStore) loadTypedCheckRuns(ctx context.Context) ([]CheckRun, error) {
	type header struct {
		Version                           int `db:"payload_version"`
		ID, Trigger, Scope, Status, Error string
		StartedAt                         string         `db:"started_at"`
		FinishedAt                        sql.NullString `db:"finished_at"`
	}
	var headers []header
	if err := s.db.SelectContext(ctx, &headers, `SELECT id,trigger,scope,status,error,started_at,finished_at,payload_version FROM subscription_check_runs ORDER BY started_at DESC,id`); err != nil {
		return nil, err
	}
	type itemRow struct {
		Details             sql.NullString `db:"details_json"`
		RunID               string         `db:"run_id"`
		PerformerID         string         `db:"performer_id"`
		Name, Status, Error string
		StartedAt           sql.NullString `db:"started_at"`
		FinishedAt          sql.NullString `db:"finished_at"`
	}
	var items []itemRow
	if err := s.db.SelectContext(ctx, &items, `SELECT run_id,performer_id,name,status,error,started_at,finished_at,details_json FROM subscription_check_items ORDER BY run_id,position`); err != nil {
		return nil, err
	}
	byRun := map[string][]CheckItem{}
	for _, row := range items {
		started, err := parseOptionalTimestamp(row.StartedAt)
		if err != nil {
			return nil, err
		}
		finished, err := parseOptionalTimestamp(row.FinishedAt)
		if err != nil {
			return nil, err
		}
		var details *CheckDetails
		if row.Details.Valid {
			details = &CheckDetails{}
			if err := json.Unmarshal([]byte(row.Details.String), details); err != nil {
				return nil, err
			}
			if details.Version != 1 {
				return nil, errors.New("subscription: unsupported check details version")
			}
		}
		byRun[row.RunID] = append(byRun[row.RunID], CheckItem{PerformerID: row.PerformerID, Name: row.Name, Status: row.Status, Error: row.Error, StartedAt: started, FinishedAt: finished, Details: details})
	}
	out := make([]CheckRun, 0, len(headers))
	for _, row := range headers {
		if row.Version != 1 {
			return nil, errors.New("subscription: unsupported check payload version")
		}
		started, err := parseTimestamp(row.StartedAt)
		if err != nil {
			return nil, err
		}
		finished, err := parseOptionalTimestamp(row.FinishedAt)
		if err != nil {
			return nil, err
		}
		out = append(out, CheckRun{ID: row.ID, Trigger: row.Trigger, Scope: row.Scope, Status: row.Status, Error: row.Error, StartedAt: started, FinishedAt: finished, Items: byRun[row.ID]})
	}
	return out, nil
}
