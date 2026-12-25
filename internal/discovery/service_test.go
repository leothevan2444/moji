package discovery

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/leothevan2444/moji/internal/metadata"
	"github.com/leothevan2444/moji/internal/taskruntime"
	"github.com/leothevan2444/moji/pkg/stash"
	stashboxpkg "github.com/leothevan2444/moji/pkg/stashbox"
	stashboxgraphql "github.com/leothevan2444/moji/pkg/stashbox/graphql"
)

type testClientFactory struct {
	client metadata.Client
}

func (f testClientFactory) NewClient(stash.StashBoxEndpoint) metadata.Client { return f.client }

type testStashBoxClient struct {
	scenes   []*stashboxgraphql.SceneFragment
	inputs   *[]stashboxgraphql.SceneQueryInput
	trending func(context.Context, stashboxgraphql.SceneQueryInput) (stashboxpkg.TrendingPage, error)
}

func (testStashBoxClient) FindPerformerByID(context.Context, string) (*stashboxgraphql.PerformerFragment, error) {
	return nil, nil
}

func (testStashBoxClient) FindSceneByID(context.Context, string) (*stashboxgraphql.SceneFragment, error) {
	return nil, nil
}

func (c testStashBoxClient) QueryScenes(_ context.Context, input stashboxgraphql.SceneQueryInput) ([]*stashboxgraphql.SceneFragment, error) {
	if c.inputs != nil {
		*c.inputs = append(*c.inputs, input)
	}
	return c.scenes, nil
}

func (c testStashBoxClient) QueryScenesPage(ctx context.Context, input stashboxgraphql.SceneQueryInput) (stashboxpkg.ScenePage, error) {
	scenes, err := c.QueryScenes(ctx, input)
	return stashboxpkg.ScenePage{Scenes: scenes, Count: len(scenes)}, err
}
func (c testStashBoxClient) QueryTrendingScenesPage(ctx context.Context, input stashboxgraphql.SceneQueryInput) (stashboxpkg.TrendingPage, error) {
	if c.trending != nil {
		return c.trending(ctx, input)
	}
	return stashboxpkg.TrendingPage{}, nil
}

type testTaskCreator struct {
	task *taskruntime.Task
}

func (c testTaskCreator) QueueDiscoveredScene(context.Context, string, string) (*taskruntime.Task, error) {
	return c.task, nil
}

func TestServiceSearchesAndQueuesWithOnlyDiscoveryDependencies(t *testing.T) {
	title := "Scene A"
	var recorded []stashboxgraphql.SceneQueryInput
	client := testStashBoxClient{scenes: []*stashboxgraphql.SceneFragment{{ID: "scene-1", Title: &title}}, inputs: &recorded}
	registry := metadata.NewRegistry(testClientFactory{client: client})
	registry.Replace([]stash.StashBoxEndpoint{{Name: "Primary", Endpoint: "https://box.example/graphql"}})
	queued := &taskruntime.Task{ID: "task-1"}
	service := NewService(metadata.NewService(nil, registry), testTaskCreator{task: queued}, nil)

	page, err := service.Search(context.Background(), "Scene", 10, SortRelevance)
	if err != nil {
		t.Fatalf("Search: %v", err)
	}
	if len(recorded) != 1 || recorded[0].Text == nil || *recorded[0].Text != "Scene" || recorded[0].Page != 1 || recorded[0].PerPage != 10 {
		t.Fatalf("expected queryScenes input, got %+v", recorded)
	}
	if len(page.Items) != 1 || page.Items[0].SceneID != "scene-1" || page.UsedStashBox == nil || page.UsedStashBox.Name != "Primary" {
		t.Fatalf("unexpected page: %+v", page)
	}
	task, err := service.Queue(context.Background(), "scene-1", "https://box.example/graphql")
	if err != nil || task != queued {
		t.Fatalf("Queue: task=%+v err=%v", task, err)
	}
}

