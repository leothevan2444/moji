package taskruntime

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/google/uuid"
	"github.com/leothevan2444/moji/internal/logging"
	"github.com/leothevan2444/moji/internal/mediafiles"
)

const (
	MediaUploadChunkSize    int64 = 16 << 20
	MaxMediaUploadChunkSize int64 = 32 << 20
	DefaultMediaUploadTTL         = 24 * time.Hour
	mediaUploadDirName            = ".moji-uploads"
	mediaUploadSessionFile        = "session.json"
	mediaUploadDiskReserve  int64 = 64 << 20
)

var (
	ErrMediaUploadUnavailable       = errors.New("task cannot accept uploaded media in its current stage")
	ErrMediaUploadRootNotConfigured = errors.New("moji download root is not configured for media uploads")
	ErrMediaUploadSessionNotFound   = errors.New("media upload session not found")
	ErrMediaUploadInvalidFiles      = errors.New("invalid media upload files")
	ErrMediaUploadOffsetMismatch    = errors.New("upload offset or chunk size mismatch")
	ErrMediaUploadIncomplete        = errors.New("uploaded media files are incomplete")
	ErrInsufficientDiskSpace        = errors.New("insufficient disk space for media upload")
)

type CreateMediaUploadFileRequest struct {
	Name      string `json:"name"`
	Size      int64  `json:"size"`
	Role      string `json:"role"`
	PartOrder int    `json:"partOrder"`
}

type CreateMediaUploadRequest struct {
	ExpectedRevision int64                          `json:"expectedRevision"`
	Files            []CreateMediaUploadFileRequest `json:"files"`
}

type MediaUploadFileState struct {
	Index         int    `json:"index"`
	Name          string `json:"name"`
	Role          string `json:"role"`
	PartOrder     int    `json:"partOrder"`
	Size          int64  `json:"size"`
	ReceivedBytes int64  `json:"receivedBytes"`
	RelPath       string `json:"relPath"`
	Completed     bool   `json:"completed"`
}

type MediaUploadSession struct {
	SessionID        string                 `json:"sessionId"`
	TaskID           string                 `json:"taskId"`
	ExpectedRevision int64                  `json:"expectedRevision"`
	ChunkSize        int64                  `json:"chunkSize"`
	CreatedAt        time.Time              `json:"createdAt"`
	UpdatedAt        time.Time              `json:"updatedAt"`
	Files            []MediaUploadFileState `json:"files"`
}

func canUploadTaskMedia(task *Task) bool {
	if task == nil || task.RestartStateJSON != "" || task.Code == "" {
		return false
	}
	switch task.Stage {
	case TaskStageSourcing, TaskStageDownloading, TaskStagePendingIngest:
		return task.StageStatus != TaskStageStatusDone
	case TaskStageTransferring:
		return task.StageStatus == TaskStageStatusBlocked
	default:
		return false
	}
}

func uploadStagingBase(mojiRoot string) string {
	trimmed := strings.TrimSpace(mojiRoot)
	if trimmed == "" {
		return ""
	}
	return filepath.Join(filepath.Clean(trimmed), mediaUploadDirName)
}

func isUploadStagingPath(mojiRoot, candidate string) bool {
	base := uploadStagingBase(mojiRoot)
	if base == "" || strings.TrimSpace(candidate) == "" {
		return false
	}
	cleanBase := filepath.Clean(base)
	cleanCandidate := filepath.Clean(candidate)
	rel, err := filepath.Rel(cleanBase, cleanCandidate)
	if err != nil {
		return false
	}
	return rel != "" && rel != "." && rel != ".." && !strings.HasPrefix(rel, ".."+string(filepath.Separator))
}

func sanitizeUploadSegment(raw string) (string, error) {
	value := strings.TrimSpace(raw)
	if value == "" || value == "." || value == ".." || strings.ContainsAny(value, "/\\\r\n\x00") {
		return "", ErrMediaUploadInvalidFiles
	}
	return value, nil
}

