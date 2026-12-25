package imagecache

import (
	"bytes"
	"context"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/leothevan2444/moji/pkg/stashbox"
)

var tinyPNG = []byte{0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a}

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
func imageTransport(contentType string, body []byte, calls *atomic.Int32, check func(*http.Request)) http.RoundTripper {
	return roundTripFunc(func(r *http.Request) (*http.Response, error) {
		calls.Add(1)
		if check != nil {
			check(r)
		}
		h := make(http.Header)
		h.Set("Content-Type", contentType)
		h.Set("Cache-Control", "max-age=3600")
		return &http.Response{StatusCode: 200, Header: h, Body: io.NopCloser(bytes.NewReader(body)), Request: r}, nil
	})
}

func newTestService(t *testing.T, cfg Config) *Service {
	t.Helper()
	dir := t.TempDir()
	s, err := New(filepath.Join(dir, "images"), func() Config { return cfg })
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = s.Close() })
	return s
}

func TestRegistrationPersistsSeparatelyFromCachedImage(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "images")
	s, err := New(dir, nil)
	if err != nil {
		t.Fatal(err)
	}
	proxy, err := s.Register(context.Background(), Descriptor{Kind: SourceStash, InstanceURL: "http://stash.test", ImageURL: "/poster.png"})
	if err != nil {
		t.Fatal(err)
	}
	key := strings.TrimPrefix(proxy, "/api/images/")
	if _, err := os.Stat(filepath.Join(dir, "registrations", key+".json")); err != nil {
		t.Fatalf("registration was not persisted: %v", err)
	}
	if entries, err := os.ReadDir(filepath.Join(dir, "objects")); err != nil || len(entries) != 0 {
		t.Fatalf("registration unexpectedly created an image: entries=%d err=%v", len(entries), err)
	}
}

func TestRegistrationTouchIsThrottledDaily(t *testing.T) {
	s := newTestService(t, DefaultConfig())
	descriptor := Descriptor{Kind: SourceStash, InstanceURL: "http://stash.test", ImageURL: "/poster.png"}
	proxy, err := s.Register(context.Background(), descriptor)
	if err != nil {
		t.Fatal(err)
	}
	path := s.registrationPath(strings.TrimPrefix(proxy, "/api/images/"))
	now := time.Now().Truncate(time.Second)
	old := now.Add(-25 * time.Hour)
	if err := os.Chtimes(path, old, old); err != nil {
		t.Fatal(err)
	}
	s.now = func() time.Time { return now }
	if _, err := s.Register(context.Background(), descriptor); err != nil {
		t.Fatal(err)
	}
	first, _ := os.Stat(path)
	if !first.ModTime().Equal(now) {
		t.Fatalf("expected registration mtime %v, got %v", now, first.ModTime())
	}
	s.now = func() time.Time { return now.Add(12 * time.Hour) }
	if _, err := s.Register(context.Background(), descriptor); err != nil {
		t.Fatal(err)
	}
	second, _ := os.Stat(path)
	if !second.ModTime().Equal(first.ModTime()) {
		t.Fatalf("registration was touched before daily interval: %v -> %v", first.ModTime(), second.ModTime())
	}
}

func TestCleanupRemovesOnlyStaleOrphanRegistrations(t *testing.T) {
	s := newTestService(t, Config{Enabled: true, MaxSizeMB: 64, RetentionDays: 30})
	now := time.Now().Truncate(time.Second)
	s.now = func() time.Time { return now }
	orphanKey := strings.Repeat("1", 64)
	usedKey := strings.Repeat("2", 64)
	for _, key := range []string{orphanKey, usedKey} {
		path := s.registrationPath(key)
		if err := os.WriteFile(path, []byte(`{"kind":"stash"}`), 0o600); err != nil {
			t.Fatal(err)
		}
		old := now.Add(-91 * 24 * time.Hour)
		if err := os.Chtimes(path, old, old); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.WriteFile(filepath.Join(s.objectsDir, usedKey+".png"), tinyPNG, 0o600); err != nil {
		t.Fatal(err)
	}
	if err := s.Cleanup(context.Background()); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(s.registrationPath(orphanKey)); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("stale orphan registration still exists: %v", err)
	}
	if _, err := os.Stat(s.registrationPath(usedKey)); err != nil {
		t.Fatalf("registration with cached object was removed: %v", err)
	}
}

