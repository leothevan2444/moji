package storage

import (
	"context"
	"database/sql"
	"fmt"
	"strings"

	"github.com/jmoiron/sqlx"
)

// TableExists reports whether the named table exists in SQLite.
func TableExists(q sqlx.ExtContext, table string) (bool, error) {
	var count int
	if err := sqlx.GetContext(context.Background(), q, &count, `SELECT COUNT(1) FROM sqlite_master WHERE type = 'table' AND name = ?`, table); err != nil {
		return false, err
	}
	return count > 0, nil
}

// ColumnExists reports whether column exists on the given SQLite table.
func ColumnExists(q sqlx.QueryerContext, table, column string) (bool, error) {
	rows, err := q.QueryxContext(context.Background(), fmt.Sprintf("PRAGMA table_info(%s)", table))
	if err != nil {
		return false, err
	}
	defer rows.Close()

	for rows.Next() {
		var (
			cid        int
			name       string
			dataType   string
			notNull    int
			defaultVal any
			pk         int
		)
		if err := rows.Scan(&cid, &name, &dataType, &notNull, &defaultVal, &pk); err != nil {
			return false, err
		}
		if name == column {
			return true, nil
		}
	}
	if err := rows.Err(); err != nil {
		return false, err
	}
	return false, nil
}

// NullableStringParam returns nil when value is blank, otherwise the trimmed string.
func NullableStringParam(value string) any {
	trimmed := strings.TrimSpace(value)
	if trimmed == "" {
		return nil
	}
	return trimmed
}

// NullableStringValue returns the underlying string or "" when NULL.
func NullableStringValue(value sql.NullString) string {
	if !value.Valid {
		return ""
	}
	return value.String
}

// WithWrite executes work inside the managed Database writer when owner is non-nil,
// or falls back to a standalone transaction on db.
func WithWrite(ctx context.Context, owner *Database, db *sqlx.DB, work func(*sqlx.Tx) error) error {
	if owner != nil {
		return owner.WithWrite(ctx, work)
	}
	tx, err := db.BeginTxx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err := work(tx); err != nil {
		return err
	}
	return tx.Commit()
}
