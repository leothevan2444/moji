package stash

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/leothevan2444/moji/pkg/stash/graphql"
)

func TestLibrarySearchUsesBoundedQueriesAndCancellation(t *testing.T) {
	calls := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		var request struct {
			Query     string
			Variables struct{ Filter graphql.FindFilterType }
		}
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
			t.Error(err)
		}
		filter := request.Variables.Filter
		if filter.Q == nil || *filter.Q != "Demo" || filter.Page == nil || filter.PerPage == nil || !((*filter.Page == 2 && *filter.PerPage == 3) || (*filter.Page == 1 && *filter.PerPage == 50)) {
			t.Errorf("lost bounded query: %+v", filter)
		}
		for _, field := range []string{"birthdate", "files", "urls"} {
			if strings.Contains(request.Query, field) {
				t.Errorf("fetched unnecessary %s", field)
			}
		}
		w.Header().Set("Content-Type", "application/json")
		if strings.Contains(request.Query, "SearchLibraryScenes") {
			io.WriteString(w, `{"data":{"findScenes":{"count":20,"scenes":[]}}}`)
		} else {
			io.WriteString(w, `{"data":{"findPerformers":{"count":10,"performers":[]}}}`)
		}
	}))
	defer server.Close()
	client := NewClient(func() Config { return Config{URL: server.URL} })
	query, page, size := "Demo", 2, 3
	filter := graphql.FindFilterType{Q: &query, Page: &page, PerPage: &size}
	scenes, err := client.SearchLibraryScenes(context.Background(), filter, nil)
	if err != nil || scenes.FindScenes.Count != 20 {
		t.Fatalf("scene search: %+v %v", scenes, err)
	}
	actors, err := client.SearchLibraryPerformers(context.Background(), filter)
	if err != nil || actors.FindPerformers.Count != 10 {
		t.Fatalf("actor search: %+v %v", actors, err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err = client.SearchLibraryScenes(ctx, filter, nil); err == nil {
		t.Fatal("canceled search accepted")
	}
	if calls != 2 {
		t.Fatalf("canceled search reached server: %d", calls)
	}
}

func TestLibrarySceneSearchCombinesNamesCodesAndMappedActors(t *testing.T) {
	calls := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		var input struct {
			Variables struct {
				Filter      graphql.FindFilterType
				SceneFilter *graphql.SceneFilterType
			}
		}
		if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
			t.Error(err)
		}
		f := input.Variables.SceneFilter
		if input.Variables.Filter.Q != nil || input.Variables.Filter.Page == nil || *input.Variables.Filter.Page != 2 || f == nil || f.Title == nil || f.Title.Value != "Alias" || f.Or == nil || f.Or.Code == nil || f.Or.Or == nil || f.Or.Or.Performers == nil || len(f.Or.Or.Performers.Value) != 1 || f.Or.Or.Performers.Value[0] != "actor" {
			t.Errorf("lost bounded OR filter: %+v", input.Variables)
		}
		w.Header().Set("Content-Type", "application/json")
		io.WriteString(w, `{"data":{"findScenes":{"count":1,"scenes":[]}}}`)
	}))
	defer server.Close()
	client := NewClient(func() Config { return Config{URL: server.URL} })
	query, page, size := "Alias", 2, 8
	_, err := client.SearchLibraryScenes(context.Background(), graphql.FindFilterType{Q: &query, Page: &page, PerPage: &size}, []string{"actor"})
	if err != nil || calls != 1 {
		t.Fatalf("scene search performed unrelated reads: %d %v", calls, err)
	}
}
