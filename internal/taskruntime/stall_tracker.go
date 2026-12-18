package taskruntime

import (
	"context"
	"strings"
	"sync"
	"time"

	"github.com/leothevan2444/moji/internal/storage"
	"github.com/leothevan2444/moji/pkg/qbittorrent"
)

const (
	stallMinProgressBytes        int64 = 256 * 1024
	stallObservationGapLimit           = 60 * time.Second
	stallCheckpointInterval            = 15 * time.Minute
	stallProgressPersistInterval       = 5 * time.Minute
)

type stallPersistRecord struct {
	TaskID             string
	ProgressBytes      int64
	AccumulatedSeconds int64
	SegmentStartedAt   *string
	LastObservedAt     *string
	ObservedAt         string
}

type stallObservationStore interface {
	LoadStallObservation(taskID string) (storage.TaskObservation, bool)
	SaveStallObservation(record stallPersistRecord)
}

type stallEntry struct {
	torrentHash        string
	progressBytes      int64
	accumulatedSeconds int64
	segmentStartedAt   time.Time
	lastObservedAt     time.Time
	lastPersistedAt    time.Time
}

type stallTracker struct {
	mu      sync.RWMutex
	entries map[string]*stallEntry
}

func newStallTracker() *stallTracker {
	return &stallTracker{entries: make(map[string]*stallEntry)}
}

func isStallCountingState(state qbittorrent.TorrentState) bool {
	switch state {
	case qbittorrent.TorrentStateStalledDL,
		qbittorrent.TorrentStateMetaDL,
		qbittorrent.TorrentStateForcedMetaDL,
		qbittorrent.TorrentStateDownloading,
		qbittorrent.TorrentStateForcedDL:
		return true
	default:
		return false
	}
}

func (e *stallEntry) toPersistRecord(taskID string, now time.Time) stallPersistRecord {
	record := stallPersistRecord{
		TaskID:             taskID,
		ProgressBytes:      e.progressBytes,
		AccumulatedSeconds: max(0, e.accumulatedSeconds),
		ObservedAt:         formatDurableTime(now),
	}
	if !e.segmentStartedAt.IsZero() {
		started := formatDurableTime(e.segmentStartedAt)
		last := e.lastObservedAt
		if last.Before(e.segmentStartedAt) {
			last = e.segmentStartedAt
		}
		observed := formatDurableTime(last)
		record.SegmentStartedAt = &started
		record.LastObservedAt = &observed
	}
	return record
}

func (e *stallEntry) settleActiveSegment() bool {
	if e.segmentStartedAt.IsZero() {
		return false
	}
	end := e.lastObservedAt
	if end.Before(e.segmentStartedAt) {
		end = e.segmentStartedAt
	}
	if delta := end.Sub(e.segmentStartedAt); delta > 0 {
		e.accumulatedSeconds += int64(delta / time.Second)
	}
	e.segmentStartedAt = time.Time{}
	e.lastObservedAt = time.Time{}
	return true
}

func persistedStallSeconds(obs storage.TaskObservation) (int64, bool) {
	accumulated := max(0, obs.StallAccumulatedSeconds)
	hasStaleSegment := false
	if obs.StallSegmentStartedAt != nil {
		hasStaleSegment = true
		if obs.StallLastObservedAt != nil {
			start, errStart := time.Parse(time.RFC3339Nano, *obs.StallSegmentStartedAt)
			last, errLast := time.Parse(time.RFC3339Nano, *obs.StallLastObservedAt)
			if errStart == nil && errLast == nil && last.After(start) {
				accumulated += int64(last.Sub(start) / time.Second)
			}
		}
	}
	return max(0, accumulated), hasStaleSegment
}

func (t *stallTracker) ensureLoadedLocked(taskID, torrentHash string, currentCompleted int64, loader func(string) (storage.TaskObservation, bool)) (*stallEntry, bool) {
	if entry, ok := t.entries[taskID]; ok {
		return entry, false
	}
	entry := &stallEntry{torrentHash: torrentHash}
	if loader != nil {
		if obs, ok := loader(taskID); ok && (obs.DownloadProgressBytes > 0 || obs.StallAccumulatedSeconds > 0 || obs.StallSegmentStartedAt != nil || obs.StallLastObservedAt != nil) {
			entry.progressBytes = obs.DownloadProgressBytes
			accumulated, hasStaleSegment := persistedStallSeconds(obs)
			entry.accumulatedSeconds = accumulated
			t.entries[taskID] = entry
			return entry, hasStaleSegment
		}
	}
	entry.progressBytes = currentCompleted
	t.entries[taskID] = entry
	return entry, false
}

