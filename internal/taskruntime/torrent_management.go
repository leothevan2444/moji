package taskruntime

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/leothevan2444/moji/pkg/qbittorrent"
)

var (
	ErrManagementTagMissing  = errors.New("torrent management tag is missing")
	ErrTorrentUnassociated   = errors.New("torrent is not associated with a Moji task")
	ErrManagedTorrentMissing = errors.New("managed torrent no longer exists")
)

// Read all torrent observations separately. Mutations and task-specific file
// access require both the explicit qB management tag and an exact core binding.
func (s *Service) managedTorrent(ctx context.Context, hash string, allowAbsent bool, expectedTaskID string) (*qbittorrent.Torrent, error) {
	if strings.TrimSpace(hash) == "" {
		return nil, ErrTorrentUnassociated
	}
	ctx, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()
	torrents, err := s.qbt.GetTorrentList(ctx, &qbittorrent.TorrentListOptions{Hashes: []string{strings.ToLower(hash)}})
	if err != nil {
		return nil, err
	}
	var matched *qbittorrent.Torrent
	for _, torrent := range torrents {
		if !strings.EqualFold(torrent.Hash, hash) {
			continue
		}
		matched = &torrent
		if !HasManagedTorrentTag(torrent.Tags) {
			return nil, ErrManagementTagMissing
		}
		break
	}
	if matched == nil && !allowAbsent {
		return nil, ErrManagedTorrentMissing
	}
	tasks, err := downloaderTasksByHashes(ctx, s.store, []string{hash})
	if err != nil {
		return nil, err
	}
	if len(tasks) == 0 {
		return nil, ErrTorrentUnassociated
	}
	if len(tasks) != 1 || (expectedTaskID != "" && tasks[0].ID != expectedTaskID) {
		return nil, ErrDuplicateTorrentTask
	}
	return matched, nil
}

type managedTorrentFiles struct {
	service *Service
	client  TorrentFileClient
}

func (c managedTorrentFiles) GetTorrentContents(ctx context.Context, hash string, indices []string) ([]qbittorrent.TorrentContentFile, error) {
	if _, err := c.service.managedTorrent(ctx, hash, false, ""); err != nil {
		return nil, err
	}
	return c.client.GetTorrentContents(ctx, hash, indices)
}
func (c managedTorrentFiles) SetTorrentFilePriority(ctx context.Context, hash string, indices []int, priority qbittorrent.TorrentFilePriority) error {
	if _, err := c.service.managedTorrent(ctx, hash, false, ""); err != nil {
		return err
	}
	return c.client.SetTorrentFilePriority(ctx, hash, indices, priority)
}
func (c managedTorrentFiles) PauseTorrents(ctx context.Context, hashes []string) error {
	for _, hash := range hashes {
		if _, err := c.service.managedTorrent(ctx, hash, false, ""); err != nil {
			return err
		}
	}
	return c.client.PauseTorrents(ctx, hashes)
}
func (c managedTorrentFiles) ResumeTorrents(ctx context.Context, hashes []string) error {
	for _, hash := range hashes {
		if _, err := c.service.managedTorrent(ctx, hash, false, ""); err != nil {
			return err
		}
	}
	return c.client.ResumeTorrents(ctx, hashes)
}
