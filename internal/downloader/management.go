package downloader

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/leothevan2444/moji/internal/taskruntime"
	"github.com/leothevan2444/moji/pkg/qbittorrent"
)

var ErrManagementUnavailable = errors.New("torrent management permission could not be verified")

// Revalidate at the side-effect boundary: neither a cached tag nor a tag alone
// grants permission to mutate an unrelated torrent.
func (s *Service) managedTorrent(ctx context.Context, hash string) (qbittorrent.Torrent, taskBinding, error) {
	ctx, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()
	torrents, err := s.client.GetTorrentList(ctx, &qbittorrent.TorrentListOptions{Hashes: []string{hash}})
	if err != nil {
		return qbittorrent.Torrent{}, taskBinding{}, err
	}
	var current qbittorrent.Torrent
	found := false
	for _, torrent := range torrents {
		if strings.EqualFold(torrent.Hash, hash) {
			found = true
			current = torrent
			if !taskruntime.HasManagedTorrentTag(torrent.Tags) {
				return qbittorrent.Torrent{}, taskBinding{}, taskruntime.ErrManagementTagMissing
			}
			break
		}
	}
	if !found {
		return qbittorrent.Torrent{}, taskBinding{}, ErrNotFound
	}
	bindings, err := s.taskBindings(ctx, []string{hash})
	if err != nil {
		return qbittorrent.Torrent{}, taskBinding{}, err
	}
	if bindings[hash].conflict {
		return qbittorrent.Torrent{}, taskBinding{}, ErrAssociationConflict
	}
	if bindings[hash].task == nil {
		return qbittorrent.Torrent{}, taskBinding{}, ErrUnassociatedTorrent
	}
	return current, bindings[hash], nil
}
