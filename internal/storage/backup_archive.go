package storage

import (
	"archive/tar"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"

	"github.com/klauspost/compress/zstd"
)

const archiveFormat = 2

func (m BackupManifest) validLayout() bool {
	if !filepath.IsLocal(m.Database) || filepath.Base(m.Database) != m.Database || !strings.HasSuffix(m.Database, ".sqlite") {
		return false
	}
	if m.Format == 1 {
		return m.Archive == nil
	}
	return m.Format == archiveFormat && m.Archive != nil &&
		m.Archive.Path == strings.TrimSuffix(m.Database, ".sqlite")+".tar.zst" && m.Archive.Bytes > 0
}

// Stage the ordinary SQLite backup out of sight of retention. Once copied,
// the immutable files no longer need the database's asset lock.
func (m *Manager) compressedBackup(ctx context.Context, reason string, files []BackupFile) (BackupManifest, error) {
	dir := m.BackupDirectory
	if err := os.MkdirAll(dir, 0700); err != nil {
		return BackupManifest{}, err
	}
	stage, err := os.MkdirTemp(dir, ".snapshot-*")
	if err != nil {
		return BackupManifest{}, err
	}
	defer os.RemoveAll(stage)
	saved, err := m.Core.Backup(ctx, stage, reason, false, files...)
	if err != nil {
		return BackupManifest{}, err
	}
	archive := BackupArtifact{Path: strings.TrimSuffix(saved.Database, ".sqlite") + ".tar.zst"}
	path := filepath.Join(stage, archive.Path)
	out, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		return BackupManifest{}, err
	}
	digest := sha256.New()
	err = writeArchive(ctx, stage, io.MultiWriter(out, digest), saved)
	if err == nil {
		archive.Bytes, err = out.Seek(0, io.SeekCurrent)
	}
	if err = errors.Join(err, out.Sync(), out.Close()); err != nil {
		return BackupManifest{}, err
	}
	archive.SHA256 = hex.EncodeToString(digest.Sum(nil))
	saved.Format, saved.Archive = archiveFormat, &archive
	if err := readArchive(ctx, stage, saved, ""); err != nil {
		return BackupManifest{}, err
	}
	data, err := json.MarshalIndent(saved, "", "  ")
	if err != nil {
		return BackupManifest{}, err
	}
	if err := ctx.Err(); err != nil {
		return BackupManifest{}, err
	}
	// The manifest is the commit point. Sync its payload first.
	final := filepath.Join(dir, archive.Path)
	manifest := filepath.Join(dir, saved.Database+".json")
	if err := os.Rename(path, final); err != nil {
		return BackupManifest{}, err
	}
	if err = syncDirectory(dir); err == nil {
		err = atomicWrite(manifest, data, 0600)
	}
	if err != nil {
		// atomicWrite can report a sync failure after publishing the manifest.
		if _, statErr := os.Lstat(manifest); os.IsNotExist(statErr) {
			os.Remove(final)
		}
		return BackupManifest{}, err
	}
	return saved, nil
}

type backupReader struct {
	ctx context.Context
	src io.Reader
}

func (r backupReader) Read(p []byte) (int, error) {
	if err := r.ctx.Err(); err != nil {
		return 0, err
	}
	return r.src.Read(p)
}

// Include the original format-1 manifest so the archive can also be
// unpacked and verified independently with the uncompressed backup tools.
func archiveMembers(m BackupManifest) ([]BackupArtifact, error) {
	m.Format, m.Archive = 1, nil
	raw, err := json.MarshalIndent(m, "", "  ")
	if err != nil {
		return nil, err
	}
	entries := make([]BackupArtifact, 0, 2+len(m.Artifacts))
	entries = append(entries, BackupArtifact{Path: m.Database + ".json", Bytes: int64(len(raw)), SHA256: fmt.Sprintf("%x", sha256.Sum256(raw))},
		BackupArtifact{Path: m.Database, Bytes: m.Bytes, SHA256: m.SHA256})
	prefix := strings.TrimSuffix(m.Database, ".sqlite") + ".assets/"
	seen := make(map[string]bool)
	for _, a := range m.Artifacts {
		if !filepath.IsLocal(a.Path) || filepath.ToSlash(filepath.Clean(a.Path)) != a.Path || !strings.HasPrefix(a.Path, prefix) || seen[a.Path] {
			return nil, errors.New("storage: invalid archive member path")
		}
		seen[a.Path] = true
		entries = append(entries, a)
	}
	return entries, nil
}

