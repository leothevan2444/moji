package taskruntime

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/leothevan2444/moji/internal/film"
	"github.com/leothevan2444/moji/internal/storage"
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

// FilmTaskIDs reads requested identities in bounded JSON batches. Each batch
// scans task identities once instead of repeating a scan per small group.
func (s *RelationalTaskStore) FilmTaskIDs(ctx context.Context, films []film.Snapshot) (map[string]string, error) {
	out := map[string]string{}
	const batchSize = 1024
	for start := 0; start < len(films); start += batchSize {
		keys := make([][2]string, 0, min(batchSize, len(films)-start))
		for _, f := range films[start:min(start+batchSize, len(films))] {
			keys = append(keys, [2]string{film.Endpoint(f.Endpoint), f.SceneID})
		}
		raw, err := json.Marshal(keys)
		if err != nil {
			return nil, err
		}
		var rows []struct{ ID, Endpoint, SceneID string }
		if err = s.core.Reader.SelectContext(ctx, &rows, `SELECT id,json_extract(film_json,'$.Endpoint') AS endpoint,json_extract(film_json,'$.SceneID') AS sceneid FROM tasks WHERE (json_extract(film_json,'$.Endpoint'),json_extract(film_json,'$.SceneID')) IN (SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]') FROM json_each(?))`, string(raw)); err != nil {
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

// TaskFilmIdentity reads only the source needed for a missing cover, without
// hydrating a task's file plan, torrent attachments or selection report.
func TaskFilmIdentity(ctx context.Context, core *storage.Database, id string) (endpoint, sceneID string, err error) {
	err = core.Reader.QueryRowContext(ctx, `SELECT json_extract(film_json,'$.Endpoint'), json_extract(film_json,'$.SceneID') FROM tasks WHERE id=?`, id).Scan(&endpoint, &sceneID)
	if errors.Is(err, sql.ErrNoRows) {
		err = ErrTaskNotFound
	}
	return
}
