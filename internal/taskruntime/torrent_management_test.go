package taskruntime

import (
	"context"
	"errors"
	"testing"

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