func writeArchive(ctx context.Context, dir string, out io.Writer, m BackupManifest) error {
	entries, err := archiveMembers(m)
	if err != nil {
		return err
	}
	enc, err := zstd.NewWriter(out, zstd.WithEncoderConcurrency(1), zstd.WithEncoderLevel(zstd.EncoderLevelFromZstd(3)))
	if err != nil {
		return err
	}
	tw := tar.NewWriter(enc)
	buf := make([]byte, 128<<10)
	for _, a := range entries {
		if err = tw.WriteHeader(&tar.Header{Name: a.Path, Typeflag: tar.TypeReg, Size: a.Bytes, Mode: 0600}); err != nil {
			break
		}
		var in *os.File
		in, err = os.Open(filepath.Join(dir, a.Path))
		if err != nil {
			break
		}
		_, err = io.CopyBuffer(tw, backupReader{ctx, in}, buf)
		err = errors.Join(err, in.Close())
		if err != nil {
			break
		}
	}
	return errors.Join(err, tw.Close(), enc.Close())
}

// Read back each member without allocating a second snapshot on publication.
// Verification and restore supply a private destination and use only the
// validated manifest paths, never paths selected by the tar reader.
func readArchive(ctx context.Context, dir string, m BackupManifest, dest string) error {
	entries, err := archiveMembers(m)
	if err != nil {
		return err
	}
	in, err := os.Open(filepath.Join(dir, m.Archive.Path))
	if err != nil {
		return err
	}
	defer in.Close()
	info, err := in.Stat()
	if err != nil {
		return err
	}
	if !info.Mode().IsRegular() || info.Size() != m.Archive.Bytes {
		return errors.New("storage: invalid archive size")
	}
	digest := sha256.New()
	dec, err := zstd.NewReader(io.TeeReader(backupReader{ctx, in}, digest), zstd.WithDecoderConcurrency(1), zstd.WithDecoderMaxMemory(64<<20))
	if err != nil {
		return err
	}
	defer dec.Close()
	tr := tar.NewReader(dec)
	buf := make([]byte, 128<<10)
	for _, a := range entries {
		header, err := tr.Next()
		if err != nil {
			return fmt.Errorf("storage: archive entry: %w", err)
		}
		if header.Typeflag != tar.TypeReg || header.Name != a.Path || header.Size != a.Bytes {
			return errors.New("storage: unexpected archive member")
		}
		hash := sha256.New()
		var writer io.Writer = hash
		var file *os.File
		if dest != "" {
			path := filepath.Join(dest, a.Path)
			if err := os.MkdirAll(filepath.Dir(path), 0700); err != nil {
				return err
			}
			file, err = os.OpenFile(path, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
			if err != nil {
				return err
			}
			writer = io.MultiWriter(file, hash)
		}
		n, err := io.CopyBuffer(writer, backupReader{ctx, tr}, buf)
		if file != nil {
			err = errors.Join(err, file.Close())
		}
		if err != nil {
			return err
		}
		if n != a.Bytes || hex.EncodeToString(hash.Sum(nil)) != a.SHA256 {
			return fmt.Errorf("storage: archive checksum mismatch: %s", a.Path)
		}
	}
	if _, err := tr.Next(); err != io.EOF {
		return errors.New("storage: unexpected archive trailer")
	}
	// Consume the frame checksum even when tar has already reached its end.
	if n, err := io.CopyN(io.Discard, dec, 1); n != 0 || err != io.EOF {
		return errors.New("storage: invalid zstd trailer")
	}
	if hex.EncodeToString(digest.Sum(nil)) != m.Archive.SHA256 {
		return errors.New("storage: archive checksum mismatch")
	}
	return ctx.Err()
}
