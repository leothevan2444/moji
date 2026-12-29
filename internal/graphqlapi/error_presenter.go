package graphqlapi

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/99designs/gqlgen/graphql"
	"github.com/99designs/gqlgen/graphql/handler"
	"github.com/99designs/gqlgen/graphql/handler/extension"
	"github.com/99designs/gqlgen/graphql/handler/lru"
	"github.com/99designs/gqlgen/graphql/handler/transport"
	"github.com/google/uuid"
	"github.com/gorilla/websocket"
	"github.com/leothevan2444/moji/internal/access"
	"github.com/leothevan2444/moji/internal/config"
	"github.com/leothevan2444/moji/internal/downloader"
	"github.com/leothevan2444/moji/internal/film"
	"github.com/leothevan2444/moji/internal/indexer"
	"github.com/leothevan2444/moji/internal/indexerdefs"
	"github.com/leothevan2444/moji/internal/performer"
	"github.com/leothevan2444/moji/internal/releasedate"
	"github.com/leothevan2444/moji/internal/subscription"
	"github.com/leothevan2444/moji/internal/taskruntime"
	"github.com/leothevan2444/moji/internal/torrentguard"
	"github.com/leothevan2444/moji/internal/torrentsearch"
	"github.com/vektah/gqlparser/v2/ast"
	"github.com/vektah/gqlparser/v2/gqlerror"
)

const (
	ErrorDuplicateTorrentTask        = "DUPLICATE_TORRENT_TASK"
	ErrorDuplicateCodeTask           = "DUPLICATE_CODE_TASK"
	ErrorDuplicateLibraryCode        = "DUPLICATE_LIBRARY_CODE"
	ErrorTaskCodeRequired            = "TASK_CODE_REQUIRED"
	ErrorTrackerNotConfigured        = "TRACKER_NOT_CONFIGURED"
	ErrorDownloaderDisabled          = "DOWNLOADER_NOT_CONFIGURED"
	ErrorStashNotConfigured          = "STASH_NOT_CONFIGURED"
	ErrorScanPathRequired            = "SCAN_PATH_REQUIRED"
	ErrorTransferPathFailed          = "TRANSFER_PATH_FAILED"
	ErrorStashScanFailed             = "STASH_SCAN_FAILED"
	ErrorNoTorrentCandidate          = "NO_TORRENT_CANDIDATE"
	ErrorTorrentURLRequired          = "TORRENT_URL_REQUIRED"
	ErrorAddTorrentFailed            = "ADD_TORRENT_FAILED"
	ErrorInternal                    = "INTERNAL_ERROR"
	ErrorTaskBatchEmpty              = "TASK_BATCH_EMPTY"
	ErrorTaskBatchTooLarge           = "TASK_BATCH_TOO_LARGE"
	ErrorPerformerBatchEmpty         = "PERFORMER_BATCH_EMPTY"
	ErrorPerformerBatchTooLarge      = "PERFORMER_BATCH_TOO_LARGE"
	ErrorPerformerSceneBatchEmpty    = "PERFORMER_SCENE_BATCH_EMPTY"
	ErrorPerformerSceneBatchTooLarge = "PERFORMER_SCENE_BATCH_TOO_LARGE"
	ErrorStatsRangeInvalid           = "STATS_RANGE_INVALID"
)

var errStatsRangeInvalid = errors.New("stats range must be 7, 30, or 90 days")

// ConfigureGraphQLServer installs the production error contract in one place.
func ConfigureGraphQLServer(server *handler.Server) {
	server.SetErrorPresenter(ErrorPresenter)
}

func NewGraphQLServer(schema graphql.ExecutableSchema, guards ...*access.Service) *handler.Server {
	server := handler.New(schema)
	checkOrigin := SameOriginWebSocketRequest
	var init transport.WebsocketInitFunc
	if len(guards) > 0 && guards[0] != nil {
		guard := guards[0]
		checkOrigin = guard.OriginAllowed
		init = func(ctx context.Context, payload transport.InitPayload) (context.Context, *transport.InitPayload, error) {
			next, err := guard.WebSocketContext(ctx, payload)
			return next, nil, err
		}
	}
	server.AddTransport(transport.Websocket{
		InitFunc:              init,
		InitTimeout:           10 * time.Second,
		KeepAlivePingInterval: 10 * time.Second,
		Upgrader:              websocket.Upgrader{CheckOrigin: checkOrigin},
		ErrorFunc: func(_ context.Context, err error) {
			slog.Warn("graphql websocket transport error", "error", err)
		},
		CloseFunc: func(_ context.Context, code int) {
			slog.Info("graphql websocket connection closed", "code", code)
		},
	})
	server.AddTransport(transport.Options{})
	server.AddTransport(transport.GET{})
	server.AddTransport(transport.POST{})
	server.AddTransport(transport.MultipartForm{MaxUploadSize: 9 << 20, MaxMemory: 1 << 20})
	server.SetQueryCache(lru.New[*ast.QueryDocument](1000))
	server.Use(extension.Introspection{})
	server.Use(extension.AutomaticPersistedQuery{Cache: lru.New[string](100)})
	ConfigureGraphQLServer(server)
	return server
}

