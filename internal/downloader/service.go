// Package downloader owns qB monitoring and retention independently of media ingest.
package downloader

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/leothevan2444/moji/internal/config"
	"github.com/leothevan2444/moji/internal/logging"
	"github.com/leothevan2444/moji/internal/storage"
	"github.com/leothevan2444/moji/internal/taskruntime"
	"github.com/leothevan2444/moji/internal/torrentguard"
	"github.com/leothevan2444/moji/pkg/qbittorrent"
	_ "modernc.org/sqlite"
)

var (
	ErrObservationPending  = errors.New("command accepted; observation pending")
	ErrInvalidPolicy       = errors.New("invalid cleanup policy")
	ErrInvalidLimit        = errors.New("invalid speed limit")
	ErrNotFound            = errors.New("torrent no longer exists")
	ErrIngestActive        = errors.New("ingest is not complete")
	ErrUnassociatedTorrent = taskruntime.ErrTorrentUnassociated
	ErrAssociationConflict = errors.New("torrent is bound to multiple tasks")
	ErrUnsafeFiles         = errors.New("independent library copy is not verified")
)

type Client interface {
	SetDownloadSpeedLimit(context.Context, bool, int64) error
	GetTorrentList(context.Context, *qbittorrent.TorrentListOptions) ([]qbittorrent.Torrent, error)
	GetDownloadServerState(context.Context) (*qbittorrent.DownloadServerState, error)
	PauseTorrents(context.Context, []string) error
	ResumeTorrents(context.Context, []string) error
	RecheckTorrents(context.Context, []string) error
	ReannounceTorrents(context.Context, []string) error
	DeleteTorrents(context.Context, []string, bool) error
}
type Tasks interface {
	ListTasks(context.Context) ([]*taskruntime.Task, error)
}

const SyncInterval = 3 * time.Second

func DefaultPolicy() Policy {
	return policyFromConfig(config.DefaultDownloaderCleanup())
}

func policyFromConfig(c config.DownloaderCleanupConfig) Policy {
	return Policy{Enabled: c.Enabled, AfterIngest: c.Trigger == "AFTER_INGEST", CapacityEnabled: c.Trigger == "CAPACITY", DeleteFiles: c.DeleteFiles, MinFreeGB: c.MinFreeGB, CapacityOrder: c.CapacityOrder}
}

type Policy struct {
	AfterIngest     bool
	Enabled         bool
	DeleteFiles     bool
	CapacityEnabled bool
	MinFreeGB       float64
	CapacityOrder   string
}
type Torrent struct {
	Hash                 string
	Name                 string
	State                string
	Present              bool
	TaskID               string
	TaskCode             string
	AssociationConflict  bool
	ManagementTagMissing bool
	TaskCompleted        bool
	CanDeleteFiles       bool
	StallSeconds         int64
	StallCounting        bool
	FileBlock            *torrentguard.Block `json:",omitempty"`
	Progress             float64
	DownloadSpeed        int64
	UploadSpeed          int64
	Size                 int64
	CompletedBytes       int64
	Downloaded           int64
	Uploaded             int64
	Ratio                float64
	SeedingSeconds       int64
	ETA                  int64
	Seeds                int64
	Peers                int64
	SeedsTotal           *int64
	PeersTotal           *int64
	ActiveSeconds        *int64
	LastSeenCompleteAt   string
	Availability         float64
	SavePath             string
	Category             string
	Tags                 string
	LastSeenAt           string
	RemovedAt            string
	RemovalReason        string
	CleanupError         bool
}
type Snapshot struct {
	CheckedAt        string
	Connected        bool
	StorageAvailable bool
	FreeSpace        *int64
	DownloadSpeed    int64
	UploadSpeed      int64
	DownloadLimit    int64
	UploadLimit      int64
	ConnectionStatus string
	DHTNodes         int64
	Cleanup          CleanupStatus
	CompletedBytes   int64
	RemainingBytes   int64
	Torrents         []Torrent
}
type Service struct {
	settings     *config.Store
	manager      *storage.Manager
	mu           sync.Mutex
	stateMu      sync.RWMutex
	pieceSlots   chan struct{}
	snapshot     Snapshot
	observations chan []qbittorrent.Torrent
	groupsFailed bool
	db           *sql.DB
	client       Client
	tasks        Tasks
	now          func() time.Time
}

