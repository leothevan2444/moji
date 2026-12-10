package access

import (
	"context"
	"errors"
	"fmt"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/leothevan2444/moji/internal/config"
	"github.com/leothevan2444/moji/internal/storage"
)

func TestMultipleKeysIndependentRenameUsageAndDeletion(t *testing.T) {
	s, store, h := testService(t)
	ctx := context.Background()
	if _, err := s.UpdateAccount("owner", "password-123"); err != nil {
		t.Fatal(err)
	}
	one, err := s.CreateKey("Stash")
	if err != nil {
		t.Fatal(err)
	}
	two, err := s.CreateKey("Homepage")
	if err != nil {
		t.Fatal(err)
	}
	if one.APIKey.ID == two.APIKey.ID || one.Key == two.Key || one.APIKey.CreatedAt == nil || one.APIKey.MaskedKey == one.Key {
		t.Fatal("invalid distinct key identities")
	}
	keys, err := s.Keys(ctx)
	if err != nil || len(keys) != 2 || keys[0].LastUsedAt != nil {
		t.Fatal("bad initial key list")
	}
	if w := request(h, "POST", "/graphql", "", "", one.Key, nil); w.Code != 200 {
		t.Fatal("first key rejected")
	}
	renamed, err := s.RenameKey(ctx, one.APIKey.ID, "Stash companion")
	if err != nil || renamed.Name != "Stash companion" || renamed.LastUsedAt == nil || !renamed.CreatedAt.Equal(*one.APIKey.CreatedAt) || renamed.MaskedKey != one.APIKey.MaskedKey {
		t.Fatalf("rename changed identity or lost usage: %+v %v", renamed, err)
	}
	keys, _ = s.Keys(ctx)
	if keys[1].LastUsedAt != nil {
		t.Fatal("using one key touched another key")
	}
	if err := s.DeleteKey(ctx, one.APIKey.ID); err != nil {
		t.Fatal(err)
	}
	if request(h, "POST", "/graphql", "", "", one.Key, nil).Code != 401 || request(h, "POST", "/graphql", "", "", two.Key, nil).Code != 200 {
		t.Fatal("deletion did not revoke only the selected key")
	}
	if err := s.DeleteKey(ctx, "missing"); !errors.Is(err, ErrKeyNotFound) {
		t.Fatalf("missing key: %v", err)
	}
	if _, err := s.RenameKey(ctx, two.APIKey.ID, ""); err == nil {
		t.Fatal("empty name accepted")
	}
	reopened, err := config.OpenStore(store.Path())
	if err != nil {
		t.Fatal(err)
	}
	persisted := reopened.Config().System.Access.APIKeys
	if len(persisted) != 1 || persisted[0].Name != "Homepage" || persisted[0].Hash != config.HashAPIKey(two.Key) {
		t.Fatal("keys not preserved after reopening config")
	}
	data, _ := os.ReadFile(store.Path())
	if strings.Contains(string(data), one.Key) || strings.Contains(string(data), two.Key) {
		t.Fatal("plaintext key persisted")
	}
	if _, err := s.UpdateAccount("", ""); err != nil {
		t.Fatal(err)
	}
	if len(store.Config().System.Access.APIKeys) != 0 {
		t.Fatal("disabling account retained keys")
	}
}
func TestConcurrentAPIKeyCreationPreservesEveryKey(t *testing.T) {
	s, store, _ := testService(t)
	if _, err := s.UpdateAccount("owner", "password-123"); err != nil {
		t.Fatal(err)
	}
	var workers sync.WaitGroup
	failures := make(chan error, 12)
	for i := 0; i < 12; i++ {
		workers.Add(1)
		go func(i int) { defer workers.Done(); _, err := s.CreateKey(fmt.Sprintf("client %d", i)); failures <- err }(i)
	}
	workers.Wait()
	close(failures)
	for err := range failures {
		if err != nil {
			t.Fatal(err)
		}
	}
	if len(store.Config().System.Access.APIKeys) != 12 {
		t.Fatal("concurrent creation lost keys")
	}
}
func TestAPIKeyUsagePersistsAcrossManagerRestart(t *testing.T) {
	ctx := context.Background()
	root := t.TempDir()
	opts := storage.DefaultManagerOptions(root)
	manager, err := storage.OpenManager(ctx, opts)
	if err != nil {
		t.Fatal(err)
	}
	usage := NewSQLiteUsageStore(manager.Runtime)
	at := time.Now().UTC().Truncate(time.Millisecond)
	if err := usage.Record(ctx, "one", at); err != nil {
		t.Fatal(err)
	}
	if err := usage.Record(ctx, "one", at.Add(-time.Hour)); err != nil {
		t.Fatal(err)
	}
	if err := manager.Close(); err != nil {
		t.Fatal(err)
	}
	manager, err = storage.OpenManager(ctx, opts)
	if err != nil {
		t.Fatal(err)
	}
	defer manager.Close()
	usage = NewSQLiteUsageStore(manager.Runtime)
	values, err := usage.LastUsed(ctx, []string{"one", "two"})
	if err != nil || len(values) != 1 || !values["one"].Equal(at) {
		t.Fatalf("usage did not persist: %#v %v", values, err)
	}
	if err := usage.Delete(ctx, "one"); err != nil {
		t.Fatal(err)
	}
	values, err = usage.LastUsed(ctx, []string{"one"})
	if err != nil || len(values) != 0 {
		t.Fatal("usage retained after deletion")
	}
}
