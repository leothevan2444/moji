package taskruntime

import (
	"bytes"
	"context"
	"errors"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/leothevan2444/moji/internal/film"
	"github.com/leothevan2444/moji/internal/mediafiles"
	"github.com/leothevan2444/moji/internal/stashsync"
	"github.com/leothevan2444/moji/pkg/qbittorrent"
)

func TestManualMagnetCodeConfirmationAllowsMissingOrUnverifiedDn(t *testing.T) {
	ctx := context.Background()
	store := NewMemoryTaskStore()
	task := createWaitingTask(t, store)
	qbt := &fakeTorrentAdder{err: errors.New("qbt offline")}
	s, err := NewService(fakeTracker{}, qbt, store)
	if err != nil {
		t.Fatal(err)
	}

	magnetNoDn := "magnet:?xt=urn:btih:21B8C90E4F1234567890ABCDEF1234567890ABCD"
	if _, err := s.ResolveBlockedSourcingTask(ctx, task.ID, ResolveBlockedSourcingRequest{URL: magnetNoDn}); SourcingValidationErrorCode(err) != TaskStageErrorCandidateUnverified {
		t.Fatalf("expected unverified error without confirmation, got %v", err)
	}

	// Confirming a magnet without dn= succeeds even if initial qB add fails, and RetryTask honors persisted confirmation.
	_, err = s.ResolveBlockedSourcingTask(ctx, task.ID, ResolveBlockedSourcingRequest{
		URL:                 magnetNoDn,
		ConfirmCodeMismatch: true,
	})
	if err == nil {
		t.Fatal("expected initial qB submit error")
	}
	blocked, _ := store.Find(ctx, task.ID)
	if blocked.Stage != TaskStageDownloading || blocked.StageStatus != TaskStageStatusBlocked || blocked.StageErrorCode != TaskStageErrorTorrentSubmit {
		t.Fatalf("unexpected task state after confirmed submit failure: %+v", blocked)
	}

	qbt.err = nil
	retried, err := s.RetryTask(ctx, task.ID, nil)
	if err == nil {
		err = s.processQueuedSourcing(ctx, task.ID)
		retried, _ = store.Find(ctx, task.ID)
	}
	if err != nil {
		t.Fatalf("retry of confirmed dn-less magnet failed: %v", err)
	}
	if retried.Stage != TaskStageDownloading || retried.StageStatus != TaskStageStatusRunning || len(qbt.options.URLs) != 1 || qbt.options.URLs[0] != magnetNoDn {
		t.Fatalf("unexpected retried task state: %+v opts=%+v", retried, qbt.options)
	}
}

