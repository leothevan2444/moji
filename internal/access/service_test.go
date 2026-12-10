package access

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/leothevan2444/moji/internal/config"
)

func testService(t *testing.T) (*Service, *config.Store, http.Handler) {
	t.Helper()
	path := filepath.Join(t.TempDir(), "config.yaml")
	if err := os.WriteFile(path, []byte("config_version: 4\n"), 0600); err != nil {
		t.Fatal(err)
	}
	store, err := config.OpenStore(path)
	if err != nil {
		t.Fatal(err)
	}
	s := New(func() config.AccessConfig { return store.Config().System.Access }, store)
	return s, store, s.Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(200) }))
}
func request(h http.Handler, method, path, body, origin, key string, cookie *http.Cookie) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, "http://moji.test"+path, strings.NewReader(body))
	r.Header.Set("Content-Type", "application/json")
	if origin != "" {
		r.Header.Set("Origin", origin)
	}
	if key != "" {
		r.Header.Set("ApiKey", key)
	}
	if cookie != nil {
		r.AddCookie(cookie)
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	return w
}

func TestAccountSessionsAPIKeysAndRevocation(t *testing.T) {
	s, store, h := testService(t)
	if w := request(h, "POST", "/graphql", "", "", "", nil); w.Code != 200 {
		t.Fatalf("open access: %d", w.Code)
	}
	if _, err := generateTestKey(s); err == nil {
		t.Fatal("API key without account")
	}
	if _, err := configure(s, "owner", "password-123", []string{"https://stash.test"}); err != nil {
		t.Fatal(err)
	}
	if w := request(h, "POST", "/graphql", "", "", "", nil); w.Code != 401 {
		t.Fatalf("anonymous API: %d", w.Code)
	}
	if w := request(h, "POST", "/api/auth/login", `{"username":"owner","password":"wrong"}`, "", "", nil); w.Code != 401 {
		t.Fatalf("bad password: %d", w.Code)
	}
	w := request(h, "POST", "/api/auth/login", `{"username":"owner","password":"password-123"}`, "http://moji.test", "", nil)
	if w.Code != 200 || len(w.Result().Cookies()) != 1 {
		t.Fatalf("login: %d", w.Code)
	}
	cookie := w.Result().Cookies()[0]
	if !cookie.HttpOnly || cookie.SameSite != http.SameSiteLaxMode {
		t.Fatal("unsafe session cookie")
	}
	if w := request(h, "POST", "/graphql", "", "", "", cookie); w.Code != 200 {
		t.Fatal("cookie rejected")
	}
	if w := request(h, "POST", "/graphql", "", "https://stash.test", "", cookie); w.Code != 401 {
		t.Fatal("cross-origin cookie accepted")
	}
	key, err := generateTestKey(s)
	if err != nil {
		t.Fatal(err)
	}
	if w := request(h, "POST", "/graphql", "", "https://stash.test", key, nil); w.Code != 200 || w.Header().Get("Access-Control-Allow-Origin") != "https://stash.test" {
		t.Fatalf("API key: %d", w.Code)
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	ws, err := s.WebSocketContext(ctx, map[string]any{"ApiKey": key})
	if err != nil {
		t.Fatal(err)
	}
	if err := deleteTestKeys(s); err != nil {
		t.Fatal(err)
	}
	if w := request(h, "POST", "/graphql", "", "", "bad-key", nil); w.Code != 401 {
		t.Fatal("invalid key accepted")
	}
	if w := request(h, "POST", "/graphql", "", "", key, nil); w.Code != 401 {
		t.Fatal("revoked key accepted")
	}
	select {
	case <-ws.Done():
	case <-time.After(2 * time.Second):
		t.Fatal("revoked websocket stays authenticated")
	}
	if _, err := configure(s, "owner", "password-456", []string{}); err != nil {
		t.Fatal(err)
	}
	if w := request(h, "POST", "/graphql", "", "", "", cookie); w.Code != 401 {
		t.Fatal("old password session accepted")
	}
	w = request(h, "POST", "/api/auth/login", `{"username":"owner","password":"password-456"}`, "", "", nil)
	cookie = w.Result().Cookies()[0]
	request(h, "POST", "/api/auth/logout", "", "", "", cookie)
	if w := request(h, "POST", "/graphql", "", "", "", cookie); w.Code != 401 {
		t.Fatal("logged-out session accepted")
	}
	if _, err := configure(s, "", "", nil); err != nil {
		t.Fatal(err)
	}
	if w := request(h, "POST", "/graphql", "", "", "", nil); w.Code != 200 {
		t.Fatal("disabling authentication did not restore access")
	}
	data, err := os.ReadFile(store.Path())
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(data, []byte("password-123")) || bytes.Contains(data, []byte("password-456")) || bytes.Contains(data, []byte(key)) {
		t.Fatal("plaintext credentials persisted")
	}
}

func TestOriginsPreflightAndProtectedResources(t *testing.T) {
	s, _, h := testService(t)
	if _, err := configure(s, "owner", "password-123", []string{"https://stash.test"}); err != nil {
		t.Fatal(err)
	}
	for _, path := range []string{"/graphql", "/api/v1/widget/homepage", "/api/images/example", "/api/logs/current", "/api/indexers/downloads/example", "/playground"} {
		if w := request(h, "GET", path, "", "", "", nil); w.Code != 401 {
			t.Fatalf("unprotected %s", path)
		}
	}
	for _, path := range []string{"/", "/assets/app.js", "/healthz"} {
		if w := request(h, "GET", path, "", "", "", nil); w.Code != 200 {
			t.Fatalf("bootstrap blocked %s", path)
		}
	}
	for _, origin := range []string{"https://evil.test", "null", "https://stash.test.evil", "https://stash.test/path"} {
		if w := request(h, "POST", "/graphql", "", origin, "", nil); w.Code != 403 {
			t.Fatalf("origin accepted: %s", origin)
		}
	}
	r := httptest.NewRequest("OPTIONS", "http://moji.test/graphql", nil)
	r.Header.Set("Origin", "https://stash.test")
	r.Header.Set("Access-Control-Request-Method", "POST")
	r.Header.Set("Access-Control-Request-Headers", "content-type, ApiKey")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != 204 || w.Header().Get("Access-Control-Allow-Credentials") != "" {
		t.Fatalf("preflight: %d", w.Code)
	}
	r.Header.Set("Access-Control-Request-Headers", "X-Unsafe")
	w = httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != 403 {
		t.Fatal("unknown header allowed")
	}
	if w := request(h, "POST", "/api/auth/login", `{}`, "https://stash.test", "", nil); w.Code != 403 {
		t.Fatal("cross-origin account login allowed")
	}
	var status map[string]bool
	w = request(h, "GET", "/api/auth/session", "", "", "", nil)
	if err := json.Unmarshal(w.Body.Bytes(), &status); err != nil || !status["required"] || status["authenticated"] {
		t.Fatal("bad session status")
	}
}

func TestAccessSettingsValidationAndPersistence(t *testing.T) {
	s, store, _ := testService(t)
	for _, origin := range []string{"*", "https://stash.test/", "https://user:pass@stash.test", "file://stash.test", "https://stash.test?secret"} {
		if _, err := configure(s, "", "", []string{origin}); err == nil {
			t.Fatalf("accepted origin %s", origin)
		}
	}
	if _, err := configure(s, "owner", "", nil); err == nil {
		t.Fatal("account without password")
	}
	if _, err := configure(s, "owner", "short", nil); err == nil {
		t.Fatal("short password")
	}
	if _, err := configure(s, "owner", "password-123", []string{"https://stash.test"}); err != nil {
		t.Fatal(err)
	}
	key, err := generateTestKey(s)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := store.ApplyPatch(map[string]any{"system": map[string]any{"language": "en"}}); err != nil {
		t.Fatal(err)
	}
	reopened, err := config.OpenStore(store.Path())
	if err != nil {
		t.Fatal(err)
	}
	c := reopened.Config().System.Access
	if !c.Enabled() || !config.CheckPassword(c.PasswordHash, "password-123") || (len(c.APIKeys) != 1 || c.APIKeys[0].Hash != config.HashAPIKey(key)) || len(c.AllowedOrigins) != 1 {
		t.Fatal("credentials not preserved")
	}
	copy := store.Config()
	copy.System.Access.AllowedOrigins[0] = "https://evil.test"
	if store.Config().System.Access.AllowedOrigins[0] != "https://stash.test" {
		t.Fatal("configuration alias")
	}
}

func configure(s *Service, username, password string, origins []string) (config.AccessConfig, error) {
	if _, err := s.UpdateAccount(username, password); err != nil {
		return config.AccessConfig{}, err
	}
	return s.UpdateOrigins(origins)
}
func generateTestKey(s *Service) (string, error) {
	key, err := s.CreateKey("Test key")
	return key.Key, err
}
func deleteTestKeys(s *Service) error {
	for _, key := range s.current().APIKeys {
		if err := s.DeleteKey(context.Background(), key.ID); err != nil {
			return err
		}
	}
	return nil
}
