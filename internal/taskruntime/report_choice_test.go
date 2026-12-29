package taskruntime

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/jmoiron/sqlx"
	"github.com/leothevan2444/moji/internal/indexer"
	"github.com/leothevan2444/moji/internal/indexerdefs"
	"github.com/leothevan2444/moji/internal/resourceselection"
	"github.com/leothevan2444/moji/pkg/qbittorrent"
)

type reportSource struct{ selectedSource }

func (f *reportSource) FetchReportResource(_ context.Context, ref indexer.ResourceRef) (indexer.Artifact, string, error) {
	f.fetches++
	if ref.Locator.MagnetURI != "" {
		return indexer.Artifact{Magnet: ref.Locator.MagnetURI}, "example", f.fetchErr
	}
	return indexer.Artifact{TorrentBytes: f.data}, "example", f.fetchErr
}

func TestReportChoiceSurvivesExpiryAndInterruptedCleanup(t *testing.T) {
	ctx := context.Background()
	store, m := relationalStore(t)
	q := &fakeTorrentAdder{}
	source := &reportSource{}
	source.data = []byte(testTorrentFile("ABCD-123", []string{"ABCD-123.mp4"}))
	service, err := NewService(nil, q, store, WithIndexers(source))
	if err != nil {
		t.Fatal(err)
	}
	task, err := service.QueueDownloadContext(ctx, DownloadRequest{Film: testFilm("ABCD-123"), Code: "ABCD-123"})
	if err != nil {
		t.Fatal(err)
	}
	idx := 0
	report := SelectionReport{ID: "report", End: "PREFERRED", SelectedIndex: &idx}
	for i, id := range []string{"a", "b"} {
		record := selectionRecord()
		record.Ref.ID = id
		if i == 1 {
			record.Ref.Locator.MagnetURI = "magnet:?xt=urn:btih:" + strings.Repeat("a", 40) + "&dn=ABCD-123"
		}
		raw, _ := json.Marshal(record)
		if err = m.Runtime.WithWrite(ctx, func(tx *sqlx.Tx) error {
			_, err := tx.Exec("INSERT INTO indexer_resources(id,instance_id,payload_version,payload_json,created_at,expires_at) VALUES(?,?,1,?,'now','later')", id, record.Instance.ID, string(raw))
			return err
		}); err != nil {
			t.Fatal(err)
		}
		report.Candidates = append(report.Candidates, resourceselection.Evaluation{ID: id, Status: []string{"ACCEPTABLE", "REJECTED"}[i], Facts: resourceselection.Facts{Title: "ABCD-123"}})
	}
	raw, _ := json.Marshal(report)
	task.SelectionReportJSON = string(raw)
	blockTask(task, TaskStageErrorTorrentMetadata, "blocked", time.Now())
	if err = store.Update(ctx, task); err != nil {
		t.Fatal(err)
	}
	if err = m.Runtime.WithWrite(ctx, func(tx *sqlx.Tx) error { _, err := tx.Exec("DELETE FROM indexer_resources"); return err }); err != nil {
		t.Fatal(err)
	}
	choose := func(id string, rev int64) (*Task, error) {
		return service.SelectTaskReportCandidate(ctx, task.ID, "report", id, rev)
	}
	if _, err = choose("forged", task.Revision); !errors.Is(err, ErrSourcingUnavailable) {
		t.Fatal(err)
	}
	selected, err := choose("b", task.Revision)
	if err != nil {
		t.Fatal(err)
	}
	if selected.SelectedResourceID != "b" || selected.Stage != TaskStageDownloading || selected.SourcingMode != "USER_SELECTED" {
		t.Fatal("wrong target")
	}
	if _, err = choose("b", task.Revision); err != nil || source.fetches != 1 {
		t.Fatal("duplicate submitted", err)
	}
	if _, err = choose("a", task.Revision); !errors.Is(err, ErrTaskRevisionConflict) {
		t.Fatal("stale selection accepted", err)
	}
	q.torrents = []qbittorrent.Torrent{{Hash: selected.TorrentIdentityHash, Tags: ManagedTorrentTag, Progress: 1}}
	if _, err = choose("a", selected.Revision); !errors.Is(err, ErrSourcingUnavailable) || len(q.deleteHashes) != 0 {
		t.Fatal("completed download changed", err)
	}
	q.torrents[0].Progress = 0.25
	source.fetchErr = errors.New("offline")
	if _, err = choose("a", selected.Revision); err == nil || len(q.deleteHashes) != 0 {
		t.Fatal("old download changed before validation")
	}
	source.fetchErr = nil
	q.deleteErr = errors.New("interrupted")
	if _, err = choose("a", selected.Revision); !errors.Is(err, ErrRestartCleanup) {
		t.Fatal("missing cleanup checkpoint", err)
	}
	metadata, err := parseTorrentMetadata(source.data)
	if err != nil {
		t.Fatal(err)
	}
	other := &Task{ID: "other", Code: "TEST-002", TorrentIdentityHash: metadata.InfoHash, Stage: TaskStageDownloading, StageStatus: TaskStageStatusPending, CreatedAt: time.Now(), UpdatedAt: time.Now()}
	if err = store.Create(ctx, other); !errors.Is(err, ErrDuplicateTorrentTask) {
		t.Fatal("pending replacement did not reserve target", err)
	}
	q.torrents = nil
	q.deleteErr = nil
	source.fetchErr = errors.New("expired")
	service.resumeReportChoices(ctx)
	saved, err := store.Find(ctx, task.ID)
	if err != nil || saved.SelectedResourceID != "a" || len(saved.TorrentFileData) == 0 || saved.RestartStateJSON != "" || saved.SelectionReportJSON != string(raw) {
		t.Fatal("did not resume", err, saved.SelectedResourceID, saved.StageErrorCode, len(saved.SelectionReportJSON))
	}
	if err = service.processQueuedSourcing(ctx, saved.ID); err != nil || len(q.options.Torrents) != 1 || source.searches != 0 {
		t.Fatal("worker did not submit verified attachment", err)
	}
	saved, err = store.Find(ctx, task.ID)
	if err != nil || saved.SelectionReportJSON != string(raw) || saved.StageStatus != TaskStageStatusRunning {
		t.Fatal("report lost on submission", err)
	}
	var count int
	if err = m.Runtime.Reader.Get(&count, "SELECT count(*) FROM selection_report_candidates"); err != nil || count != 2 {
		t.Fatal("candidate lifetime", count, err)
	}
	if err = m.Runtime.WithWrite(ctx, func(tx *sqlx.Tx) error { _, err := tx.Exec("DELETE FROM diagnostics"); return err }); err != nil {
		t.Fatal(err)
	}
	if err = m.Runtime.Reader.Get(&count, "SELECT count(*) FROM selection_report_candidates"); err != nil || count != 0 {
		t.Fatal("orphaned candidates", count, err)
	}
}

