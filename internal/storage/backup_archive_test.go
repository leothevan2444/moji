package storage

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func archiveManager(t *testing.T) *Manager {
	t.Helper()
	m, err := OpenManager(t.Context(), DefaultManagerOptions(t.TempDir()))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { m.Close() })
	return m
}

func regularSnapshot(t *testing.T, m *Manager) (BackupManifest, string) {
	t.Helper()
	s, err := m.Backup(t.Context(), "scheduled", false)
	if err != nil {
		t.Fatal(err)
	}
	if s.Format != 2 || s.Archive == nil || !strings.HasSuffix(s.Archive.Path, ".tar.zst") {
		t.Fatal("missing compressed snapshot")
	}
	return s, filepath.Join(m.BackupDirectory, s.Database+".json")
}

func TestArchiveRestoreIncludesPrivateAssets(t *testing.T) {
	m := archiveManager(t)
	dir := m.BackupDirectory
	input := filepath.Join(t.TempDir(), "config.yaml")
	if err := os.WriteFile(input, []byte("config_version: 4"), 0600); err != nil {
		t.Fatal(err)
	}
	m.Supplemental = func(context.Context) ([]BackupFile, error) {
		return []BackupFile{{Path: input, Name: "configuration/config.yaml"}}, nil
	}
	s, path := regularSnapshot(t, m)
	if err := os.Remove(input); err != nil {
		t.Fatal(err)
	}
	files, err := os.ReadDir(dir)
	if err != nil || len(files) != 2 {
		t.Fatalf("published files: %v %v", files, err)
	}
	for _, name := range []string{path, filepath.Join(dir, s.Archive.Path)} {
		info, err := os.Stat(name)
		if err != nil || info.Mode().Perm() != 0600 {
			t.Fatalf("expected private file: %s %v", name, err)
		}
	}
	if _, err := VerifyBackup(t.Context(), path); err != nil {
		t.Fatal(err)
	}
	restored, err := RestoreCore(t.Context(), t.TempDir(), path)
	if err != nil {
		t.Fatal(err)
	}
	got, err := os.ReadFile(filepath.Join(restored.Directory, "configuration/config.yaml"))
	if err != nil || string(got) != "config_version: 4" {
		t.Fatalf("restored config: %q %v", got, err)
	}
	if _, err := m.Backup(t.Context(), "missing-config", false); err == nil {
		t.Fatal("accepted missing supplemental file")
	}
	if files, err := os.ReadDir(dir); err != nil || len(files) != 2 {
		t.Fatal("staging files leaked", err)
	}
}

func TestArchiveAndLegacyBackupsShareRetention(t *testing.T) {
	m := archiveManager(t)
	ctx := t.Context()
	dir := m.BackupDirectory
	protected, err := m.Backup(ctx, "migration", true)
	if err != nil || protected.Archive != nil {
		t.Fatal("expected plain protected snapshot", err)
	}
	old, path := regularSnapshot(t, m)
	legacy, err := m.Core.Backup(ctx, dir, "legacy", false)
	if err != nil {
		t.Fatal(err)
	}
	newest, latest := regularSnapshot(t, m)
	if err := PruneBackups(dir, newest.CreatedAt); err != nil {
		t.Fatal(err)
	}
	for _, p := range []string{path, filepath.Join(dir, old.Archive.Path), filepath.Join(dir, legacy.Database)} {
		if _, err := os.Stat(p); !os.IsNotExist(err) {
			t.Errorf("expected pruned: %s", p)
		}
	}
	for _, p := range []string{latest, filepath.Join(dir, protected.Database+".json")} {
		if _, err := VerifyBackup(ctx, p); err != nil {
			t.Fatal(err)
		}
	}
}

func TestCorruptedArchiveStopsVerificationRestoreAndPruning(t *testing.T) {
	m := archiveManager(t)
	s, path := regularSnapshot(t, m)
	archive := filepath.Join(m.BackupDirectory, s.Archive.Path)
	data, err := os.ReadFile(archive)
	if err != nil {
		t.Fatal(err)
	}
	data[len(data)-1] ^= 1
	if err := os.WriteFile(archive, data, 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := VerifyBackup(t.Context(), path); err == nil {
		t.Fatal("accepted corrupt archive")
	}
	root := t.TempDir()
	if _, err := RestoreCore(t.Context(), root, path); err == nil {
		t.Fatal("restored corrupt archive")
	}
	if _, err := os.Stat(filepath.Join(root, "CURRENT")); !os.IsNotExist(err) {
		t.Fatal("published invalid generation")
	}
	newest, _ := regularSnapshot(t, m)
	if err := PruneBackups(m.BackupDirectory, newest.CreatedAt.Add(60*24*time.Hour)); err == nil {
		t.Fatal("corrupt snapshot pruned")
	}
	for _, p := range []string{path, archive} {
		if _, err := os.Stat(p); err != nil {
			t.Fatal(err)
		}
	}
}

func TestArchivePruneRecoveryChecksPayloadAndPath(t *testing.T) {
	m := archiveManager(t)
	saved, path := regularSnapshot(t, m)
	dir := m.BackupDirectory
	intent := path + ".pruning"
	if err := os.Rename(path, intent); err != nil {
		t.Fatal(err)
	}
	original := saved.Archive.Path
	for _, name := range []string{"../outside.tar.zst", "another.tar.zst", original} {
		saved.Archive.Path = name
		raw, err := json.Marshal(saved)
		if err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(intent, raw, 0600); err != nil {
			t.Fatal(err)
		}
		if name == original {
			if err := os.Remove(filepath.Join(dir, name)); err != nil {
				t.Fatal(err)
			}
			if err := PruneBackups(dir, time.Now()); err != nil {
				t.Fatal(err)
			}
			if _, err := os.Stat(intent); !os.IsNotExist(err) {
				t.Fatal("stale prune intent")
			}
		} else if err := PruneBackups(dir, time.Now()); err == nil {
			t.Fatal("accepted invalid archive name")
		}
	}
}