func sanitizeUploadFileName(index int, raw string) (string, error) {
	normalized := strings.ReplaceAll(strings.TrimSpace(raw), "\\", "/")
	if strings.ContainsAny(normalized, "\r\n\x00") {
		return "", ErrMediaUploadInvalidFiles
	}
	base := path.Base(normalized)
	if base == "" || base == "." || base == ".." {
		return "", ErrMediaUploadInvalidFiles
	}
	var b strings.Builder
	for _, r := range base {
		switch {
		case r < 32 || r == 127 || r == '/' || r == '\\' || r == ':':
			b.WriteByte('_')
		default:
			b.WriteRune(r)
		}
	}
	cleaned := strings.TrimSpace(b.String())
	if cleaned == "" || cleaned == "." || cleaned == ".." {
		return "", ErrMediaUploadInvalidFiles
	}
	return fmt.Sprintf("%02d_%s", index, cleaned), nil
}

func ensureUploadStashIgnore(base string) error {
	if err := os.MkdirAll(base, 0755); err != nil {
		return err
	}
	ignorePath := filepath.Join(base, ".stashignore")
	if _, err := os.Stat(ignorePath); errors.Is(err, os.ErrNotExist) {
		return os.WriteFile(ignorePath, []byte("*\n"), 0644)
	} else {
		return err
	}
}

func checkAvailableDiskSpace(dir string, requiredBytes int64) error {
	if requiredBytes <= 0 {
		return nil
	}
	var stat syscall.Statfs_t
	if err := syscall.Statfs(dir, &stat); err != nil {
		return err
	}
	available := uint64(stat.Bavail) * uint64(stat.Bsize)
	if available < uint64(requiredBytes) {
		return ErrInsufficientDiskSpace
	}
	return nil
}

func (s *Service) mediaUploadSessionDir(taskID, sessionID string) (string, string, error) {
	if s.mediaConfig == nil {
		return "", "", ErrMediaUploadRootNotConfigured
	}
	cfg := s.mediaConfig()
	base := uploadStagingBase(cfg.Downloads.MojiRoot)
	if base == "" {
		return "", "", ErrMediaUploadRootNotConfigured
	}
	safeTask, err := sanitizeUploadSegment(taskID)
	if err != nil {
		return "", "", ErrMediaUploadSessionNotFound
	}
	safeSession, err := sanitizeUploadSegment(sessionID)
	if err != nil {
		return "", "", ErrMediaUploadSessionNotFound
	}
	return base, filepath.Join(base, safeTask, safeSession), nil
}

func readUploadSessionFile(sessionDir string) (MediaUploadSession, error) {
	data, err := os.ReadFile(filepath.Join(sessionDir, mediaUploadSessionFile))
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return MediaUploadSession{}, ErrMediaUploadSessionNotFound
		}
		return MediaUploadSession{}, err
	}
	var session MediaUploadSession
	if err := json.Unmarshal(data, &session); err != nil {
		return MediaUploadSession{}, err
	}
	return session, nil
}

func writeUploadSessionFile(sessionDir string, session MediaUploadSession) error {
	data, err := json.Marshal(session)
	if err != nil {
		return err
	}
	tmp, err := os.CreateTemp(sessionDir, "session-*.tmp")
	if err != nil {
		return err
	}
	tmpPath := tmp.Name()
	_, writeErr := tmp.Write(data)
	closeErr := tmp.Close()
	if writeErr != nil {
		_ = os.Remove(tmpPath)
		return writeErr
	}
	if closeErr != nil {
		_ = os.Remove(tmpPath)
		return closeErr
	}
	return os.Rename(tmpPath, filepath.Join(sessionDir, mediaUploadSessionFile))
}