func TestDiscoverySearchUsesQueryScenesNeverSearchScene(t *testing.T) {
	var gotUA string
	var gotInput stashboxgraphql.SceneQueryInput
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var payload struct {
			OperationName string `json:"operationName"`
			Query         string `json:"query"`
			Variables     struct {
				Input stashboxgraphql.SceneQueryInput `json:"input"`
			} `json:"variables"`
		}
		if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
			t.Errorf("decode payload: %v", err)
			http.Error(w, "bad request", http.StatusBadRequest)
			return
		}
		if strings.Contains(payload.Query, "searchScene") || strings.Contains(payload.Query, "searchPerformer") {
			t.Errorf("forbidden search query used: %s", payload.Query)
		}
		w.Header().Set("Content-Type", "application/json")
		if payload.OperationName == "Me" {
			_, _ = w.Write([]byte(`{"data":{"me":{"id":"u1","name":"discoverer"}}}`))
			return
		}
		if payload.OperationName != "QueryScenes" {
			t.Errorf("unexpected operation %q", payload.OperationName)
		}
		gotUA = r.Header.Get("User-Agent")
		gotInput = payload.Variables.Input
		_, _ = w.Write([]byte(`{"data":{"queryScenes":{"count":1,"scenes":[{"id":"scene-42","title":"Real Film","code":"SONE-042","date":"2026-12-01"}]}}}`))
	}))
	defer server.Close()

	registry := metadata.NewDefaultRegistryWithVersion("2.1.0")
	registry.Replace([]stash.StashBoxEndpoint{
		{Name: "JAVStash", Endpoint: server.URL + "/graphql", APIKey: "api-key", MaxRequestsPerMinute: 60},
	})
	service := NewService(metadata.NewService(nil, registry), nil, nil)

	page, err := service.Search(context.Background(), "SONE-042", 250, SortTitleAsc)
	if err != nil {
		t.Fatalf("Search: %v", err)
	}
	if len(page.Items) != 1 || page.Items[0].SceneID != "scene-42" || page.Items[0].Code != "SONE-042" {
		t.Fatalf("unexpected page: %+v", page)
	}
	if gotUA != "Moji/2.1.0 (user: discoverer)" {
		t.Fatalf("User-Agent = %q, want %q", gotUA, "Moji/2.1.0 (user: discoverer)")
	}
	if gotInput.Code == nil || gotInput.Code.Value != "SONE-042" || gotInput.Code.Modifier != stashboxgraphql.CriterionModifierIncludes || gotInput.Text != nil || gotInput.Page != 1 || gotInput.PerPage != 100 || gotInput.Sort != stashboxgraphql.SceneSortEnumTitle || gotInput.Direction != stashboxgraphql.SortDirectionEnumAsc {
		t.Fatalf("unexpected QueryScenes input: %+v", gotInput)
	}
}

