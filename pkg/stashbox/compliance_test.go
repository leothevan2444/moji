package stashbox

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/leothevan2444/moji/pkg/stashbox/graphql"
)

type recordedGraphQLRequest struct {
	OperationName string
	Query         string
	UserAgent     string
	APIKey        string
}

func decodeGraphQLRequest(r *http.Request) (recordedGraphQLRequest, error) {
	var body struct {
		OperationName string `json:"operationName"`
		Query         string `json:"query"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		return recordedGraphQLRequest{}, err
	}
	return recordedGraphQLRequest{
		OperationName: body.OperationName,
		Query:         body.Query,
		UserAgent:     r.Header.Get("User-Agent"),
		APIKey:        r.Header.Get("ApiKey"),
	}, nil
}

func TestClientResolvesAndCachesUsernameInUserAgent(t *testing.T) {
	var mu sync.Mutex
	var recorded []recordedGraphQLRequest

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		req, err := decodeGraphQLRequest(r)
		if err != nil {
			t.Errorf("decode request: %v", err)
			http.Error(w, "bad request", http.StatusBadRequest)
			return
		}
		mu.Lock()
		recorded = append(recorded, req)
		mu.Unlock()

		w.Header().Set("Content-Type", "application/json")
		switch req.OperationName {
		case "Me":
			_, _ = w.Write([]byte(`{"data":{"me":{"id":"u1","name":"javuser"}}}`))
		case "QueryScenes":
			_, _ = w.Write([]byte(`{"data":{"queryScenes":{"count":1,"scenes":[{"id":"scene-1","title":"Demo","code":"DEMO-001"}]}}}`))
		case "FindSceneByID":
			_, _ = w.Write([]byte(`{"data":{"findScene":{"id":"scene-1","title":"Demo","code":"DEMO-001"}}}`))
		default:
			t.Errorf("unexpected operation %q", req.OperationName)
			http.Error(w, "unexpected operation", http.StatusBadRequest)
		}
	}))
	defer server.Close()

	client := NewClient(server.URL, "secret-key", AppVersion("1.2.3"), MaxRequestsPerMinute(6000))
	text := "DEMO-001"
	page, err := client.QueryScenesPage(context.Background(), graphql.SceneQueryInput{
		Text:      &text,
		Page:      1,
		PerPage:   10,
		Sort:      graphql.SceneSortEnumDate,
		Direction: graphql.SortDirectionEnumDesc,
	})
	if err != nil || len(page.Scenes) != 1 {
		t.Fatalf("QueryScenesPage: page=%+v err=%v", page, err)
	}
	scene, err := client.FindSceneByID(context.Background(), "scene-1")
	if err != nil || scene == nil || scene.ID != "scene-1" {
		t.Fatalf("FindSceneByID: scene=%+v err=%v", scene, err)
	}

	mu.Lock()
	defer mu.Unlock()
	if len(recorded) != 3 {
		t.Fatalf("expected 3 requests (Me + QueryScenes + FindSceneByID), got %d: %+v", len(recorded), recorded)
	}
	if recorded[0].OperationName != "Me" || recorded[0].UserAgent != "Moji/1.2.3" || recorded[0].APIKey != "secret-key" {
		t.Fatalf("unexpected Me request: %+v", recorded[0])
	}
	wantUA := "Moji/1.2.3 (user: javuser)"
	if recorded[1].OperationName != "QueryScenes" || recorded[1].UserAgent != wantUA {
		t.Fatalf("unexpected QueryScenes request: %+v", recorded[1])
	}
	if recorded[2].OperationName != "FindSceneByID" || recorded[2].UserAgent != wantUA {
		t.Fatalf("unexpected FindSceneByID request: %+v", recorded[2])
	}
}

func TestClientFallsBackToBaseUserAgentWhenMeFailsAndRespectsRetryCooldown(t *testing.T) {
	var meCalls atomic.Int32
	var sceneUAs []string
	var mu sync.Mutex

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		req, err := decodeGraphQLRequest(r)
		if err != nil {
			http.Error(w, "bad request", http.StatusBadRequest)
			return
		}
		if req.OperationName == "Me" {
			meCalls.Add(1)
			http.Error(w, "upstream error", http.StatusInternalServerError)
			return
		}
		mu.Lock()
		sceneUAs = append(sceneUAs, req.UserAgent)
		mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"data":{"findScene":{"id":"scene-1","code":"DEMO-001"}}}`))
	}))
	defer server.Close()

	client := NewClient(server.URL, "secret-key", AppVersion("1.2.3"), MaxRequestsPerMinute(6000))
	for range 2 {
		if _, err := client.FindSceneByID(context.Background(), "scene-1"); err != nil {
			t.Fatalf("FindSceneByID: %v", err)
		}
	}

	if got := meCalls.Load(); got != 1 {
		t.Fatalf("expected Me to be attempted once during cooldown, got %d", got)
	}
	mu.Lock()
	defer mu.Unlock()
	if len(sceneUAs) != 2 || sceneUAs[0] != "Moji/1.2.3" || sceneUAs[1] != "Moji/1.2.3" {
		t.Fatalf("unexpected scene User-Agents: %+v", sceneUAs)
	}
}