func TestClassifyReportFetchErrorPreservesIndexerErrors(t *testing.T) {
	cases := []struct {
		name       string
		err        error
		wantTarget error
		wantCode   string
		wantReason string
	}{
		{
			name:       "config revision mismatch",
			err:        indexer.NewReferenceInvalidError("config_revision_mismatch"),
			wantTarget: ErrReportCandidateInvalid,
			wantReason: "config_revision_mismatch",
		},
		{
			name:       "invalid artifact falls back to torrent metadata error",
			err:        indexer.NewReferenceInvalidError("invalid_artifact"),
			wantCode:   TaskStageErrorTorrentMetadata,
			wantReason: "invalid_artifact",
		},
		{
			name:       "expired candidate",
			err:        indexer.ErrExpired,
			wantTarget: ErrReportCandidateExpired,
			wantReason: "expired",
		},
		{
			name:       "catalog not loaded",
			err:        indexer.ErrCatalogNotLoaded,
			wantTarget: indexer.ErrCatalogNotLoaded,
			wantReason: "catalog_not_loaded",
		},
		{
			name:       "not configured",
			err:        indexer.ErrNotConfigured,
			wantTarget: indexer.ErrNotConfigured,
			wantReason: "not_configured",
		},
		{
			name:       "invalid scope",
			err:        indexer.ErrInvalidScope,
			wantTarget: indexer.ErrInvalidScope,
			wantReason: "invalid_scope",
		},
		{
			name:       "invalid query",
			err:        indexer.ErrInvalidQuery,
			wantTarget: indexer.ErrInvalidQuery,
			wantReason: "invalid_query",
		},
		{
			name:       "invalid settings",
			err:        indexer.ErrInvalidSettings,
			wantTarget: indexer.ErrInvalidSettings,
			wantReason: "invalid_settings",
		},
		{
			name:       "unsupported",
			err:        indexer.ErrUnsupported,
			wantTarget: indexer.ErrUnsupported,
			wantReason: "unsupported",
		},
		{
			name:       "incomplete",
			err:        indexer.ErrIncomplete,
			wantTarget: indexer.ErrIncomplete,
			wantReason: "incomplete",
		},
		{
			name:       "definition unavailable",
			err:        indexerdefs.ErrUnavailable,
			wantTarget: indexerdefs.ErrUnavailable,
			wantReason: "definition_unavailable",
		},
		{
			name:       "authentication failed",
			err:        indexer.ErrAuthentication,
			wantTarget: indexer.ErrAuthentication,
			wantReason: "authentication_failed",
		},
		{
			name:       "challenge required",
			err:        indexer.ErrChallenge,
			wantTarget: indexer.ErrChallenge,
			wantReason: "challenge_required",
		},
		{
			name:       "cooling down",
			err:        indexer.ErrCoolingDown,
			wantTarget: indexer.ErrCoolingDown,
			wantReason: "cooling_down",
		},
		{
			name:       "busy",
			err:        indexer.ErrBusy,
			wantTarget: indexer.ErrBusy,
			wantReason: "busy",
		},
		{
			name:       "transport failed",
			err:        indexer.ErrTransport,
			wantTarget: indexer.ErrTransport,
			wantReason: "transport_failed",
		},
		{
			name:       "unsafe url",
			err:        indexer.ErrUnsafeURL,
			wantTarget: indexer.ErrUnsafeURL,
			wantReason: "unsafe_url",
		},
		{
			name:       "response budget exceeded",
			err:        indexer.ErrResponseBudget,
			wantTarget: indexer.ErrResponseBudget,
			wantReason: "response_budget_exceeded",
		},
		{
			name:       "solver failed",
			err:        indexer.ErrSolver,
			wantTarget: indexer.ErrSolver,
			wantReason: "solver_failed",
		},
		{
			name:       "state unavailable",
			err:        indexer.ErrStateUnavailable,
			wantTarget: indexer.ErrStateUnavailable,
			wantReason: "state_unavailable",
		},
		{
			name:       "deadline exceeded",
			err:        context.DeadlineExceeded,
			wantTarget: indexer.ErrTimeout,
			wantReason: "timeout",
		},
		{
			name:       "cancelled",
			err:        context.Canceled,
			wantTarget: indexer.ErrCancelled,
			wantReason: "cancelled",
		},
		{
			name:       "unknown fetch error maps to metadata failure",
			err:        errors.New("unexpected parse failure"),
			wantCode:   TaskStageErrorTorrentMetadata,
			wantReason: "fetch_failed",
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := reportFetchFailureReason(tc.err); got != tc.wantReason {
				t.Fatalf("reportFetchFailureReason(%v) = %q, want %q", tc.err, got, tc.wantReason)
			}
			classified := classifyReportFetchError(tc.err)
			if tc.wantTarget != nil && !errors.Is(classified, tc.wantTarget) {
				t.Fatalf("classifyReportFetchError(%v) = %v, want %v", tc.err, classified, tc.wantTarget)
			}
			if tc.wantCode != "" && SourcingValidationErrorCode(classified) != tc.wantCode {
				t.Fatalf("classifyReportFetchError(%v) code = %q, want %q", tc.err, SourcingValidationErrorCode(classified), tc.wantCode)
			}
		})
	}
}