func New(client Client, tasks Tasks, path string, settings *config.Store) (*Service, error) {
	if settings == nil {
		return nil, errors.New("downloader: configuration store is required")
	}
	db, err := sql.Open("sqlite", path)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	if _, err = db.Exec(`PRAGMA busy_timeout = 5000`); err != nil {
		db.Close()
		return nil, err
	}
	if _, err = db.Exec(`CREATE TABLE IF NOT EXISTS downloader_state (key TEXT PRIMARY KEY, value TEXT NOT NULL)`); err != nil {
		db.Close()
		return nil, err
	}
	s := &Service{settings: settings, db: db, client: client, tasks: tasks, now: time.Now, observations: make(chan []qbittorrent.Torrent, 1)}
	if err := s.read(context.Background(), "snapshot", &s.snapshot); err != nil {
		db.Close()
		return nil, err
	}
	return s, nil
}
func (s *Service) Close() error {
	if s.manager != nil {
		return nil
	}
	return s.db.Close()
}
func (s *Service) read(ctx context.Context, key string, out any) error {
	if s.manager != nil {
		return s.readManaged(ctx, key, out)
	}
	var raw string
	err := s.db.QueryRowContext(ctx, `SELECT value FROM downloader_state WHERE key=?`, key).Scan(&raw)
	if errors.Is(err, sql.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	return json.Unmarshal([]byte(raw), out)
}
func (s *Service) write(ctx context.Context, key string, value any) error {
	if s.manager != nil {
		return s.writeManaged(ctx, key, value)
	}
	raw, err := json.Marshal(value)
	if err != nil {
		return err
	}
	_, err = s.db.ExecContext(ctx, `INSERT INTO downloader_state(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`, key, string(raw))
	if err == nil && key == "snapshot" {
		s.cacheSnapshot(value.(Snapshot))
	}
	return err
}
func (s *Service) cacheSnapshot(snapshot Snapshot) {
	s.stateMu.Lock()
	s.snapshot = cloneSnapshot(snapshot)
	s.stateMu.Unlock()
}

// Observations remain available even if persisting the restart snapshot fails.
// Mutation intents still use write directly and require durable storage first.
func (s *Service) publishSnapshot(ctx context.Context, snapshot Snapshot) error {
	s.cacheSnapshot(snapshot)
	if err := s.write(ctx, "snapshot", snapshot); err != nil {
		return fmt.Errorf("persist downloader snapshot: %w", err)
	}
	return nil
}

func (s *Service) Policy(ctx context.Context) (Policy, error) {
	if err := ctx.Err(); err != nil {
		return Policy{}, err
	}
	return policyFromConfig(s.settings.DownloaderCleanup()), nil
}
func (s *Service) SetPolicy(ctx context.Context, p Policy) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.setPolicyLocked(ctx, p)
}

func (s *Service) setPolicyLocked(ctx context.Context, p Policy) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	if math.IsNaN(p.MinFreeGB) || math.IsInf(p.MinFreeGB, 0) || p.MinFreeGB <= 0 || p.MinFreeGB > 1e8 || (p.CapacityOrder != "DISK_USAGE" && p.CapacityOrder != "RATIO" && p.CapacityOrder != "SEED_TIME") || (p.AfterIngest == p.CapacityEnabled) || (p.CapacityEnabled && !p.DeleteFiles) {
		return ErrInvalidPolicy
	}

	trigger := "AFTER_INGEST"
	if p.CapacityEnabled {
		trigger = "CAPACITY"
	}
	return s.settings.UpdateDownloaderCleanup(config.DownloaderCleanupConfig{Enabled: p.Enabled, Trigger: trigger, DeleteFiles: p.DeleteFiles, MinFreeGB: p.MinFreeGB, CapacityOrder: p.CapacityOrder})
}

