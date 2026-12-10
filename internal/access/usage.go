package access

import (
	"context"
	"sync"
	"time"

	"github.com/jmoiron/sqlx"
	"github.com/leothevan2444/moji/internal/storage"
)

type UsageStore interface {
	Record(context.Context, string, time.Time) error
	LastUsed(context.Context, []string) (map[string]time.Time, error)
	Delete(context.Context, string) error
}
type MemoryUsageStore struct {
	mu     sync.Mutex
	values map[string]time.Time
}

func NewMemoryUsageStore() *MemoryUsageStore {
	return &MemoryUsageStore{values: map[string]time.Time{}}
}
func (s *MemoryUsageStore) Record(_ context.Context, id string, at time.Time) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if at.After(s.values[id]) {
		s.values[id] = at
	}
	return nil
}
func (s *MemoryUsageStore) LastUsed(_ context.Context, ids []string) (map[string]time.Time, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := map[string]time.Time{}
	for _, id := range ids {
		if v, ok := s.values[id]; ok {
			out[id] = v
		}
	}
	return out, nil
}
func (s *MemoryUsageStore) Delete(_ context.Context, id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.values, id)
	return nil
}

type SQLiteUsageStore struct{ db *storage.Database }

func NewSQLiteUsageStore(db *storage.Database) *SQLiteUsageStore { return &SQLiteUsageStore{db: db} }
func (s *SQLiteUsageStore) Record(ctx context.Context, id string, at time.Time) error {
	return s.db.WithWrite(ctx, func(tx *sqlx.Tx) error {
		_, err := tx.ExecContext(ctx, `INSERT INTO api_key_usage(key_id,last_used_at) VALUES(?,?) ON CONFLICT(key_id) DO UPDATE SET last_used_at=excluded.last_used_at WHERE excluded.last_used_at>api_key_usage.last_used_at`, id, at.UnixMilli())
		return err
	})
}
func (s *SQLiteUsageStore) LastUsed(ctx context.Context, ids []string) (map[string]time.Time, error) {
	out := map[string]time.Time{}
	if len(ids) == 0 {
		return out, nil
	}
	q, args, err := sqlx.In(`SELECT key_id,last_used_at FROM api_key_usage WHERE key_id IN (?)`, ids)
	if err != nil {
		return nil, err
	}
	var rows []struct {
		ID string `db:"key_id"`
		At int64  `db:"last_used_at"`
	}
	if err := s.db.Reader.SelectContext(ctx, &rows, q, args...); err != nil {
		return nil, err
	}
	for _, row := range rows {
		out[row.ID] = time.UnixMilli(row.At).UTC()
	}
	return out, nil
}
func (s *SQLiteUsageStore) Delete(ctx context.Context, id string) error {
	return s.db.WithWrite(ctx, func(tx *sqlx.Tx) error {
		_, err := tx.ExecContext(ctx, `DELETE FROM api_key_usage WHERE key_id=?`, id)
		return err
	})
}