func TestCleanupUsesObjectMTimeAsTTL(t *testing.T) {
	s := newTestService(t, Config{Enabled: true, MaxSizeMB: 64, RetentionDays: 1})
	path := filepath.Join(s.objectsDir, strings.Repeat("a", 64)+".png")
	if err := os.WriteFile(path, tinyPNG, 0o600); err != nil {
		t.Fatal(err)
	}
	old := time.Now().Add(-48 * time.Hour)
	if err := os.Chtimes(path, old, old); err != nil {
		t.Fatal(err)
	}
	if err := s.Cleanup(context.Background()); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(path); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("expired object still exists: %v", err)
	}
}

func TestCacheHitTouchesMTimeAtMostHourly(t *testing.T) {
	s := newTestService(t, Config{Enabled: true, MaxSizeMB: 64, RetentionDays: 30})
	key := strings.Repeat("c", 64)
	path := filepath.Join(s.objectsDir, key+".png")
	if err := os.WriteFile(path, tinyPNG, 0o600); err != nil {
		t.Fatal(err)
	}
	now := time.Now().Truncate(time.Second)
	old := now.Add(-2 * time.Hour)
	if err := os.Chtimes(path, old, old); err != nil {
		t.Fatal(err)
	}
	s.now = func() time.Time { return now }
	if _, err := s.load(context.Background(), key); err != nil {
		t.Fatal(err)
	}
	first, _ := os.Stat(path)
	if !first.ModTime().Equal(now) {
		t.Fatalf("expected mtime %v, got %v", now, first.ModTime())
	}
	s.now = func() time.Time { return now.Add(30 * time.Minute) }
	if _, err := s.load(context.Background(), key); err != nil {
		t.Fatal(err)
	}
	second, _ := os.Stat(path)
	if !second.ModTime().Equal(first.ModTime()) {
		t.Fatalf("mtime was updated before touch interval: %v -> %v", first.ModTime(), second.ModTime())
	}
}