func TestDownloadingTaskManualReplacementCleansOldTorrentAndResetsStall(t *testing.T) {
	ctx := context.Background()
	store, m := relationalStore(t)
	_ = m
	oldHash := strings.Repeat("1", 40)
	now := time.Now().UTC()
	clockNow := now
	qbt := &fakeTorrentAdder{
		torrents: []qbittorrent.Torrent{{
			Hash:        oldHash,
			Name:        "OFJE-657 stalled",
			Tags:        ManagedTorrentTag,
			ContentPath: "/downloads/OFJE-657",
			Progress:    0.25,
			State:       qbittorrent.TorrentStateStalledDL,
		}},
		deleteErr: errors.New("qbt busy"),
	}
	s, err := NewService(fakeTracker{}, qbt, store, WithClock(func() time.Time { return clockNow }))
	if err != nil {
		t.Fatal(err)
	}

	task := &Task{
		ID:                  "dl-replace",
		Film:                testFilm("OFJE-657"),
		Code:                "OFJE-657",
		Source:              TaskSourceManual,
		SourcingMode:        "AUTO",
		Stage:               TaskStageDownloading,
		StageStatus:         TaskStageStatusRunning,
		TorrentHash:         oldHash,
		TorrentIdentityHash: oldHash,
		Progress:            0.25,
		CreatedAt:           now.Add(-2 * time.Hour),
		UpdatedAt:           now,
	}
	if err := store.Create(ctx, task); err != nil {
		t.Fatal(err)
	}
	// Accumulate stall duration and dead score before replacement.
	s.observeTaskStall(task, map[string]qbittorrent.Torrent{strings.ToLower(oldHash): qbt.torrents[0]}, now.Add(-time.Hour))
	s.observeTaskStall(task, map[string]qbittorrent.Torrent{strings.ToLower(oldHash): qbt.torrents[0]}, now)
	clockNow = now.Add(time.Minute)

	// Stale revision is rejected.
	newTorrent := []byte(testTorrentFile("OFJE-657 new", []string{"OFJE-657.mp4"}))
	if _, err := s.ResolveBlockedSourcingTask(ctx, task.ID, ResolveBlockedSourcingRequest{
		TorrentData:      newTorrent,
		ExpectedRevision: task.Revision + 99,
	}); !errors.Is(err, ErrTaskRevisionConflict) {
		t.Fatalf("expected revision conflict, got %v", err)
	}

	// Same hash cannot replace itself.
	if _, err := s.ResolveBlockedSourcingTask(ctx, task.ID, ResolveBlockedSourcingRequest{
		URL:                 "magnet:?xt=urn:btih:" + oldHash + "&dn=OFJE-657",
		ExpectedRevision:    task.Revision,
		ConfirmCodeMismatch: true,
	}); !errors.Is(err, ErrDuplicateTorrentTask) {
		t.Fatalf("expected duplicate torrent error for same hash, got %v", err)
	}

	// Replacement interrupts during qB delete and leaves durable cleanup checkpoint.
	_, err = s.ResolveBlockedSourcingTask(ctx, task.ID, ResolveBlockedSourcingRequest{
		TorrentData:      newTorrent,
		ExpectedRevision: task.Revision,
	})
	if !errors.Is(err, ErrRestartCleanup) {
		t.Fatalf("expected restart cleanup pending error, got %v", err)
	}
	meta, err := parseTorrentMetadata(newTorrent)
	if err != nil {
		t.Fatal(err)
	}
	other := &Task{ID: "other-task", Code: "TEST-999", TorrentIdentityHash: meta.InfoHash, Stage: TaskStageDownloading, StageStatus: TaskStageStatusPending, CreatedAt: now, UpdatedAt: now}
	if err := store.Create(ctx, other); !errors.Is(err, ErrDuplicateTorrentTask) {
		t.Fatalf("pending manual replacement must reserve new hash: %v", err)
	}

	// Recover cleanup when qB becomes available.
	qbt.deleteErr = nil
	s.resumeReportChoices(ctx)

	saved, err := store.Find(ctx, task.ID)
	if err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(qbt.deleteHashes, []string{oldHash}) || !qbt.deleteFiles {
		t.Fatalf("old torrent was not deleted with files: hashes=%v deleteFiles=%v", qbt.deleteHashes, qbt.deleteFiles)
	}
	if saved.RestartStateJSON != "" || saved.Stage != TaskStageDownloading || saved.StageStatus != TaskStageStatusRunning {
		t.Fatalf("replacement did not finish cleanly: %+v", saved)
	}
	if saved.TorrentIdentityHash != meta.InfoHash || !bytes.Equal(saved.TorrentFileData, newTorrent) {
		t.Fatalf("new torrent binding not applied: hash=%s want=%s", saved.TorrentIdentityHash, meta.InfoHash)
	}
	if saved.StallSeconds != 0 || saved.DeadScore != 0 {
		t.Fatalf("expected stall duration and dead score to reset, got stall=%d dead=%d", saved.StallSeconds, saved.DeadScore)
	}

	// Completed download is rejected from manual source replacement.
	saved.Progress = 1
	doneAt := now
	saved.DownloadCompletedAt = &doneAt
	if err := store.Update(ctx, saved); err != nil {
		t.Fatal(err)
	}
	if _, err := s.ResolveBlockedSourcingTask(ctx, task.ID, ResolveBlockedSourcingRequest{
		URL:                 "magnet:?xt=urn:btih:" + strings.Repeat("2", 40) + "&dn=OFJE-657",
		ConfirmCodeMismatch: true,
	}); !errors.Is(err, ErrSourcingUnavailable) {
		t.Fatalf("expected sourcing unavailable after download completion, got %v", err)
	}
}

type recordingPreparer struct {
	mu       sync.Mutex
	requests []mediafiles.Request
}

func (p *recordingPreparer) Prepare(_ context.Context, req mediafiles.Request) (mediafiles.Result, error) {
	p.mu.Lock()
	p.requests = append(p.requests, req)
	p.mu.Unlock()
	outDir := filepath.Join(req.TargetRoot, film.SafeName(req.Code))
	if err := os.MkdirAll(outDir, 0755); err != nil {
		return mediafiles.Result{}, err
	}
	videoOut := filepath.Join(outDir, film.SafeName(req.Code)+".mkv")
	if err := os.WriteFile(videoOut, []byte("merged"), 0644); err != nil {
		return mediafiles.Result{}, err
	}
	if req.Action == "MOVE" {
		for _, f := range req.Plan.Files {
			_ = os.Remove(filepath.Join(req.SourceRoot, f.Path))
		}
	}
	return mediafiles.Result{Directory: outDir, VideoPath: videoOut}, nil
}

