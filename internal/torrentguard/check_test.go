package torrentguard

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/leothevan2444/moji/pkg/qbittorrent"
)

func TestListingProofLifetime(t *testing.T) {
	var requests atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		requests.Add(1)
		w.Write([]byte("[]"))
	}))
	defer server.Close()
	client := qbittorrent.NewClient(func() qbittorrent.Config { return qbittorrent.Config{URL: server.URL} })
	target := qbittorrent.Torrent{Hash: strings.Repeat("a", 40), ContentPath: "/downloads/a"}
	other := qbittorrent.Torrent{Hash: strings.Repeat("b", 40), State: "queuedDL", TotalSize: -1}
	all := []qbittorrent.Torrent{target, other}
	listing := New(context.Background(), client, all)
	if block := listing.Check(target); block != nil {
		t.Fatal(block)
	}
	listing.deadline = time.Now().Add(-time.Second)
	if block := listing.Check(target); block != nil || requests.Load() != 1 {
		t.Fatal("same listing must reuse proof", block)
	}
	all[1].Hash = strings.Repeat("c", 40)
	if block := listing.Check(target); block == nil || block.Reason != Timeout || requests.Load() != 1 {
		t.Fatal("a second hash must share the original deadline", block)
	}
	if block := New(context.Background(), client, all).Check(target); block != nil || requests.Load() != 2 {
		t.Fatal("fresh listing must read files again", block)
	}
}

func TestPathBoundariesAndKnownOverlapPrecedence(t *testing.T) {
	target := qbittorrent.Torrent{Hash: "target", ContentPath: "/downloads/item"}
	for _, tc := range []struct{ path, want string }{
		{"/downloads/item", "SHARED_SOURCE_FILES"}, {"/downloads/item/movie", "SHARED_SOURCE_FILES"}, {"/downloads", "SHARED_SOURCE_FILES"}, {"/downloads/item-other", ""}, {"/downloads/other/../item", "SHARED_SOURCE_FILES"}, {"relative", Unknown},
	} {
		other := qbittorrent.Torrent{Hash: "other", ContentPath: tc.path}
		listing := New(context.Background(), nil, []qbittorrent.Torrent{target, other})
		b := listing.Check(target)
		if tc.want == "" && b != nil || tc.want != "" && (b == nil || b.Reason != tc.want || b.OtherHash != "other") {
			t.Fatalf("path %q: %v", tc.path, b)
		}
	}
	for _, path := range []string{"", "/", "relative"} {
		if b := New(context.Background(), nil, nil).Check(qbittorrent.Torrent{ContentPath: path}); b == nil || b.Reason != TargetUnknown {
			t.Fatal("unsafe target", path)
		}
	}
}

func TestMetadataOnlyTargetAllowedForRemoval(t *testing.T) {
	ctx := context.Background()
	hash := strings.Repeat("d", 40)
	var filesBody atomic.Value
	filesBody.Store("[]")
	var filesStatus atomic.Int32
	filesStatus.Store(http.StatusOK)

	target := qbittorrent.Torrent{
		Hash:        hash,
		State:       "metaDL",
		Tags:        "moji",
		ContentPath: "",
		SavePath:    "/downloads",
		TotalSize:   -1,
	}
	var listed atomic.Value
	listed.Store(target)

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/v2/torrents/info":
			cur := listed.Load().(qbittorrent.Torrent)
			_ = json.NewEncoder(w).Encode([]qbittorrent.Torrent{cur})
		case "/api/v2/torrents/files":
			if status := int(filesStatus.Load()); status != http.StatusOK {
				http.Error(w, "upstream error", status)
				return
			}
			_, _ = w.Write([]byte(filesBody.Load().(string)))
		default:
			http.NotFound(w, r)
		}
	}))
	defer server.Close()

	client := qbittorrent.NewClient(func() qbittorrent.Config { return qbittorrent.Config{URL: server.URL} })

	if block := New(ctx, client, []qbittorrent.Torrent{target}).Check(target); block != nil {
		t.Fatalf("expected metaDL target with empty files to pass, got %v", block)
	}
	if block := Recheck(ctx, client, target, func(cur qbittorrent.Torrent) bool { return cur.Tags == "moji" }); block != nil {
		t.Fatalf("expected Recheck to allow metaDL target, got %v", block)
	}

	for name, patch := range map[string]func(*qbittorrent.Torrent){
		"nonzero progress": func(item *qbittorrent.Torrent) { item.Progress = 0.01 },
		"nonzero size":     func(item *qbittorrent.Torrent) { item.Size = 1024 },
	} {
		bad := target
		patch(&bad)
		if block := New(ctx, client, []qbittorrent.Torrent{bad}).Check(bad); block == nil || block.Reason != TargetUnknown {
			t.Fatalf("%s: expected %s, got %v", name, TargetUnknown, block)
		}
	}

	filesBody.Store(`[{"index":0,"name":"movie.mp4","size":1024}]`)
	if block := New(ctx, client, []qbittorrent.Torrent{target}).Check(target); block == nil || block.Reason != TargetUnknown {
		t.Fatalf("non-empty files must be rejected with %s, got %v", TargetUnknown, block)
	}

	filesBody.Store("[]")
	filesStatus.Store(http.StatusInternalServerError)
	if block := New(ctx, client, []qbittorrent.Torrent{target}).Check(target); block == nil || block.Reason != TargetUnknown {
		t.Fatalf("failed files lookup must be rejected with %s, got %v", TargetUnknown, block)
	}
}