func (t *stallTracker) Observe(task *Task, torrent qbittorrent.Torrent, exists bool, now time.Time, loader func(string) (storage.TaskObservation, bool)) (bool, stallPersistRecord) {
	if task == nil || task.ID == "" {
		return false, stallPersistRecord{}
	}
	t.mu.Lock()
	defer t.mu.Unlock()

	if task.Stage != TaskStageDownloading || task.Progress >= 1 || task.RestartStateJSON != "" {
		entry, ok := t.entries[task.ID]
		if ok {
			delete(t.entries, task.ID)
			if entry.accumulatedSeconds > 0 || !entry.segmentStartedAt.IsZero() || entry.progressBytes > 0 {
				return true, stallPersistRecord{TaskID: task.ID, ObservedAt: formatDurableTime(now)}
			}
		} else if loader != nil {
			if obs, found := loader(task.ID); found && (obs.StallAccumulatedSeconds > 0 || obs.StallSegmentStartedAt != nil || obs.DownloadProgressBytes > 0) {
				return true, stallPersistRecord{TaskID: task.ID, ObservedAt: formatDurableTime(now)}
			}
		}
		return false, stallPersistRecord{}
	}

	hash := strings.ToLower(taskHashForMonitoring(task))
	var currentCompleted int64
	if exists && torrent.Completed > 0 {
		currentCompleted = torrent.Completed
	}
	entry, recoveredSegment := t.ensureLoadedLocked(task.ID, hash, currentCompleted, loader)

	if hash != "" && entry.torrentHash != "" && entry.torrentHash != hash {
		entry.torrentHash = hash
		entry.progressBytes = currentCompleted
		entry.accumulatedSeconds = 0
		entry.segmentStartedAt = time.Time{}
		entry.lastObservedAt = time.Time{}
		entry.lastPersistedAt = now
		return true, entry.toPersistRecord(task.ID, now)
	}
	if hash != "" && entry.torrentHash == "" {
		entry.torrentHash = hash
	}

	if !exists || task.StageStatus == TaskStageStatusBlocked {
		changed := entry.settleActiveSegment() || recoveredSegment
		if changed {
			entry.lastPersistedAt = now
			return true, entry.toPersistRecord(task.ID, now)
		}
		return false, stallPersistRecord{}
	}

	if currentCompleted-entry.progressBytes >= stallMinProgressBytes {
		hadStall := recoveredSegment || entry.accumulatedSeconds > 0 || !entry.segmentStartedAt.IsZero()
		entry.progressBytes = currentCompleted
		entry.accumulatedSeconds = 0
		entry.segmentStartedAt = time.Time{}
		entry.lastObservedAt = time.Time{}
		if hadStall || entry.lastPersistedAt.IsZero() || now.Sub(entry.lastPersistedAt) >= stallProgressPersistInterval {
			entry.lastPersistedAt = now
			return true, entry.toPersistRecord(task.ID, now)
		}
		return false, stallPersistRecord{}
	}
	if currentCompleted < entry.progressBytes {
		entry.progressBytes = currentCompleted
	}

	if !isStallCountingState(torrent.State) {
		changed := entry.settleActiveSegment() || recoveredSegment
		if changed {
			entry.lastPersistedAt = now
			return true, entry.toPersistRecord(task.ID, now)
		}
		return false, stallPersistRecord{}
	}

	if entry.segmentStartedAt.IsZero() {
		entry.segmentStartedAt = now
		entry.lastObservedAt = now
		entry.lastPersistedAt = now
		return true, entry.toPersistRecord(task.ID, now)
	}

	if now.Sub(entry.lastObservedAt) > stallObservationGapLimit {
		entry.settleActiveSegment()
		entry.segmentStartedAt = now
		entry.lastObservedAt = now
		entry.lastPersistedAt = now
		return true, entry.toPersistRecord(task.ID, now)
	}

	if now.After(entry.lastObservedAt) {
		entry.lastObservedAt = now
	}
	if recoveredSegment || entry.lastPersistedAt.IsZero() || now.Sub(entry.lastPersistedAt) >= stallCheckpointInterval {
		entry.lastPersistedAt = now
		return true, entry.toPersistRecord(task.ID, now)
	}
	return false, stallPersistRecord{}
}