func TestClientWithoutAPIKeySendsBaseUserAgentWithoutCallingMe(t *testing.T) {
	var meCalls atomic.Int32
	var gotUA string

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		req, err := decodeGraphQLRequest(r)
		if err != nil {
			http.Error(w, "bad request", http.StatusBadRequest)
			return
		}
		if req.OperationName == "Me" {
			meCalls.Add(1)
		}
		gotUA = req.UserAgent
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"data":{"findScene":{"id":"scene-1"}}}`))
	}))
	defer server.Close()

	client := NewClient(server.URL, "", AppVersion("2.0.0"), MaxRequestsPerMinute(6000))
	if _, err := client.FindSceneByID(context.Background(), "scene-1"); err != nil {
		t.Fatalf("FindSceneByID: %v", err)
	}
	if meCalls.Load() != 0 {
		t.Fatalf("expected no Me calls without API key, got %d", meCalls.Load())
	}
	if gotUA != "Moji/2.0.0" {
		t.Fatalf("User-Agent = %q, want %q", gotUA, "Moji/2.0.0")
	}
}

func TestClientConcurrentUsernameResolutionDeduplicatesMeCalls(t *testing.T) {
	var meCalls atomic.Int32
	var mu sync.Mutex
	var sceneUAs []string

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		req, err := decodeGraphQLRequest(r)
		if err != nil {
			http.Error(w, "bad request", http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		if req.OperationName == "Me" {
			meCalls.Add(1)
			time.Sleep(30 * time.Millisecond)
			_, _ = w.Write([]byte(`{"data":{"me":{"id":"u1","name":"shared_user"}}}`))
			return
		}
		mu.Lock()
		sceneUAs = append(sceneUAs, req.UserAgent)
		mu.Unlock()
		_, _ = w.Write([]byte(`{"data":{"findScene":{"id":"scene-1"}}}`))
	}))
	defer server.Close()

	client := NewClient(server.URL, "secret-key", AppVersion("1.5.0"), MaxRequestsPerMinute(6000))
	var wg sync.WaitGroup
	errs := make(chan error, 5)
	for range 5 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, err := client.FindSceneByID(context.Background(), "scene-1")
			errs <- err
		}()
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		if err != nil {
			t.Fatalf("concurrent FindSceneByID failed: %v", err)
		}
	}

	if got := meCalls.Load(); got != 1 {
		t.Fatalf("expected singleflight Me call count 1, got %d", got)
	}
	mu.Lock()
	defer mu.Unlock()
	for _, ua := range sceneUAs {
		if ua != "Moji/1.5.0 (user: shared_user)" {
			t.Fatalf("unexpected concurrent User-Agent: %q", ua)
		}
	}
}

func TestClientDefaultRateLimitAnd429RetryAfterBackoff(t *testing.T) {
	defaultClient := NewClient("https://example.org/graphql", "key")
	if got := defaultClient.MaxRequestsPerMinute(); got != DefaultMaxRequestsPerMinute {
		t.Fatalf("default MaxRequestsPerMinute = %d, want %d", got, DefaultMaxRequestsPerMinute)
	}

	var calls atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		n := calls.Add(1)
		if n == 1 {
			w.Header().Set("Retry-After", "1")
			http.Error(w, "too many requests", http.StatusTooManyRequests)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"data":{"findScene":{"id":"scene-1"}}}`))
	}))
	defer server.Close()

	client := NewClient(server.URL, "", AppVersion("1.0.0"), MaxRequestsPerMinute(6000))
	if _, err := client.FindSceneByID(context.Background(), "scene-1"); err == nil {
		t.Fatal("expected HTTP 429 error on first request")
	}

	shortCtx, cancel := context.WithTimeout(context.Background(), 120*time.Millisecond)
	defer cancel()
	if _, err := client.FindSceneByID(shortCtx, "scene-1"); !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("expected request during 429 backoff window to respect context deadline, got %v", err)
	}
	if got := calls.Load(); got != 1 {
		t.Fatalf("expected no upstream request during 429 backoff, got %d calls", got)
	}

	start := time.Now()
	scene, err := client.FindSceneByID(context.Background(), "scene-1")
	if err != nil || scene == nil || scene.ID != "scene-1" {
		t.Fatalf("expected request after backoff to succeed, scene=%+v err=%v", scene, err)
	}
	if elapsed := time.Since(start); elapsed < 700*time.Millisecond {
		t.Fatalf("expected client to wait through remaining Retry-After window, elapsed=%v", elapsed)
	}
}

func TestParseRetryAfterAndFormatUserAgent(t *testing.T) {
	now := time.Date(2026, 12, 25, 12, 0, 0, 0, time.UTC)

	if d, ok := ParseRetryAfter("45", now); !ok || d != 45*time.Second {
		t.Fatalf("seconds Retry-After = (%v, %v), want (45s, true)", d, ok)
	}
	if d, ok := ParseRetryAfter("99999", now); !ok || d != maxRetryAfterHeader {
		t.Fatalf("capped Retry-After = (%v, %v), want (%v, true)", d, ok, maxRetryAfterHeader)
	}
	if _, ok := ParseRetryAfter("0", now); ok {
		t.Fatal("expected 0 seconds Retry-After to fall back to exponential backoff")
	}
	httpDate := now.Add(30 * time.Second).Format(http.TimeFormat)
	if d, ok := ParseRetryAfter(httpDate, now); !ok || d != 30*time.Second {
		t.Fatalf("HTTP-date Retry-After = (%v, %v), want (30s, true)", d, ok)
	}

	if got := FormatUserAgent("Moji", "1.2.3\r\n", "alice\n"); got != "Moji/1.2.3 (user: alice)" {
		t.Fatalf("sanitized User-Agent = %q", got)
	}
	if got := FormatUserAgent("", "", ""); !strings.HasPrefix(got, "Moji/dev") {
		t.Fatalf("default User-Agent = %q", got)
	}
}
