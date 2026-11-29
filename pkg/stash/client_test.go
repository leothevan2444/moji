package stash

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync/atomic"
	"testing"
)

func requireStashClient(t *testing.T) *Client {
	t.Helper()
	if os.Getenv("MOJI_RUN_INTEGRATION") != "1" {
		t.Skip("set MOJI_RUN_INTEGRATION=1 to run Stash integration tests")
	}

	host := os.Getenv("MOJI_STASH_GRAPHQL_URL")
	if host == "" {
		t.Skip("set MOJI_STASH_GRAPHQL_URL to run Stash integration tests")
	}

	return NewClient(func() Config { return Config{URL: host, APIKey: os.Getenv("MOJI_STASH_API_KEY")} })
}

func TestClient(t *testing.T) {
	client := requireStashClient(t)
	version, err := client.GetVersion(context.Background())
	if err != nil {
		t.Fatalf("failed to get version: %v", err)
	}
	t.Logf("Version: %+v", *version)
}

func TestPerformerListUsesListFieldsAndRequestContext(t *testing.T) {
	var calls atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		var req struct{ Query string }
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			t.Error(err)
		}
		for _, unneeded := range []string{"stash_ids", "birthdate", "disambiguation", "rating100"} {
			if strings.Contains(req.Query, unneeded) {
				t.Errorf("list fetched profile-only field %s", unneeded)
			}
		}
		w.Header().Set("Content-Type", "application/json")
		io.WriteString(w, `{"data":{"allPerformers":[{"created_at":"2026-01-01T00:00:00Z","id":"one","name":"Actor","alias_list":["Alias"],"favorite":true,"image_path":null,"scene_count":7,"custom_fields":{"moji_subscribed":"true"}}]}}`)
	}))
	defer server.Close()
	client := NewClient(func() Config { return Config{URL: server.URL} })
	rows, err := client.PerformerList(context.Background())
	if err != nil || len(rows) != 1 || rows[0].SceneCount != 7 || !rows[0].Favorite || len(rows[0].AliasList) != 1 || rows[0].CreatedAt.IsZero() {
		t.Fatalf("list metadata lost: %+v %v", rows, err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err = client.PerformerList(ctx); err == nil {
		t.Fatal("canceled list request was accepted")
	}
	if calls.Load() != 1 {
		t.Fatal("canceled list request reached Stash")
	}
}