// Snapshot reads the last observation without waiting for network calls or task writes.
func (s *Service) Snapshot(ctx context.Context) (Snapshot, error) {
	if err := ctx.Err(); err != nil {
		return Snapshot{}, err
	}
	s.stateMu.RLock()
	defer s.stateMu.RUnlock()
	return cloneSnapshot(s.snapshot), nil
}
func cloneSnapshot(v Snapshot) Snapshot {
	if v.Cleanup.FileBlock != nil {
		block := *v.Cleanup.FileBlock
		v.Cleanup.FileBlock = &block
	}
	v.Torrents = append([]Torrent{}, v.Torrents...)
	for i := range v.Torrents {
		if v.Torrents[i].FileBlock != nil {
			block := *v.Torrents[i].FileBlock
			v.Torrents[i].FileBlock = &block
		}
		if v.Torrents[i].SeedsTotal != nil {
			value := *v.Torrents[i].SeedsTotal
			v.Torrents[i].SeedsTotal = &value
		}
		if v.Torrents[i].PeersTotal != nil {
			value := *v.Torrents[i].PeersTotal
			v.Torrents[i].PeersTotal = &value
		}
		if v.Torrents[i].ActiveSeconds != nil {
			value := *v.Torrents[i].ActiveSeconds
			v.Torrents[i].ActiveSeconds = &value
		}
	}
	if v.FreeSpace != nil {
		space := *v.FreeSpace
		v.FreeSpace = &space
	}
	return v
}
func taskHash(t *taskruntime.Task) string {
	if t == nil {
		return ""
	}
	if t.TorrentHash != "" {
		return strings.ToLower(t.TorrentHash)
	}
	return strings.ToLower(t.TorrentIdentityHash)
}

type taskBinding struct {
	task     *taskruntime.Task
	conflict bool
}

func (s *Service) lookupTasksByHashes(ctx context.Context, hashes []string) ([]*taskruntime.Task, error) {
	if s.tasks == nil || len(hashes) == 0 {
		return nil, nil
	}
	if provider, ok := s.tasks.(interface {
		DownloaderTasksByHashes(context.Context, []string) ([]*taskruntime.Task, error)
	}); ok {
		return provider.DownloaderTasksByHashes(ctx, hashes)
	}
	return s.tasks.ListTasks(ctx)
}

func (s *Service) taskBindings(ctx context.Context, hashes []string) (map[string]taskBinding, error) {
	bindings := map[string]taskBinding{}
	tasks, err := s.lookupTasksByHashes(ctx, hashes)
	if err != nil {
		return nil, err
	}
	if len(tasks) == 0 {
		return bindings, nil
	}
	requested := map[string]bool{}
	for _, hash := range hashes {
		requested[strings.ToLower(hash)] = true
	}
	for _, task := range tasks {
		hash := taskHash(task)
		if !requested[hash] {
			continue
		}
		binding := bindings[hash]
		if binding.conflict {
			continue
		}
		if binding.task != nil && binding.task.ID != task.ID {
			bindings[hash] = taskBinding{conflict: true}
		} else {
			bindings[hash] = taskBinding{task: task}
		}
	}
	return bindings, nil
}

func independentDelivery(t *taskruntime.Task) bool {
	if t.Stage != taskruntime.TaskStageCompleted || t.StageStatus != taskruntime.TaskStageStatusDone || (!strings.EqualFold(t.TransferAction, "copy") && !strings.EqualFold(t.TransferAction, "move")) || t.MojiSourcePath == "" || t.MojiTransferPath == "" {
		return false
	}
	// Resolve local mounts and symlinks before allowing qB to remove source data.
	source, e1 := filepath.EvalSymlinks(t.MojiSourcePath)
	target, e2 := filepath.EvalSymlinks(t.MojiTransferPath)
	if e1 != nil || e2 != nil {
		return false
	}
	sourceInfo, e1 := os.Stat(source)
	targetInfo, e2 := os.Stat(target)
	return e1 == nil && e2 == nil && !os.SameFile(sourceInfo, targetInfo) && !within(source, target) && !within(target, source)
}
func within(root, path string) bool {
	rel, err := filepath.Rel(root, path)
	return err == nil && rel != ".." && !strings.HasPrefix(rel, ".."+string(filepath.Separator))
}
func attach(t *Torrent, binding taskBinding) {
	t.TaskID, t.TaskCode = "", ""
	t.AssociationConflict = binding.conflict
	t.TaskCompleted, t.CanDeleteFiles = false, false
	t.StallSeconds, t.StallCounting = 0, false
	if binding.conflict || binding.task == nil {
		return
	}
	task := binding.task
	t.TaskID, t.TaskCode = task.ID, task.Code
	t.TaskCompleted = task.Stage == taskruntime.TaskStageCompleted && task.StageStatus == taskruntime.TaskStageStatusDone
	t.CanDeleteFiles = independentDelivery(task)
	t.StallSeconds = task.StallSeconds
	t.StallCounting = task.StallCounting
}