func buildUploadSessionFiles(specs []CreateMediaUploadFileRequest) ([]MediaUploadFileState, int64, error) {
	if len(specs) == 0 || len(specs) > 128 {
		return nil, 0, fmt.Errorf("%w: provide between 1 and 128 files", ErrMediaUploadInvalidFiles)
	}
	files := make([]MediaUploadFileState, len(specs))
	mainIndices := make([]int, 0, len(specs))
	explicitOrder := false
	seenPart := map[int]bool{}
	var totalBytes int64
	for i, spec := range specs {
		if spec.Size <= 0 {
			return nil, 0, fmt.Errorf("%w: file size must be positive", ErrMediaUploadInvalidFiles)
		}
		relPath, err := sanitizeUploadFileName(i, spec.Name)
		if err != nil {
			return nil, 0, fmt.Errorf("%w: invalid file name %q", ErrMediaUploadInvalidFiles, spec.Name)
		}
		role := strings.ToUpper(strings.TrimSpace(spec.Role))
		switch role {
		case "MAIN":
			if !mediafiles.Video(relPath) {
				return nil, 0, fmt.Errorf("%w: unsupported video file %q", ErrMediaUploadInvalidFiles, spec.Name)
			}
			if spec.PartOrder < 0 {
				return nil, 0, fmt.Errorf("%w: invalid part order for %q", ErrMediaUploadInvalidFiles, spec.Name)
			}
			if spec.PartOrder > 0 {
				explicitOrder = true
				if seenPart[spec.PartOrder] {
					return nil, 0, fmt.Errorf("%w: duplicate part order %d", ErrMediaUploadInvalidFiles, spec.PartOrder)
				}
				seenPart[spec.PartOrder] = true
			}
			mainIndices = append(mainIndices, i)
		case "SUBTITLE":
			if !mediafiles.IsSubtitle(relPath) {
				return nil, 0, fmt.Errorf("%w: unsupported subtitle file %q", ErrMediaUploadInvalidFiles, spec.Name)
			}
		default:
			return nil, 0, fmt.Errorf("%w: unknown file role %q", ErrMediaUploadInvalidFiles, spec.Role)
		}
		if totalBytes > (1<<62)-spec.Size {
			return nil, 0, fmt.Errorf("%w: upload size overflow", ErrMediaUploadInvalidFiles)
		}
		totalBytes += spec.Size
		files[i] = MediaUploadFileState{
			Index:     i,
			Name:      strings.TrimSpace(path.Base(strings.ReplaceAll(spec.Name, "\\", "/"))),
			Role:      role,
			PartOrder: spec.PartOrder,
			Size:      spec.Size,
			RelPath:   relPath,
		}
	}
	if len(mainIndices) == 0 {
		return nil, 0, fmt.Errorf("%w: at least one main video file is required", ErrMediaUploadInvalidFiles)
	}
	if explicitOrder {
		for _, idx := range mainIndices {
			if files[idx].PartOrder <= 0 {
				return nil, 0, fmt.Errorf("%w: every main video must specify a part order", ErrMediaUploadInvalidFiles)
			}
		}
		sort.SliceStable(mainIndices, func(a, b int) bool {
			return files[mainIndices[a]].PartOrder < files[mainIndices[b]].PartOrder
		})
	}
	for order, idx := range mainIndices {
		files[idx].PartOrder = order + 1
	}
	return files, totalBytes, nil
}

