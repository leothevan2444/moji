package taskruntime

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"reflect"
	"sync"
	"testing"
	"time"

	"github.com/leothevan2444/moji/internal/mediafiles"
	"github.com/leothevan2444/moji/internal/stashsync"
	"github.com/leothevan2444/moji/pkg/qbittorrent"
)

type fakeQBServerState struct {
	mu          sync.Mutex
	torrents    []qbittorrent.Torrent
	filesByHash map[string][]qbittorrent.TorrentContentFile
	infoCalls   int
	fileHashes  []string
	blockHash   string
	blockStart  chan struct{}
}

func newFakeQBServer(t *testing.T, state *fakeQBServerState) *httptest.Server {
	t.Helper()
	mux := http.NewServeMux()
	mux.HandleFunc("/api/v2/torrents/info", func(w http.ResponseWriter, r *http.Request) {
		state.mu.Lock()
		state.infoCalls++
		payload := append([]qbittorrent.Torrent(nil), state.torrents...)
		state.mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(payload)
	})
	mux.HandleFunc("/api/v2/torrents/files", func(w http.ResponseWriter, r *http.Request) {
		hash := r.URL.Query().Get("hash")
		state.mu.Lock()
		state.fileHashes = append(state.fileHashes, hash)
		shouldBlock := state.blockHash != "" && state.blockHash == hash
		notify := state.blockStart
		files := append([]qbittorrent.TorrentContentFile(nil), state.filesByHash[hash]...)
		state.mu.Unlock()
		if shouldBlock {
			if notify != nil {
				select {
				case notify <- struct{}{}:
				default:
				}
			}
			<-r.Context().Done()
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(files)
	})
	return httptest.NewServer(mux)
}

func appliedVideoPlan(code string) mediafiles.Plan {
	p := mediafiles.Classify(code, []mediafiles.File{{Index: 0, Path: code + ".mkv", Size: 100}}, false)
	p.Applied = true
	return p
}

func TestSyncActiveProgressSkipsContentsForAppliedDownloadingAndCompletesTailTask(t *testing.T) {
	store, _ := relationalStore(t)
	ctx := context.Background()
	now := time.Now().UTC()

	state := &fakeQBServerState{
		filesByHash: map[string][]qbittorrent.TorrentContentFile{},
	}
	for i := 0; i < 150; i++ {
		code := fmt.Sprintf("SONE-%03d", i)
		hash := fmt.Sprintf("%040x", i+1)
		task := &Task{
			ID:                  fmt.Sprintf("task-%04d", i),
			Source:              TaskSourceManual,
			Code:                code,
			Stage:               TaskStageDownloading,
			StageStatus:         TaskStageStatusRunning,
			TorrentHash:         hash,
			TorrentIdentityHash: normalizeInfoHash(hash),
			SavePath:            "/q/downloads",
			CreatedAt:           now,
			UpdatedAt:           now,
		}
		task.setFilePlan(appliedVideoPlan(code))
		if err := store.Create(ctx, task); err != nil {
			t.Fatal(err)
		}
		state.torrents = append(state.torrents, qbittorrent.Torrent{
			Hash:     hash,
			Name:     code,
			Tags:     "moji",
			State:    qbittorrent.TorrentStateStalledDL,
			Progress: 0.4,
			SavePath: "/q/downloads",
		})
		state.filesByHash[hash] = []qbittorrent.TorrentContentFile{{Index: 0, Name: code + ".mkv", Size: 100, Progress: 0.4}}
	}

	tailHash := fmt.Sprintf("%040x", 999)
	tailTask := &Task{
		ID:                  "task-ff-tail",
		Source:              TaskSourceManual,
		Code:                "SONE-754",
		Stage:               TaskStageDownloading,
		StageStatus:         TaskStageStatusRunning,
		TorrentHash:         tailHash,
		TorrentIdentityHash: normalizeInfoHash(tailHash),
		SavePath:            "/q/downloads",
		CreatedAt:           now,
		UpdatedAt:           now,
	}
	tailTask.setFilePlan(appliedVideoPlan("SONE-754"))
	if err := store.Create(ctx, tailTask); err != nil {
		t.Fatal(err)
	}
	state.torrents = append(state.torrents, qbittorrent.Torrent{
		Hash:         tailHash,
		Name:         "SONE-754",
		Tags:         "moji",
		State:        qbittorrent.TorrentStateForcedUP,
		Progress:     1,
		CompletionOn: now.Unix(),
		SavePath:     "/q/downloads",
		ContentPath:  "/q/downloads/SONE-754.mkv",
	})
	state.filesByHash[tailHash] = []qbittorrent.TorrentContentFile{{Index: 0, Name: "SONE-754.mkv", Size: 100, Progress: 1}}

	server := newFakeQBServer(t, state)
	defer server.Close()
	qClient := qbittorrent.NewClient(func() qbittorrent.Config {
		return qbittorrent.Config{URL: server.URL}
	})
	cfg := mediaConfig()
	service, err := NewService(fakeTracker{}, qClient, store, WithMediaPreparation(func() stashsync.IntegrationConfig { return cfg }, &controlledPreparer{}))
	if err != nil {
		t.Fatal(err)
	}

	if err := service.SyncActiveProgress(ctx); err != nil {
		t.Fatalf("SyncActiveProgress failed: %v", err)
	}

	state.mu.Lock()
	infoCalls := state.infoCalls
	fileHashes := append([]string(nil), state.fileHashes...)
	state.mu.Unlock()
	if infoCalls != 1 {
		t.Fatalf("expected 1 GetTorrentList call, got %d", infoCalls)
	}
	if !reflect.DeepEqual(fileHashes, []string{tailHash}) {
		t.Fatalf("expected GetTorrentContents only for completed tail hash %s, got %v", tailHash, fileHashes)
	}

	updatedTail, err := store.Find(ctx, "task-ff-tail")
	if err != nil {
		t.Fatal(err)
	}
	if updatedTail.Stage != TaskStagePendingIngest || updatedTail.StageStatus != TaskStageStatusPending {
		t.Fatalf("expected tail task in PENDING_INGEST/PENDING, got %s/%s", updatedTail.Stage, updatedTail.StageStatus)
	}

	updatedHead, err := store.Find(ctx, "task-0000")
	if err != nil {
		t.Fatal(err)
	}
	if updatedHead.Stage != TaskStageDownloading || updatedHead.StageStatus != TaskStageStatusRunning || updatedHead.Progress != 0.4 || updatedHead.QBittorrentState != "stalledDL" {
		t.Fatalf("unexpected head task state: %+v", updatedHead)
	}
}

func TestSyncActiveProgressResumesCursorAndDoesNotBlockOnDeadlineExceeded(t *testing.T) {
	store, _ := relationalStore(t)
	ctx := context.Background()
	now := time.Now().UTC()

	specs := []struct {
		id    string
		code  string
		hash  string
		state qbittorrent.TorrentState
		prog  float64
	}{
		{id: "task-0", code: "AVSA-443", hash: fmt.Sprintf("%040x", 10), state: qbittorrent.TorrentStateStalledDL, prog: 0.5},
		{id: "task-a", code: "SONE-754", hash: fmt.Sprintf("%040x", 11), state: qbittorrent.TorrentStateForcedUP, prog: 1},
		{id: "task-b", code: "START-208", hash: fmt.Sprintf("%040x", 12), state: qbittorrent.TorrentStateForcedUP, prog: 1},
		{id: "task-c", code: "SSIS-618", hash: fmt.Sprintf("%040x", 13), state: qbittorrent.TorrentStateForcedUP, prog: 1},
	}

	state := &fakeQBServerState{
		filesByHash: map[string][]qbittorrent.TorrentContentFile{},
		blockHash:   specs[2].hash,
		blockStart:  make(chan struct{}, 1),
	}
	for _, spec := range specs {
		task := &Task{
			ID:                  spec.id,
			Source:              TaskSourceManual,
			Code:                spec.code,
			Stage:               TaskStageDownloading,
			StageStatus:         TaskStageStatusRunning,
			TorrentHash:         spec.hash,
			TorrentIdentityHash: normalizeInfoHash(spec.hash),
			SavePath:            "/q/downloads",
			CreatedAt:           now,
			UpdatedAt:           now,
		}
		task.setFilePlan(appliedVideoPlan(spec.code))
		if err := store.Create(ctx, task); err != nil {
			t.Fatal(err)
		}
		state.torrents = append(state.torrents, qbittorrent.Torrent{
			Hash:        spec.hash,
			Name:        spec.code,
			Tags:        "moji",
			State:       spec.state,
			Progress:    spec.prog,
			SavePath:    "/q/downloads",
			ContentPath: "/q/downloads/" + spec.code + ".mkv",
		})
		state.filesByHash[spec.hash] = []qbittorrent.TorrentContentFile{{Index: 0, Name: spec.code + ".mkv", Size: 100, Progress: 1}}
	}

	server := newFakeQBServer(t, state)
	defer server.Close()
	qClient := qbittorrent.NewClient(func() qbittorrent.Config {
		return qbittorrent.Config{URL: server.URL}
	})
	cfg := mediaConfig()
	service, err := NewService(fakeTracker{}, qClient, store, WithMediaPreparation(func() stashsync.IntegrationConfig { return cfg }, &controlledPreparer{}))
	if err != nil {
		t.Fatal(err)
	}

	round1Ctx, cancel := context.WithTimeout(ctx, 200*time.Millisecond)
	defer cancel()
	err = service.SyncActiveProgress(round1Ctx)
	if !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("expected context.DeadlineExceeded in round 1, got %v", err)
	}

	taskA, _ := store.Find(ctx, "task-a")
	taskB, _ := store.Find(ctx, "task-b")
	taskC, _ := store.Find(ctx, "task-c")
	if taskA.Stage != TaskStagePendingIngest {
		t.Fatalf("expected task-a completed in round 1, got %s/%s", taskA.Stage, taskA.StageStatus)
	}
	if taskB.Stage != TaskStageDownloading || taskB.StageStatus != TaskStageStatusRunning || taskB.StageErrorCode != "" {
		t.Fatalf("expected task-b unblocked after timeout, got %s/%s err=%q", taskB.Stage, taskB.StageStatus, taskB.StageErrorCode)
	}
	if taskC.Stage != TaskStageDownloading || taskC.StageStatus != TaskStageStatusRunning {
		t.Fatalf("expected task-c untouched in round 1, got %s/%s", taskC.Stage, taskC.StageStatus)
	}

	state.mu.Lock()
	state.blockHash = ""
	state.fileHashes = nil
	state.torrents[0].State = qbittorrent.TorrentStateForcedUP
	state.torrents[0].Progress = 1
	state.mu.Unlock()

	if err := service.SyncActiveProgress(ctx); err != nil {
		t.Fatalf("round 2 SyncActiveProgress failed: %v", err)
	}

	state.mu.Lock()
	round2Hashes := append([]string(nil), state.fileHashes...)
	state.mu.Unlock()
	wantOrder := []string{specs[2].hash, specs[3].hash, specs[0].hash}
	if !reflect.DeepEqual(round2Hashes, wantOrder) {
		t.Fatalf("expected cursor resume then wrap order %v, got %v", wantOrder, round2Hashes)
	}

	for _, id := range []string{"task-0", "task-a", "task-b", "task-c"} {
		task, findErr := store.Find(ctx, id)
		if findErr != nil {
			t.Fatal(findErr)
		}
		if task.Stage != TaskStagePendingIngest || task.StageStatus != TaskStageStatusPending {
			t.Fatalf("expected %s in PENDING_INGEST/PENDING after round 2, got %s/%s", id, task.Stage, task.StageStatus)
		}
	}

	service.monitorMu.Lock()
	cursor := service.monitorCursor
	service.monitorMu.Unlock()
	if cursor != "" {
		t.Fatalf("expected monitorCursor cleared after full wrap, got %q", cursor)
	}
}
