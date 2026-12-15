package downloader

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/leothevan2444/moji/internal/taskruntime"
	"github.com/leothevan2444/moji/pkg/qbittorrent"
)

func TestConflictingBindingsNeverChooseAnOwnerOrDelete(t *testing.T) {
	s, q, tasks, _ := newTest(t)
	tasks.tasks = append(tasks.tasks, &taskruntime.Task{ID: "other", TorrentHash: testHash, Stage: taskruntime.TaskStageCompleted, StageStatus: taskruntime.TaskStageStatusDone})
	ctx := context.Background()
	if err := s.SetPolicy(ctx, Policy{Enabled: true, AfterIngest: true, MinFreeGB: 50, CapacityOrder: "DISK_USAGE"}); err != nil {
		t.Fatal(err)
	}
	if err := s.Cycle(ctx); err != nil {
		t.Fatal(err)
	}
	snap, _ := s.Snapshot(ctx)
	item := snap.Torrents[0]
	if !item.AssociationConflict || item.TaskID != "" || item.TaskCompleted || item.CanDeleteFiles || !item.NeedsAttention() {
		t.Fatalf("unsafe conflict: %+v", item)
	}
	for _, action := range []string{"REMOVE", "REMOVE_FILES"} {
		if err := s.Action(ctx, testHash, action); !errors.Is(err, ErrAssociationConflict) {
			t.Fatalf("%s: %v", action, err)
		}
	}
	if q.deleted != 0 || q.tagCalls != 0 {
		t.Fatal("conflicted source mutated")
	}
}

func TestMissingManagementTagNeverGetsRepairedAndRestoresAfterManualTagging(t *testing.T) {
	s, q, _, _ := newTest(t)
	ctx := context.Background()
	q.torrents[0].Tags = "personal"
	for i := 0; i < 2; i++ {
		if err := s.Refresh(ctx); err != nil {
			t.Fatal(err)
		}
	}
	snap, _ := s.Snapshot(ctx)
	if snap.Torrents[0].TaskID != "task" || !snap.Torrents[0].ManagementTagMissing || !snap.Torrents[0].NeedsAttention() || q.tagCalls != 0 {
		t.Fatalf("missing-tag boundary lost: %+v", snap)
	}
	for _, action := range []string{"PAUSE", "RESUME", "RECHECK", "REANNOUNCE", "REMOVE", "REMOVE_FILES"} {
		if err := s.Action(ctx, testHash, action); !errors.Is(err, taskruntime.ErrManagementTagMissing) {
			t.Fatalf("%s: %v", action, err)
		}
	}
	q.torrents[0].Tags = "personal,moji"
	if err := s.Refresh(ctx); err != nil {
		t.Fatal(err)
	}
	snap, _ = s.Snapshot(ctx)
	if snap.Torrents[0].ManagementTagMissing || q.tagCalls != 0 {
		t.Fatal("manual tag did not restore eligibility")
	}
	if err := s.Action(ctx, testHash, "PAUSE"); err != nil {
		t.Fatal(err)
	}
}

type indexedTasks struct {
	fakeTasks
	requested [][]string
}

func (f *indexedTasks) ListTasks(context.Context) ([]*taskruntime.Task, error) {
	panic("full task history read")
}
func (f *indexedTasks) DownloaderTasksByHashes(_ context.Context, hashes []string) ([]*taskruntime.Task, error) {
	f.requested = append(f.requested, append([]string{}, hashes...))
	return f.tasks, nil
}
func (f *indexedTasks) FindTask(_ context.Context, id string) (*taskruntime.Task, error) {
	for _, task := range f.tasks {
		if task.ID == id {
			return task, nil
		}
	}
	return nil, taskruntime.ErrTaskNotFound
}
func TestIndexedAssociationAndMissingSourceWithoutRuntimeCache(t *testing.T) {
	s, q, tasks, _ := newTest(t)
	provider := &indexedTasks{fakeTasks: *tasks}
	s.tasks = provider
	if err := s.Refresh(context.Background()); err != nil {
		t.Fatal(err)
	}
	if len(provider.requested) != 1 || len(provider.requested[0]) != 1 || provider.requested[0][0] != testHash {
		t.Fatal("query was not scoped to qB hashes")
	}
	// No cached source remains, but task detail still explains its absence.
	s.cacheSnapshot(Snapshot{Connected: true, CheckedAt: time.Now().UTC().Format(time.RFC3339)})
	q.torrents = nil
	snap, err := s.SnapshotForTask(context.Background(), "task")
	if err != nil || len(snap.Torrents) != 1 || snap.Torrents[0].TaskID != "task" || snap.Torrents[0].State != "missing" {
		t.Fatalf("missing binding lost: %+v %v", snap, err)
	}
}

