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

// ManagedTorrentCheck configures verification of qB management tag and task ownership.
type ManagedTorrentCheck struct {
	Hash           string
	AllowAbsent    bool
	ExpectedTaskID string
	LookupTasks    func(context.Context, string) ([]*Task, error)
}

type ManagedTorrentResult struct {
	Torrent *qbittorrent.Torrent
	Task    *Task
}

// VerifyManagedTorrent checks both the qB management tag and unique core task binding.
func VerifyManagedTorrent(ctx context.Context, client TorrentLister, check ManagedTorrentCheck) (ManagedTorrentResult, error) {
	hash := strings.ToLower(strings.TrimSpace(check.Hash))
	if hash == "" {
		return ManagedTorrentResult{}, ErrTorrentUnassociated
	}
	lookupCtx, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()
	torrents, err := client.GetTorrentList(lookupCtx, &qbittorrent.TorrentListOptions{Hashes: []string{hash}})
	if err != nil {
		return ManagedTorrentResult{}, err
	}
	var matched *qbittorrent.Torrent
	for _, torrent := range torrents {
		if !strings.EqualFold(torrent.Hash, hash) {
			continue
		}
		candidate := torrent
		matched = &candidate
		if !HasManagedTorrentTag(torrent.Tags) {
			return ManagedTorrentResult{}, ErrManagementTagMissing
		}
		break
	}
	if matched == nil && !check.AllowAbsent {
		return ManagedTorrentResult{}, ErrManagedTorrentMissing
	}
	task, err := verifyManagedTaskBinding(lookupCtx, hash, check.ExpectedTaskID, check.LookupTasks)
	if err != nil {
		return ManagedTorrentResult{}, err
	}
	return ManagedTorrentResult{Torrent: matched, Task: task}, nil
}

func verifyManagedTaskBinding(ctx context.Context, hash, expectedTaskID string, lookup func(context.Context, string) ([]*Task, error)) (*Task, error) {
	if lookup == nil {
		return nil, ErrTorrentUnassociated
	}
	tasks, err := lookup(ctx, hash)
	if err != nil {
		return nil, err
	}
	unique := uniqueTasksByID(tasks)
	if len(unique) == 0 {
		return nil, ErrTorrentUnassociated
	}
	if len(unique) != 1 || (expectedTaskID != "" && unique[0].ID != expectedTaskID) {
		return nil, ErrDuplicateTorrentTask
	}
	return unique[0], nil
}

func uniqueTasksByID(tasks []*Task) []*Task {
	seen := make(map[string]struct{}, len(tasks))
	unique := make([]*Task, 0, len(tasks))
	for _, task := range tasks {
		if task == nil {
			continue
		}
		if _, exists := seen[task.ID]; exists {
			continue
		}
		seen[task.ID] = struct{}{}
		unique = append(unique, task)
	}
	return unique
}

// Read all torrent observations separately. Mutations and task-specific file
// access require both the explicit qB management tag and an exact core binding.
func (s *Service) managedTorrent(ctx context.Context, hash string, allowAbsent bool, expectedTaskID string) (*qbittorrent.Torrent, error) {
	result, err := VerifyManagedTorrent(ctx, s.qbt, ManagedTorrentCheck{
		Hash:           hash,
		AllowAbsent:    allowAbsent,
		ExpectedTaskID: expectedTaskID,
		LookupTasks: func(lookupCtx context.Context, targetHash string) ([]*Task, error) {
			return downloaderTasksByHashes(lookupCtx, s.store, []string{targetHash})
		},
	})
	if err != nil {
		return nil, err
	}
	return result.Torrent, nil
}

func (s *Service) verifyObservedManagedTorrent(ctx context.Context, torrent *qbittorrent.Torrent, expectedTaskID string) error {
	if torrent == nil {
		return ErrTorrentUnassociated
	}
	hash := normalizeInfoHash(torrent.Hash)
	if hash == "" {
		return ErrTorrentUnassociated
	}
	if !HasManagedTorrentTag(torrent.Tags) {
		return ErrManagementTagMissing
	}
	_, err := verifyManagedTaskBinding(ctx, hash, expectedTaskID, func(lookupCtx context.Context, targetHash string) ([]*Task, error) {
		return downloaderTasksByHashes(lookupCtx, s.store, []string{targetHash})
	})
	return err
}

func (s *Service) getObservedTorrentContents(ctx context.Context, hash string, torrent *qbittorrent.Torrent, expectedTaskID string) ([]qbittorrent.TorrentContentFile, error) {
	if torrent == nil {
		client, err := s.torrentFiles()
		if err != nil {
			return nil, err
		}
		return client.GetTorrentContents(ctx, hash, nil)
	}
	client, ok := s.qbt.(TorrentFileClient)
	if !ok {
		return nil, errors.New("qBittorrent file-selection API is unavailable")
	}
	if err := s.verifyObservedManagedTorrent(ctx, torrent, expectedTaskID); err != nil {
		return nil, err
	}
	return client.GetTorrentContents(ctx, torrent.Hash, nil)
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
