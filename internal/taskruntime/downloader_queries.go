package taskruntime

import (
	"context"
	"database/sql"
	"errors"
	"strings"

	"github.com/jmoiron/sqlx"
)

const downloaderBindingsSQL = `SELECT t.id,t.source,t.code,t.stage,t.stage_status,t.created_at,t.updated_at,d.torrent_hash,d.torrent_identity_hash,i.transfer_action,i.moji_source_path,i.moji_transfer_path
 FROM (SELECT task_id FROM task_downloads WHERE torrent_hash IN (?)
 UNION SELECT task_id FROM task_downloads WHERE torrent_hash='' AND torrent_identity_hash IN (?)) matched
 JOIN tasks t ON t.id=matched.task_id JOIN task_downloads d ON d.task_id=t.id JOIN task_ingest i ON i.task_id=t.id`

// DownloaderTasksByHashes reads only requested bindings, in bounded batches.
// Query downloads first so historical tasks and their large attachments are not scanned.
func (s *RelationalTaskStore) DownloaderTasksByHashes(ctx context.Context, hashes []string) ([]*Task, error) {
	keys := make([]string, 0, len(hashes)*2)
	seen := map[string]bool{}
	for _, hash := range hashes {
		for _, key := range []string{strings.ToLower(strings.TrimSpace(hash)), normalizeInfoHash(hash)} {
			if key != "" && !seen[key] {
				keys = append(keys, key)
				seen[key] = true
			}
		}
	}
	tasks := []*Task{}
	loaded := map[string]bool{}
	for start := 0; start < len(keys); start += 128 {
		end := start + 128
		if end > len(keys) {
			end = len(keys)
		}
		query, args, err := sqlx.In(downloaderBindingsSQL, keys[start:end], keys[start:end])
		if err != nil {
			return nil, err
		}
		var rows []sqliteTaskRow
		if err = s.core.Reader.SelectContext(ctx, &rows, query, args...); err != nil {
			return nil, err
		}
		for _, row := range rows {
			if loaded[row.ID] {
				continue
			}
			loaded[row.ID] = true
			task, err := row.toTask()
			if err != nil {
				return nil, err
			}
			tasks = append(tasks, s.overlay(task))
		}
	}
	return tasks, nil
}

type downloaderHashProvider interface {
	DownloaderTasksByHashes(context.Context, []string) ([]*Task, error)
}

func downloaderTasksByHashes(ctx context.Context, store TaskStore, hashes []string) ([]*Task, error) {
	if provider, ok := store.(downloaderHashProvider); ok {
		return provider.DownloaderTasksByHashes(ctx, hashes)
	}
	// In-memory and legacy stores are used by tests and offline import paths.
	requested := map[string]bool{}
	for _, hash := range hashes {
		requested[normalizeInfoHash(hash)] = true
	}
	tasks, err := store.List(ctx)
	if err != nil {
		return nil, err
	}
	out := []*Task{}
	for _, task := range tasks {
		hash := normalizeInfoHash(firstNonEmpty([]string{task.TorrentHash, task.TorrentIdentityHash}))
		if hash != "" && requested[hash] {
			out = append(out, task)
		}
	}
	return out, nil
}
func (s *EventingTaskStore) DownloaderTasksByHashes(ctx context.Context, hashes []string) ([]*Task, error) {
	return downloaderTasksByHashes(ctx, s.store, hashes)
}
func (s *Service) DownloaderTasksByHashes(ctx context.Context, hashes []string) ([]*Task, error) {
	return downloaderTasksByHashes(ctx, s.store, hashes)
}

// DownloaderTaskHash resolves a task detail source without loading its file plan
// and attachments on each downloader refresh.
func (s *RelationalTaskStore) DownloaderTaskHash(ctx context.Context, id string) (string, error) {
	var hash string
	err := s.core.Reader.GetContext(ctx, &hash, `SELECT coalesce(nullif(d.torrent_hash,''),d.torrent_identity_hash,'') FROM tasks t LEFT JOIN task_downloads d ON d.task_id=t.id WHERE t.id=?`, id)
	if errors.Is(err, sql.ErrNoRows) {
		return "", ErrTaskNotFound
	}
	return hash, err
}
func downloaderTaskHash(ctx context.Context, store TaskStore, id string) (string, error) {
	if provider, ok := store.(interface {
		DownloaderTaskHash(context.Context, string) (string, error)
	}); ok {
		return provider.DownloaderTaskHash(ctx, id)
	}
	task, err := store.Find(ctx, id)
	if err != nil {
		return "", err
	}
	return firstNonEmpty([]string{task.TorrentHash, task.TorrentIdentityHash}), nil
}
func (s *EventingTaskStore) DownloaderTaskHash(ctx context.Context, id string) (string, error) {
	return downloaderTaskHash(ctx, s.store, id)
}
func (s *Service) DownloaderTaskHash(ctx context.Context, id string) (string, error) {
	return downloaderTaskHash(ctx, s.store, id)
}