func TestCleanupEvictsOldestObjectsToNinetyPercentCapacity(t *testing.T) {
	s := newTestService(t, Config{Enabled: true, MaxSizeMB: 1, RetentionDays: 30})
	oldKey := strings.Repeat("d", 64)
	newKey := strings.Repeat("e", 64)
	oldPath := filepath.Join(s.objectsDir, oldKey+".png")
	newPath := filepath.Join(s.objectsDir, newKey+".png")
	if err := os.WriteFile(oldPath, bytes.Repeat([]byte{1}, 400<<10), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(newPath, bytes.Repeat([]byte{2}, 700<<10), 0o600); err != nil {
		t.Fatal(err)
	}
	now := time.Now()
	if err := os.Chtimes(oldPath, now.Add(-2*time.Hour), now.Add(-2*time.Hour)); err != nil {
		t.Fatal(err)
	}
	if err := os.Chtimes(newPath, now.Add(-time.Hour), now.Add(-time.Hour)); err != nil {
		t.Fatal(err)
	}
	registrationPath := filepath.Join(s.registrationsDir, oldKey+".json")
	if err := os.WriteFile(registrationPath, []byte(`{"kind":"stash"}`), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := s.Cleanup(context.Background()); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(oldPath); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("oldest object was not evicted: %v", err)
	}
	if _, err := os.Stat(newPath); err != nil {
		t.Fatalf("newer object was unexpectedly evicted: %v", err)
	}
	if _, err := os.Stat(registrationPath); err != nil {
		t.Fatalf("registration was removed during eviction: %v", err)
	}
}

func TestProxyCachesAndForwardsStashAPIKey(t *testing.T) {
	var calls atomic.Int32
	s := newTestService(t, DefaultConfig())
	s.client.Transport = imageTransport("image/png", tinyPNG, &calls, func(r *http.Request) {
		if r.Header.Get("ApiKey") != "secret" {
			t.Errorf("missing api key")
		}
	})
	proxy, err := s.Register(context.Background(), Descriptor{Kind: SourceStash, InstanceURL: "http://stash.test", ImageURL: "/poster.png", APIKey: "secret"})
	if err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	s.RegisterHandler(mux)
	for range 2 {
		req := httptest.NewRequest(http.MethodGet, proxy, nil)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		if rec.Code != 200 || !bytes.Equal(rec.Body.Bytes(), tinyPNG) {
			t.Fatalf("unexpected response %d", rec.Code)
		}
	}
	if calls.Load() != 1 {
		t.Fatalf("expected one upstream request, got %d", calls.Load())
	}
	status, _ := s.Status(context.Background())
	if status.EntryCount != 1 || status.UsedBytes == 0 {
		t.Fatalf("unexpected status %+v", status)
	}
	if _, err := s.Clear(context.Background()); err != nil {
		t.Fatal(err)
	}
	status, _ = s.Status(context.Background())
	if status.EntryCount != 0 {
		t.Fatalf("cache not cleared")
	}
}

func TestProxyRejectsSVGAndUnknownKey(t *testing.T) {
	s := newTestService(t, DefaultConfig())
	var calls atomic.Int32
	s.client.Transport = imageTransport("image/svg+xml", []byte("<svg/>"), &calls, nil)
	proxy, _ := s.Register(context.Background(), Descriptor{Kind: SourceStash, InstanceURL: "http://stash.test", ImageURL: "/x.svg"})
	mux := http.NewServeMux()
	s.RegisterHandler(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, proxy, nil))
	if rec.Code != http.StatusBadGateway {
		t.Fatalf("expected 502, got %d", rec.Code)
	}
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/images/"+strings.Repeat("0", 64), nil))
	if rec.Code != http.StatusBadGateway && rec.Code != http.StatusNotFound {
		t.Fatalf("unexpected unknown response %d", rec.Code)
	}
}

func TestCacheDisabledDoesNotPersistFile(t *testing.T) {
	s := newTestService(t, Config{Enabled: false, MaxSizeMB: 64, RetentionDays: 1})
	var calls atomic.Int32
	s.client.Transport = imageTransport("image/png", tinyPNG, &calls, nil)
	proxy, _ := s.Register(context.Background(), Descriptor{Kind: SourceStash, InstanceURL: "http://stash.test", ImageURL: "/poster.png"})
	mux := http.NewServeMux()
	s.RegisterHandler(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, proxy, nil))
	if rec.Code != 200 {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	status, _ := s.Status(context.Background())
	if status.EntryCount != 0 || status.UsedBytes != 0 {
		t.Fatalf("unexpected persisted cache %+v", status)
	}
}

func TestRegisterReusesMemoryCacheAndRecoversDeletedFile(t *testing.T) {
	s := newTestService(t, DefaultConfig())
	descriptor := Descriptor{Kind: SourceStash, InstanceURL: "http://stash.test", ImageURL: "/cached-poster.png"}
	proxy1, err := s.Register(context.Background(), descriptor)
	if err != nil {
		t.Fatal(err)
	}
	key := strings.TrimPrefix(proxy1, "/api/images/")
	path := s.registrationPath(key)
	info1, err := os.Stat(path)
	if err != nil {
		t.Fatal(err)
	}
	proxy2, err := s.Register(context.Background(), descriptor)
	if err != nil {
		t.Fatal(err)
	}
	if proxy1 != proxy2 {
		t.Fatalf("expected identical proxy path, got %q vs %q", proxy1, proxy2)
	}
	info2, err := os.Stat(path)
	if err != nil {
		t.Fatal(err)
	}
	if !info1.ModTime().Equal(info2.ModTime()) {
		t.Fatalf("expected cached registration without rewrite: %v -> %v", info1.ModTime(), info2.ModTime())
	}
	// If the registration file is removed externally, Register must recreate it.
	if err := os.Remove(path); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Register(context.Background(), descriptor); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(path); err != nil {
		t.Fatalf("registration file was not recreated after deletion: %v", err)
	}
}

