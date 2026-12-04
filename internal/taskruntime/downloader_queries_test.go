package taskruntime

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"testing"

	"github.com/jmoiron/sqlx"
	"github.com/leothevan2444/moji/internal/config"
)

func TestDownloaderHashLookupIsBoundedAndDetectsObservedConflicts(t *testing.T) {
	store, m := relationalStore(t)
	ctx := context.Background()
	hashes := []string{}
	for i := 0; i < 140; i++ {
		hash := fmt.Sprintf("%040x", i+1)
		task := richRelationalTask()
		task.ID = fmt.Sprintf("task-%03d", i)
		task.Code = ""
		task.TorrentIdentityMagnet = ""
		task.TorrentIdentityHash = strings.ToUpper(hash)
		task.TorrentHash = ""
		if i%2 == 0 {
			task.TorrentHash = hash
		}
		if err := store.Create(ctx, task); err != nil {
			t.Fatal(err)
		}
		hashes = append(hashes, hash)
	}
	hash, err := store.DownloaderTaskHash(ctx, "task-001")
	if err != nil || hash != strings.ToUpper(hashes[1]) {
		t.Fatalf("identity fallback: %s %v", hash, err)
	}
	got, err := store.DownloaderTasksByHashes(ctx, append(hashes, hashes...))
	if err != nil || len(got) != 140 {
		t.Fatalf("batch lookup: %d %v", len(got), err)
	}
	// Simulate legacy corruption that bypassed the validated identity constraint.
	if err = m.Core.WithWrite(ctx, func(tx *sqlx.Tx) error {
		_, err := tx.ExecContext(ctx, `UPDATE task_downloads SET torrent_hash=? WHERE task_id='task-001'`, hashes[0])
		return err
	}); err != nil {
		t.Fatal(err)
	}
	got, err = store.DownloaderTasksByHashes(ctx, []string{strings.ToUpper(hashes[0])})
	if err != nil || len(got) != 2 {
		t.Fatalf("duplicate binding hidden: %d %v", len(got), err)
	}
	// A recorded binding wins over a stale candidate identity.
	got, err = store.DownloaderTasksByHashes(ctx, []string{hashes[1]})
	if err != nil || len(got) != 0 {
		t.Fatalf("stale identity attached: %+v %v", got, err)
	}
	query, args, err := sqlx.In("EXPLAIN QUERY PLAN "+downloaderBindingsSQL, []string{hashes[0]}, []string{strings.ToUpper(hashes[0])})
	if err != nil {
		t.Fatal(err)
	}
	rows, err := m.Core.Reader.QueryContext(ctx, query, args...)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	plan := ""
	for rows.Next() {
		var id, parent, unused int
		var detail string
		if err = rows.Scan(&id, &parent, &unused, &detail); err != nil {
			t.Fatal(err)
		}
		plan += detail + "\n"
	}
	if err = rows.Err(); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(plan, "USING INDEX task_download_hash") || !strings.Contains(plan, "USING INDEX task_identity_hash") || strings.Contains(plan, "SCAN task_downloads") {
		t.Fatalf("unindexed lookup:\n%s", plan)
	}
}

func TestManagedTorrentTagsPreserveUserTagsWithoutTaskLabels(t *testing.T) {
	if got := managedTorrentTags("personal, moji,personal,,stash"); got != "personal,moji,stash" {
		t.Fatalf("unexpected tags: %s", got)
	}
	if got := managedTorrentTags(""); got != "moji" {
		t.Fatalf("missing managed tag: %s", got)
	}
}

func TestSubmissionKeepsConfiguredTagsWithManagedTag(t *testing.T) {
	ctx := context.Background()
	store := NewMemoryTaskStore()
	task := &Task{ID: "tagged", TorrentIdentityHash: "tagged-hash"}
	if err := store.Create(ctx, task); err != nil {
		t.Fatal(err)
	}
	q := &fakeTorrentAdder{}
	wrapped := NewDefaultingTorrentClient(q, func() TorrentDefaults { return TorrentDefaults{Tags: "personal,stash"} })
	service, err := NewService(fakeTracker{}, wrapped, store)
	if err != nil {
		t.Fatal(err)
	}
	if err = service.submitPreparedTaskTorrent(ctx, task, "", preparedTorrent{}, "", "", "", nil); err != nil {
		t.Fatal(err)
	}
	if q.options.Tags == nil || *q.options.Tags != "personal,stash,moji" {
		t.Fatalf("default tags lost: %+v", q.options.Tags)
	}
	persisted, err := store.Find(ctx, task.ID)
	if err != nil || persisted.Tags != "personal,stash,moji" {
		t.Fatalf("tag intention not persisted: %+v %v", persisted, err)
	}
}

func TestTaskDeleteCannotRemoveConflictingTorrent(t *testing.T) {
	ctx := context.Background()
	store := NewMemoryTaskStore()
	for _, id := range []string{"first", "other"} {
		if err := store.Create(ctx, &Task{ID: id, TorrentHash: "same"}); err != nil {
			t.Fatal(err)
		}
	}
	q := &fakeTorrentAdder{}
	service, err := NewService(fakeTracker{}, q, store, WithTaskDeletePolicyProvider(func() config.TaskDeletePolicy { return config.TaskDeletePolicyRemoveTorrent }))
	if err != nil {
		t.Fatal(err)
	}
	if _, err = service.DeleteTask(ctx, "first"); !errors.Is(err, ErrDuplicateTorrentTask) {
		t.Fatalf("conflict not blocked: %v", err)
	}
	if _, err = store.Find(ctx, "first"); err != nil {
		t.Fatal("task deleted during conflict")
	}
	if len(q.deleteHashes) > 0 {
		t.Fatal("conflicting torrent removed")
	}
}
