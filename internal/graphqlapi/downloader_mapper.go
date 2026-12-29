package graphqlapi

import (
	"sort"
	"strings"

	"github.com/leothevan2444/moji/internal/downloader"
	"github.com/leothevan2444/moji/internal/graphqlapi/model"
	"github.com/leothevan2444/moji/internal/ordering"
	"github.com/leothevan2444/moji/internal/torrentguard"
	"github.com/leothevan2444/moji/pkg/qbittorrent"
)

func sortDownloaderTorrents(items []downloader.Torrent, field *model.TorrentSort, direction *model.SortDirection) {
	if field == nil || len(items) < 2 {
		return
	}
	desc := direction != nil && *direction == model.SortDirectionDesc
	knownETA := func(v int64) bool { return v > 0 && v < 8640000 }
	sort.SliceStable(items, func(i, j int) bool {
		a, b := items[i], items[j]
		cmp := 0
		switch *field {
		case model.TorrentSortName:
			cmp = ordering.Compare(a.Name, b.Name)
		case model.TorrentSortTaskCode:
			aHas, bHas := a.TaskCode != "", b.TaskCode != ""
			if aHas != bHas {
				return aHas
			}
			cmp = ordering.Compare(a.TaskCode, b.TaskCode)
		case model.TorrentSortState:
			cmp = strings.Compare(strings.ToLower(a.State), strings.ToLower(b.State))
		case model.TorrentSortProgress:
			if a.Progress < b.Progress {
				cmp = -1
			} else if a.Progress > b.Progress {
				cmp = 1
			}
		case model.TorrentSortSize:
			cmp = cmpInt64(a.Size, b.Size)
		case model.TorrentSortDownloadSpeed:
			cmp = cmpInt64(a.DownloadSpeed, b.DownloadSpeed)
		case model.TorrentSortUploadSpeed:
			cmp = cmpInt64(a.UploadSpeed, b.UploadSpeed)
		case model.TorrentSortRatio:
			if a.Ratio < b.Ratio {
				cmp = -1
			} else if a.Ratio > b.Ratio {
				cmp = 1
			}
		case model.TorrentSortSeedingSeconds:
			cmp = cmpInt64(a.SeedingSeconds, b.SeedingSeconds)
		case model.TorrentSortEta:
			aKnown, bKnown := knownETA(a.ETA), knownETA(b.ETA)
			if aKnown != bKnown {
				return aKnown
			}
			cmp = cmpInt64(a.ETA, b.ETA)
		case model.TorrentSortSeeds:
			cmp = cmpInt64(a.Seeds, b.Seeds)
		case model.TorrentSortPeers:
			cmp = cmpInt64(a.Peers, b.Peers)
		case model.TorrentSortStallSeconds:
			aActive, bActive := a.StallSeconds > 0, b.StallSeconds > 0
			if aActive != bActive {
				return aActive
			}
			cmp = cmpInt64(a.StallSeconds, b.StallSeconds)
		}
		if cmp == 0 {
			return a.Hash < b.Hash
		}
		if desc {
			return cmp > 0
		}
		return cmp < 0
	})
}

func cmpInt64(a, b int64) int {
	if a < b {
		return -1
	}
	if a > b {
		return 1
	}
	return 0
}

func downloaderPolicyModel(p downloader.Policy) *model.DownloaderPolicy {
	return &model.DownloaderPolicy{AfterIngest: p.AfterIngest, Enabled: p.Enabled, CapacityEnabled: p.CapacityEnabled, MinFreeGb: p.MinFreeGB, CapacityOrder: model.CapacityCleanupOrder(p.CapacityOrder), DeleteFiles: p.DeleteFiles}
}
func managedTorrentModel(t downloader.Torrent) *model.ManagedTorrent {
	return &model.ManagedTorrent{Hash: t.Hash, Name: t.Name, State: t.State, Present: t.Present, TaskID: t.TaskID, TaskCode: t.TaskCode, AssociationConflict: t.AssociationConflict, ManagementTagMissing: t.ManagementTagMissing, TaskCompleted: t.TaskCompleted, StallSeconds: t.StallSeconds, StallCounting: t.StallCounting, CanDeleteFiles: t.CanDeleteFiles, FileBlock: fileBlockModel(t.FileBlock), Progress: t.Progress, DownloadSpeed: t.DownloadSpeed, UploadSpeed: t.UploadSpeed, Size: t.Size, CompletedBytes: t.CompletedBytes, Downloaded: t.Downloaded, Uploaded: t.Uploaded, Ratio: t.Ratio, SeedingSeconds: t.SeedingSeconds, Eta: t.ETA, Seeds: t.Seeds, Peers: t.Peers, SeedsTotal: t.SeedsTotal, PeersTotal: t.PeersTotal, ActiveSeconds: t.ActiveSeconds, LastSeenCompleteAt: nilIfEmpty(t.LastSeenCompleteAt), Availability: t.Availability, SavePath: t.SavePath, Category: t.Category, Tags: t.Tags, LastSeenAt: t.LastSeenAt, RemovedAt: t.RemovedAt, RemovalReason: t.RemovalReason, NeedsAttention: t.NeedsAttention(), CleanupError: t.CleanupError}
}

func transferPreferencesModel(p *qbittorrent.TorrentPreferences) *model.DownloaderTransferPreferences {
	return &model.DownloaderTransferPreferences{QueueingEnabled: p.QueueingEnabled, MaxActiveDownloads: p.MaxActiveDownloads, MaxActiveUploads: p.MaxActiveUploads, MaxActiveTorrents: p.MaxActiveTorrents, DontCountSlowTorrents: p.DontCountSlowTorrents, SlowTorrentDlRateThreshold: p.SlowTorrentDLRateThreshold, SlowTorrentUlRateThreshold: p.SlowTorrentULRateThreshold, SlowTorrentInactiveTimer: p.SlowTorrentInactiveTimer, MaxRatioEnabled: p.MaxRatioEnabled, MaxRatio: p.MaxRatio, MaxRatioAction: p.MaxRatioAction, MaxSeedingTimeEnabled: p.MaxSeedingTimeEnabled, MaxSeedingTime: p.MaxSeedingTime, MaxInactiveSeedingTimeEnabled: p.MaxInactiveSeedingTimeEnabled, MaxInactiveSeedingTime: p.MaxInactiveSeedingTime, ShareLimitMode: p.ShareLimitMode}
}

func downloaderCleanupModel(v downloader.CleanupStatus) *model.DownloaderCleanupStatus {
	phase := v.Phase
	if phase == "" {
		phase = "IDLE"
	}
	return &model.DownloaderCleanupStatus{Enabled: v.Enabled, Phase: model.CleanupPhase(phase), FileBlock: fileBlockModel(v.FileBlock), Reason: v.Reason, Hash: v.Hash, Name: v.Name, UpdatedAt: v.UpdatedAt}
}

func fileBlockModel(b *torrentguard.Block) *model.TorrentFileBlock {
	if b == nil {
		return nil
	}
	return &model.TorrentFileBlock{Reason: b.Reason, TargetHash: b.TargetHash, TargetPath: b.TargetPath, OtherHash: b.OtherHash, OtherName: b.OtherName, OtherPath: b.OtherPath}
}
