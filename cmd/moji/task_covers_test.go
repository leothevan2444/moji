package main

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/jmoiron/sqlx"
	"github.com/leothevan2444/moji/internal/film"
	"github.com/leothevan2444/moji/internal/imagecache"
	"github.com/leothevan2444/moji/internal/storage"
	"github.com/leothevan2444/moji/internal/taskflow"
	"github.com/leothevan2444/moji/internal/taskruntime"
)

type coverSceneResolver struct {
	t     *testing.T
	calls int
}

func (r *coverSceneResolver) ResolveDiscoveredScene(_ context.Context, id, endpoint string) (film.Snapshot, error) {
	r.calls++
	if id != "scene-1" || endpoint != "https://box.test/graphql" {
		r.t.Fatal("wrong scene", id, endpoint)
	}
	return film.Snapshot{Endpoint: endpoint, SceneID: id, Code: "TEST-1", Title: "changed remotely", ImageURL: "/new.png"}, nil
}

func TestHistoricalTaskCoverOnDemand(t *testing.T) {
	ctx := context.Background()
	manager, err := storage.OpenManager(ctx, storage.DefaultManagerOptions(t.TempDir()))
	if err != nil {
		t.Fatal(err)
	}
	defer manager.Close()
	store := taskruntime.NewRelationalTaskStore(manager.Core, manager.Runtime, manager.Observations)
	now := time.Now().UTC()
	target := &film.Snapshot{Endpoint: "https://box.test/graphql", SceneID: "scene-1", Code: "TEST-1", Title: "original"}
	if err := store.Create(ctx, &taskruntime.Task{ID: "task-old", Film: target, Code: target.Code, Stage: taskruntime.TaskStageSourcing, StageStatus: taskruntime.TaskStageStatusPending, CreatedAt: now, UpdatedAt: now}); err != nil {
		t.Fatal(err)
	}
	if err := manager.Core.WithWrite(ctx, func(tx *sqlx.Tx) error {
		_, err := tx.Exec(`UPDATE tasks SET film_json=json_set(film_json,'$.ImageURL','/api/images/expired') WHERE id='task-old'`)
		return err
	}); err != nil {
		t.Fatal(err)
	}
	images, err := imagecache.New(t.TempDir(), nil)
	if err != nil {
		t.Fatal(err)
	}
	defer images.Close()
	source := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "image/png")
		_, _ = w.Write([]byte("original bytes"))
	}))
	defer source.Close()
	flow := taskflow.NewService(nil)
	resolver := &coverSceneResolver{t: t}
	flow.SetDiscoveredSceneResolver(resolver)
	flow.SetFilmImageProxy(func(ctx context.Context, endpoint, raw string) string {
		if raw != "/new.png" {
			t.Fatal("stale proxy reused")
		}
		url, err := images.Register(ctx, imagecache.Descriptor{Kind: imagecache.SourceStash, InstanceURL: source.URL, ImageURL: raw})
		if err != nil {
			t.Fatal(err)
		}
		return url
	})
	mux := http.NewServeMux()
	mux.Handle("GET /api/tasks/{id}/cover", configureTaskCovers(manager, images, flow))
	for _, id := range []string{"task-old", "task-old", "unknown"} {
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, httptest.NewRequest("GET", "/api/tasks/"+id+"/cover", nil))
		if id == "unknown" {
			if w.Code != 404 {
				t.Fatal(w.Code)
			}
		} else if w.Code != 200 || w.Body.String() != "original bytes" {
			t.Fatal(w.Code, w.Body.String())
		}
	}
	data, err := os.ReadFile(filepath.Join(manager.Directory, "task-covers", "task-old.png"))
	if err != nil || string(data) != "original bytes" || resolver.calls != 1 {
		t.Fatal(err, resolver.calls)
	}
	task, err := store.Find(ctx, "task-old")
	if err != nil || task.Film.Title != "original" || task.Film.ImageURL != "" {
		t.Fatal("task snapshot changed", err)
	}
}