func (s *Service) CreateMediaUploadSession(ctx context.Context, taskID string, req CreateMediaUploadRequest) (*MediaUploadSession, error) {
	taskID = strings.TrimSpace(taskID)
	if taskID == "" {
		return nil, errors.New("taskruntime: task id is required")
	}
	unlock := s.lockTask(taskID)
	defer unlock()

	task, err := s.store.Find(ctx, taskID)
	if err != nil {
		return nil, err
	}
	if task == nil {
		return nil, fmt.Errorf("%w (%q)", ErrTaskNotFound, taskID)
	}
	s.mediaMu.Lock()
	_, activeMedia := s.mediaJobs[taskID]
	s.mediaMu.Unlock()
	if activeMedia || !canUploadTaskMedia(task) {
		return nil, ErrMediaUploadUnavailable
	}
	if req.ExpectedRevision > 0 && task.Revision != req.ExpectedRevision {
		return nil, ErrTaskRevisionConflict
	}

	files, totalBytes, err := buildUploadSessionFiles(req.Files)
	if err != nil {
		return nil, err
	}

	sessionID := strings.ReplaceAll(uuid.NewString(), "-", "")
	base, sessionDir, err := s.mediaUploadSessionDir(taskID, sessionID)
	if err != nil {
		return nil, err
	}
	if err := ensureUploadStashIgnore(base); err != nil {
		return nil, err
	}
	if err := checkAvailableDiskSpace(base, totalBytes+mediaUploadDiskReserve); err != nil {
		return nil, err
	}
	if err := os.MkdirAll(sessionDir, 0755); err != nil {
		return nil, err
	}

	now := s.now().UTC()
	session := MediaUploadSession{
		SessionID:        sessionID,
		TaskID:           taskID,
		ExpectedRevision: req.ExpectedRevision,
		ChunkSize:        MediaUploadChunkSize,
		CreatedAt:        now,
		UpdatedAt:        now,
		Files:            files,
	}
	if err := writeUploadSessionFile(sessionDir, session); err != nil {
		_ = os.RemoveAll(sessionDir)
		return nil, err
	}
	return &session, nil
}

func (s *Service) WriteMediaUploadChunk(_ context.Context, taskID, sessionID string, fileIndex int, offset int64, body io.Reader) (*MediaUploadFileState, error) {
	if offset < 0 || fileIndex < 0 {
		return nil, ErrMediaUploadOffsetMismatch
	}
	_, sessionDir, err := s.mediaUploadSessionDir(taskID, sessionID)
	if err != nil {
		return nil, err
	}

	unlockFile := s.lockTask("upload-file:" + sessionID + ":" + strconv.Itoa(fileIndex))
	defer unlockFile()

	unlockSession := s.lockTask("upload-session:" + sessionID)
	session, err := readUploadSessionFile(sessionDir)
	if err != nil {
		unlockSession()
		return nil, err
	}
	if session.TaskID != taskID || fileIndex >= len(session.Files) {
		unlockSession()
		return nil, ErrMediaUploadSessionNotFound
	}
	fileSpec := session.Files[fileIndex]
	if fileSpec.Completed || offset != fileSpec.ReceivedBytes || offset >= fileSpec.Size {
		unlockSession()
		return nil, ErrMediaUploadOffsetMismatch
	}
	remaining := fileSpec.Size - offset
	maxChunk := min(remaining, MaxMediaUploadChunkSize)
	dstPath := filepath.Join(sessionDir, fileSpec.RelPath)
	unlockSession()

	f, err := os.OpenFile(dstPath, os.O_CREATE|os.O_WRONLY, 0644)
	if err != nil {
		return nil, err
	}
	if _, err := f.Seek(offset, io.SeekStart); err != nil {
		_ = f.Close()
		return nil, err
	}
	buf := make([]byte, 256*1024)
	written, copyErr := io.CopyBuffer(f, io.LimitReader(body, maxChunk+1), buf)
	if copyErr != nil {
		_ = f.Truncate(offset)
		_ = f.Close()
		return nil, copyErr
	}
	if written == 0 || written > maxChunk {
		_ = f.Truncate(offset)
		_ = f.Close()
		return nil, ErrMediaUploadOffsetMismatch
	}
	if err := f.Truncate(offset + written); err != nil {
		_ = f.Close()
		return nil, err
	}
	if err := f.Close(); err != nil {
		return nil, err
	}

	unlockSession = s.lockTask("upload-session:" + sessionID)
	defer unlockSession()
	latest, err := readUploadSessionFile(sessionDir)
	if err != nil {
		return nil, err
	}
	if latest.TaskID != taskID || fileIndex >= len(latest.Files) {
		return nil, ErrMediaUploadSessionNotFound
	}
	latest.Files[fileIndex].ReceivedBytes = offset + written
	latest.Files[fileIndex].Completed = latest.Files[fileIndex].ReceivedBytes == latest.Files[fileIndex].Size
	latest.UpdatedAt = s.now().UTC()
	if err := writeUploadSessionFile(sessionDir, latest); err != nil {
		return nil, err
	}
	updated := latest.Files[fileIndex]
	return &updated, nil
}

