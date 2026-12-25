package subscription

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"

	"github.com/leothevan2444/moji/pkg/stash"
	stashgraphql "github.com/leothevan2444/moji/pkg/stash/graphql"
)

func TestMatchStashPerformerLinksResolvesUnsubscribedAndAliasPerformers(t *testing.T) {
	stashActors := []*stashgraphql.PerformerFragment{
		{ID: "p-sub", Name: "Subscribed Actor", AliasList: []string{"SA"}},
		{ID: "p-unsub", Name: "Library Co-Star", AliasList: []string{"Co-Star Alias"}},
	}
	recorded := []ReviewPerformer{{ID: "p-sub", Name: "Subscribed Actor"}}

	links := matchStashPerformerLinks(
		[]string{"Subscribed Actor", "Co-Star Alias", "Not In Stash"},
		recorded,
		stashActors,
	)

	if len(links) != 3 {
		t.Fatalf("expected 3 links, got %+v", links)
	}
	if links[0] != (PerformerLink{Name: "Subscribed Actor", StashPerformerID: "p-sub"}) {
		t.Fatalf("link[0] = %+v", links[0])
	}
	if links[1] != (PerformerLink{Name: "Co-Star Alias", StashPerformerID: "p-unsub"}) {
		t.Fatalf("link[1] = %+v", links[1])
	}
	if links[2] != (PerformerLink{Name: "Not In Stash", StashPerformerID: ""}) {
		t.Fatalf("link[2] = %+v", links[2])
	}
}

func TestMatchStashPerformerLinksFallsBackWhenStashUnavailable(t *testing.T) {
	recorded := []ReviewPerformer{{ID: "p-sub", Name: "Subscribed Actor"}}
	links := matchStashPerformerLinks([]string{"Subscribed Actor", "Other"}, recorded, nil)
	if len(links) != 2 || links[0].StashPerformerID != "p-sub" || links[1].StashPerformerID != "" {
		t.Fatalf("fallback links = %+v", links)
	}
}

func TestResolvePerformerLinksBatchCachesIndexWithinTTL(t *testing.T) {
	var calls atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"data": map[string]any{
				"allPerformers": []map[string]any{
					{"id": "p-1", "name": "Alice", "alias_list": []string{"Ali"}},
				},
			},
		})
	}))
	defer server.Close()

	client := stash.NewClient(func() stash.Config {
		return stash.Config{URL: server.URL}
	})
	now := time.Date(2026, 12, 25, 10, 0, 0, 0, time.UTC)
	svc := &Service{
		stash: client,
		now:   func() time.Time { return now },
	}

	first := svc.ResolvePerformerLinksBatch(context.Background(), [][]string{{"Alice"}, {"Ali"}})
	second := svc.ResolvePerformerLinksBatch(context.Background(), [][]string{{"Alice"}})
	if calls.Load() != 1 {
		t.Fatalf("expected 1 Stash AllPerformers RPC within TTL, got %d", calls.Load())
	}
	if len(first) != 2 || first[0][0].StashPerformerID != "p-1" || first[1][0].StashPerformerID != "p-1" {
		t.Fatalf("unexpected first batch result: %+v", first)
	}
	if len(second) != 1 || second[0][0].StashPerformerID != "p-1" {
		t.Fatalf("unexpected second batch result: %+v", second)
	}

	// Advance past TTL and verify a fresh lookup occurs.
	now = now.Add(performerLinkCacheTTL + time.Second)
	_ = svc.ResolvePerformerLinksBatch(context.Background(), [][]string{{"Alice"}})
	if calls.Load() != 2 {
		t.Fatalf("expected 2 Stash AllPerformers RPCs after TTL expiry, got %d", calls.Load())
	}
}
