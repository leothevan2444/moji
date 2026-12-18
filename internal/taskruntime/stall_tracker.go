package taskruntime

import (
	"context"
	"slices"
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

type downloadHealthSnapshot struct {
	StallSeconds  int64
	StallCounting bool
	DeadScore     int
	DeadReasons   []string
}

type downloadHealthProvider func(string) (downloadHealthSnapshot, bool)

type stallPersistRecord struct {
	TaskID             string
	ProgressBytes      int64
	AccumulatedSeconds int64
	SegmentStartedAt   *string
	LastObservedAt     *string
	DeadScore          int
	DeadEnvScore       int
	DeadIsMetadata     bool
	DeadReasons        string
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
	deadEnv            deadEnvSnapshot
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

func (e *stallEntry) currentStallSeconds(now time.Time) int64 {
	total := max(0, e.accumulatedSeconds)
	if !e.segmentStartedAt.IsZero() {
		if delta := now.Sub(e.segmentStartedAt); delta > 0 {
			total += int64(delta / time.Second)
		}
	}
	return max(0, total)
}

func (e *stallEntry) toPersistRecord(taskID string, now time.Time) stallPersistRecord {
	deadScore, deadReasons := computeDeadScore(e.currentStallSeconds(now), e.deadEnv)
	record := stallPersistRecord{
		TaskID:             taskID,
		ProgressBytes:      e.progressBytes,
		AccumulatedSeconds: max(0, e.accumulatedSeconds),
		DeadScore:          deadScore,
		DeadEnvScore:       max(0, e.deadEnv.envScore),
		DeadIsMetadata:     e.deadEnv.isMetadata,
		DeadReasons:        encodeDeadReasons(deadReasons),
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

func hasDownloadHealthAnchor(obs storage.TaskObservation) bool {
	return obs.DownloadProgressBytes > 0 ||
		obs.StallAccumulatedSeconds > 0 ||
		obs.StallSegmentStartedAt != nil ||
		obs.StallLastObservedAt != nil ||
		obs.DeadScore > 0 ||
		obs.DeadEnvScore > 0 ||
		obs.DeadIsMetadata ||
		obs.DeadReasons != ""
}

func (t *stallTracker) ensureLoadedLocked(taskID, torrentHash string, currentCompleted int64, loader func(string) (storage.TaskObservation, bool)) (*stallEntry, bool) {
	if entry, ok := t.entries[taskID]; ok {
		return entry, false
	}
	entry := &stallEntry{torrentHash: torrentHash}
	if loader != nil {
		if obs, ok := loader(taskID); ok && hasDownloadHealthAnchor(obs) {
			entry.progressBytes = obs.DownloadProgressBytes
			accumulated, hasStaleSegment := persistedStallSeconds(obs)
			entry.accumulatedSeconds = accumulated
			entry.deadEnv = deadEnvFromObservation(obs)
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
			if entry.accumulatedSeconds > 0 || !entry.segmentStartedAt.IsZero() || entry.progressBytes > 0 || entry.deadEnv.hasEnv {
				return true, stallPersistRecord{TaskID: task.ID, ObservedAt: formatDurableTime(now)}
			}
		} else if loader != nil {
			if obs, found := loader(task.ID); found && hasDownloadHealthAnchor(obs) {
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
		entry.deadEnv = deadEnvSnapshot{}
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
		hadStall := recoveredSegment || entry.accumulatedSeconds > 0 || !entry.segmentStartedAt.IsZero() || entry.deadEnv.hasEnv
		entry.progressBytes = currentCompleted
		entry.accumulatedSeconds = 0
		entry.segmentStartedAt = time.Time{}
		entry.lastObservedAt = time.Time{}
		entry.deadEnv = deadEnvSnapshot{}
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

	prevEnv := entry.deadEnv
	entry.deadEnv = evaluateDeadEnv(torrent, now)
	envChanged := !prevEnv.equal(entry.deadEnv)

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
	if recoveredSegment || entry.lastPersistedAt.IsZero() || now.Sub(entry.lastPersistedAt) >= stallCheckpointInterval || (envChanged && now.Sub(entry.lastPersistedAt) >= stallProgressPersistInterval) {
		entry.lastPersistedAt = now
		return true, entry.toPersistRecord(task.ID, now)
	}
	return false, stallPersistRecord{}
}

func (t *stallTracker) Snapshot(taskID string, now time.Time) (downloadHealthSnapshot, bool) {
	t.mu.RLock()
	defer t.mu.RUnlock()
	entry, ok := t.entries[taskID]
	if !ok {
		return downloadHealthSnapshot{}, false
	}
	total := entry.currentStallSeconds(now)
	deadScore, deadReasons := computeDeadScore(total, entry.deadEnv)
	return downloadHealthSnapshot{
		StallSeconds:  total,
		StallCounting: !entry.segmentStartedAt.IsZero(),
		DeadScore:     deadScore,
		DeadReasons:   deadReasons,
	}, true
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

func applyStallOverlay(task *Task, healthProvider downloadHealthProvider, observations *storage.ObservationStore) {
	if task == nil {
		return
	}
	if task.Stage != TaskStageDownloading || task.Progress >= 1 || task.RestartStateJSON != "" {
		task.StallSeconds = 0
		task.StallCounting = false
		task.DeadScore = 0
		task.DeadReasons = nil
		return
	}
	if task.StageStatus == TaskStageStatusBlocked {
		task.DeadScore = 0
		task.DeadReasons = nil
	}
	if healthProvider != nil {
		if snap, ok := healthProvider(task.ID); ok {
			task.StallSeconds = max(0, snap.StallSeconds)
			task.StallCounting = snap.StallCounting
			if task.StageStatus != TaskStageStatusBlocked {
				task.DeadScore = clampDeadScore(snap.DeadScore)
				task.DeadReasons = slices.Clone(snap.DeadReasons)
			}
			return
		}
	}
	if observations != nil {
		if observed, ok := observations.Get(task.ID); ok {
			seconds, _ := persistedStallSeconds(observed)
			task.StallSeconds = seconds
			task.StallCounting = false
			if task.StageStatus != TaskStageStatusBlocked {
				env := deadEnvFromObservation(observed)
				if env.hasEnv {
					task.DeadScore, task.DeadReasons = computeDeadScore(seconds, env)
				} else if observed.DeadScore > 0 {
					task.DeadScore = clampDeadScore(observed.DeadScore)
					task.DeadReasons = decodeDeadReasons(observed.DeadReasons)
				} else {
					task.DeadScore = 0
					task.DeadReasons = nil
				}
			}
		}
	}
}

func (s *Service) stallSnapshotByID(taskID string) (downloadHealthSnapshot, bool) {
	if s.stall == nil {
		return downloadHealthSnapshot{}, false
	}
	return s.stall.Snapshot(taskID, s.now())
}

func (s *Service) applyStallToTask(task *Task, now time.Time) {
	if task == nil {
		return
	}
	if task.Stage != TaskStageDownloading || task.Progress >= 1 || task.RestartStateJSON != "" {
		task.StallSeconds = 0
		task.StallCounting = false
		task.DeadScore = 0
		task.DeadReasons = nil
		return
	}
	if task.StageStatus == TaskStageStatusBlocked {
		task.DeadScore = 0
		task.DeadReasons = nil
	}
	if s.stall != nil {
		if snap, ok := s.stall.Snapshot(task.ID, now); ok {
			task.StallSeconds = snap.StallSeconds
			task.StallCounting = snap.StallCounting
			if task.StageStatus != TaskStageStatusBlocked {
				task.DeadScore = snap.DeadScore
				task.DeadReasons = slices.Clone(snap.DeadReasons)
			}
			return
		}
	}
	if loader, ok := s.store.(stallObservationStore); ok {
		if obs, found := loader.LoadStallObservation(task.ID); found {
			seconds, _ := persistedStallSeconds(obs)
			task.StallSeconds = seconds
			task.StallCounting = false
			if task.StageStatus != TaskStageStatusBlocked {
				env := deadEnvFromObservation(obs)
				if env.hasEnv {
					task.DeadScore, task.DeadReasons = computeDeadScore(seconds, env)
				} else if obs.DeadScore > 0 {
					task.DeadScore = clampDeadScore(obs.DeadScore)
					task.DeadReasons = decodeDeadReasons(obs.DeadReasons)
				} else {
					task.DeadScore = 0
					task.DeadReasons = nil
				}
			}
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
