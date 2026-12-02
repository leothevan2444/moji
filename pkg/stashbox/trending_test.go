package stashbox

import (
	"context"
	"encoding/json"
	"github.com/leothevan2444/moji/pkg/stashbox/graphql"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestTrendingQueryOnlyRequestsCardMetadata(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var request struct {
			Query     string `json:"query"`
			Variables struct {
				Input graphql.SceneQueryInput `json:"input"`
			} `json:"variables"`
		}
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
			t.Error(err)
		}
		for _, field := range []string{"fingerprints", "details", "director", "PerformerFragment", "scene_count", "birth_date", "aliases"} {
			if strings.Contains(request.Query, field) {
				t.Error("unexpected heavy field", field)
			}
		}
		if strings.Count(request.Query, "scenes {") != 1 {
			t.Error("nested actor scene catalogs requested", request.Query)
		}
		if request.Variables.Input.PerPage != 12 || request.Variables.Input.Sort != graphql.SceneSortEnumTrending {
			t.Error("incorrect ranking input")
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"data":{"queryScenes":{"count":30,"scenes":[{"id":"film","title":"Title","code":"DEMO-1","duration":120,"date":"2026-12-02","urls":[{"url":"https://example.test/film"}],"images":[{"url":"https://example.test/cover.jpg"}],"studio":{"name":"Studio"},"performers":[{"performer":{"name":"Actor"}}]}]}}}`))
	}))
	defer server.Close()
	page, err := NewClient(server.URL, "").QueryTrendingScenesPage(context.Background(), graphql.SceneQueryInput{Page: 1, PerPage: 12, Sort: graphql.SceneSortEnumTrending, Direction: graphql.SortDirectionEnumDesc})
	if err != nil || page.Count != 30 || len(page.Scenes) != 1 {
		t.Fatalf("incorrect trending response: %+v %v", page, err)
	}
	if page.Scenes[0].Performers[0].Performer.Name != "Actor" || page.Scenes[0].Images[0].URL != "https://example.test/cover.jpg" {
		t.Fatal("card metadata lost")
	}
}