func TestDirectMediaUploadMultiPartAndSubtitlesEndToEnd(t *testing.T) {
	ctx := context.Background()
	store, _ := relationalStore(t)
	root := t.TempDir()
	downloadsRoot := filepath.Join(root, "downloads")
	libraryRoot := filepath.Join(root, "library")
	stashRoot := filepath.Join(root, "stash")
	oldHash := strings.Repeat("a", 40)
	now := time.Now().UTC()

	qbt := &fakeTorrentAdder{
		torrents: []qbittorrent.Torrent{{
			Hash:        oldHash,
			Name:        "ABCD-321",
			Tags:        ManagedTorrentTag,
			ContentPath: "/downloads/ABCD-321",
			Progress:    0.4,
			State:       qbittorrent.TorrentStateDownloading,
		}},
		deleteErr: errors.New("cleanup paused"),
	}
	preparer := &recordingPreparer{}
	cfgProvider := func() stashsync.IntegrationConfig {
		return stashsync.IntegrationConfig{
			Downloads: stashsync.DownloadsPathConfig{MojiRoot: downloadsRoot, QBRoot: ""},
			Library:   stashsync.LibraryPathConfig{MojiRoot: libraryRoot, StashRoot: stashRoot},
			Transfer:  stashsync.TransferConfig{Action: stashsync.TransferActionCopy},
		}
	}
	s, err := NewService(fakeTracker{}, qbt, store, WithMediaPreparation(cfgProvider, preparer))
	if err != nil {
		t.Fatal(err)
	}
	s.SetMediaPreparationContext(ctx)

	task := &Task{
		ID:                  "upload-task",
		Film:                testFilm("ABCD-321"),
		Code:                "ABCD-321",
		Source:              TaskSourceSearch,
		SourcingMode:        "AUTO",
		Stage:               TaskStageDownloading,
		StageStatus:         TaskStageStatusRunning,
		TorrentHash:         oldHash,
		TorrentIdentityHash: oldHash,
		Progress:            0.4,
		CreatedAt:           now,
		UpdatedAt:           now,
	}
	if err := store.Create(ctx, task); err != nil {
		t.Fatal(err)
	}

	partB := []byte("part-2-bytes")
	partA := []byte("part-1-bytes-longer")
	subData := []byte("1\n00:00:01,000 --> 00:00:02,000\nhello\n")

	session, err := s.CreateMediaUploadSession(ctx, task.ID, CreateMediaUploadRequest{
		ExpectedRevision: task.Revision,
		Files: []CreateMediaUploadFileRequest{
			{Name: "cd2.mp4", Size: int64(len(partB)), Role: "MAIN", PartOrder: 2},
			{Name: "cd1.mp4", Size: int64(len(partA)), Role: "MAIN", PartOrder: 1},
			{Name: "ABCD-321.srt", Size: int64(len(subData)), Role: "SUBTITLE"},
		},
	})
	if err != nil {
		t.Fatalf("create upload session failed: %v", err)
	}

	if _, err := os.Stat(filepath.Join(downloadsRoot, mediaUploadDirName, ".stashignore")); err != nil {
		t.Fatalf("missing .stashignore in upload root: %v", err)
	}

	// Out-of-order offset must be rejected.
	if _, err := s.WriteMediaUploadChunk(ctx, task.ID, session.SessionID, 0, 4, bytes.NewReader(partB[4:])); !errors.Is(err, ErrMediaUploadOffsetMismatch) {
		t.Fatalf("expected offset mismatch, got %v", err)
	}
	// Upload file 0 in two chunks, files 1 and 2 in single chunks.
	if _, err := s.WriteMediaUploadChunk(ctx, task.ID, session.SessionID, 0, 0, bytes.NewReader(partB[:5])); err != nil {
		t.Fatal(err)
	}
	if _, err := s.WriteMediaUploadChunk(ctx, task.ID, session.SessionID, 0, 5, bytes.NewReader(partB[5:])); err != nil {
		t.Fatal(err)
	}
	if _, err := s.WriteMediaUploadChunk(ctx, task.ID, session.SessionID, 1, 0, bytes.NewReader(partA)); err != nil {
		t.Fatal(err)
	}
	if _, err := s.WriteMediaUploadChunk(ctx, task.ID, session.SessionID, 2, 0, bytes.NewReader(subData)); err != nil {
		t.Fatal(err)
	}

	// Initial commit fails qB cleanup and preserves staged files in cleanup checkpoint.
	if _, err := s.CommitMediaUpload(ctx, task.ID, session.SessionID); !errors.Is(err, ErrRestartCleanup) {
		t.Fatalf("expected cleanup checkpoint on qB failure, got %v", err)
	}
	_, sessionDir, _ := s.mediaUploadSessionDir(task.ID, session.SessionID)
	if _, err := os.Stat(filepath.Join(sessionDir, session.Files[1].RelPath)); err != nil {
		t.Fatalf("uploaded staging file should remain preserved when qB cleanup blocks: %v", err)
	}

	// Recover cleanup -> transitions to TRANSFERRING / PENDING.
	qbt.deleteErr = nil
	s.resumeReportChoices(ctx)

	committed, err := store.Find(ctx, task.ID)
	if err != nil {
		t.Fatal(err)
	}
	if committed.Stage != TaskStageTransferring || committed.StageStatus != TaskStageStatusPending || committed.SourcingMode != "USER_SELECTED" || !isUploadedMediaTask(committed) || committed.TorrentHash != "" || committed.Progress != 1 {
		t.Fatalf("unexpected committed upload task state: %+v", committed)
	}
	plan := committed.FilePlan()
	videos := plan.Videos()
	if len(videos) != 2 || videos[0].Path != session.Files[1].RelPath || videos[1].Path != session.Files[0].RelPath {
		t.Fatalf("unexpected video part ordering in plan: %+v", videos)
	}

	// Run media preparation -> forces MOVE despite global COPY and cleans session dir.
	if _, err := s.startMediaPreparation(ctx, committed); err != nil {
		t.Fatalf("startMediaPreparation failed: %v", err)
	}
	deadline := time.Now().Add(3 * time.Second)
	for time.Now().Before(deadline) {
		latest, _ := store.Find(ctx, task.ID)
		if latest.Stage == TaskStageScanning && latest.StageStatus == TaskStageStatusPending {
			break
		}
		time.Sleep(15 * time.Millisecond)
	}
	finalTask, _ := store.Find(ctx, task.ID)
	if finalTask.Stage != TaskStageScanning || finalTask.TransferAction != "MOVE" {
		t.Fatalf("expected SCANNING with MOVE delivery, got %+v", finalTask)
	}
	if _, err := os.Stat(sessionDir); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("expected session directory to be removed after delivery, got %v", err)
	}
	if _, err := os.Stat(filepath.Join(downloadsRoot, mediaUploadDirName, ".stashignore")); err != nil {
		t.Fatalf("upload root .stashignore should persist: %v", err)
	}
	preparer.mu.Lock()
	if len(preparer.requests) != 1 || preparer.requests[0].Action != "MOVE" {
		t.Fatalf("unexpected preparer requests: %+v", preparer.requests)
	}
	preparer.mu.Unlock()
}