func (s *Service) CancelMediaUpload(ctx context.Context, taskID, sessionID string) error {
	base, sessionDir, err := s.mediaUploadSessionDir(taskID, sessionID)
	if err != nil {
		return err
	}
	unlockSession := s.lockTask("upload-session:" + sessionID)
	defer unlockSession()

	session, err := readUploadSessionFile(sessionDir)
	if err != nil {
		return err
	}
	if session.TaskID != taskID {
		return ErrMediaUploadSessionNotFound
	}

	unlockTask := s.lockTask(taskID)
	defer unlockTask()
	task, findErr := s.store.Find(ctx, taskID)
	if findErr == nil && task != nil && isSessionReferencedByTask(task, sessionDir, sessionID) {
		return ErrMediaUploadUnavailable
	}
	if err := os.RemoveAll(sessionDir); err != nil {
		return err
	}
	pruneEmptyUploadParent(base, filepath.Dir(sessionDir))
	return nil
}

func (s *Service) CommitMediaUpload(ctx context.Context, taskID, sessionID string) (*Task, error) {
	taskID = strings.TrimSpace(taskID)
	if taskID == "" {
		return nil, errors.New("taskruntime: task id is required")
	}
	_, sessionDir, err := s.mediaUploadSessionDir(taskID, sessionID)
	if err != nil {
		return nil, err
	}

	unlockSession := s.lockTask("upload-session:" + sessionID)
	session, err := readUploadSessionFile(sessionDir)
	if err != nil {
		unlockSession()
		return nil, err
	}
	if session.TaskID != taskID {
		unlockSession()
		return nil, ErrMediaUploadSessionNotFound
	}
	for _, file := range session.Files {
		if !file.Completed || file.ReceivedBytes != file.Size {
			unlockSession()
			return nil, ErrMediaUploadIncomplete
		}
		info, statErr := os.Stat(filepath.Join(sessionDir, file.RelPath))
		if statErr != nil || !info.Mode().IsRegular() || info.Size() != file.Size {
			unlockSession()
			return nil, ErrMediaUploadIncomplete
		}
	}
	unlockSession()

	plan, err := buildUploadedMediaPlan(session.Files)
	if err != nil {
		return nil, err
	}

	unlockTask := s.lockTask(taskID)
	defer unlockTask()
	task, err := s.store.Find(ctx, taskID)
	if err != nil {
		return nil, err
	}
	if task == nil {
		return nil, fmt.Errorf("%w (%q)", ErrTaskNotFound, taskID)
	}
	s.mediaMu.Lock()
	_, activeMedia := s.mediaJobs[taskID]
	s.mediaMu.Unlock()
	if activeMedia || !canUploadTaskMedia(task) {
		return nil, ErrMediaUploadUnavailable
	}
	if session.ExpectedRevision > 0 && task.Revision != session.ExpectedRevision {
		return nil, ErrTaskRevisionConflict
	}

	target := &uploadedMediaTarget{
		SessionID:  sessionID,
		SessionDir: sessionDir,
		Plan:       plan,
	}
	needsCleanup := restartTorrentHash(task) != "" ||
		task.MojiTransferPath != "" ||
		task.MojiSourcePath != "" ||
		task.ContentPath != "" ||
		len(task.StashSceneIDs()) > 0
	if needsCleanup {
		return s.restartWithOptions(ctx, task, nil, restartTarget{Upload: target})
	}
	return s.commitUploadedMedia(ctx, cloneTask(task), target)
}

