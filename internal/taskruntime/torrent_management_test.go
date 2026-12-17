package taskruntime

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/leothevan2444/moji/internal/indexer"
	"github.com/leothevan2444/moji/pkg/qbittorrent"
)

func TestMissingTagStopsAutomaticSelectionAndRecoversWithoutRetagging(t *testing.T) {
	s, store, q := fileService(t, []qbittorrent.TorrentContentFile{{Index: 0, Name: "OFJE-329.mkv", Size: 100, Progress: 1}}, false, &controlledPreparer{})
	ctx := context.Background()
	q.torrents[0].Tags = "personal"
	if _, err := s.SyncProgress(ctx); err != nil {
		t.Fatal(err)
	}
	task, _ := store.Find(ctx, "file-task")
	if task.TorrentHash != "hash" || task.StageErrorCode != "TORRENT_MANAGEMENT_TAG_MISSING" || len(q.calls) != 0 {
		t.Fatalf("unmanaged task advanced: %+v calls=%v", task, q.calls)
	}
	files, _ := s.torrentFiles()
	if _, err := files.GetTorrentContents(ctx, "hash", nil); !errors.Is(err, ErrManagementTagMissing) {
		t.Fatalf("file read bypassed label: %v", err)
	}
	if err := files.PauseTorrents(ctx, []string{"hash"}); !errors.Is(err, ErrManagementTagMissing) {
		t.Fatal(err)
	}
	if q.options.Tags != nil || q.torrents[0].Tags != "personal" {
		t.Fatal("missing tag repaired by re-adding torrent")
	}
	q.torrents[0].Tags = "personal, moji"
	if _, err := s.SyncProgress(ctx); err != nil {
		t.Fatal(err)
	}
	task, _ = store.Find(ctx, "file-task")
	if task.Stage != TaskStagePendingIngest || task.StageErrorCode != "" || len(q.calls) == 0 {
		t.Fatalf("manual tag did not resume: %+v calls=%v", task, q.calls)
	}
}

func TestExistingUntaggedTorrentCannotBeRetaggedByAddOrAdoption(t *testing.T) {
	ctx := context.Background()
	store := NewMemoryTaskStore()
	task := &Task{ID: "existing", TorrentIdentityHash: "HASH", SourcingMode: "USER_SELECTED", Stage: TaskStageDownloading, StageStatus: TaskStageStatusRunning}
	if err := store.Create(ctx, task); err != nil {
		t.Fatal(err)
	}
	q := &fakeTorrentAdder{torrents: []qbittorrent.Torrent{{Hash: "hash", Tags: "", Progress: .25, State: qbittorrent.TorrentStateDownloading}}}
	s, err := NewService(fakeTracker{}, q, store)
	if err != nil {
		t.Fatal(err)
	}
	err = s.submitPreparedTaskTorrent(ctx, task, "", preparedTorrent{}, "", "", "", nil)
	if !errors.Is(err, ErrManagementTagMissing) || q.options.Tags != nil || task.StageErrorCode != "TORRENT_MANAGEMENT_TAG_MISSING" {
		t.Fatalf("existing source implicitly retagged: %+v %v", task, err)
	}
	q.torrents[0].Tags = "moji"
	if _, err = s.SyncProgress(ctx); err != nil {
		t.Fatal(err)
	}
	recovered, _ := store.Find(ctx, task.ID)
	if recovered.TorrentHash != "hash" || recovered.StageErrorCode != "" || q.options.Tags != nil {
		t.Fatalf("restoration resubmitted torrent: %+v", recovered)
	}
}

func TestTagWithoutDatabaseBindingDoesNotGrantManagement(t *testing.T) {
	q := &fileTorrent{fakeTorrentAdder: fakeTorrentAdder{torrents: []qbittorrent.Torrent{{Hash: "other", Tags: "moji"}}}}
	s, err := NewService(fakeTracker{}, q, NewMemoryTaskStore())
	if err != nil {
		t.Fatal(err)
	}
	files, _ := s.torrentFiles()
	if err = files.ResumeTorrents(context.Background(), []string{"other"}); !errors.Is(err, ErrTorrentUnassociated) || len(q.calls) != 0 {
		t.Fatalf("label alone granted control: %v", err)
	}
}

type countingTorrentLookup struct {
	fakeTorrentAdder
	lookups int
}

func (q *countingTorrentLookup) GetTorrentList(ctx context.Context, opts *qbittorrent.TorrentListOptions) ([]qbittorrent.Torrent, error) {
	q.lookups++
	return q.fakeTorrentAdder.GetTorrentList(ctx, opts)
}

