// Package access owns optional account sessions, external API keys and origins.
package access

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"
	"github.com/leothevan2444/moji/internal/config"
)

const cookieName = "moji_session"
const sessionTTL = 24 * time.Hour

type session struct {
	fingerprint string
	expires     time.Time
}
type credential struct{ session, apiKey string }
type credentialContextKey struct{}

type Service struct {
	current       func() config.AccessConfig
	store         *config.Store
	mu            sync.Mutex
	sessions      map[string]session
	loginWindow   time.Time
	loginAttempts int
	loginSlots    chan struct{}
	usage         UsageStore
}

func New(current func() config.AccessConfig, store *config.Store, stores ...UsageStore) *Service {
	usage := UsageStore(NewMemoryUsageStore())
	if len(stores) > 0 && stores[0] != nil {
		usage = stores[0]
	}
	return &Service{current: current, store: store, sessions: map[string]session{}, loginSlots: make(chan struct{}, 4), usage: usage}
}
func (s *Service) Settings() config.AccessConfig { return s.current() }

func (s *Service) UpdateAccount(username, password string) (config.AccessConfig, error) {
	if s.store == nil {
		return config.AccessConfig{}, errors.New("settings store is not configured")
	}
	username = strings.TrimSpace(username)
	// Store patch holds the configuration lock, so independent origin edits cannot
	// resurrect a concurrently replaced password or API key.
	patch := map[string]any{"username": username}
	if username == "" {
		if password != "" {
			return config.AccessConfig{}, config.ErrInvalidSettings
		}
		patch["password_hash"] = ""
		patch["api_keys"] = []config.APIKeyConfig{}
	} else if password != "" {
		hash, err := config.HashPassword(password)
		if err != nil {
			return config.AccessConfig{}, config.ErrInvalidSettings
		}
		patch["password_hash"] = hash
	}
	cfg, err := s.store.ApplyPatch(map[string]any{"system": map[string]any{"access": patch}})
	if err != nil {
		return config.AccessConfig{}, err
	}
	return cfg.System.Access, nil
}

