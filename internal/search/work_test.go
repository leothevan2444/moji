package search

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/jmoiron/sqlx"
	"github.com/leothevan2444/moji/internal/film"
	"github.com/leothevan2444/moji/internal/storage"
	"github.com/leothevan2444/moji/internal/taskruntime"
)

func TestWorkMergesEitherMatchBeforePagination(t *testing.T) {
	ctx := context.Background()
	m, err := storage.OpenManager(ctx, storage.DefaultManagerOptions(t.TempDir()))
	if err != nil {
		t.Fatal(err)
	}
	defer m.Close()
	store := taskruntime.NewRelationalTaskStore(m.Core, m.Runtime, m.Observations)
	a, b, orphan, conflict := strings.Repeat("a", 40), strings.Repeat("b", 40), strings.Repeat("c", 40), strings.Repeat("d", 40)
	now := time.Now().UTC()
	for _, value := range []struct{ id, code, hash string }{{"a", "MATCH-1", a}, {"b", "OTHER-2", b}, {"c", "MATCH-3", ""}} {
		f := &film.Snapshot{Endpoint: "https://box.example/graphql", SceneID: value.id, Code: value.code, Title: "Film title", Performers: []film.Person{{ID: "actor", Name: "Alice"}}}
		task := &taskruntime.Task{ID: value.id, Code: value.code, Film: f, SourcingMode: "AUTO", TorrentHash: value.hash, Stage: taskruntime.TaskStageDownloading, StageStatus: taskruntime.TaskStageStatusRunning, CreatedAt: now, UpdatedAt: now}
		if err = store.Create(ctx, task); err != nil {
			t.Fatal(err)
		}
	}
	snapshot := []Torrent{
		{Hash: a, Name: "Unrelated resource", State: "downloading", Progress: .4},
		{Hash: b, Name: "Match resource", State: "uploading", Progress: 1},
		{Hash: orphan, Name: "Match orphan", State: "pausedDL"},
		{Hash: conflict, Name: "Match conflict", Conflict: true},
	}
	r := Reader{DB: m.Core.Reader}
	all, err := r.Work(ctx, "match", nil, snapshot, 1, 20)
	if err != nil {
		t.Fatal(err)
	}
	if all.Total != 5 || len(all.Items) != 5 {
		t.Fatalf("expected three tasks and two standalone seeds: %+v", all)
	}
	byID := map[string]WorkItem{}
	for _, item := range all.Items {
		byID[item.Key] = item
	}
	if byID["task:a"].Hash != a || byID["task:a"].TorrentMatched {
		t.Fatal("task-only match lost its seed", byID["task:a"])
	}
	if byID["task:b"].Hash != b || !byID["task:b"].TorrentMatched {
		t.Fatal("seed-only match lost its task", byID["task:b"])
	}
	if !byID["torrent:"+conflict].Conflict || byID["torrent:"+conflict].TaskID != "" {
		t.Fatal("conflict was merged")
	}
	seen := map[string]bool{}
	for page := 1; page <= 3; page++ {
		got, err := r.Work(ctx, "match", nil, snapshot, page, 2)
		if err != nil {
			t.Fatal(err)
		}
		if got.Total != 5 {
			t.Fatal("inexact merged total", got.Total)
		}
		expected := 2
		if page == 3 {
			expected = 1
		}
		if len(got.Items) != expected {
			t.Fatal("short merged page", got)
		}
		for _, item := range got.Items {
			if seen[item.Key] {
				t.Fatal("repeated item across pages", item.Key)
			}
			seen[item.Key] = true
		}
	}
	actor, err := r.Work(ctx, "Alice", nil, snapshot, 1, 20)
	if err != nil || actor.Total != 3 || actor.Items[0].TaskID == "" {
		t.Fatalf("actor search: %+v %v", actor, err)
	}
	exact, err := r.Work(ctx, b, nil, snapshot, 1, 20)
	if err != nil || exact.Total != 1 || exact.Items[0].TaskID != "b" {
		t.Fatalf("hash search did not yield one task group: %+v %v", exact, err)
	}

	// A snapshot does not establish a new relationship after a task has moved
	// to another source. The current database hash is the binding authority.
	if err = m.Core.WithWrite(ctx, func(tx *sqlx.Tx) error {
		_, err := tx.ExecContext(ctx, "UPDATE task_downloads SET torrent_hash=? WHERE task_id='b'", strings.Repeat("e", 40))
		return err
	}); err != nil {
		t.Fatal(err)
	}
	stale, err := r.Work(ctx, b, nil, snapshot, 1, 20)
	if err != nil || stale.Total != 1 || stale.Items[0].TaskID != "" || stale.Items[0].Hash != b {
		t.Fatalf("cleared binding was reused: %+v %v", stale, err)
	}
}
