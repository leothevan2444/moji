package graphqlapi

import (
	"context"
	"encoding/json"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	"github.com/leothevan2444/moji/internal/access"
	"github.com/leothevan2444/moji/internal/config"
	"github.com/leothevan2444/moji/internal/graphqlapi/generated"
)

func TestCrossOriginGraphQLHTTPAndWebSocketAuthentication(t *testing.T) {
	path := filepath.Join(t.TempDir(), "config.yaml")
	if err := os.WriteFile(path, []byte("config_version: 4\n"), 0600); err != nil {
		t.Fatal(err)
	}
	store, err := config.OpenStore(path)
	if err != nil {
		t.Fatal(err)
	}
	guard := access.New(func() config.AccessConfig { return store.Config().System.Access }, store)
	if _, err := guard.UpdateAccount("owner", "password-123"); err != nil {
		t.Fatal(err)
	}
	if _, err := guard.UpdateOrigins([]string{"https://stash.test"}); err != nil {
		t.Fatal(err)
	}
	created, err := guard.CreateKey("Stash plugin")
	key := created.Key
	if err != nil {
		t.Fatal(err)
	}
	resolver := NewResolver(nil, nil, nil, "test")
	resolver.Access = guard
	server := httptest.NewServer(guard.Middleware(NewGraphQLServer(generated.NewExecutableSchema(generated.Config{Resolvers: resolver}), guard)))
	defer server.Close()
	query := `{"query":"{health{ok} version accessSettings{username authenticationEnabled apiKeys{id name maskedKey createdAt lastUsedAt} allowedOrigins}}"}`
	r := httptest.NewRequest("POST", server.URL+"/graphql", strings.NewReader(query))
	r.Header.Set("Content-Type", "application/json")
	r.Header.Set("Origin", "https://stash.test")
	r.Header.Set("ApiKey", key)
	w := httptest.NewRecorder()
	server.Config.Handler.ServeHTTP(w, r)
	if w.Code != 200 || !strings.Contains(w.Body.String(), `"ok":true`) || strings.Contains(w.Body.String(), key) || strings.Contains(w.Body.String(), "password_hash") {
		t.Fatalf("cross-origin HTTP failed: %d %s", w.Code, w.Body.String())
	}
	dialer := websocket.Dialer{Subprotocols: []string{"graphql-transport-ws"}}
	dial := func(origin string) *websocket.Conn {
		t.Helper()
		conn, _, err := dialer.Dial("ws"+strings.TrimPrefix(server.URL, "http")+"/graphql", map[string][]string{"Origin": {origin}})
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { conn.Close() })
		return conn
	}
	conn := dial("https://stash.test")
	if err := conn.WriteJSON(map[string]any{"type": "connection_init", "payload": map[string]any{"ApiKey": key}}); err != nil {
		t.Fatal(err)
	}
	conn.SetReadDeadline(time.Now().Add(3 * time.Second))
	var msg graphQLWebSocketMessage
	if err := conn.ReadJSON(&msg); err != nil || msg.Type != "connection_ack" {
		t.Fatalf("init: %s %v", msg.Type, err)
	}
	if err := conn.WriteJSON(map[string]any{"id": "health", "type": "subscribe", "payload": map[string]any{"query": "{health{ok}}"}}); err != nil {
		t.Fatal(err)
	}
	if err := conn.ReadJSON(&msg); err != nil || msg.Type != "next" {
		t.Fatalf("query over WS: %s %v", msg.Type, err)
	}
	var result struct {
		Data struct{ Health struct{ OK bool } }
	}
	if err := json.Unmarshal(msg.Payload, &result); err != nil || !result.Data.Health.OK {
		t.Fatal("bad websocket response")
	}
	if err := guard.DeleteKey(context.Background(), created.APIKey.ID); err != nil {
		t.Fatal(err)
	}
	// A complete frame can precede the close; the connection must still close.
	closed := false
	for i := 0; i < 3; i++ {
		if err := conn.ReadJSON(&msg); err != nil {
			closed = true
			break
		}
	}
	if !closed {
		t.Fatal("revoked websocket stayed open")
	}
	bad := dial("https://stash.test")
	bad.SetReadDeadline(time.Now().Add(2 * time.Second))
	bad.WriteJSON(map[string]any{"type": "connection_init", "payload": map[string]any{"ApiKey": key}})
	if err := bad.ReadJSON(&msg); err == nil && msg.Type == "connection_ack" {
		t.Fatal("revoked key authenticated")
	}
	conn2, response, err := dialer.Dial("ws"+strings.TrimPrefix(server.URL, "http")+"/graphql", map[string][]string{"Origin": {"https://evil.test"}})
	if conn2 != nil {
		conn2.Close()
	}
	if err == nil || response == nil || response.StatusCode != 403 {
		t.Fatal("unlisted origin accepted")
	}
}