func (s *Service) refresh(ctx context.Context, cleanup bool) error {
	previous, err := s.Snapshot(ctx)
	if err != nil {
		return err
	}
	torrents, err := s.client.GetTorrentList(ctx, nil)
	if err != nil {
		previous.Connected = false
		if e := s.publishSnapshot(ctx, previous); e != nil {
			return e
		}
		return fmt.Errorf("qB torrent listing: %w", err)
	}
	// Task database work has its own budget and cannot discard a successful qB listing.
	groupCtx, cancelGroups := context.WithTimeout(ctx, time.Second)
	hashes := make([]string, 0, len(torrents)+len(previous.Torrents))
	for _, t := range torrents {
		hashes = append(hashes, t.Hash)
	}
	for _, t := range previous.Torrents {
		if t.Present || strings.HasSuffix(t.RemovalReason, "_PENDING") {
			hashes = append(hashes, t.Hash)
		}
	}
	groups, groupErr := s.taskBindings(groupCtx, hashes)
	cancelGroups()
	if groupErr != nil && !s.groupsFailed {
		logging.Warnf("downloader: task associations unavailable; cleanup suspended: %v", groupErr)
	}
	if groupErr == nil && s.groupsFailed {
		logging.Infof("downloader: task associations recovered")
	}
	s.groupsFailed = groupErr != nil
	policy, policyErr := s.Policy(ctx)
	if policyErr != nil {
		cleanup = false
	}
	now := s.now().UTC().Format(time.RFC3339)
	out := Snapshot{Connected: true, CheckedAt: now, Torrents: []Torrent{}}
	// Storage failures do not turn a successful torrent listing into mass deletion.
	serverCtx, cancelServer := context.WithTimeout(ctx, 3*time.Second)
	server, serverErr := s.client.GetDownloadServerState(serverCtx)
	cancelServer()
	if serverErr == nil && server != nil {
		out.StorageAvailable = true
		out.FreeSpace = server.FreeSpace
		if out.FreeSpace != nil && *out.FreeSpace < 0 {
			out.FreeSpace = nil
		}
		out.DownloadSpeed = server.DownloadSpeed
		out.UploadSpeed = server.UploadSpeed
		out.DownloadLimit = server.DownloadLimit
		out.UploadLimit = server.UploadLimit
		out.ConnectionStatus = server.ConnectionStatus
		out.DHTNodes = server.DHTNodes
	}
	seen := map[string]bool{}
	if s.manager != nil {
		present := map[string]bool{}
		for _, torrent := range torrents {
			present[strings.ToLower(torrent.Hash)] = true
		}
		if err := s.manager.ReconcileTaskCommands(ctx, present); err != nil {
			return err
		}
	}
	old := map[string]Torrent{}
	for _, t := range previous.Torrents {
		old[t.Hash] = t
	}
	isolation := torrentguard.New(ctx, s.client, torrents)
	for _, raw := range torrents {
		hash := strings.ToLower(raw.Hash)
		seen[hash] = true
		t := Torrent{Hash: hash, Name: raw.Name, State: string(raw.State), Present: true, Progress: raw.Progress, DownloadSpeed: raw.DLSpeed, UploadSpeed: raw.UPSpeed, Size: raw.Size, CompletedBytes: raw.Completed, Downloaded: raw.Downloaded, Uploaded: raw.Uploaded, Ratio: raw.Ratio, SeedingSeconds: raw.SeedingTime, ETA: raw.ETA, Seeds: raw.NumSeeds, Peers: raw.NumLeechs, SeedsTotal: knownCount(raw.NumComplete), PeersTotal: knownCount(raw.NumIncomplete), ActiveSeconds: knownCount(raw.TimeActive), LastSeenCompleteAt: completeTime(raw.SeenComplete), Availability: raw.Availability, SavePath: raw.SavePath, Category: raw.Category, Tags: raw.Tags, LastSeenAt: now}
		if prev, exists := old[hash]; exists && (prev.RemovalReason == "MANUAL_PENDING" || prev.RemovalReason == "POLICY_PENDING") {
			t.RemovalReason = prev.RemovalReason
		}
		attach(&t, groups[hash])
		if groupErr != nil {
			t.TaskID = old[hash].TaskID
			t.TaskCode = old[hash].TaskCode
			t.AssociationConflict = old[hash].AssociationConflict
		}
		t.ManagementTagMissing = t.TaskID != "" && !taskruntime.HasManagedTorrentTag(raw.Tags)
		t.CanDeleteFiles = t.CanDeleteFiles && !t.ManagementTagMissing && taskruntime.HasManagedTorrentTag(t.Tags)
		if t.CanDeleteFiles {
			t.FileBlock = isolation.Check(raw)
			t.CanDeleteFiles = t.FileBlock == nil
		} else if t.TaskCompleted && !t.ManagementTagMissing && groupErr == nil {
			t.FileBlock = torrentguard.Deny("LIBRARY_COPY_UNVERIFIED", raw)
		}
		if serverErr != nil {
			out.DownloadSpeed += raw.DLSpeed
			out.UploadSpeed += raw.UPSpeed
		}
		out.CompletedBytes += raw.Completed
		out.RemainingBytes += raw.AmountLeft

		out.Torrents = append(out.Torrents, t)
	}
	for hash, binding := range groups {
		if seen[hash] {
			continue
		}
		t, ok := old[hash]
		if !ok {
			t = Torrent{Hash: hash}
			if binding.task != nil {
				t.Name = binding.task.TorrentName
			}
		}
		attach(&t, binding)
		t.Present = false
		t.DownloadSpeed = 0
		t.UploadSpeed = 0
		t.State = "missing"
		if t.RemovalReason == "POLICY_PENDING" {
			t.RemovalReason = "POLICY"
			t.RemovedAt = now
		}
		if t.RemovalReason == "MANUAL_PENDING" {
			t.RemovalReason = "MANUAL"
			t.RemovedAt = now
		}
		if t.RemovalReason == "POLICY" || t.RemovalReason == "MANUAL" {
			t.State = "removed"
		}
		out.Torrents = append(out.Torrents, t)
	}
	// Preserve absent observations without rereading all historical task rows.
	// Task detail revalidates the binding from core before using this cache.
	for hash, saved := range old {
		if seen[hash] || groups[hash].task != nil || groups[hash].conflict || (saved.RemovalReason == "" && saved.TaskID == "" && !saved.AssociationConflict) {
			continue
		}
		saved.Present = false
		saved.DownloadSpeed, saved.UploadSpeed = 0, 0
		saved.CanDeleteFiles, saved.ManagementTagMissing = false, false
		saved.FileBlock = nil
		saved.State = "missing"
		if saved.RemovalReason != "" {
			saved.State = "removed"
			saved.RemovalReason = strings.TrimSuffix(saved.RemovalReason, "_PENDING")
			if saved.RemovedAt == "" {
				saved.RemovedAt = now
			}
		}
		out.Torrents = append(out.Torrents, saved)
	}

	cleanupErr := s.advanceCleanup(ctx, &out, policy, cleanup && groupErr == nil && policyErr == nil, torrents, groupErr != nil || policyErr != nil)
	sort.Slice(out.Torrents, func(i, j int) bool { return out.Torrents[i].Hash < out.Torrents[j].Hash })
	err = s.publishSnapshot(ctx, out)
	// Keep only the latest listing while the task observer is busy.
	select {
	case <-s.observations:
	default:
	}
	select {
	case s.observations <- torrents:
	default:
	}
	return errors.Join(err, cleanupErr)
}
func (s *Service) runTaskObserver(ctx context.Context) {
	observer, ok := s.tasks.(interface {
		ObserveTorrentStates(context.Context, []qbittorrent.Torrent) error
	})
	if !ok {
		return
	}
	failed := false
	for {
		select {
		case <-ctx.Done():
			return
		case torrents := <-s.observations:
			workCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
			err := observer.ObserveTorrentStates(workCtx, torrents)
			cancel()
			if err != nil && !failed && ctx.Err() == nil {
				logging.Warnf("downloader: task synchronization failed: %v", err)
			}
			if err == nil && failed {
				logging.Infof("downloader: task synchronization recovered")
			}
			failed = err != nil
		}
	}
}
func removableState(state string) bool {
	switch state {
	case "uploading", "stalledUP", "pausedUP", "stoppedUP", "queuedUP", "forcedUP":
		return true
	}
	return false
}
func (s *Service) Refresh(ctx context.Context) error {
	ctx, cancel := context.WithTimeout(ctx, 25*time.Second)
	defer cancel()
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.refresh(ctx, false)
}
func (s *Service) Cycle(ctx context.Context) error {
	ctx, cancel := context.WithTimeout(ctx, 25*time.Second)
	defer cancel()
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.refresh(ctx, true)
}
func (s *Service) Run(ctx context.Context) {
	defer s.Close()
	observerCtx, cancelObserver := context.WithCancel(ctx)
	observerDone := make(chan struct{})
	go func() { defer close(observerDone); s.runTaskObserver(observerCtx) }()
	defer func() { cancelObserver(); <-observerDone }()
	ticker := time.NewTicker(SyncInterval)
	defer ticker.Stop()
	failed := false
	for {
		cycleCtx, cancel := context.WithTimeout(ctx, 25*time.Second)
		err := s.Cycle(cycleCtx)
		if err != nil && !failed {
			logging.Warnf("downloader: monitor failed: %v", err)
		}
		if err == nil && failed {
			logging.Infof("downloader: monitor recovered")
		}
		failed = err != nil
		cancel()
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}
func validHash(hash string) bool {
	if len(hash) != 40 && len(hash) != 64 {
		return false
	}
	for _, c := range hash {
		if !(c >= '0' && c <= '9' || c >= 'a' && c <= 'f') {
			return false
		}
	}
	return true
}
func (s *Service) Action(ctx context.Context, hash, action string) error {
	ctx, cancel := context.WithTimeout(ctx, 25*time.Second)
	defer cancel()
	hash = strings.ToLower(strings.TrimSpace(hash))
	if !validHash(hash) {
		return errors.New("invalid torrent hash")
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	// Revalidate presence and task ownership at the time of every operation.
	current, binding, err := s.managedTorrent(ctx, hash)
	if err != nil {
		return err
	}
	switch action {
	case "PAUSE":
		err = s.client.PauseTorrents(ctx, []string{hash})
	case "RESUME":
		err = s.client.ResumeTorrents(ctx, []string{hash})
	case "RECHECK":
		err = s.client.RecheckTorrents(ctx, []string{hash})
	case "REANNOUNCE":
		err = s.client.ReannounceTorrents(ctx, []string{hash})
	case "REMOVE", "REMOVE_FILES":
		t := Torrent{}
		attach(&t, binding)
		if !t.TaskCompleted {
			return ErrIngestActive
		}
		if action == "REMOVE_FILES" {
			if block := torrentguard.Recheck(ctx, s.client, current, func(t qbittorrent.Torrent) bool { return taskruntime.HasManagedTorrentTag(t.Tags) }); block != nil {
				return errors.Join(ErrUnsafeFiles, block)
			}
		}
		if action == "REMOVE_FILES" && !t.CanDeleteFiles {
			return ErrUnsafeFiles
		}
		snapshot, snapshotErr := s.Snapshot(ctx)
		if snapshotErr != nil {
			err = snapshotErr
			return err
		}
		marked := false
		for i := range snapshot.Torrents {
			if snapshot.Torrents[i].Hash == hash {
				snapshot.Torrents[i].RemovalReason = "MANUAL_PENDING"
				marked = true
			}
		}
		if !marked {
			t.Hash = hash
			t.Name = current.Name
			t.State = string(current.State)
			t.Present = true
			t.RemovalReason = "MANUAL_PENDING"
			snapshot.Torrents = append(snapshot.Torrents, t)
		}
		if err = s.write(ctx, "snapshot", snapshot); err != nil {
			return err
		}
		err = s.removeTorrent(ctx, current, action == "REMOVE_FILES", "MANUAL")
		if err != nil && (s.manager == nil || errors.Is(err, ErrManagementUnavailable)) {
			for i := range snapshot.Torrents {
				if snapshot.Torrents[i].Hash == hash {
					snapshot.Torrents[i].RemovalReason = ""
				}
			}
			_ = s.write(ctx, "snapshot", snapshot)
		}
	default:
		return fmt.Errorf("unsupported torrent action %q", action)
	}
	if err != nil {
		return err
	}
	// qB applies commands asynchronously; observed state is only changed by a later read.
	if err := s.refresh(ctx, false); err != nil {
		return fmt.Errorf("%w: %v", ErrObservationPending, err)
	}
	return nil
}

func (s *Service) SpeedLimit(ctx context.Context, upload bool, kib int) error {
	ctx, cancel := context.WithTimeout(ctx, 25*time.Second)
	defer cancel()
	if kib < 0 || kib > 10485760 {
		return ErrInvalidLimit
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := s.client.SetDownloadSpeedLimit(ctx, upload, int64(kib)*1024); err != nil {
		return err
	}
	if err := s.refresh(ctx, false); err != nil {
		return fmt.Errorf("%w: %v", ErrObservationPending, err)
	}
	return nil
}

// Completed tasks may legitimately lose their download source after cleanup.
// Keep those observations visible without treating them as operational errors.
func (t Torrent) NeedsAttention() bool {
	if !t.AssociationConflict && !t.ManagementTagMissing && t.TaskCompleted && (t.State == "missing" || t.State == "missingFiles" || t.State == "removed") {
		return false
	}
	return t.AssociationConflict || t.ManagementTagMissing || t.CleanupError || t.State == "error" || (!t.TaskCompleted && (t.State == "missingFiles" || t.State == "missing"))
}

// PatchPolicy serializes read/merge/write with full policy updates.
func (s *Service) PatchPolicy(ctx context.Context, enabled, afterIngest, deleteFiles, capacityEnabled *bool, minFreeGB *float64, capacityOrder *string) (Policy, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	p, err := s.Policy(ctx)
	if err != nil {
		return p, err
	}
	if enabled != nil {
		p.Enabled = *enabled
	}
	if afterIngest != nil {
		p.AfterIngest = *afterIngest
	}
	if deleteFiles != nil {
		p.DeleteFiles = *deleteFiles
	}
	if capacityEnabled != nil {
		p.CapacityEnabled = *capacityEnabled
	}
	if minFreeGB != nil {
		p.MinFreeGB = *minFreeGB
	}
	if capacityOrder != nil {
		p.CapacityOrder = *capacityOrder
	}
	return p, s.setPolicyLocked(ctx, p)
}

// SnapshotForTask recovers a missing source from the durable task binding even
// when runtime observations have been rebuilt. It never queries qB on a page read.
func (s *Service) SnapshotForTask(ctx context.Context, id string) (Snapshot, error) {
	snapshot, err := s.Snapshot(ctx)
	if err != nil {
		return snapshot, err
	}
	var hash string
	if provider, ok := s.tasks.(interface {
		DownloaderTaskHash(context.Context, string) (string, error)
	}); ok {
		hash, err = provider.DownloaderTaskHash(ctx, id)
		if err != nil {
			return snapshot, err
		}
		hash = strings.ToLower(hash)
	} else if finder, ok := s.tasks.(interface {
		FindTask(context.Context, string) (*taskruntime.Task, error)
	}); ok {
		task, findErr := finder.FindTask(ctx, id)
		if findErr != nil {
			return snapshot, findErr
		}
		hash = taskHash(task)
	} else {
		return snapshot, nil
	}

	if hash == "" {
		snapshot.Torrents = nil
		return snapshot, nil
	}
	bindings, err := s.taskBindings(ctx, []string{hash})
	if err != nil {
		return snapshot, err
	}
	for _, t := range snapshot.Torrents {
		if t.Hash == hash {
			canDeleteFiles := t.CanDeleteFiles
			attach(&t, bindings[hash])
			t.ManagementTagMissing = t.Present && t.TaskID != "" && !taskruntime.HasManagedTorrentTag(t.Tags)
			t.CanDeleteFiles = t.CanDeleteFiles && canDeleteFiles && !t.ManagementTagMissing
			snapshot.Torrents = []Torrent{t}
			return snapshot, nil
		}
	}
	t := Torrent{Hash: hash, State: "missing"}
	if task := bindings[hash].task; task != nil {
		t.Name = task.TorrentName
	}
	if !snapshot.Connected || snapshot.CheckedAt == "" {
		t.State = "unknown"
	}
	attach(&t, bindings[hash])
	t.CanDeleteFiles = false
	snapshot.Torrents = []Torrent{t}
	return snapshot, nil
}
