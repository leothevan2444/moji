package stats

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"github.com/jmoiron/sqlx"
	"github.com/leothevan2444/moji/internal/storage"
)

type LibrarySample struct {
	Date                  string  `db:"sampled_on"`
	SceneCount            int     `db:"scene_count"`
	ScenesBytes           int64   `db:"scenes_bytes"`
	ScenesDurationSeconds float64 `db:"scenes_duration_seconds"`
	PerformerCount        int     `db:"performer_count"`
	SampledAt             string  `db:"sampled_at"`
}

type LibrarySampleRange struct {
	FirstSampledOn *string
	Samples        []LibrarySample
}

type LibrarySampleStore struct {
	db *storage.Database
}

func NewLibrarySampleStore(core *storage.Database) *LibrarySampleStore {
	return &LibrarySampleStore{db: core}
}

func (s *LibrarySampleStore) Upsert(ctx context.Context, sample LibrarySample) error {
	if s == nil || s.db == nil {
		return errors.New("stats: library sample store unavailable")
	}
	if sample.Date == "" {
		return errors.New("stats: sample date is required")
	}
	if sample.SampledAt == "" {
		sample.SampledAt = time.Now().UTC().Format(time.RFC3339Nano)
	}
	return s.db.WithWrite(ctx, func(tx *sqlx.Tx) error {
		_, err := tx.ExecContext(ctx, `INSERT INTO stash_library_samples(sampled_on,scene_count,scenes_bytes,scenes_duration_seconds,performer_count,sampled_at)
VALUES(?,?,?,?,?,?)
ON CONFLICT(sampled_on) DO UPDATE SET
 scene_count=excluded.scene_count,
 scenes_bytes=excluded.scenes_bytes,
 scenes_duration_seconds=excluded.scenes_duration_seconds,
 performer_count=excluded.performer_count,
 sampled_at=excluded.sampled_at
WHERE scene_count!=excluded.scene_count
 OR scenes_bytes!=excluded.scenes_bytes
 OR scenes_duration_seconds!=excluded.scenes_duration_seconds
 OR performer_count!=excluded.performer_count`,
			sample.Date, max(0, sample.SceneCount), max(int64(0), sample.ScenesBytes), max(0.0, sample.ScenesDurationSeconds), max(0, sample.PerformerCount), sample.SampledAt)
		return err
	})
}

func (s *LibrarySampleStore) Range(ctx context.Context, fromDate, toDate string) (LibrarySampleRange, error) {
	result := LibrarySampleRange{Samples: []LibrarySample{}}
	if s == nil || s.db == nil {
		return result, errors.New("stats: library sample store unavailable")
	}
	tx, err := s.db.Reader.BeginTxx(ctx, &sql.TxOptions{ReadOnly: true})
	if err != nil {
		return result, err
	}
	defer tx.Rollback()

	var first sql.NullString
	if err := tx.GetContext(ctx, &first, `SELECT MIN(sampled_on) FROM stash_library_samples`); err != nil {
		return result, err
	}
	if first.Valid && first.String != "" {
		v := first.String
		result.FirstSampledOn = &v
	}

	var rows []LibrarySample
	if err := tx.SelectContext(ctx, &rows, `SELECT sampled_on,scene_count,scenes_bytes,scenes_duration_seconds,performer_count,sampled_at FROM stash_library_samples WHERE sampled_on>=? AND sampled_on<=? ORDER BY sampled_on ASC`, fromDate, toDate); err != nil {
		return result, err
	}
	if len(rows) > 0 {
		result.Samples = rows
	}
	if err := tx.Commit(); err != nil {
		return LibrarySampleRange{Samples: []LibrarySample{}}, err
	}
	return result, nil
}