func (s *Service) UpdateOrigins(origins []string) (config.AccessConfig, error) {
	if s.store == nil {
		return config.AccessConfig{}, errors.New("settings store is not configured")
	}
	if origins == nil {
		origins = []string{}
	}
	cfg, err := s.store.ApplyPatch(map[string]any{"system": map[string]any{"access": map[string]any{"allowed_origins": origins}}})
	if err != nil {
		return config.AccessConfig{}, err
	}
	return cfg.System.Access, nil
}
func fingerprint(c config.AccessConfig) string {
	return config.HashAPIKey(c.Username + "\x00" + c.PasswordHash)
}
func (s *Service) valid(c credential) bool {
	cfg := s.current()
	if !cfg.Enabled() {
		return true
	}
	if c.apiKey != "" {
		return matchingKey(cfg, c.apiKey) != ""
	}
	if c.session == "" {
		return false
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	v, ok := s.sessions[c.session]
	if !ok {
		return false
	}
	if time.Now().After(v.expires) || v.fingerprint != fingerprint(cfg) {
		delete(s.sessions, c.session)
		return false
	}
	return true
}
func requestCredential(r *http.Request) credential {
	c := credential{apiKey: r.Header.Get("ApiKey")}
	if h := r.Header.Get("Authorization"); strings.HasPrefix(h, "Bearer ") {
		c.apiKey = strings.TrimPrefix(h, "Bearer ")
	}
	if cookie, err := r.Cookie(cookieName); err == nil {
		c.session = cookie.Value
	}
	return c
}

// OriginAllowed is shared by HTTP preflights, actual requests and WS upgrades.
func (s *Service) OriginAllowed(r *http.Request) bool {
	origin := r.Header.Get("Origin")
	if origin == "" {
		return true
	}
	u, err := url.Parse(origin)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" || u.User != nil || origin != u.Scheme+"://"+u.Host {
		return false
	}
	if sameHostOrigin(r) {
		return true
	}
	for _, allowed := range s.current().AllowedOrigins {
		if strings.EqualFold(origin, allowed) {
			return true
		}
	}
	return false
}
func sameHostOrigin(r *http.Request) bool {
	if r.Header.Get("Origin") == "" {
		return true
	}
	u, err := url.Parse(r.Header.Get("Origin"))
	scheme := "http"
	if r.TLS != nil || r.Header.Get("X-Forwarded-Proto") == "https" {
		scheme = "https"
	}
	return err == nil && u.Scheme == scheme && strings.EqualFold(u.Host, r.Host)
}
func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}
func (s *Service) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Add("Vary", "Origin")
		if !s.OriginAllowed(r) {
			writeJSON(w, http.StatusForbidden, map[string]string{"error": "ORIGIN_NOT_ALLOWED"})
			return
		}
		if origin := r.Header.Get("Origin"); origin != "" {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			// Cross-origin integrations use API keys, never the account cookie.
		}
		if r.Method == http.MethodOptions {
			w.Header().Add("Vary", "Access-Control-Request-Method")
			w.Header().Add("Vary", "Access-Control-Request-Headers")
			method := r.Header.Get("Access-Control-Request-Method")
			if method != "GET" && method != "HEAD" && method != "POST" && method != "PUT" && method != "DELETE" {
				writeJSON(w, 403, map[string]string{"error": "METHOD_NOT_ALLOWED"})
				return
			}
			for _, h := range strings.Split(r.Header.Get("Access-Control-Request-Headers"), ",") {
				switch strings.ToLower(strings.TrimSpace(h)) {
				case "", "content-type", "authorization", "apikey", "content-range", "x-upload-offset":
				default:
					writeJSON(w, 403, map[string]string{"error": "HEADER_NOT_ALLOWED"})
					return
				}
			}
			w.Header().Set("Access-Control-Allow-Methods", "GET, HEAD, POST, PUT, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, ApiKey, Content-Range, X-Upload-Offset")
			w.WriteHeader(http.StatusNoContent)
			return
		}
		if strings.HasPrefix(r.URL.Path, "/api/auth/") {
			s.serveAuth(w, r)
			return
		}
		protected := r.URL.Path == "/graphql" || r.URL.Path == "/playground" || strings.HasPrefix(r.URL.Path, "/api/")
		if !protected {
			next.ServeHTTP(w, r)
			return
		}
		c := requestCredential(r)
		if !sameHostOrigin(r) {
			c.session = ""
		}
		ctx := context.WithValue(r.Context(), credentialContextKey{}, c)
		if r.URL.Path == "/graphql" && websocket.IsWebSocketUpgrade(r) {
			next.ServeHTTP(w, r.WithContext(ctx))
			return
		}
		if !s.valid(c) {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "UNAUTHORIZED"})
			return
		}
		s.recordKeyUsage(ctx, c.apiKey)
		w.Header().Set("Cache-Control", "no-store")
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func (s *Service) serveAuth(w http.ResponseWriter, r *http.Request) {
	// Account endpoints are same-origin even when API integrations are allowed.
	if !sameHostOrigin(r) {
		writeJSON(w, 403, map[string]string{"error": "ORIGIN_NOT_ALLOWED"})
		return
	}
	switch {
	case r.URL.Path == "/api/auth/session" && r.Method == "GET":
		cfg := s.current()
		writeJSON(w, 200, map[string]any{"required": cfg.Enabled(), "authenticated": s.valid(requestCredential(r))})
	case r.URL.Path == "/api/auth/login" && r.Method == "POST":
		s.login(w, r)
	case r.URL.Path == "/api/auth/logout" && r.Method == "POST":
		if c, err := r.Cookie(cookieName); err == nil {
			s.mu.Lock()
			delete(s.sessions, c.Value)
			s.mu.Unlock()
		}
		http.SetCookie(w, &http.Cookie{Name: cookieName, Path: "/", HttpOnly: true, SameSite: http.SameSiteLaxMode, MaxAge: -1})
		writeJSON(w, 200, map[string]bool{"ok": true})
	default:
		writeJSON(w, 405, map[string]string{"error": "METHOD_NOT_ALLOWED"})
	}
}
func (s *Service) login(w http.ResponseWriter, r *http.Request) {
	select {
	case s.loginSlots <- struct{}{}:
		defer func() { <-s.loginSlots }()
	default:
		writeJSON(w, 429, map[string]string{"error": "LOGIN_RATE_LIMITED"})
		return
	}
	s.mu.Lock()
	if time.Since(s.loginWindow) >= time.Minute {
		s.loginWindow = time.Now()
		s.loginAttempts = 0
	}
	limited := s.loginAttempts >= 30
	s.loginAttempts++
	s.mu.Unlock()
	if limited {
		writeJSON(w, 429, map[string]string{"error": "LOGIN_RATE_LIMITED"})
		return
	}
	var input struct{ Username, Password string }
	r.Body = http.MaxBytesReader(w, r.Body, 4096)
	if json.NewDecoder(r.Body).Decode(&input) != nil {
		writeJSON(w, 400, map[string]string{"error": "INVALID_INPUT"})
		return
	}
	cfg := s.current()
	if !cfg.Enabled() {
		writeJSON(w, 200, map[string]bool{"ok": true})
		return
	}
	passwordOK := config.CheckPassword(cfg.PasswordHash, input.Password)
	if input.Username != cfg.Username || !passwordOK {
		writeJSON(w, 401, map[string]string{"error": "INVALID_CREDENTIALS"})
		return
	}
	token := rand.Text()
	expires := time.Now().Add(sessionTTL)
	s.mu.Lock()
	for key, value := range s.sessions {
		if time.Now().After(value.expires) || value.fingerprint != fingerprint(cfg) {
			delete(s.sessions, key)
		}
	}
	if len(s.sessions) >= 128 {
		s.mu.Unlock()
		writeJSON(w, 429, map[string]string{"error": "SESSION_LIMIT"})
		return
	}
	s.sessions[token] = session{fingerprint(cfg), expires}
	s.mu.Unlock()
	http.SetCookie(w, &http.Cookie{Name: cookieName, Value: token, Path: "/", HttpOnly: true, Secure: r.TLS != nil || r.Header.Get("X-Forwarded-Proto") == "https", SameSite: http.SameSiteLaxMode, MaxAge: int(sessionTTL.Seconds())})
	writeJSON(w, 200, map[string]bool{"ok": true})
}

