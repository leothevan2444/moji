package downloader

import (
	"context"
	"errors"
	"strings"

	"github.com/leothevan2444/moji/internal/taskruntime"
	"github.com/leothevan2444/moji/pkg/qbittorrent"
)

var ErrManagementUnavailable = errors.New("torrent management permission could not be verified")

// Revalidate at the side-effect boundary: neither a cached tag nor a tag alone
// grants permission to mutate an unrelated torrent.
func (s *Service) managedTorrent(ctx context.Context, hash string) (qbittorrent.Torrent, taskBinding, error) {
	result, err := taskruntime.VerifyManagedTorrent(ctx, s.client, taskruntime.ManagedTorrentCheck{
		Hash:        hash,
		LookupTasks: s.tasksForHash,
	})
	if err != nil {
		switch {
		case errors.Is(err, taskruntime.ErrManagedTorrentMissing):
			return qbittorrent.Torrent{}, taskBinding{}, ErrNotFound
		case errors.Is(err, taskruntime.ErrDuplicateTorrentTask):
			return qbittorrent.Torrent{}, taskBinding{}, ErrAssociationConflict
		default:
			return qbittorrent.Torrent{}, taskBinding{}, err
		}
	}
	return *result.Torrent, taskBinding{task: result.Task}, nil
}

func (s *Service) tasksForHash(ctx context.Context, hash string) ([]*taskruntime.Task, error) {
	tasks, err := s.lookupTasksByHashes(ctx, []string{hash})
	if err != nil {
		return nil, err
	}
	target := strings.ToLower(strings.TrimSpace(hash))
	matched := make([]*taskruntime.Task, 0, 1)
	for _, task := range tasks {
		if taskHash(task) == target {
			matched = append(matched, task)
		}
	}
	return matched, nil
}
