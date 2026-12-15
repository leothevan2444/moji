package taskruntime

import (
	"context"
	"path/filepath"

	"github.com/leothevan2444/moji/internal/mediafiles"
	"github.com/leothevan2444/moji/internal/torrentguard"
	"github.com/leothevan2444/moji/pkg/qbittorrent"
)

func (s *Service) checkTorrentRemoval(ctx context.Context, t qbittorrent.Torrent) error {
	if block := torrentguard.Recheck(ctx, s.qbt, t, func(current qbittorrent.Torrent) bool { return HasManagedTorrentTag(current.Tags) }); block != nil {
		return block
	}
	return nil
}

func (s *Service) checkRestartFiles(ctx context.Context, task *Task, plan mediafiles.DownloadRemoval) error {
	if len(plan.Paths) == 0 {
		return nil
	}
	if err := plan.Validate(); err != nil {
		return err
	}
	all, err := s.qbt.GetTorrentList(ctx, nil)
	if err != nil {
		return err
	}
	root := task.SavePath
	if s.mediaConfig != nil {
		cfg := s.mediaConfig().Downloads
		if cfg.MojiRoot != "" && cfg.QBRoot != "" {
			relative, err := relativePathWithin(cfg.MojiRoot, plan.Root)
			if err != nil {
				return err
			}
			root = filepath.Join(cfg.QBRoot, relative)
		}
	}
	if !filepath.IsAbs(root) {
		return torrentguard.Deny(torrentguard.TargetUnknown, qbittorrent.Torrent{Hash: restartTorrentHash(task)})
	}
	listing := torrentguard.New(ctx, s.qbt, all)
	for _, name := range plan.Paths {
		path := filepath.Join(root, name)
		for _, candidate := range []string{path, path + ".!qB"} {
			if block := listing.Check(qbittorrent.Torrent{ContentPath: candidate}); block != nil {
				block.TargetHash = restartTorrentHash(task)
				return block
			}
		}
	}
	return nil
}