func TestDiscoverySearchMatchesCodesHyphenatedCodesAndTextOnJAVStashLikeServer(t *testing.T) {
	var seen []stashboxgraphql.SceneQueryInput
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var payload struct {
			OperationName string `json:"operationName"`
			Variables     struct {
				Input stashboxgraphql.SceneQueryInput `json:"input"`
			} `json:"variables"`
		}
		if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
			http.Error(w, "bad request", http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		if payload.OperationName == "Me" {
			_, _ = w.Write([]byte(`{"data":{"me":{"id":"u1","name":"javuser"}}}`))
			return
		}
		in := payload.Variables.Input
		seen = append(seen, in)

		// Emulate JAVStash behavior: `text` matches title only; `code` matches scene code.
		if in.Code != nil && strings.EqualFold(in.Code.Value, "SONE-042") {
			_, _ = w.Write([]byte(`{"data":{"queryScenes":{"count":1,"scenes":[{"id":"scene-42","title":"Title Only","code":"SONE-042","date":"2026-12-01"}]}}}`))
			return
		}
		if in.Text != nil && strings.Contains(strings.ToLower(*in.Text), "love") {
			_, _ = w.Write([]byte(`{"data":{"queryScenes":{"count":1,"scenes":[{"id":"scene-love","title":"Summer Love","code":"APGH-063","date":"2026-12-02"}]}}}`))
			return
		}
		_, _ = w.Write([]byte(`{"data":{"queryScenes":{"count":0,"scenes":[]}}}`))
	}))
	defer server.Close()

	client := stashboxpkg.NewClient(server.URL+"/graphql", "k", stashboxpkg.AppVersion("2.2.0"), stashboxpkg.MaxRequestsPerMinute(6000))
	registry := metadata.NewRegistry(testClientFactory{client: client})
	registry.Replace([]stash.StashBoxEndpoint{{Name: "JAVStash", Endpoint: server.URL + "/graphql", APIKey: "k"}})
	service := NewService(metadata.NewService(nil, registry), nil, nil)

	// Unhyphenated code falls back from SONE042 -> SONE-042 via `code`.
	page, err := service.Search(context.Background(), "SONE042", 20, SortRelevance)
	if err != nil || len(page.Items) != 1 || page.Items[0].Code != "SONE-042" {
		t.Fatalf("unhyphenated code search failed: page=%+v err=%v", page, err)
	}
	// Title keyword searches `text` directly on first try.
	seen = nil
	page, err = service.Search(context.Background(), "love", 20, SortRelevance)
	if err != nil || len(page.Items) != 1 || page.Items[0].SceneID != "scene-love" {
		t.Fatalf("text keyword search failed: page=%+v err=%v", page, err)
	}
	if len(seen) != 1 || seen[0].Text == nil || *seen[0].Text != "love" || seen[0].Code != nil {
		t.Fatalf("expected single text query for keyword, got %+v", seen)
	}
}

func TestDiscoverySearchFallsBackAndCachesWhenEndpointRejectsCodeFilter(t *testing.T) {
	var codeAttempts int
	var textAttempts int
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var payload struct {
			OperationName string `json:"operationName"`
			Variables     struct {
				Input stashboxgraphql.SceneQueryInput `json:"input"`
			} `json:"variables"`
		}
		if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
			http.Error(w, "bad request", http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		if payload.OperationName == "Me" {
			_, _ = w.Write([]byte(`{"data":{"me":{"id":"u1","name":"user"}}}`))
			return
		}
		in := payload.Variables.Input
		if in.Code != nil {
			codeAttempts++
			w.WriteHeader(http.StatusUnprocessableEntity)
			_, _ = w.Write([]byte(`{"errors":[{"message":"Field \"code\" is not defined by type \"SceneQueryInput\".","extensions":{"code":"GRAPHQL_VALIDATION_FAILED"}}]}`))
			return
		}
		textAttempts++
		_, _ = w.Write([]byte(`{"data":{"queryScenes":{"count":1,"scenes":[{"id":"scene-tpdb","title":"DEMO-100","code":"DEMO-100"}]}}}`))
	}))
	defer server.Close()

	client := stashboxpkg.NewClient(server.URL+"/graphql", "", stashboxpkg.AppVersion("2.2.0"), stashboxpkg.MaxRequestsPerMinute(6000))
	registry := metadata.NewRegistry(testClientFactory{client: client})
	registry.Replace([]stash.StashBoxEndpoint{{Name: "ThePornDB", Endpoint: server.URL + "/graphql"}})
	service := NewService(metadata.NewService(nil, registry), nil, nil)

	for range 2 {
		page, err := service.Search(context.Background(), "DEMO-100", 10, SortRelevance)
		if err != nil || len(page.Items) != 1 || page.Items[0].SceneID != "scene-tpdb" {
			t.Fatalf("fallback search failed: page=%+v err=%v", page, err)
		}
	}
	if codeAttempts != 1 || textAttempts != 2 {
		t.Fatalf("expected 1 code probe then cached text fallback, got codeAttempts=%d textAttempts=%d", codeAttempts, textAttempts)
	}
}
