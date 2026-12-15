package torrentguard

import (
	"context"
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