type stashBoxOriginPolicy struct {
	client *stashbox.Client
}

func (p stashBoxOriginPolicy) UserAgent(ctx context.Context, _ string) string {
	return p.client.ResolveUserAgent(ctx)
}

func (p stashBoxOriginPolicy) Wait(ctx context.Context, _ string) error {
	return p.client.WaitRateLimit(ctx)
}

func (p stashBoxOriginPolicy) RecordRateLimit(_ string, retryAfter time.Duration) {
	p.client.RecordRateLimit(retryAfter)
}

func TestStashBoxImageProxySendsUserAgentAndPropagates429Backoff(t *testing.T) {
	var imageCalls atomic.Int32
	var gotImageUA string
	var gotImageAPIKey string

	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/graphql" {
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"data":{"me":{"id":"u1","name":"imguser"}}}`))
			return
		}
		n := imageCalls.Add(1)
		gotImageUA = r.Header.Get("User-Agent")
		gotImageAPIKey = r.Header.Get("ApiKey")
		if n == 1 {
			w.Header().Set("Retry-After", "1")
			http.Error(w, "rate limited", http.StatusTooManyRequests)
			return
		}
		w.Header().Set("Content-Type", "image/png")
		_, _ = w.Write(tinyPNG)
	}))
	defer upstream.Close()
	upstreamURL, err := url.Parse(upstream.URL)
	if err != nil {
		t.Fatal(err)
	}

	sbClient := stashbox.NewClient(upstream.URL+"/graphql", "sb-secret", stashbox.AppVersion("3.0.0"), stashbox.MaxRequestsPerMinute(6000))
	s := newTestService(t, DefaultConfig())
	s.SetStashBoxPolicy(stashBoxOriginPolicy{client: sbClient})
	// Route the public-IP test URL to the isolated local test server so validateTargetURL runs unmodified.
	s.client.Transport = roundTripFunc(func(req *http.Request) (*http.Response, error) {
		cloned := req.Clone(req.Context())
		cloned.URL.Scheme = upstreamURL.Scheme
		cloned.URL.Host = upstreamURL.Host
		return upstream.Client().Transport.RoundTrip(cloned)
	})

	proxy, err := s.Register(context.Background(), Descriptor{
		Kind:        SourceStashBox,
		InstanceURL: "https://8.8.8.8/graphql",
		ImageURL:    "/poster.png",
		APIKey:      "sb-secret",
	})
	if err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	s.RegisterHandler(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, proxy, nil))
	if rec.Code != http.StatusBadGateway {
		t.Fatalf("expected 502 on upstream 429, got %d", rec.Code)
	}
	if gotImageUA != "Moji/3.0.0 (user: imguser)" {
		t.Fatalf("image User-Agent = %q, want %q", gotImageUA, "Moji/3.0.0 (user: imguser)")
	}
	if gotImageAPIKey != "sb-secret" {
		t.Fatalf("image ApiKey = %q, want %q", gotImageAPIKey, "sb-secret")
	}

	// Verify the 429 Retry-After propagated to the shared StashBox rate gate.
	shortCtx, cancel := context.WithTimeout(context.Background(), 120*time.Millisecond)
	defer cancel()
	if err := sbClient.WaitRateLimit(shortCtx); !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("expected shared StashBox gate to be in backoff after image 429, got %v", err)
	}
}
