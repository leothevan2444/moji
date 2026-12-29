package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jmoiron/sqlx"
	"github.com/leothevan2444/moji/internal/config"
	"github.com/leothevan2444/moji/internal/film"
	"github.com/leothevan2444/moji/internal/indexer"
	"github.com/leothevan2444/moji/internal/indexerdefs"
	"github.com/leothevan2444/moji/internal/logging"
	"github.com/leothevan2444/moji/internal/resourceselection"
	"github.com/leothevan2444/moji/internal/storage"
	"github.com/leothevan2444/moji/internal/taskruntime"
	"github.com/leothevan2444/moji/pkg/qbittorrent"
)

func buildMinimalTorrent(name string, files []string) []byte {
	var b strings.Builder
	b.WriteString("d4:infod")
	if len(files) == 1 {
		fmt.Fprintf(&b, "6:lengthi1024e4:name%d:%s", len(files[0]), files[0])
	} else {
		b.WriteString("5:filesl")
		for _, f := range files {
			fmt.Fprintf(&b, "d6:lengthi1024e4:pathl%d:%see", len(f), f)
		}
		fmt.Fprintf(&b, "e4:name%d:%s", len(name), name)
	}
	b.WriteString("12:piece lengthi16384e6:pieces20:12345678901234567890ee")
	return []byte(b.String())
}

