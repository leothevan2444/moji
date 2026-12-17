package taskruntime

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/leothevan2444/moji/internal/config"
	"github.com/leothevan2444/moji/internal/indexer"
	"github.com/leothevan2444/moji/internal/mediafiles"
	"github.com/leothevan2444/moji/internal/torrentguard"
	"github.com/leothevan2444/moji/pkg/qbittorrent"
)

func TestFileRemovalAgainstDownloaderListing(t *testing.T) {
	ctx := context.Background()
	target := qbittorrent.Torrent{Hash: strings.Repeat("a", 40), Tags: "moji", ContentPath: "/downloads/movie", SavePath: "/downloads"}
	other := qbittorrent.Torrent{Hash: strings.Repeat("b", 40), Name: "other", State: "queuedDL", TotalSize: -1}
	var overlap, deleted atomic.Bool
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/v2/torrents/info":
			list := []qbittorrent.Torrent{}
			if !deleted.Load() {
				list = append(list, target)
			}
			if r.URL.Query().Get("hashes") == "" {
				sibling := other
				if overlap.Load() {
					sibling.ContentPath = "/downloads/movie/clip.mp4"
				}
				list = append(list, sibling)
			}
			json.NewEncoder(w).Encode(list)
		case "/api/v2/torrents/files":
			if r.URL.Query().Get("hash") != other.Hash {
				http.Error(w, "unexpected hash", 400)
				return
			}
			w.Write([]byte("[]"))
		case "/api/v2/torrents/delete":
			if r.FormValue("hashes") != target.Hash || r.FormValue("deleteFiles") != "true" {
				http.Error(w, "invalid removal", 400)
				return
			}
			deleted.Store(true)
		default:
			http.NotFound(w, r)
		}
	}))
	defer server.Close()
	client := qbittorrent.NewClient(func() qbittorrent.Config { return qbittorrent.Config{URL: server.URL} })
	store := NewMemoryTaskStore()
	task := deletionTask("guard")
	task.TorrentHash = target.Hash
	task.SavePath = target.SavePath
	if err := store.Create(ctx, task); err != nil {
		t.Fatal(err)
	}
	s, err := NewService(nil, client, store, WithIndexers(&indexer.Service{}), WithTaskDeletePolicyProvider(func() config.TaskDeletePolicy { return config.TaskDeletePolicyRemoveTorrentAndFiles }))
	if err != nil {
		t.Fatal(err)
	}
	overlap.Store(true)
	_, err = s.DeleteTask(ctx, task.ID)
	var b *torrentguard.Block
	if !errors.As(err, &b) || b.Reason != torrentguard.Shared || b.OtherHash != other.Hash || deleted.Load() {
		t.Fatal("shared files must be retained", err)
	}
	overlap.Store(false)
	if _, err = s.DeleteTask(ctx, task.ID); err != nil || !deleted.Load() {
		t.Fatal("empty queued download blocked removal", err)
	}
	overlap.Store(true)
	root := t.TempDir()
	if err := os.Mkdir(filepath.Join(root, "movie"), 0700); err != nil {
		t.Fatal(err)
	}
	path := filepath.Join(root, "movie", "clip.mp4")
	if err := os.WriteFile(path, []byte("data"), 0600); err != nil {
		t.Fatal(err)
	}
	plan := mediafiles.DownloadRemoval{Root: root, Paths: []string{"movie/clip.mp4"}}
	err = s.checkRestartFiles(ctx, task, plan)
	if !errors.As(err, &b) || b.OtherHash != other.Hash {
		t.Fatal("new reference missed on restart", err)
	}
}

func TestRestartTaskSourcingAllowsMetadataOnlyTorrent(t *testing.T) {
	ctx := context.Background()
	target := qbittorrent.Torrent{
		Hash:        strings.Repeat("e", 40),
		Name:        "DEMO-101",
		State:       "metaDL",
		Tags:        "moji",
		ContentPath: "",
		SavePath:    "/downloads",
		TotalSize:   -1,
	}
	var deleted atomic.Bool
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/v2/torrents/info":
			list := []qbittorrent.Torrent{}
			if !deleted.Load() {
				list = append(list, target)
			}
			_ = json.NewEncoder(w).Encode(list)
		case "/api/v2/torrents/files":
			_, _ = w.Write([]byte("[]"))
		case "/api/v2/torrents/delete":
			if r.FormValue("hashes") != target.Hash || r.FormValue("deleteFiles") != "true" {
				http.Error(w, "invalid removal", 400)
				return
			}
			deleted.Store(true)
		default:
			http.NotFound(w, r)
		}
	}))
	defer server.Close()

	client := qbittorrent.NewClient(func() qbittorrent.Config { return qbittorrent.Config{URL: server.URL} })
	store, _, closeStore := openRelationalStore(t, t.TempDir())
	defer closeStore()

	now := time.Now().UTC()
	task := &Task{
		ID:                  "meta-restart",
		Code:                "DEMO-101",
		Source:              TaskSourceManual,
		Stage:               TaskStageDownloading,
		StageStatus:         TaskStageStatusRunning,
		TorrentHash:         target.Hash,
		TorrentIdentityHash: strings.ToUpper(target.Hash),
		TorrentURL:          "magnet:?xt=urn:btih:" + target.Hash,
		SavePath:            target.SavePath,
		Tags:                "moji",
		CreatedAt:           now,
		UpdatedAt:           now,
	}
	if err := ensureSourcingRequest(task); err != nil {
		t.Fatal(err)
	}
	if err := store.Create(ctx, task); err != nil {
		t.Fatal(err)
	}

	s, err := NewService(nil, client, store, WithIndexers(&indexer.Service{}))
	if err != nil {
		t.Fatal(err)
	}
	next, err := s.RestartTaskSourcing(ctx, task.ID, nil)
	if err != nil {
		t.Fatalf("expected RestartTaskSourcing to succeed for metaDL torrent, got %v", err)
	}
	if !deleted.Load() {
		t.Fatal("expected qBittorrent delete to be invoked")
	}
	if next.Stage != TaskStageSourcing || next.StageStatus != TaskStageStatusPending || next.RestartStateJSON != "" || next.StageErrorCode != "" {
		t.Fatalf("unexpected task state after restart: %+v", next)
	}
}