func (t *stallTracker) Snapshot(taskID string, now time.Time) (int64, bool, bool) {
	t.mu.RLock()
	defer t.mu.RUnlock()
	entry, ok := t.entries[taskID]
	if !ok {
		return 0, false, false
	}
	total := max(0, entry.accumulatedSeconds)
	if !entry.segmentStartedAt.IsZero() {
		if delta := now.Sub(entry.segmentStartedAt); delta > 0 {
			total += int64(delta / time.Second)
		}
		return max(0, total), true, true
	}
	return total, false, true
}

func (t *stallTracker) Delete(taskID string) {
	t.mu.Lock()
	defer t.mu.Unlock()
	delete(t.entries, taskID)
}

func (t *stallTracker) FlushAll(now time.Time) []stallPersistRecord {
	t.mu.Lock()
	defer t.mu.Unlock()
	records := make([]stallPersistRecord, 0, len(t.entries))
	for taskID, entry := range t.entries {
		if !entry.settleActiveSegment() {
			continue
		}
		entry.lastPersistedAt = now
		records = append(records, entry.toPersistRecord(taskID, now))
	}
	return records
}

func applyStallOverlay(task *Task, stallProvider func(string) (int64, bool, bool), observations *storage.ObservationStore) {
	if task == nil {
		return
	}
	if task.Stage != TaskStageDownloading || task.Progress >= 1 {
		task.StallSeconds = 0
		task.StallCounting = false
		return
	}
	if stallProvider != nil {
		if seconds, counting, ok := stallProvider(task.ID); ok {
			task.StallSeconds = max(0, seconds)
			task.StallCounting = counting
			return
		}
	}
	if observations != nil {
		if observed, ok := observations.Get(task.ID); ok {
			seconds, _ := persistedStallSeconds(observed)
			task.StallSeconds = seconds
			task.StallCounting = false
		}
	}
}

func (s *Service) stallSnapshotByID(taskID string) (int64, bool, bool) {
	if s.stall == nil {
		return 0, false, false
	}
	return s.stall.Snapshot(taskID, s.now())
}

func (s *Service) applyStallToTask(task *Task, now time.Time) {
	if task == nil {
		return
	}
	if task.Stage != TaskStageDownloading || task.Progress >= 1 {
		task.StallSeconds = 0
		task.StallCounting = false
		return
	}
	if s.stall != nil {
		if seconds, counting, ok := s.stall.Snapshot(task.ID, now); ok {
			task.StallSeconds = seconds
			task.StallCounting = counting
			return
		}
	}
	if loader, ok := s.store.(stallObservationStore); ok {
		if obs, found := loader.LoadStallObservation(task.ID); found {
			seconds, _ := persistedStallSeconds(obs)
			task.StallSeconds = seconds
			task.StallCounting = false
		}
	}
}

func (s *Service) observeTaskStall(task *Task, byHash map[string]qbittorrent.Torrent, now time.Time) {
	if s.stall == nil || task == nil {
		return
	}
	hash := strings.ToLower(taskHashForMonitoring(task))
	torrent, exists := byHash[hash]
	var loader func(string) (storage.TaskObservation, bool)
	var obsStore stallObservationStore
	if store, ok := s.store.(stallObservationStore); ok {
		obsStore = store
		loader = store.LoadStallObservation
	}
	persist, record := s.stall.Observe(task, torrent, exists, now, loader)
	if persist && obsStore != nil {
		obsStore.SaveStallObservation(record)
	}
}

func (s *Service) resetTaskStall(taskID string, now time.Time) {
	if s.stall != nil {
		s.stall.Delete(taskID)
	}
	if obsStore, ok := s.store.(stallObservationStore); ok {
		obsStore.SaveStallObservation(stallPersistRecord{TaskID: taskID, ObservedAt: formatDurableTime(now)})
	}
}

func (s *Service) FlushStallTracking(ctx context.Context) {
	if s.stall == nil || ctx.Err() != nil {
		return
	}
	records := s.stall.FlushAll(s.now())
	if len(records) == 0 {
		return
	}
	obsStore, ok := s.store.(stallObservationStore)
	if !ok {
		return
	}
	for _, record := range records {
		if ctx.Err() != nil {
			return
		}
		obsStore.SaveStallObservation(record)
	}
}
