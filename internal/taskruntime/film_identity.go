package taskruntime

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/leothevan2444/moji/internal/film"
)

// ValidateFilmTasks rejects an unmapped generation before any worker can run.
// The scan is bounded; it does not hydrate attachments or execution checkpoints.
func (s *RelationalTaskStore) ValidateFilmTasks(ctx context.Context) error {
	after := ""
	for {
		var rows []struct {
			ID       string         `db:"id"`
			Code     string         `db:"code"`
			Snapshot sql.NullString `db:"film_json"`
		}
		if err := s.core.Reader.SelectContext(ctx, &rows, `SELECT id,code,film_json FROM tasks WHERE id>? ORDER BY id LIMIT 256`, after); err != nil {
			return err
		}
		for _, row := range rows {
			var target film.Snapshot
			if !row.Snapshot.Valid || json.Unmarshal([]byte(row.Snapshot.String), &target) != nil || target.Validate() != nil || target.Endpoint != film.Endpoint(target.Endpoint) || film.Code(target.Code) != film.Code(row.Code) {
				return fmt.Errorf("task %s requires explicit StashBox film mapping before startup", row.ID)
			}
			after = row.ID
		}
		if len(rows) < 256 {
			return nil
		}
	}
}

func (s *RelationalTaskStore) FindByFilm(ctx context.Context, target film.Snapshot) (*Task, error) {
	t, err := s.read(ctx, s.core.Reader, " WHERE json_extract(film_json,'$.Endpoint')=? AND json_extract(film_json,'$.SceneID')=?", film.Endpoint(target.Endpoint), target.SceneID)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	return t, err
}
func (s *EventingTaskStore) FindByFilm(ctx context.Context, target film.Snapshot) (*Task, error) {
	if store, ok := s.store.(interface {
		FindByFilm(context.Context, film.Snapshot) (*Task, error)
	}); ok {
		return store.FindByFilm(ctx, target)
	}
	t, err := s.store.FindByCode(ctx, film.Code(target.Code))
	if err != nil || t == nil {
		return t, err
	}
	if t.Film == nil || t.Film.Key() != target.Key() {
		return nil, nil
	}
	return t, nil
}
func (s *Service) ExistingFilmTask(ctx context.Context, target film.Snapshot) (*Task, error) {
	if store, ok := s.store.(interface {
		FindByFilm(context.Context, film.Snapshot) (*Task, error)
	}); ok {
		t, err := store.FindByFilm(ctx, target)
		if err != nil || t != nil {
			return t, err
		}
	}
	t, err := s.store.FindByCode(ctx, film.Code(target.Code))
	if err != nil || t == nil {
		return t, err
	}
	if t.Film == nil || t.Film.Key() != target.Key() {
		return nil, ErrDuplicateCodeTask
	}
	return t, nil
}

// FilmTaskIDs returns only links for the requested visible film identities.
func (s *RelationalTaskStore) FilmTaskIDs(ctx context.Context, films []film.Snapshot) (map[string]string, error) {
	out := map[string]string{}
	for start := 0; start < len(films); start += 100 {
		var clauses []string
		var args []any
		for _, f := range films[start:min(start+100, len(films))] {
			clauses = append(clauses, `(?,?)`)
			args = append(args, film.Endpoint(f.Endpoint), f.SceneID)
		}
		var rows []struct{ ID, Endpoint, SceneID string }
		if err := s.core.Reader.SelectContext(ctx, &rows, `SELECT id,json_extract(film_json,'$.Endpoint') AS endpoint,json_extract(film_json,'$.SceneID') AS sceneid FROM tasks WHERE (json_extract(film_json,'$.Endpoint'),json_extract(film_json,'$.SceneID')) IN (`+strings.Join(clauses, ",")+`)`, args...); err != nil {
			return nil, err
		}
		for _, r := range rows {
			out[(film.Snapshot{Endpoint: r.Endpoint, SceneID: r.SceneID}).Key()] = r.ID
		}
	}
	return out, nil
}
func (s *EventingTaskStore) FilmTaskIDs(ctx context.Context, films []film.Snapshot) (map[string]string, error) {
	if provider, ok := s.store.(interface {
		FilmTaskIDs(context.Context, []film.Snapshot) (map[string]string, error)
	}); ok {
		return provider.FilmTaskIDs(ctx, films)
	}
	out := map[string]string{}
	for _, f := range films {
		task, err := s.FindByFilm(ctx, f)
		if err != nil {
			return nil, err
		}
		if task != nil {
			out[f.Key()] = task.ID
		}
	}
	return out, nil
}
func (s *Service) FilmTaskIDs(ctx context.Context, films []film.Snapshot) (map[string]string, error) {
	if provider, ok := s.store.(interface {
		FilmTaskIDs(context.Context, []film.Snapshot) (map[string]string, error)
	}); ok {
		return provider.FilmTaskIDs(ctx, films)
	}
	out := map[string]string{}
	for _, f := range films {
		task, err := s.ExistingFilmTask(ctx, f)
		if err != nil {
			return nil, err
		}
		if task != nil {
			out[f.Key()] = task.ID
		}
	}
	return out, nil
}