// WebSocketContext authenticates connection_init and cancels expired/revoked
// sessions and keys. The watcher belongs to this connection's context.
func (s *Service) WebSocketContext(ctx context.Context, payload map[string]any) (context.Context, error) {
	c, _ := ctx.Value(credentialContextKey{}).(credential)
	if key, ok := payload["ApiKey"].(string); ok {
		c.apiKey = key
	}
	if header, ok := payload["Authorization"].(string); ok && strings.HasPrefix(header, "Bearer ") {
		c.apiKey = strings.TrimPrefix(header, "Bearer ")
	}
	if !s.valid(c) {
		return ctx, errors.New("UNAUTHORIZED")
	}
	s.recordKeyUsage(ctx, c.apiKey)
	ctx, cancel := context.WithCancel(ctx)
	go func() {
		defer cancel()
		ticker := time.NewTicker(time.Second)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				if !s.valid(c) {
					return
				}
			}
		}
	}()
	return ctx, nil
}

func (s *Service) recordKeyUsage(ctx context.Context, key string) {
	id := matchingKey(s.current(), key)
	if id == "" {
		return
	}
	ctx, cancel := context.WithTimeout(ctx, time.Second)
	defer cancel()
	if err := s.usage.Record(ctx, id, time.Now().UTC()); err != nil {
		slog.WarnContext(ctx, "API key usage observation could not be saved", "key_id", id)
	}
}
