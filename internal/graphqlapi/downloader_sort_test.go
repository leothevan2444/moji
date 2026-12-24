package graphqlapi

import (
	"testing"

	"github.com/leothevan2444/moji/internal/downloader"
	"github.com/leothevan2444/moji/internal/graphqlapi/model"
)

func TestSortDownloaderTorrentsOrdersAndKeepsZeroStallLast(t *testing.T) {
	items := []downloader.Torrent{
		{Hash: "h1", Name: "B-002", Size: 200, StallSeconds: 0, ETA: 8640000},
		{Hash: "h2", Name: "A-001", Size: 500, StallSeconds: 120, ETA: 60},
		{Hash: "h3", Name: "C-003", Size: 100, StallSeconds: 3600, ETA: 1800},
	}

	sortField := model.TorrentSortStallSeconds
	desc := model.SortDirectionDesc
	sortDownloaderTorrents(items, &sortField, &desc)
	if items[0].Hash != "h3" || items[1].Hash != "h2" || items[2].Hash != "h1" {
		t.Fatalf("stall desc order unexpected: %+v", items)
	}

	sortField = model.TorrentSortEta
	asc := model.SortDirectionAsc
	sortDownloaderTorrents(items, &sortField, &asc)
	if items[0].Hash != "h2" || items[1].Hash != "h3" || items[2].Hash != "h1" {
		t.Fatalf("eta asc order unexpected: %+v", items)
	}

	sortField = model.TorrentSortSize
	sortDownloaderTorrents(items, &sortField, &desc)
	if items[0].Hash != "h2" || items[1].Hash != "h1" || items[2].Hash != "h3" {
		t.Fatalf("size desc order unexpected: %+v", items)
	}
}