func TestAdoptionReusesVerifiedTorrentAndChecksExpectedTask(t *testing.T) {
	ctx := context.Background()
	store := NewMemoryTaskStore()
	task := &Task{ID: "owner", TorrentIdentityHash: "HASH"}
	if err := store.Create(ctx, task); err != nil {
		t.Fatal(err)
	}
	q := &countingTorrentLookup{fakeTorrentAdder: fakeTorrentAdder{torrents: []qbittorrent.Torrent{{Hash: "hash", Tags: "moji", Name: "observed", Progress: .25}}}}
	s, err := NewService(fakeTracker{}, q, store)
	if err != nil {
		t.Fatal(err)
	}
	if !s.adoptExistingTorrent(ctx, task) || q.lookups != 1 || task.TorrentName != "observed" || task.Progress != .25 {
		t.Fatalf("adoption repeated lookup or lost observation: %d %+v", q.lookups, task)
	}
	if _, err = s.managedTorrent(ctx, "hash", false, "different-task"); !errors.Is(err, ErrDuplicateTorrentTask) {
		t.Fatalf("expected owner check lost: %v", err)
	}
}

func TestTorrentIdentityExtractsHashFromCandidateMagnet(t *testing.T) {
	hash := strings.Repeat("a", 40)
	magnet := "magnet:?xt=urn:btih:" + hash + "&dn=DEMO-202&tr=udp%3A%2F%2Ftracker.example%3A80"
	got := torrentIdentityFromCandidate(Candidate{MagnetURI: magnet}, "indexer-resource:site/item")
	wantHash := strings.ToUpper(hash)
	if got.InfoHash != wantHash {
		t.Fatalf("expected InfoHash %q, got %q", wantHash, got.InfoHash)
	}
	if got.MagnetURI != "magnet:?xt=urn:btih:"+wantHash {
		t.Fatalf("unexpected normalized MagnetURI %q", got.MagnetURI)
	}
}

func TestSubmitPreparedMagnetPopulatesIdentityHashForDeferredResource(t *testing.T) {
	ctx := context.Background()
	lowerHash := strings.Repeat("b", 40)
	upperHash := strings.ToUpper(lowerHash)
	resolvedMagnet := "magnet:?xt=urn:btih:" + lowerHash + "&dn=DEMO-303"

	var addCalls atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/v2/torrents/info":
			_ = json.NewEncoder(w).Encode([]qbittorrent.Torrent{})
		case "/api/v2/torrents/add":
			addCalls.Add(1)
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte("Ok."))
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
		ID:          "deferred-magnet",
		Code:        "DEMO-303",
		Source:      TaskSourceManual,
		Stage:       TaskStageSourcing,
		StageStatus: TaskStageStatusRunning,
		SavePath:    "/downloads",
		CreatedAt:   now,
		UpdatedAt:   now,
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

	// Simulate the deferred indexer resolution branch where MagnetURI is populated
	// without Candidate.InfoHash while the original URL remains "indexer-resource:...".
	candidate := Candidate{Title: "DEMO-303 release", MagnetURI: resolvedMagnet}
	prepared, err := s.prepareTorrentWithMetadata(ctx, task.Code, candidate, resolvedMagnet, nil)
	if err != nil {
		t.Fatalf("prepareTorrentWithMetadata failed: %v", err)
	}
	task.Candidate = prepared.candidate
	originalURL := "indexer-resource:site/item"
	identity := torrentIdentityFromCandidate(task.Candidate, originalURL)
	if identity.InfoHash != upperHash {
		t.Fatalf("expected identity InfoHash %q, got %q", upperHash, identity.InfoHash)
	}
	task.TorrentIdentityHash = identity.InfoHash
	task.TorrentIdentityMagnet = identity.MagnetURI

	if err := s.submitPreparedTaskTorrent(ctx, task, originalURL, prepared, task.SavePath, task.Category, task.Tags, nil); err != nil {
		t.Fatalf("submitPreparedTaskTorrent failed: %v", err)
	}
	if addCalls.Load() != 1 {
		t.Fatalf("expected 1 torrent add call, got %d", addCalls.Load())
	}
	saved, err := store.Find(ctx, task.ID)
	if err != nil {
		t.Fatal(err)
	}
	if saved.TorrentIdentityHash != upperHash || saved.TorrentURL != resolvedMagnet {
		t.Fatalf("unexpected persisted task identity: hash=%q url=%q", saved.TorrentIdentityHash, saved.TorrentURL)
	}
}