func buildUploadedMediaPlan(specs []MediaUploadFileState) (mediafiles.Plan, error) {
	sortedMains := make([]MediaUploadFileState, 0, len(specs))
	subs := make([]MediaUploadFileState, 0)
	for _, spec := range specs {
		if spec.Role == "MAIN" {
			sortedMains = append(sortedMains, spec)
		} else {
			subs = append(subs, spec)
		}
	}
	sort.SliceStable(sortedMains, func(i, j int) bool {
		return sortedMains[i].PartOrder < sortedMains[j].PartOrder
	})
	plan := mediafiles.Plan{
		Confirmed:     true,
		KeepSubtitles: true,
		Applied:       true,
		Files:         make([]mediafiles.File, 0, len(specs)),
	}
	for i, main := range sortedMains {
		plan.Files = append(plan.Files, mediafiles.File{
			Index:    main.Index,
			Path:     main.RelPath,
			Size:     main.Size,
			Kind:     mediafiles.Main,
			Part:     i + 1,
			Selected: true,
			Reason:   "USER_UPLOADED",
		})
	}
	for _, sub := range subs {
		plan.Files = append(plan.Files, mediafiles.File{
			Index:    sub.Index,
			Path:     sub.RelPath,
			Size:     sub.Size,
			Kind:     mediafiles.Subtitle,
			Part:     0,
			Selected: true,
			Reason:   "USER_UPLOADED",
		})
	}
	if err := plan.Validate(); err != nil {
		return mediafiles.Plan{}, err
	}
	return plan, nil
}

func (s *Service) commitUploadedMedia(ctx context.Context, next *Task, target *uploadedMediaTarget) (*Task, error) {
	if target == nil {
		return nil, ErrMediaUploadInvalidFiles
	}
	rawNow := s.now()
	now := rawNow.UTC()
	s.resetTaskStall(next.ID, rawNow)

	next.SelectedResourceID = ""
	next.IndexerResource = nil
	next.Candidate = Candidate{}
	next.TorrentURL = ""
	next.TorrentFileData = nil
	next.TorrentIdentityHash = ""
	next.TorrentIdentityMagnet = ""
	next.TorrentHash = ""
	next.TorrentName = ""
	next.QBittorrentState = ""
	next.ContentPath = ""
	next.SavePath = ""
	next.TransferError = ""
	next.MojiTransferPath = ""
	next.StashScanPath = ""
	next.StashScanJobID = ""
	next.StashIngestPhase = ""
	next.StashGenerateJobID = ""
	next.StashIdentifyJobID = ""
	next.StashSceneIDsJSON = ""
	next.StashSceneRecoveryCount = 0
	next.StashScanError = ""
	next.StashScanHint = ""
	next.StashScanStartedAt = nil
	next.SourcingNextCheckAt = nil
	next.RestartStateJSON = ""

	next.SourcingMode = "USER_SELECTED"
	next.ResourceConfirmed = true
	next.Progress = 1
	if next.SourcingCompletedAt == nil {
		next.SourcingCompletedAt = &now
	}
	next.DownloadCompletedAt = &now
	next.LastProgressAt = &now
	next.MojiSourcePath = target.SessionDir
	next.TransferAction = "MOVE"
	next.setFilePlan(target.Plan)
	setTaskStage(next, TaskStageTransferring, TaskStageStatusPending)
	clearTaskStageError(next)
	next.UpdatedAt = now
	if err := s.store.Update(ctx, next); err != nil {
		return nil, err
	}
	return next, nil
}

func isUploadedMediaTask(task *Task) bool {
	if task == nil || task.TorrentHash != "" || task.TorrentURL != "" {
		return false
	}
	for _, f := range task.FilePlan().Files {
		if f.Reason == "USER_UPLOADED" {
			return true
		}
	}
	return false
}

