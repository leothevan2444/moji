package imagecache

import (
	"bytes"
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"sync"
	"sync/atomic"
	"testing"
)

func TestTaskCoverLifecycle(t *testing.T) {
	for _, enabled := range []bool{true, false} {
		name := "uncached"
		if enabled {
			name = "cached"
		}
		t.Run(name, func(t *testing.T) {
			cfg := DefaultConfig()
			cfg.Enabled = enabled
			images := newTestService(t, cfg)
			var calls, lookups atomic.Int32
			body := append(bytes.Clone(tinyPNG), []byte("untouched")...)
			images.client.Transport = imageTransport("image/png", body, &calls, nil)
			ctx := context.Background()
			proxy, err := images.Register(ctx, Descriptor{Kind: SourceStashBox, InstanceURL: "https://8.8.8.8/graphql", ImageURL: "/poster.png"})
			if err != nil {
				t.Fatal(err)
			}
			dir := filepath.Join(t.TempDir(), "task-covers")
			covers := images.TaskCovers(dir, func(_ context.Context, id, preview string) (string, error) {
				if id != "task-1" {
					return "", os.ErrNotExist
				}
				if preview == "" {
					lookups.Add(1)
				}
				return proxy, nil
			})
			mux := http.NewServeMux()
			images.RegisterHandler(mux)
			mux.Handle("GET /api/tasks/{id}/cover", covers)
			get := func(path string) {
				w := httptest.NewRecorder()
				mux.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
				if w.Code != 200 || w.Header().Get("Content-Type") != "image/png" || !bytes.Equal(w.Body.Bytes(), body) {
					t.Errorf("GET %s: %d %q", path, w.Code, w.Body.Bytes())
				}
			}
			if enabled {
				get(proxy)
			}
			if err := covers.Save(ctx, "task-1", proxy); err != nil {
				t.Fatal(err)
			}
			file := filepath.Join(dir, "task-1.png")
			if b, err := os.ReadFile(file); err != nil || !bytes.Equal(b, body) {
				t.Fatalf("original missing: %v", err)
			}
			if _, err := images.Clear(ctx); err != nil {
				t.Fatal(err)
			}
			const path = "/api/tasks/task-1/cover"
			get(path)
			if calls.Load() != 1 || lookups.Load() != 0 {
				t.Fatal("saved cover refetched")
			}
			if err := os.Remove(file); err != nil {
				t.Fatal(err)
			}
			var wg sync.WaitGroup
			for range 12 {
				wg.Go(func() { get(path) })
			}
			wg.Wait()
			if calls.Load() != 2 || lookups.Load() != 1 {
				t.Fatalf("fetches %d lookups %d", calls.Load(), lookups.Load())
			}
			if err := covers.Remove("task-1"); err != nil {
				t.Fatal(err)
			}
			if _, err := os.Stat(file); !errors.Is(err, os.ErrNotExist) {
				t.Fatal("cover survived deletion")
			}
		})
	}
}

func TestCoverFailureCooldownAndInvalidID(t *testing.T) {
	images := newTestService(t, DefaultConfig())
	attempts := 0
	covers := images.TaskCovers(t.TempDir(), func(context.Context, string, string) (string, error) {
		attempts++
		return "", errors.New("offline")
	})
	for _, id := range []string{"../outside", "..", "task-2", "task-2"} {
		if err := covers.Save(context.Background(), id, ""); err == nil {
			t.Fatal("unexpected success")
		}
	}
	if attempts != 1 {
		t.Fatalf("got %d requests", attempts)
	}
}
