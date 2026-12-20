package storage

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestInterruptedPruningResumesFromSyncedIntent(t *testing.T) {
	d := testDatabase(t)
	seedDatabase(t, d)
	ctx := context.Background()
	directory := t.TempDir()
	old, err := d.Backup(ctx, directory, "old", false)
	if err != nil {
		t.Fatal(err)
	}
	newest, err := d.Backup(ctx, directory, "new", false)
	if err != nil {
		t.Fatal(err)
	}
	manifest := filepath.Join(directory, old.Database+".json")
	if err := os.Rename(manifest, manifest+".pruning"); err != nil {
		t.Fatal(err)
	}
	// Simulate termination after the main snapshot was removed, before manifest.
	if err := os.Remove(filepath.Join(directory, old.Database)); err != nil {
		t.Fatal(err)
	}
	if err := PruneBackups(directory, time.Now().UTC()); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(manifest + ".pruning"); !os.IsNotExist(err) {
		t.Fatal("prune intent not completed", err)
	}
	if _, err := VerifyBackup(ctx, filepath.Join(directory, newest.Database+".json")); err != nil {
		t.Fatal("newest backup damaged", err)
	}
}

func TestRetentionWindowBoundaries(t *testing.T) {
	d := testDatabase(t)
	seedDatabase(t, d)
	dir := t.TempDir()
	// Sunday afternoon keeps the hourly cutoff within one UTC day and
	// puts the sixth and seventh preceding days in the same week.
	now := time.Date(2026, 12, 20, 15, 30, 0, 0, time.UTC)
	const day = 24 * time.Hour
	cases := []struct {
		age             time.Duration
		protected, keep bool
	}{
		{0, false, true},
		{5 * time.Hour, false, true},
		{6 * time.Hour, false, false},
		{6 * day, false, true},
		{7 * day, false, false},
		{21 * day, false, true},
		{28 * day, false, false},
		{35 * day, true, true},
	}
	var paths []string
	for _, tc := range cases {
		m, err := d.Backup(t.Context(), dir, "retention-test", tc.protected)
		if err != nil {
			t.Fatal(err)
		}
		m.CreatedAt = now.Add(-tc.age)
		data, err := json.Marshal(m)
		if err != nil {
			t.Fatal(err)
		}
		path := filepath.Join(dir, m.Database)
		if err := os.WriteFile(path+".json", data, 0600); err != nil {
			t.Fatal(err)
		}
		paths = append(paths, path)
	}
	if err := PruneBackups(dir, now); err != nil {
		t.Fatal(err)
	}
	for i, tc := range cases {
		if tc.keep {
			if _, err := VerifyBackup(t.Context(), paths[i]+".json"); err != nil {
				t.Errorf("age %v: expected valid backup: %v", tc.age, err)
			}
			continue
		}
		for _, path := range []string{paths[i], paths[i] + ".json"} {
			if _, err := os.Stat(path); !os.IsNotExist(err) {
				t.Errorf("age %v: expected %s to be pruned, got %v", tc.age, path, err)
			}
		}
	}
}
