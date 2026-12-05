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
		if filter.Q == nil || *filter.Q != "Demo" || filter.Page == nil || *filter.Page != 2 || filter.PerPage == nil || *filter.PerPage != 3 {
			t.Errorf("lost bounded query: %+v", filter)
		}
		for _, field := range []string{"stash_ids", "custom_fields", "birthdate", "files", "alias_list"} {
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
	scenes, err := client.SearchLibraryScenes(context.Background(), filter)
	if err != nil || scenes.FindScenes.Count != 20 {
		t.Fatalf("scene search: %+v %v", scenes, err)
	}
	actors, err := client.SearchLibraryPerformers(context.Background(), filter)
	if err != nil || actors.FindPerformers.Count != 10 {
		t.Fatalf("actor search: %+v %v", actors, err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err = client.SearchLibraryScenes(ctx, filter); err == nil {
		t.Fatal("canceled search accepted")
	}
	if calls != 2 {
		t.Fatalf("canceled search reached server: %d", calls)
	}
}
