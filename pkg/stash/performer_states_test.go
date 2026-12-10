package stash

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
)

func TestMembershipReadKeepsDeletedActorsNullableInOneRequest(t *testing.T) {
	calls := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		var request struct {
			Query     string
			Variables map[string]string
		}
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
			t.Error(err)
		}
		if !reflect.DeepEqual(request.Variables, map[string]string{"id0": "1", "id1": "2", "id2": "3"}) {
			t.Errorf("lost IDs: %#v", request.Variables)
		}
		for _, field := range []string{"allPerformers", "findPerformers(", "name", "scenes", "image_path", "birthdate"} {
			if strings.Contains(request.Query, field) {
				t.Errorf("unnecessary or unsafe field: %s", field)
			}
		}
		if !strings.Contains(request.Query, "p0:findPerformer(id:$id0){id custom_fields}") || !strings.Contains(request.Query, "p2:findPerformer(id:$id2){id custom_fields}") {
			t.Error("expected bounded nullable aliases")
		}
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(`{"data":{"p0":{"id":"1","custom_fields":{"moji_subscribed":true}},"p1":null,"p2":{"id":"3","custom_fields":{}}}}`))
	}))
	defer server.Close()
	client := NewClient(func() Config { return Config{URL: server.URL} })
	states, err := client.PerformerSubscriptionFlagsByIDs(context.Background(), []string{"1", "2", "3"})
	if err != nil || calls != 1 || len(states) != 2 {
		t.Fatalf("membership: %#v %d %v", states, calls, err)
	}
	if _, exists := states["2"]; exists {
		t.Fatal("deleted actor acquired a fake membership")
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := client.PerformerSubscriptionFlagsByIDs(ctx, []string{"1", "2", "3"}); err == nil || calls != 1 {
		t.Fatal("canceled request reached Stash")
	}
}
