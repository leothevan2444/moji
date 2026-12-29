package graphqlapi

import (
	"context"
	"fmt"
	"testing"

	"github.com/leothevan2444/moji/internal/indexer"
	"github.com/leothevan2444/moji/internal/performer"
	"github.com/leothevan2444/moji/internal/subscription"
	"github.com/leothevan2444/moji/internal/taskruntime"
)

func TestErrorPresenterContract(t *testing.T) {
	tests := []struct {
		err  error
		code string
	}{
		{fmt.Errorf("create task: %w", taskruntime.ErrDuplicateCodeTask), ErrorDuplicateCodeTask},
		{taskruntime.ErrDuplicateTorrentTask, ErrorDuplicateTorrentTask},
		{taskruntime.ErrDuplicateLibraryCode, ErrorDuplicateLibraryCode},
		{taskruntime.ErrTaskCodeRequired, ErrorTaskCodeRequired},
		{fmt.Errorf("%w: %w", taskruntime.ErrReportCandidateInvalid, indexer.NewReferenceInvalidError("config_revision_mismatch")), "REPORT_CANDIDATE_INVALID"},
		{fmt.Errorf("%w: %w", taskruntime.ErrReportCandidateExpired, indexer.ErrExpired), "REPORT_CANDIDATE_EXPIRED"},
		{indexer.ErrNotConfigured, "INDEXER_NOT_CONFIGURED"},
		{indexer.ErrSolver, "INDEXER_SOLVER_FAILED"},
		{indexer.ErrStateUnavailable, "INDEXER_STATE_UNAVAILABLE"},
		{fmt.Errorf("%w: %w", indexer.ErrTimeout, context.DeadlineExceeded), "INDEXER_TIMEOUT"},
		{fmt.Errorf("%w: %w", indexer.ErrCancelled, context.Canceled), "INDEXER_CANCELLED"},
		{taskruntime.ErrStashTaskDeletion, "STASH_DELETE_FAILED"},
		{&subscription.CheckConflictError{RunID: "check-1"}, "SUBSCRIPTION_CHECK_IN_PROGRESS"},
		{subscription.ErrPerformerBatchEmpty, ErrorPerformerBatchEmpty},
		{subscription.ErrPerformerBatchTooLarge, ErrorPerformerBatchTooLarge},
		{performer.ErrQueueSceneBatchEmpty, ErrorPerformerSceneBatchEmpty},
		{performer.ErrQueueSceneBatchTooLarge, ErrorPerformerSceneBatchTooLarge},
		{fmt.Errorf("tracker is not configured"), ErrorTrackerNotConfigured},
		{fmt.Errorf("stash client is not configured"), ErrorStashNotConfigured},
		{fmt.Errorf("resolve qB relative path failed: outside root"), ErrorTransferPathFailed},
		{fmt.Errorf("trigger stash scan: unavailable"), ErrorStashScanFailed},
		{fmt.Errorf("no downloadable torrent candidate found"), ErrorNoTorrentCandidate},
		{fmt.Errorf("secret internal detail"), ErrorInternal},
	}
	for _, tt := range tests {
		got := ErrorPresenter(context.Background(), tt.err)
		if got.Message != "request failed" {
			t.Fatalf("message leaked: %q", got.Message)
		}
		if got.Extensions["code"] != tt.code {
			t.Fatalf("code = %v, want %s", got.Extensions["code"], tt.code)
		}
		if got.Extensions["correlationId"] == "" {
			t.Fatal("missing correlation id")
		}
		if _, ok := got.Extensions["params"].(map[string]any); !ok {
			t.Fatal("missing params object")
		}
	}
}