func isSessionReferencedByTask(task *Task, sessionDir, sessionID string) bool {
	if task == nil {
		return false
	}
	if task.MojiSourcePath != "" && filepath.Clean(task.MojiSourcePath) == filepath.Clean(sessionDir) {
		return true
	}
	if task.RestartStateJSON != "" {
		var state restartState
		if json.Unmarshal([]byte(task.RestartStateJSON), &state) == nil && state.UploadedMedia != nil {
			if state.UploadedMedia.SessionID == sessionID || filepath.Clean(state.UploadedMedia.SessionDir) == filepath.Clean(sessionDir) {
				return true
			}
		}
	}
	return false
}

func cleanupUploadedSessionDir(mojiRoot, sessionDir string) {
	if !isUploadStagingPath(mojiRoot, sessionDir) {
		return
	}
	cleanSession := filepath.Clean(sessionDir)
	_ = os.Remove(filepath.Join(cleanSession, mediaUploadSessionFile))
	_ = os.Remove(cleanSession)
	pruneEmptyUploadParent(uploadStagingBase(mojiRoot), filepath.Dir(cleanSession))
}

func pruneEmptyUploadParent(base, taskDir string) {
	cleanBase := filepath.Clean(base)
	cleanTaskDir := filepath.Clean(taskDir)
	if cleanTaskDir == cleanBase || !strings.HasPrefix(cleanTaskDir, cleanBase+string(filepath.Separator)) {
		return
	}
	_ = os.Remove(cleanTaskDir)
}

func (s *Service) CleanupStaleMediaUploads(ctx context.Context, ttl time.Duration) error {
	if s.mediaConfig == nil {
		return nil
	}
	if ttl <= 0 {
		ttl = DefaultMediaUploadTTL
	}
	cfg := s.mediaConfig()
	base := uploadStagingBase(cfg.Downloads.MojiRoot)
	if base == "" {
		return nil
	}
	taskEntries, err := os.ReadDir(base)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	tasks, err := s.store.List(ctx)
	if err != nil {
		return err
	}
	activeDirs := map[string]bool{}
	for _, t := range tasks {
		if t.MojiSourcePath != "" {
			activeDirs[filepath.Clean(t.MojiSourcePath)] = true
		}
		if t.RestartStateJSON != "" {
			var state restartState
			if json.Unmarshal([]byte(t.RestartStateJSON), &state) == nil && state.UploadedMedia != nil && state.UploadedMedia.SessionDir != "" {
				activeDirs[filepath.Clean(state.UploadedMedia.SessionDir)] = true
			}
		}
	}
	cutoff := s.now().UTC().Add(-ttl)
	for _, taskEntry := range taskEntries {
		if !taskEntry.IsDir() {
			continue
		}
		taskDir := filepath.Join(base, taskEntry.Name())
		sessions, readErr := os.ReadDir(taskDir)
		if readErr != nil {
			continue
		}
		for _, sessionEntry := range sessions {
			if !sessionEntry.IsDir() {
				continue
			}
			sessionDir := filepath.Join(taskDir, sessionEntry.Name())
			if activeDirs[filepath.Clean(sessionDir)] {
				continue
			}
			session, parseErr := readUploadSessionFile(sessionDir)
			var modTime time.Time
			if parseErr == nil && !session.UpdatedAt.IsZero() {
				modTime = session.UpdatedAt
			} else if info, statErr := sessionEntry.Info(); statErr == nil {
				modTime = info.ModTime()
			}
			if !modTime.IsZero() && modTime.After(cutoff) {
				continue
			}
			if rmErr := os.RemoveAll(sessionDir); rmErr != nil {
				logging.Warnf("taskruntime: remove stale upload session %s: %v", sessionDir, rmErr)
			}
		}
		pruneEmptyUploadParent(base, taskDir)
	}
	return nil
}
