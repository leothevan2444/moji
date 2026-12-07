package search

import (
	"context"
	"encoding/json"
	"github.com/jmoiron/sqlx"
	"github.com/leothevan2444/moji/internal/film"
	"github.com/leothevan2444/moji/internal/storage"
	"github.com/leothevan2444/moji/internal/taskruntime"
	"testing"
	"time"
)

func TestLocalFilmsMergeLifecycleAndKeepEndpointIdentity(t *testing.T) {
	ctx := context.Background()
	m, err := storage.OpenManager(ctx, storage.DefaultManagerOptions(t.TempDir()))
	if err != nil {
		t.Fatal(err)
	}
	defer m.Close()
	tasks := taskruntime.NewRelationalTaskStore(m.Core, m.Runtime, m.Observations)
	endpoint := "https://box.example/graphql"
	target := film.Snapshot{Endpoint: endpoint, SceneID: "scene", Code: "ABC-123", Title: "An existing film", Performers: []film.Person{{ID: "actor", Name: "Original name"}}}
	now := time.Now().UTC()
	if err = tasks.Create(ctx, &taskruntime.Task{ID: "one", Code: target.Code, Film: &target, SourcingMode: "AUTO", Stage: taskruntime.TaskStageSourcing, StageStatus: taskruntime.TaskStageStatusPending, CreatedAt: now, UpdatedAt: now}); err != nil {
		t.Fatal(err)
	}
	err = m.Core.WithWrite(ctx, func(tx *sqlx.Tx) error {
		_, err := tx.ExecContext(ctx, `INSERT INTO subscription_release_reviews(release_key,source_endpoint,source_scene_id,status,reason,snapshot_json,created_at,updated_at) VALUES('review',?,'scene','PENDING','review',?, ?,?)`, endpoint, `{"Code":"ABC-123","Title":"Review film","PerformerNames":["Original name"]}`, now.Format(time.RFC3339Nano), now.Format(time.RFC3339Nano))
		if err != nil {
			return err
		}
		upcoming, _ := json.Marshal(map[string]any{"Endpoint": endpoint, "Release": map[string]any{"SceneID": "future", "Title": "Future film", "Code": "ABC-999", "PerformerNames": []string{"Original name"}}})
		_, err = tx.ExecContext(ctx, `INSERT INTO subscription_upcoming_releases(release_key,release_date,state,next_check_at,code,title,record_json) VALUES('future','2030-01-01','WAITING',?,'ABC-999','Future film',?)`, now.Format(time.RFC3339Nano), string(upcoming))
		if err != nil {
			return err
		}
		_, err = tx.ExecContext(ctx, `INSERT INTO subscription_release_reviews(release_key,source_endpoint,source_scene_id,status,reason,snapshot_json,created_at,updated_at) VALUES('different-site','https://other.example/graphql','scene','REJECTED','review','{"Code":"ABC-777","Title":"Original name"}',?,?)`, now.Format(time.RFC3339Nano), now.Format(time.RFC3339Nano))
		return err
	})
	if err != nil {
		t.Fatal(err)
	}
	r := Reader{DB: m.Core.Reader}
	page, err := r.Films(ctx, "Original name", nil, 1, 10)
	if err != nil {
		t.Fatal(err)
	}
	if page.Total != 3 || len(page.Items) != 3 {
		t.Fatalf("wrong grouped count: %+v", page)
	}
	found, err := r.Lookup(ctx, []film.Snapshot{target})
	if err != nil || len(found) != 1 || found[0].TaskID != "one" || found[0].ReviewKey != "review" {
		t.Fatalf("lost lifecycle or mixed endpoint: %+v %v", found, err)
	}
	page, err = r.Films(ctx, "ABC", nil, 1, 1)
	if err != nil || page.Total != 3 || len(page.Items) != 1 {
		t.Fatalf("pagination: %+v %v", page, err)
	}
	ids, total, err := r.Tasks(ctx, "Renamed actor", []Actor{{Endpoint: endpoint, ID: "actor"}}, 1, 10)
	if err != nil || total != 1 || len(ids) != 1 || ids[0] != "one" {
		t.Fatalf("actor identity lookup: %v %d %v", ids, total, err)
	}
	ids, total, err = r.Tasks(ctx, "Renamed actor", []Actor{{Endpoint: "https://other.example/graphql", ID: "actor"}}, 1, 10)
	if err != nil || total != 0 {
		t.Fatalf("cross-site actor ID collision: %v %d %v", ids, total, err)
	}
	page, err = r.Films(ctx, "ABC-123", nil, 1, 10)
	if err != nil || page.Items[0].TaskID != "one" {
		t.Fatalf("exact code: %+v %v", page, err)
	}
}
