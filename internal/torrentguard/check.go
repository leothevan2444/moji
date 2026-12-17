// Package torrentguard checks download paths against one complete qB listing.
package torrentguard

import (
	"context"
	"encoding/hex"
	"errors"
	"path/filepath"
	"strings"
	"time"

	"github.com/leothevan2444/moji/pkg/qbittorrent"
)

const (
	Unknown       = "CONTENT_PATH_UNKNOWN"
	Shared        = "SHARED_SOURCE_FILES"
	Timeout       = "CONTENT_CHECK_TIMEOUT"
	Failed        = "CONTENT_CHECK_FAILED"
	NullFiles     = "CONTENT_FILES_NULL"
	KnownFiles    = "CONTENT_FILES_UNLOCATED"
	TargetUnknown = "CONTENT_TARGET_UNKNOWN"
	Changed       = "CONTENT_TARGET_CHANGED"
)

type Block struct {
	Reason, TargetHash, TargetPath, OtherHash, OtherName, OtherPath string
}

func (b *Block) Error() string {
	return b.Reason + " target=" + b.TargetHash + " other=" + b.OtherHash
}
func Deny(reason string, target qbittorrent.Torrent) *Block {
	return &Block{Reason: reason, TargetHash: target.Hash, TargetPath: target.ContentPath}
}

type Lister interface {
	GetTorrentList(context.Context, *qbittorrent.TorrentListOptions) ([]qbittorrent.Torrent, error)
}
type fileReader interface {
	GetTorrentContents(context.Context, string, []string) ([]qbittorrent.TorrentContentFile, error)
}

type Listing struct {
	ctx      context.Context
	reader   fileReader
	all      []qbittorrent.Torrent
	checked  map[string]string
	deadline time.Time
}

func New(ctx context.Context, client Lister, all []qbittorrent.Torrent) *Listing {
	reader, _ := client.(fileReader)
	return &Listing{ctx: ctx, reader: reader, all: all, checked: make(map[string]string)}
}
func Failure(err error) string {
	if errors.Is(err, context.DeadlineExceeded) {
		return Timeout
	}
	return Failed
}
func (l *Listing) verify(t qbittorrent.Torrent) string {
	if t.Progress != 0 || t.Completed != 0 || t.Size != 0 || t.TotalSize > 0 {
		return Unknown
	}
	hash := strings.ToLower(t.Hash)
	if len(hash) != 40 && len(hash) != 64 {
		return Unknown
	}
	if _, err := hex.DecodeString(hash); err != nil {
		return Unknown
	}
	if reason, ok := l.checked[hash]; ok {
		return reason
	}
	reason := l.readFiles(hash)
	l.checked[hash] = reason
	return reason
}
func (l *Listing) readFiles(hash string) string {
	if l.reader == nil {
		return Failed
	}
	if l.deadline.IsZero() {
		l.deadline = time.Now().Add(2 * time.Second)
	}
	ctx, cancel := context.WithDeadline(l.ctx, l.deadline)
	defer cancel()
	if err := ctx.Err(); err != nil {
		return Failure(err)
	}
	files, err := l.reader.GetTorrentContents(ctx, hash, nil)
	if ctx.Err() != nil {
		return Failure(ctx.Err())
	}
	if err != nil {
		return Failure(err)
	}
	if files == nil {
		return NullFiles
	}
	if len(files) > 0 {
		return KnownFiles
	}
	return ""
}

func contains(root, path string) bool {
	rel, err := filepath.Rel(root, path)
	return err == nil && rel != ".." && !strings.HasPrefix(rel, ".."+string(filepath.Separator))
}

func (l *Listing) Check(target qbittorrent.Torrent) *Block {
	path := target.ContentPath
	if path == "" {
		if reason := l.verify(target); reason == "" {
			return nil
		}
		return Deny(TargetUnknown, target)
	}
	if !filepath.IsAbs(path) || filepath.Clean(path) == string(filepath.Separator) {
		return Deny(TargetUnknown, target)
	}
	conflict := func(reason string, other qbittorrent.Torrent) *Block {
		b := Deny(reason, target)
		b.OtherHash, b.OtherName, b.OtherPath = other.Hash, other.Name, other.ContentPath
		return b
	}
	for _, other := range l.all {
		if target.Hash != "" && strings.EqualFold(target.Hash, other.Hash) {
			continue
		}
		if filepath.IsAbs(other.ContentPath) && (contains(path, other.ContentPath) || contains(other.ContentPath, path)) {
			return conflict(Shared, other)
		}
	}
	for _, other := range l.all {
		if target.Hash != "" && strings.EqualFold(target.Hash, other.Hash) || filepath.IsAbs(other.ContentPath) {
			continue
		}
		if other.ContentPath != "" {
			return conflict(Unknown, other)
		}
		if reason := l.verify(other); reason != "" {
			return conflict(reason, other)
		}
	}
	return nil
}

func Recheck(ctx context.Context, client Lister, expected qbittorrent.Torrent, eligible func(qbittorrent.Torrent) bool) *Block {
	all, err := client.GetTorrentList(ctx, nil)
	if err != nil {
		return Deny(Failure(err), expected)
	}
	for _, current := range all {
		if !strings.EqualFold(current.Hash, expected.Hash) {
			continue
		}
		if current.ContentPath != expected.ContentPath || current.SavePath != expected.SavePath || !eligible(current) {
			return Deny(Changed, expected)
		}
		return New(ctx, client, all).Check(current)
	}
	return Deny(Changed, expected)
}