func TestReportChoiceProductionRuntimeIntegration(t *testing.T) {
	ctx := context.Background()
	tmpDir := t.TempDir()

	prevLogger := logging.Default()
	var logBuf bytes.Buffer
	testLogger, err := logging.New(logging.Options{ConsoleWriter: &logBuf, Level: "debug", MaxEntries: 64})
	if err != nil {
		t.Fatal(err)
	}
	logging.SetDefault(testLogger)
	t.Cleanup(func() {
		logging.SetDefault(prevLogger)
		_ = testLogger.Close()
	})

	validTorrent := buildMinimalTorrent("ABCD-123", []string{"ABCD-123.mp4"})
	var jackettFetches atomic.Int32
	jackettServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		jackettFetches.Add(1)
		switch r.URL.Path {
		case "/dl/ok":
			w.Header().Set("Content-Type", "application/x-bittorrent")
			_, _ = w.Write(validTorrent)
		case "/dl/invalid":
			w.Header().Set("Content-Type", "application/x-bittorrent")
			_, _ = w.Write([]byte("not-a-valid-bencoded-torrent"))
		case "/dl/fail":
			http.Error(w, "upstream failure", http.StatusBadGateway)
		case "/dl/slow":
			<-r.Context().Done()
		default:
			http.NotFound(w, r)
		}
	}))
	defer jackettServer.Close()

	qbServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/v2/auth/login":
			_, _ = w.Write([]byte("Ok."))
		case "/api/v2/torrents/info":
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte("[]"))
		default:
			http.NotFound(w, r)
		}
	}))
	defer qbServer.Close()

	const builtinID = "33333333-3333-4333-8333-333333333333"
	cfgPath := filepath.Join(tmpDir, "config.yaml")
	initialYAML := fmt.Sprintf(`config_version: 2
indexers:
  jackett:
    enabled: true
    url: %q
    api_key: "api-key-initial"
  builtin:
    instances:
      %s:
        name: "Example Builtin"
        definition: "example"
        enabled: true
`, jackettServer.URL, builtinID)
	if err := os.WriteFile(cfgPath, []byte(initialYAML), 0o600); err != nil {
		t.Fatal(err)
	}
	cfgStore, err := config.OpenStore(cfgPath)
	if err != nil {
		t.Fatal(err)
	}

	manager, err := storage.OpenManager(ctx, storage.DefaultManagerOptions(filepath.Join(tmpDir, "db")))
	if err != nil {
		t.Fatal(err)
	}
	defer manager.Close()

	runtime, err := newIndexerRuntime(ctx, nil, cfgStore, manager, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer runtime.Close()
	if err := runtime.definitions.Start(ctx); err != nil {
		t.Fatal(err)
	}

	// Verify production ReferenceSnapshot + FetchReportResource precheck for builtin without bundle.
	builtinSnap, err := runtime.registry.ReferenceSnapshot(ctx, builtinID)
	if err != nil {
		t.Fatalf("ReferenceSnapshot(builtin): %v", err)
	}
	builtinRef := indexer.ResourceRef{
		Version:          1,
		ID:               "cand-builtin",
		InstanceID:       builtinSnap.ID,
		Kind:             indexer.Builtin,
		ConfigRevision:   builtinSnap.ConfigRevision,
		DefinitionID:     builtinSnap.DefinitionID,
		DefinitionDigest: strings.Repeat("b", 64),
		Locator:          indexer.Locator{Title: "ABCD-123", MagnetURI: "magnet:?xt=urn:btih:" + strings.Repeat("a", 40)},
	}
	if _, _, err := runtime.service.FetchReportResource(ctx, builtinRef); !errors.Is(err, indexerdefs.ErrUnavailable) {
		t.Fatalf("expected indexerdefs.ErrUnavailable when no bundle installed, got %v", err)
	}
	if _, _, err := runtime.service.FetchReportResource(ctx, indexer.ResourceRef{
		Version: 1, ID: "cand-unknown", InstanceID: "unknown-site", Kind: indexer.Jackett, ConfigRevision: "x",
	}); !errors.Is(err, indexer.ErrReference) || indexer.ReferenceInvalidReason(err) != "instance_unavailable" {
		t.Fatalf("expected instance_unavailable for unknown site, got err=%v reason=%q", err, indexer.ReferenceInvalidReason(err))
	}

	// Obtain the real production Jackett ReferenceSnapshot.
	jackettInstance, err := runtime.registry.ReferenceSnapshot(ctx, "jackett/site-a")
	if err != nil {
		t.Fatalf("ReferenceSnapshot(jackett/site-a): %v", err)
	}

	const secretTicket = "super-secret-download-ticket-xyz"
	refs := []indexer.ResourceRef{
		{
			Version:        1,
			ID:             "cand-ok",
			InstanceID:     jackettInstance.ID,
			Kind:           indexer.Jackett,
			ConfigRevision: jackettInstance.ConfigRevision,
			Locator: indexer.Locator{
				Title:       "ABCD-123",
				DownloadURL: jackettServer.URL + "/dl/ok?ticket=" + secretTicket,
			},
		},
		{
			Version:        1,
			ID:             "cand-fail",
			InstanceID:     jackettInstance.ID,
			Kind:           indexer.Jackett,
			ConfigRevision: jackettInstance.ConfigRevision,
			Locator: indexer.Locator{
				Title:       "ABCD-123",
				DownloadURL: jackettServer.URL + "/dl/fail",
			},
		},
		{
			Version:        1,
			ID:             "cand-slow",
			InstanceID:     jackettInstance.ID,
			Kind:           indexer.Jackett,
			ConfigRevision: jackettInstance.ConfigRevision,
			Locator: indexer.Locator{
				Title:       "ABCD-123",
				DownloadURL: jackettServer.URL + "/dl/slow",
			},
		},
		{
			Version:        1,
			ID:             "cand-invalid",
			InstanceID:     jackettInstance.ID,
			Kind:           indexer.Jackett,
			ConfigRevision: jackettInstance.ConfigRevision,
			Locator: indexer.Locator{
				Title:       "ABCD-123",
				DownloadURL: jackettServer.URL + "/dl/invalid",
			},
		},
		{
			Version:        1,
			ID:             "cand-corrupt",
			InstanceID:     jackettInstance.ID,
			Kind:           indexer.Jackett,
			ConfigRevision: jackettInstance.ConfigRevision,
			Locator: indexer.Locator{
				Title:       "ABCD-123",
				DownloadURL: jackettServer.URL + "/dl/ok",
			},
		},
	}
	if err := runtime.resources.SaveBatch(ctx, jackettInstance, refs); err != nil {
		t.Fatal(err)
	}

	taskStore := taskruntime.NewRelationalTaskStore(manager.Core, manager.Runtime, manager.Observations)
	qbClient := qbittorrent.NewClient(func() qbittorrent.Config {
		return qbittorrent.Config{URL: qbServer.URL}
	})
	taskService, err := taskruntime.NewService(nil, qbClient, taskStore, taskruntime.WithIndexers(runtime.service))
	if err != nil {
		t.Fatal(err)
	}

	task, err := taskService.QueueDownloadContext(ctx, taskruntime.DownloadRequest{
		Film: &film.Snapshot{
			Endpoint: "https://stashbox.invalid/graphql",
			SceneID:  "scene-abcd-123",
			Code:     "ABCD-123",
			Title:    "ABCD-123",
		},
		Code: "ABCD-123",
	})
	if err != nil {
		t.Fatal(err)
	}

	idx := 0
	report := taskruntime.SelectionReport{
		ID:            "report-1",
		End:           "PREFERRED",
		SelectedIndex: &idx,
		Candidates: []resourceselection.Evaluation{
			{ID: "cand-ok", Status: "ACCEPTABLE", Facts: resourceselection.Facts{Title: "ABCD-123"}},
			{ID: "cand-fail", Status: "ACCEPTABLE", Facts: resourceselection.Facts{Title: "ABCD-123"}},
			{ID: "cand-slow", Status: "ACCEPTABLE", Facts: resourceselection.Facts{Title: "ABCD-123"}},
			{ID: "cand-invalid", Status: "ACCEPTABLE", Facts: resourceselection.Facts{Title: "ABCD-123"}},
			{ID: "cand-corrupt", Status: "ACCEPTABLE", Facts: resourceselection.Facts{Title: "ABCD-123"}},
			{ID: "cand-expired", Status: "ACCEPTABLE", Facts: resourceselection.Facts{Title: "ABCD-123"}},
		},
	}
	rawReport, _ := json.Marshal(report)
	task.SelectionReportJSON = string(rawReport)
	task.Stage = taskruntime.TaskStageSourcing
	task.StageStatus = taskruntime.TaskStageStatusBlocked
	task.StageErrorCode = taskruntime.TaskStageErrorNoCandidate
	task.StageErrorMessage = "waiting"
	task.UpdatedAt = time.Now().UTC()
	if err := taskStore.Update(ctx, task); err != nil {
		t.Fatal(err)
	}

	// Remove transient indexer_resources rows so SelectTaskReportCandidate reads durable selection_report_candidates.
	if err := manager.Runtime.WithWrite(ctx, func(tx *sqlx.Tx) error {
		if _, err := tx.Exec("DELETE FROM indexer_resources"); err != nil {
			return err
		}
		_, err := tx.Exec(`UPDATE selection_report_candidates SET ref_json = '{"id":"mismatched"}' WHERE candidate_id = 'cand-corrupt'`)
		return err
	}); err != nil {
		t.Fatal(err)
	}

	// 1. ConfigRevision changed via real config.Store update -> ErrReportCandidateInvalid, 0 HTTP hits, sanitized log.
	if _, err := cfgStore.UpdateJackett(jackettServer.URL, "api-key-updated", ""); err != nil {
		t.Fatal(err)
	}
	_, err = taskService.SelectTaskReportCandidate(ctx, task.ID, "report-1", "cand-ok", task.Revision)
	if !errors.Is(err, taskruntime.ErrReportCandidateInvalid) || !errors.Is(err, indexer.ErrReference) {
		t.Fatalf("config revision mismatch: got err=%v, want ErrReportCandidateInvalid", err)
	}
	if jackettFetches.Load() != 0 {
		t.Fatalf("expected 0 HTTP hits on config revision mismatch, got %d", jackettFetches.Load())
	}
	entries := testLogger.Entries(5, "warn")
	if len(entries) == 0 || !strings.Contains(entries[0].Message, "task="+task.ID) ||
		!strings.Contains(entries[0].Message, "instance="+jackettInstance.ID) ||
		!strings.Contains(entries[0].Message, "code=INDEXER_RESOURCE_REFERENCE_INVALID") ||
		!strings.Contains(entries[0].Message, "reason=config_revision_mismatch") {
		t.Fatalf("unexpected diagnostic log for config revision mismatch: %+v", entries)
	}
	if strings.Contains(logBuf.String(), secretTicket) {
		t.Fatalf("log leaked private download ticket: %s", logBuf.String())
	}

	// 2. Site disabled via real config.Store patch -> production ReferenceSnapshot returns instance_disabled.
	if _, err := cfgStore.ApplyPatch(map[string]any{"indexers": map[string]any{"jackett": map[string]any{"enabled": false}}}); err != nil {
		t.Fatal(err)
	}
	_, err = taskService.SelectTaskReportCandidate(ctx, task.ID, "report-1", "cand-ok", task.Revision)
	if !errors.Is(err, taskruntime.ErrReportCandidateInvalid) {
		t.Fatalf("disabled site: got err=%v, want ErrReportCandidateInvalid", err)
	}
	entries = testLogger.Entries(1, "warn")
	if len(entries) == 0 || !strings.Contains(entries[0].Message, "reason=instance_disabled") {
		t.Fatalf("expected reason=instance_disabled in log, got %+v", entries)
	}

	// 3. Site excluded in Jackett config -> production ReferenceSnapshot returns instance_disabled.
	if _, err := cfgStore.ApplyPatch(map[string]any{"indexers": map[string]any{"jackett": map[string]any{"enabled": true, "excluded_indexers": []string{"site-a"}}}}); err != nil {
		t.Fatal(err)
	}
	_, err = taskService.SelectTaskReportCandidate(ctx, task.ID, "report-1", "cand-ok", task.Revision)
	if !errors.Is(err, taskruntime.ErrReportCandidateInvalid) {
		t.Fatalf("excluded site: got err=%v, want ErrReportCandidateInvalid", err)
	}

	// 4. Jackett unconfigured -> production ReferenceSnapshot returns ErrNotConfigured.
	if _, err := cfgStore.ApplyPatch(map[string]any{"indexers": map[string]any{"jackett": map[string]any{"enabled": true, "excluded_indexers": []string{}}}}); err != nil {
		t.Fatal(err)
	}
	if _, err := cfgStore.UpdateJackett("", "", ""); err != nil {
		t.Fatal(err)
	}
	_, err = taskService.SelectTaskReportCandidate(ctx, task.ID, "report-1", "cand-ok", task.Revision)
	if !errors.Is(err, indexer.ErrNotConfigured) {
		t.Fatalf("unconfigured jackett: got err=%v, want ErrNotConfigured", err)
	}

	// 5. Expired/missing candidate reference -> ErrReportCandidateExpired.
	_, err = taskService.SelectTaskReportCandidate(ctx, task.ID, "report-1", "cand-expired", task.Revision)
	if !errors.Is(err, taskruntime.ErrReportCandidateExpired) || !errors.Is(err, indexer.ErrExpired) {
		t.Fatalf("expired candidate: got err=%v, want ErrReportCandidateExpired", err)
	}

	// 6. Corrupt persisted reference JSON -> ErrReportCandidateInvalid (not expired).
	_, err = taskService.SelectTaskReportCandidate(ctx, task.ID, "report-1", "cand-corrupt", task.Revision)
	if !errors.Is(err, taskruntime.ErrReportCandidateInvalid) || errors.Is(err, taskruntime.ErrReportCandidateExpired) {
		t.Fatalf("corrupt reference: got err=%v, want ErrReportCandidateInvalid", err)
	}

	// Restore original Jackett config so real HTTP fetches execute.
	if _, err := cfgStore.UpdateJackett(jackettServer.URL, "api-key-initial", ""); err != nil {
		t.Fatal(err)
	}

	// 7. Real invalid bencode body from Jackett -> TORRENT_METADATA_FAILED.
	_, err = taskService.SelectTaskReportCandidate(ctx, task.ID, "report-1", "cand-invalid", task.Revision)
	if taskruntime.SourcingValidationErrorCode(err) != taskruntime.TaskStageErrorTorrentMetadata || errors.Is(err, taskruntime.ErrReportCandidateInvalid) {
		t.Fatalf("invalid torrent bytes: got err=%v code=%q, want %s", err, taskruntime.SourcingValidationErrorCode(err), taskruntime.TaskStageErrorTorrentMetadata)
	}
	entries = testLogger.Entries(1, "warn")
	if len(entries) == 0 || !strings.Contains(entries[0].Message, "reason=invalid_artifact") {
		t.Fatalf("expected reason=invalid_artifact in log, got %+v", entries)
	}

	// 8. Real HTTP timeout -> preserves indexer.ErrTimeout & context.DeadlineExceeded.
	timeoutCtx, cancel := context.WithTimeout(ctx, 80*time.Millisecond)
	_, err = taskService.SelectTaskReportCandidate(timeoutCtx, task.ID, "report-1", "cand-slow", task.Revision)
	cancel()
	if !errors.Is(err, indexer.ErrTimeout) || !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("timeout error: got err=%v, want indexer.ErrTimeout/DeadlineExceeded", err)
	}
	entries = testLogger.Entries(1, "warn")
	if len(entries) == 0 || !strings.Contains(entries[0].Message, "code=INDEXER_TIMEOUT") || !strings.Contains(entries[0].Message, "reason=timeout") {
		t.Fatalf("expected timeout diagnostic log, got %+v", entries)
	}

	// 9. Normal real HTTP .torrent fetch succeeds and transitions task to DOWNLOADING / USER_SELECTED.
	selected, err := taskService.SelectTaskReportCandidate(ctx, task.ID, "report-1", "cand-ok", task.Revision)
	if err != nil {
		t.Fatalf("normal report candidate fetch failed: %v", err)
	}
	if selected.SelectedResourceID != "cand-ok" || selected.Stage != taskruntime.TaskStageDownloading || selected.SourcingMode != "USER_SELECTED" {
		t.Fatalf("unexpected task state after selection: stage=%s mode=%s resource=%s", selected.Stage, selected.SourcingMode, selected.SelectedResourceID)
	}

	// 10. Real HTTP 502 from Jackett -> preserves indexer.ErrTransport and leaves persisted task intact.
	beforeFailHits := jackettFetches.Load()
	_, err = taskService.SelectTaskReportCandidate(ctx, task.ID, "report-1", "cand-fail", selected.Revision)
	if !errors.Is(err, indexer.ErrTransport) || errors.Is(err, taskruntime.ErrReportCandidateInvalid) {
		t.Fatalf("transport error: got err=%v, want indexer.ErrTransport", err)
	}
	if jackettFetches.Load() != beforeFailHits+1 {
		t.Fatalf("expected 1 additional HTTP fetch on transport error, got %d -> %d", beforeFailHits, jackettFetches.Load())
	}
	persisted, err := taskStore.Find(ctx, task.ID)
	if err != nil || persisted == nil {
		t.Fatalf("reload task after failed replacement: %v", err)
	}
	if persisted.Revision != selected.Revision ||
		persisted.Stage != selected.Stage ||
		persisted.SelectedResourceID != selected.SelectedResourceID ||
		persisted.TorrentIdentityHash != selected.TorrentIdentityHash {
		t.Fatalf("failed replacement mutated persisted task: got rev=%d stage=%s res=%s hash=%s, want rev=%d stage=%s res=%s hash=%s",
			persisted.Revision, persisted.Stage, persisted.SelectedResourceID, persisted.TorrentIdentityHash,
			selected.Revision, selected.Stage, selected.SelectedResourceID, selected.TorrentIdentityHash)
	}
}