func TestCleanupStaleMediaUploadsSkipsActiveSessions(t *testing.T) {
	ctx := context.Background()
	store := NewMemoryTaskStore()
	root := t.TempDir()
	now := time.Now().UTC()
	cfgProvider := func() stashsync.IntegrationConfig {
		return stashsync.IntegrationConfig{
			Downloads: stashsync.DownloadsPathConfig{MojiRoot: root},
		}
	}
	s, err := NewService(fakeTracker{}, &fakeTorrentAdder{}, store, WithMediaPreparation(cfgProvider, nil))
	if err != nil {
		t.Fatal(err)
	}

	activeDir := filepath.Join(root, mediaUploadDirName, "t1", "active-sess")
	orphanStaleDir := filepath.Join(root, mediaUploadDirName, "t2", "old-orphan")
	orphanFreshDir := filepath.Join(root, mediaUploadDirName, "t3", "fresh-orphan")
	for _, dir := range []string{activeDir, orphanStaleDir, orphanFreshDir} {
		if err := os.MkdirAll(dir, 0755); err != nil {
			t.Fatal(err)
		}
	}
	_ = writeUploadSessionFile(activeDir, MediaUploadSession{SessionID: "active-sess", TaskID: "t1", UpdatedAt: now.Add(-48 * time.Hour)})
	_ = writeUploadSessionFile(orphanStaleDir, MediaUploadSession{SessionID: "old-orphan", TaskID: "t2", UpdatedAt: now.Add(-48 * time.Hour)})
	_ = writeUploadSessionFile(orphanFreshDir, MediaUploadSession{SessionID: "fresh-orphan", TaskID: "t3", UpdatedAt: now.Add(-2 * time.Hour)})

	if err := store.Create(ctx, &Task{
		ID: "t1", Code: "TEST-001", Stage: TaskStageTransferring, StageStatus: TaskStageStatusPending,
		SourcingMode: "USER_SELECTED", MojiSourcePath: activeDir, CreatedAt: now, UpdatedAt: now,
	}); err != nil {
		t.Fatal(err)
	}

	if err := s.CleanupStaleMediaUploads(ctx, 24*time.Hour); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(activeDir); err != nil {
		t.Fatalf("active upload session must be preserved: %v", err)
	}
	if _, err := os.Stat(orphanFreshDir); err != nil {
		t.Fatalf("fresh orphan session must be preserved: %v", err)
	}
	if _, err := os.Stat(orphanStaleDir); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("stale orphan session should be deleted, err=%v", err)
	}
}
