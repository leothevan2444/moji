package config

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestSingleAPIKeyRequiresExplicitManualConversion(t *testing.T) {
	hash, err := HashPassword("password-123")
	if err != nil {
		t.Fatal(err)
	}
	path := filepath.Join(t.TempDir(), "config.yaml")
	data := []byte("config_version: 4\nsystem:\n  access:\n    username: owner\n    password_hash: " + hash + "\n    api_key_hash: " + strings.Repeat("a", 64) + "\n")
	if err := os.WriteFile(path, data, 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := OpenStore(path); err == nil || !strings.Contains(err.Error(), "manually convert") {
		t.Fatalf("old credential silently dropped or migrated: %v", err)
	}
	persisted, err := os.ReadFile(path)
	if err != nil || string(persisted) != string(data) {
		t.Fatal("loading rewrote credentials")
	}
}