func TestTaskDetailCannotRelaxObservedFileProtection(t *testing.T) {
	s, _, tasks, _ := newTest(t)
	source, target := t.TempDir(), t.TempDir()
	tasks.tasks[0].TransferAction = "copy"
	tasks.tasks[0].MojiSourcePath = source
	tasks.tasks[0].MojiTransferPath = target
	s.tasks = &indexedTasks{fakeTasks: *tasks}
	s.cacheSnapshot(Snapshot{Connected: true, CheckedAt: time.Now().UTC().Format(time.RFC3339), Torrents: []Torrent{{Hash: testHash, Present: true, TaskID: "task", CanDeleteFiles: false}}})
	snap, err := s.SnapshotForTask(context.Background(), "task")
	if err != nil || len(snap.Torrents) != 1 || snap.Torrents[0].CanDeleteFiles {
		t.Fatalf("shared-content protection lost: %+v %v", snap, err)
	}
}

func TestAbsentHistoryDoesNotTriggerRepeatedTaskQueries(t *testing.T) {
	s, q, tasks, _ := newTest(t)
	provider := &indexedTasks{fakeTasks: *tasks}
	s.tasks = provider
	ctx := context.Background()
	if err := s.Refresh(ctx); err != nil {
		t.Fatal(err)
	}
	q.torrents = nil
	if err := s.Refresh(ctx); err != nil {
		t.Fatal(err)
	}
	before := len(provider.requested)
	if err := s.Refresh(ctx); err != nil {
		t.Fatal(err)
	}
	snap, _ := s.Snapshot(ctx)
	if len(provider.requested) != before || len(snap.Torrents) != 1 || snap.Torrents[0].State != "missing" {
		t.Fatal("absent history reread or discarded")
	}
}

func TestMissingTagExcludesAutomaticCleanupAndTaggedOrphansCannotBeControlled(t *testing.T) {
	s, q, tasks, _ := newTest(t)
	ctx := context.Background()
	q.torrents[0].Tags = ""
	if err := s.SetPolicy(ctx, Policy{Enabled: true, AfterIngest: true, MinFreeGB: 50, CapacityOrder: "DISK_USAGE"}); err != nil {
		t.Fatal(err)
	}
	if err := s.Cycle(ctx); err != nil {
		t.Fatal(err)
	}
	if q.deleted != 0 || q.tagCalls != 0 {
		t.Fatal("missing-tag torrent modified")
	}
	q.torrents[0].Tags = "moji"
	tasks.tasks = nil
	if err := s.Action(ctx, testHash, "PAUSE"); !errors.Is(err, ErrUnassociatedTorrent) {
		t.Fatalf("orphan controlled: %v", err)
	}
}

func TestDeletionRechecksPermissionBeforeRecordingAnExternalCommand(t *testing.T) {
	s, q, _, _ := newTest(t)
	q.torrents[0].Tags = ""
	err := s.removeTorrent(context.Background(), qbittorrent.Torrent{Hash: testHash}, false, "MANUAL")
	if !errors.Is(err, ErrManagementUnavailable) || !errors.Is(err, taskruntime.ErrManagementTagMissing) || q.deleted != 0 {
		t.Fatalf("late permission loss not distinguished: %v", err)
	}
}