func SameOriginWebSocketRequest(request *http.Request) bool {
	origin := strings.TrimSpace(request.Header.Get("Origin"))
	if origin == "" {
		return true
	}
	parsed, err := url.Parse(origin)
	if err != nil || parsed.Host == "" {
		return false
	}
	return strings.EqualFold(parsed.Host, request.Host)
}

// ErrorPresenter exposes stable machine-readable codes while keeping root
// causes in server logs. User-facing clients should localize extensions.code.
func ErrorPresenter(ctx context.Context, err error) *gqlerror.Error {
	presented := graphql.DefaultErrorPresenter(ctx, err)
	code := classifyError(err)
	correlationID := uuid.NewString()

	slog.ErrorContext(ctx, "graphql request failed", "correlation_id", correlationID, "code", code, "error", err)
	presented.Message = "request failed"
	presented.Extensions = map[string]any{
		"code":          code,
		"params":        errorParams(err),
		"correlationId": correlationID,
	}
	return presented
}

func classifyError(err error) string {
	var searchFailure *localSearchError
	if errors.As(err, &searchFailure) {
		return "LOCAL_SEARCH_UNAVAILABLE"
	}
	for _, known := range []error{film.ErrRequired, film.ErrChanged, film.ErrResourceConfirmation} {
		if errors.Is(err, known) {
			return known.Error()
		}
	}
	switch {
	case errors.Is(err, taskruntime.ErrReportCandidateInvalid):
		return "REPORT_CANDIDATE_INVALID"
	case errors.Is(err, taskruntime.ErrReportCandidateExpired):
		return "REPORT_CANDIDATE_EXPIRED"
	}
	for _, known := range []error{torrentsearch.ErrTaskScope, torrentsearch.ErrExpired, torrentsearch.ErrBusy, torrentsearch.ErrInvalid, torrentsearch.ErrNotRunning, config.ErrConfigRevision, indexerdefs.ErrNotInstalled, indexerdefs.ErrBusy, indexerdefs.ErrConflict, indexerdefs.ErrInvalidBundle, indexerdefs.ErrIncompatible, indexerdefs.ErrUnavailable, indexerdefs.ErrNotRunning, indexerdefs.ErrNoPrevious, indexerdefs.ErrBudget, indexerdefs.ErrSource, indexerdefs.ErrJobTerminal, indexerdefs.ErrCancelling, indexer.ErrCatalogNotLoaded, indexer.ErrNotConfigured, indexer.ErrInvalidScope, indexer.ErrInvalidQuery, indexer.ErrInvalidSettings, indexer.ErrUnsupported, indexer.ErrReference, indexer.ErrExpired, indexer.ErrIncomplete, indexer.ErrBusy, indexer.ErrCoolingDown, indexer.ErrStateUnavailable, indexer.ErrTransport, indexer.ErrUnsafeURL, indexer.ErrResponseBudget, indexer.ErrAuthentication, indexer.ErrSolver, indexer.ErrChallenge, indexer.ErrTimeout, indexer.ErrCancelled} {
		if errors.Is(err, known) {
			return known.Error()
		}
	}
	var checkConflict *subscription.CheckConflictError
	if errors.As(err, &checkConflict) {
		return "SUBSCRIPTION_CHECK_IN_PROGRESS"
	}
	switch code := taskruntime.SourcingValidationErrorCode(err); code {
	case taskruntime.TaskStageErrorCandidateMismatch, taskruntime.TaskStageErrorCandidateUnverified, taskruntime.TaskStageErrorTorrentMetadata:
		return code
	}
	switch {
	case errors.Is(err, errStatsRangeInvalid):
		return ErrorStatsRangeInvalid
	case errors.Is(err, access.ErrKeyNotFound):
		return "API_KEY_NOT_FOUND"
	case errors.Is(err, config.ErrInvalidSettings):
		return "SETTINGS_INVALID"
	case errors.Is(err, downloader.ErrObservationPending):
		return "TORRENT_COMMAND_UNCONFIRMED"
	case errors.Is(err, downloader.ErrInvalidPreferences):
		return "DOWNLOADER_PREFERENCES_INVALID"
	case errors.Is(err, downloader.ErrPiecesUnavailable):
		return "TORRENT_PIECES_UNAVAILABLE"
	case errors.Is(err, downloader.ErrPreferencesUnavailable):
		return "DOWNLOADER_PREFERENCES_UNAVAILABLE"
	case errors.Is(err, downloader.ErrInvalidPolicy):
		return "DOWNLOADER_POLICY_INVALID"
	case errors.Is(err, downloader.ErrInvalidLimit):
		return "DOWNLOADER_LIMIT_INVALID"
	case errors.Is(err, downloader.ErrNotFound):
		return "TORRENT_NOT_FOUND"
	case errors.Is(err, taskruntime.ErrManagementTagMissing):
		return "TORRENT_MANAGEMENT_TAG_MISSING"
	case errors.Is(err, downloader.ErrUnassociatedTorrent):
		return "TORRENT_UNASSOCIATED"
	case errors.Is(err, downloader.ErrAssociationConflict):
		return "TORRENT_ASSOCIATION_CONFLICT"
	case errors.Is(err, downloader.ErrIngestActive):
		return "TORRENT_INGEST_ACTIVE"
	case errors.Is(err, downloader.ErrUnsafeFiles), hasFileBlock(err):
		return "TORRENT_FILES_PROTECTED"
	case errors.Is(err, releasedate.ErrNotReleased):
		return "RELEASE_NOT_AVAILABLE"
	case errors.Is(err, taskruntime.ErrInvalidTorrentInput):
		return "INVALID_TORRENT_INPUT"
	case errors.Is(err, taskruntime.ErrSubmissionUncertain):
		return "TASK_SUBMISSION_UNCERTAIN"
	case errors.Is(err, taskruntime.ErrTaskRevisionConflict):
		return "TASK_REVISION_CONFLICT"
	case errors.Is(err, taskruntime.ErrSourcingUnavailable):
		return "SOURCING_TASK_UNAVAILABLE"
	case errors.Is(err, taskruntime.ErrDuplicateTorrentTask):
		return ErrorDuplicateTorrentTask
	case errors.Is(err, taskruntime.ErrDuplicateCodeTask):
		return ErrorDuplicateCodeTask
	case errors.Is(err, taskruntime.ErrDuplicateLibraryCode):
		return ErrorDuplicateLibraryCode
	case errors.Is(err, taskruntime.ErrTaskCodeRequired):
		return ErrorTaskCodeRequired
	case errors.Is(err, taskruntime.ErrRestartUnavailable):
		return "TASK_RESTART_UNAVAILABLE"
	case errors.Is(err, taskruntime.ErrStashTaskDeletion):
		return "STASH_DELETE_FAILED"
	case errors.Is(err, taskruntime.ErrRestartCleanup):
		return "TASK_RESTART_CLEANUP_PENDING"
	case errors.Is(err, taskruntime.ErrTaskBatchEmpty):
		return ErrorTaskBatchEmpty
	case errors.Is(err, taskruntime.ErrTaskBatchTooLarge):
		return ErrorTaskBatchTooLarge
	case errors.Is(err, subscription.ErrPerformerBatchEmpty):
		return ErrorPerformerBatchEmpty
	case errors.Is(err, subscription.ErrPerformerBatchTooLarge):
		return ErrorPerformerBatchTooLarge
	case errors.Is(err, performer.ErrQueueSceneBatchEmpty):
		return ErrorPerformerSceneBatchEmpty
	case errors.Is(err, performer.ErrQueueSceneBatchTooLarge):
		return ErrorPerformerSceneBatchTooLarge
	}
	message := strings.ToLower(err.Error())
	switch {
	case strings.Contains(message, "tracker is not configured"):
		return ErrorTrackerNotConfigured
	case strings.Contains(message, "qbittorrent client is required"), strings.Contains(message, "qbittorrent client is not configured"):
		return ErrorDownloaderDisabled
	case strings.Contains(message, "stash client is required"), strings.Contains(message, "stash client is not configured"):
		return ErrorStashNotConfigured
	case strings.Contains(message, "at least one scan path is required"):
		return ErrorScanPathRequired
	case strings.Contains(message, "resolve qb relative path failed"), strings.Contains(message, "build moji transfer source path failed"), strings.Contains(message, "build moji transfer target path failed"):
		return ErrorTransferPathFailed
	case strings.Contains(message, "trigger stash scan"), strings.Contains(message, "build stash scan path failed"):
		return ErrorStashScanFailed
	case strings.Contains(message, "no downloadable torrent candidate found"):
		return ErrorNoTorrentCandidate
	case strings.Contains(message, "torrent url is required"):
		return ErrorTorrentURLRequired
	case strings.Contains(message, "add torrent"):
		return ErrorAddTorrentFailed
	default:
		return ErrorInternal
	}
}

func errorParams(err error) map[string]any {
	var block *torrentguard.Block
	if errors.As(err, &block) {
		return map[string]any{"reason": block.Reason, "targetHash": block.TargetHash, "otherHash": block.OtherHash}
	}
	// Params are deliberately conservative: never expose paths, URLs, upstream
	// responses, credentials, or raw SQL details to clients.
	return map[string]any{}
}

func hasFileBlock(err error) bool { var block *torrentguard.Block; return errors.As(err, &block) }
