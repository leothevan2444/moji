package stats

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"

	"github.com/leothevan2444/moji/internal/storage"
	"github.com/leothevan2444/moji/pkg/stash"
)

func TestLibrarySampleStoreMigrationUpsertAndRange(t *testing.T) {
	ctx := context.Background()
	manager, err := storage.OpenManager(ctx, storage.DefaultManagerOptions(t.TempDir()))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := manager.Close(); err != nil {
			t.Error(err)
		}
	})

	store := NewLibrarySampleStore(manager.Core)
	empty, err := store.Range(ctx, "2026-12-01", "2026-12-13")
	if err != nil {
		t.Fatal(err)
	}
	if empty.FirstSampledOn != nil || len(empty.Samples) != 0 {
		t.Fatalf("expected empty library sample range, got %+v", empty)
	}

	if err := store.Upsert(ctx, LibrarySample{
		Date:                  "2026-12-10",
		SceneCount:            100,
		ScenesBytes:           500_000_000_000,
		ScenesDurationSeconds: 12345.5,
		PerformerCount:        20,
		SampledAt:             "2026-12-10T12:00:00Z",
	}); err != nil {
		t.Fatal(err)
	}
	if err := store.Upsert(ctx, LibrarySample{
		Date:                  "2026-12-12",
		SceneCount:            104,
		ScenesBytes:           520_000_000_000,
		ScenesDurationSeconds: 13000,
		PerformerCount:        21,
		SampledAt:             "2026-12-12T12:00:00Z",
	}); err != nil {
		t.Fatal(err)
	}
	// Same-day upsert must keep the latest changed values.
	if err := store.Upsert(ctx, LibrarySample{
		Date:                  "2026-12-12",
		SceneCount:            106,
		ScenesBytes:           530_000_000_000,
		ScenesDurationSeconds: 13200,
		PerformerCount:        22,
		SampledAt:             "2026-12-12T18:00:00Z",
	}); err != nil {
		t.Fatal(err)
	}

	got, err := store.Range(ctx, "2026-12-11", "2026-12-13")
	if err != nil {
		t.Fatal(err)
	}
	if got.FirstSampledOn == nil || *got.FirstSampledOn != "2026-12-10" {
		t.Fatalf("expected firstSampledOn=2026-12-10, got %v", got.FirstSampledOn)
	}
	if len(got.Samples) != 1 || got.Samples[0].SceneCount != 106 || got.Samples[0].ScenesBytes != 530_000_000_000 || got.Samples[0].PerformerCount != 22 {
		t.Fatalf("unexpected range samples: %+v", got.Samples)
	}
}

func TestCollectorSamplesLibraryHourlyInAppTimezone(t *testing.T) {
	ctx := context.Background()
	manager, err := storage.OpenManager(ctx, storage.DefaultManagerOptions(t.TempDir()))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := manager.Close(); err != nil {
			t.Error(err)
		}
	})

	var calls atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			OperationName string `json:"operationName"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		w.Header().Set("Content-Type", "application/json")
		switch body.OperationName {
		case "GetVersion":
			_, _ = w.Write([]byte(`{"data":{"version":{"version":"0.28.0"}}}`))
		case "FindSceneCount":
			_, _ = w.Write([]byte(`{"data":{"findScenes":{"count":50}}}`))
		case "LibraryStats":
			calls.Add(1)
			_, _ = w.Write([]byte(`{"data":{"stats":{"scene_count":50,"scenes_size":107374182400,"scenes_duration":7200,"performer_count":12}}}`))
		default:
			w.WriteHeader(http.StatusBadRequest)
		}
	}))
	defer server.Close()

	stashClient := stash.NewClient(func() stash.Config { return stash.Config{URL: server.URL} })
	store := NewLibrarySampleStore(manager.Core)
	collector := NewCollector(stashClient, nil, nil, nil, nil)
	current := time.Date(2026, 12, 13, 16, 30, 0, 0, time.UTC) // 2026-12-14 00:30 in Asia/Shanghai
	collector.now = func() time.Time { return current }
	collector.SetLibrarySampling(store, func() string { return "Asia/Shanghai" })

	if err := collector.refreshSlow(ctx); err != nil {
		t.Fatal(err)
	}
	// Second slow refresh within 1 hour must skip LibraryStats.
	current = current.Add(10 * time.Minute)
	if err := collector.refreshSlow(ctx); err != nil {
		t.Fatal(err)
	}
	// After 1 hour, it samples again.
	current = current.Add(55 * time.Minute)
	if err := collector.refreshSlow(ctx); err != nil {
		t.Fatal(err)
	}
	if got := calls.Load(); got != 2 {
		t.Fatalf("expected 2 LibraryStats calls, got %d", got)
	}

	samples, err := store.Range(ctx, "2026-12-13", "2026-12-15")
	if err != nil {
		t.Fatal(err)
	}
	if len(samples.Samples) != 1 || samples.Samples[0].Date != "2026-12-14" || samples.Samples[0].SceneCount != 50 || samples.Samples[0].ScenesBytes != 107374182400 {
		t.Fatalf("unexpected sampled rows: %+v", samples.Samples)
	}
}
