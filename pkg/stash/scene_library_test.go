package stash

import (
	"context"
	"encoding/json"
	"errors"
	gql "github.com/leothevan2444/moji/pkg/stash/graphql"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestSceneLibraryIdentitiesBatchExactSourceMatchesAcrossPages(t *testing.T) {
	const endpoint = "https://box.example/graphql"
	calls := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		var request struct {
			Query     string `json:"query"`
			Variables struct {
				SceneFilter gql.SceneFilterType `json:"scene_filter"`
				Filter      gql.FindFilterType  `json:"filter"`
			} `json:"variables"`
		}
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
			t.Error(err)
		}
		criterion := request.Variables.SceneFilter.StashIdsEndpoint
		if criterion == nil || criterion.Endpoint == nil || *criterion.Endpoint != endpoint || len(criterion.StashIds) != 3 || criterion.Modifier != gql.CriterionModifierEquals {
			t.Error("incorrect identity filter", criterion)
		}
		if request.Variables.Filter.PerPage == nil || *request.Variables.Filter.PerPage != 100 {
			t.Error("unbounded library request")
		}
		for _, field := range []string{"title", "performers", "files", "paths"} {
			if strings.Contains(request.Query, field) {
				t.Error("heavy metadata requested", field)
			}
		}
		scenes := []any{}
		if calls == 1 {
			for range 100 {
				scenes = append(scenes, map[string]any{"id": "local", "stash_ids": []any{map[string]string{"endpoint": endpoint, "stash_id": "one"}}})
			}
		} else {
			scenes = []any{map[string]any{"id": "local", "stash_ids": []any{map[string]string{"endpoint": endpoint, "stash_id": "two"}}}, map[string]any{"id": "local", "stash_ids": []any{map[string]string{"endpoint": "https://other.example/graphql", "stash_id": "absent"}}}}
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{"data": map[string]any{"findScenes": map[string]any{"count": 102, "scenes": scenes}}})
	}))
	defer server.Close()
	client := NewClient(func() Config { return Config{URL: server.URL} })
	got, err := client.SceneLibraryIDs(context.Background(), endpoint, []string{"one", "two", "absent", "one"})
	if err != nil || calls != 2 || got["one"] != "local" || got["two"] != "local" || got["absent"] != "" {
		t.Fatal("incorrect library matches", got, err, calls)
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err = client.SceneLibraryIDs(ctx, endpoint, []string{"one"}); !errors.Is(err, context.Canceled) {
		t.Fatal("caller cancellation ignored", err)
	}
	if calls != 2 {
		t.Fatal("canceled lookup reached Stash")
	}
}
