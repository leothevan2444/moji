package api

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
	"time"

	"github.com/leothevan2444/moji/internal/access"
	"github.com/leothevan2444/moji/internal/config"
	"github.com/leothevan2444/moji/internal/film"
	"github.com/leothevan2444/moji/internal/indexer"
	"github.com/leothevan2444/moji/internal/stashsync"
	"github.com/leothevan2444/moji/internal/taskruntime"
	"github.com/leothevan2444/moji/internal/tracker"
	"github.com/leothevan2444/moji/pkg/qbittorrent"
)

type stubAPITracker struct{}

func (stubAPITracker) Search(string, ...tracker.SearchOption) ([]indexer.SelectionCandidate, error) {
	return nil, nil
}

type stubQBT struct{}

func (stubQBT) AddNewTorrent(context.Context, qbittorrent.AddTorrentOptions) error { return nil }
func (stubQBT) GetTorrentList(context.Context, *qbittorrent.TorrentListOptions) ([]qbittorrent.Torrent, error) {
	return nil, nil
}
func (stubQBT) DeleteTorrents(context.Context, []string, bool) error { return nil }

func TestMediaUploadHTTPEndpointsAndCORS(t *testing.T) {
	ctx := context.Background()
	tempDir := t.TempDir()
	store := taskruntime.NewMemoryTaskStore()
	now := time.Now().UTC()
	task := &taskruntime.Task{
		ID:          "task-http-1",
		Code:        "HTTP-001",
		Film:        &film.Snapshot{Endpoint: "https://stashbox.invalid/graphql", SceneID: "scene-1", Code: "HTTP-001", ConfirmedAt: now},
		Stage:       taskruntime.TaskStageSourcing,
		StageStatus: taskruntime.TaskStageStatusBlocked,
		CreatedAt:   now,
		UpdatedAt:   now,
	}
	if err := store.Create(ctx, task); err != nil {
		t.Fatal(err)
	}

	svc, err := taskruntime.NewService(stubAPITracker{}, stubQBT{}, store, taskruntime.WithMediaPreparation(func() stashsync.IntegrationConfig {
		return stashsync.IntegrationConfig{
			Downloads: stashsync.DownloadsPathConfig{MojiRoot: filepath.Join(tempDir, "downloads")},
			Library:   stashsync.LibraryPathConfig{MojiRoot: filepath.Join(tempDir, "library"), StashRoot: filepath.Join(tempDir, "stash")},
			Transfer:  stashsync.TransferConfig{Action: stashsync.TransferActionCopy},
		}
	}, nil))
	if err != nil {
		t.Fatal(err)
	}

	mux := http.NewServeMux()
	NewHandler(nil, WithMediaUploads(svc)).Register(mux)
	accessSvc := access.New(func() config.AccessConfig { return config.AccessConfig{} }, nil, nil)
	server := httptest.NewServer(accessSvc.Middleware(mux))
	defer server.Close()

	// Verify CORS preflight allows PUT, DELETE, Content-Range and X-Upload-Offset.
	req, _ := http.NewRequest(http.MethodOptions, server.URL+"/api/tasks/task-http-1/media-uploads/s1/files/0", nil)
	req.Header.Set("Origin", server.URL)
	req.Header.Set("Access-Control-Request-Method", "PUT")
	req.Header.Set("Access-Control-Request-Headers", "Content-Type, Content-Range")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("expected 204 CORS preflight, got %d", resp.StatusCode)
	}

	// Create upload session.
	payload := `{"expectedRevision":0,"files":[{"name":"movie.mp4","size":10,"role":"MAIN","partOrder":1}]}`
	resp, err = http.Post(server.URL+"/api/tasks/task-http-1/media-uploads", "application/json", bytes.NewBufferString(payload))
	if err != nil {
		t.Fatal(err)
	}
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("expected 201 Created, got %d", resp.StatusCode)
	}
	var session taskruntime.MediaUploadSession
	if err := json.NewDecoder(resp.Body).Decode(&session); err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()

	// Upload two 5-byte chunks.
	chunkURL := server.URL + "/api/tasks/task-http-1/media-uploads/" + session.SessionID + "/files/0"
	putChunk := func(data []byte, contentRange string) *http.Response {
		r, _ := http.NewRequest(http.MethodPut, chunkURL, bytes.NewReader(data))
		r.Header.Set("Content-Range", contentRange)
		res, err := http.DefaultClient.Do(r)
		if err != nil {
			t.Fatal(err)
		}
		return res
	}
	if r := putChunk([]byte("hello"), "bytes 0-4/10"); r.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 on first chunk, got %d", r.StatusCode)
	} else {
		r.Body.Close()
	}
	if r := putChunk([]byte("wrong"), "bytes 2-6/10"); r.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 on offset mismatch, got %d", r.StatusCode)
	} else {
		r.Body.Close()
	}
	if r := putChunk([]byte("world"), "bytes 5-9/10"); r.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 on second chunk, got %d", r.StatusCode)
	} else {
		r.Body.Close()
	}

	// Commit upload.
	commitResp, err := http.Post(server.URL+"/api/tasks/task-http-1/media-uploads/"+session.SessionID+"/commit", "application/json", nil)
	if err != nil {
		t.Fatal(err)
	}
	defer commitResp.Body.Close()
	if commitResp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 commit, got %d", commitResp.StatusCode)
	}
	var commitBody commitMediaUploadResponse
	if err := json.NewDecoder(commitResp.Body).Decode(&commitBody); err != nil {
		t.Fatal(err)
	}
	if commitBody.Stage != string(taskruntime.TaskStageTransferring) || commitBody.StageStatus != string(taskruntime.TaskStageStatusPending) || commitBody.SourcingMode != "USER_SELECTED" {
		t.Fatalf("unexpected commit body: %+v", commitBody)
	}

	// Test creating and cancelling a second session on another task.
	task2 := &taskruntime.Task{
		ID:          "task-http-2",
		Code:        "HTTP-002",
		Film:        &film.Snapshot{Endpoint: "https://stashbox.invalid/graphql", SceneID: "scene-2", Code: "HTTP-002", ConfirmedAt: now},
		Stage:       taskruntime.TaskStageSourcing,
		StageStatus: taskruntime.TaskStageStatusBlocked,
		CreatedAt:   now,
		UpdatedAt:   now,
	}
	_ = store.Create(ctx, task2)
	resp2, err := http.Post(server.URL+"/api/tasks/task-http-2/media-uploads", "application/json", bytes.NewBufferString(payload))
	if err != nil {
		t.Fatal(err)
	}
	var session2 taskruntime.MediaUploadSession
	_ = json.NewDecoder(resp2.Body).Decode(&session2)
	resp2.Body.Close()

	delReq, _ := http.NewRequest(http.MethodDelete, server.URL+"/api/tasks/task-http-2/media-uploads/"+session2.SessionID, nil)
	delResp, err := http.DefaultClient.Do(delReq)
	if err != nil {
		t.Fatal(err)
	}
	delResp.Body.Close()
	if delResp.StatusCode != http.StatusNoContent {
		t.Fatalf("expected 204 DELETE cancel, got %d", delResp.StatusCode)
	}
}
