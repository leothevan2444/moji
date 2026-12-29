package taskruntime

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/leothevan2444/moji/internal/indexer"
	"github.com/leothevan2444/moji/internal/indexerdefs"
	"github.com/leothevan2444/moji/internal/logging"
	"github.com/leothevan2444/moji/internal/resourceselection"
	"github.com/leothevan2444/moji/pkg/qbittorrent"
)

var (
	ErrReportCandidateInvalid = errors.New("selection report candidate reference is invalid")
	ErrReportCandidateExpired = errors.New("selection report candidate has expired")
)

type reportReplacement struct {
	Candidate Candidate
	Torrent   []byte
}

func (t *Task) CanSelectReportCandidate() bool {
	if t.RestartStateJSON != "" || t.Progress >= 1 || t.Code == "" || t.MojiTransferPath != "" || t.StashScanPath != "" || t.DownloadCompletedAt != nil || len(t.StashSceneIDs()) != 0 {
		return false
	}
	return t.Stage == TaskStageDownloading && t.StageStatus != TaskStageStatusDone || t.Stage == TaskStageSourcing && eligibleIndexedChoice(t)
}

func ReportCandidateReason(e resourceselection.Evaluation) string {
	if slices.Contains(e.Reasons, TaskStageErrorCandidateUnverified) || slices.Contains(e.Reasons, "IDENTITY_MISMATCH") {
		return "IDENTITY"
	}
	if e.ID == "" {
		return "MISSING"
	}
	return ""
}

func (s *Service) SelectTaskReportCandidate(ctx context.Context, id, reportID, candidateID string, revision int64) (*Task, error) {
	if id == "" || reportID == "" || candidateID == "" || revision < 1 {
		return nil, ErrInvalidTorrentInput
	}
	unlock := s.lockTask(id)
	defer unlock()
	t, err := s.store.Find(ctx, id)
	if err != nil {
		return nil, err
	}
	if t == nil {
		return nil, ErrSourcingUnavailable
	}
	report, err := DecodeSelectionReport(t.SelectionReportJSON)
	if err != nil || report.Version != SelectionReportVersion || report.ID != reportID || report.End == "USER_SELECTED" {
		return nil, ErrTaskRevisionConflict
	}
	if revision != t.Revision {
		if t.SelectedResourceID == candidateID && revision < t.Revision {
			return t, nil
		}
		return nil, ErrTaskRevisionConflict
	}
	if !t.CanSelectReportCandidate() {
		return nil, ErrSourcingUnavailable
	}
	i := slices.IndexFunc(report.Candidates, func(e resourceselection.Evaluation) bool { return e.ID == candidateID })
	if i < 0 || ReportCandidateReason(report.Candidates[i]) != "" {
		return nil, ErrSourcingUnavailable
	}
	if t.Candidate.Source != nil && t.Candidate.Source.ResourceID == candidateID && t.Stage == TaskStageDownloading {
		return nil, ErrDuplicateTorrentTask
	}
	store, ok := s.store.(reportStore)
	if !ok {
		return nil, ErrSourcingUnavailable
	}
	ref, err := store.reportRef(ctx, id, reportID, candidateID)
	if err != nil {
		switch {
		case errors.Is(err, indexer.ErrExpired):
			logging.Warnf(
				"taskruntime: report candidate unavailable task=%s report=%s candidate=%s code=%s reason=report_ref_expired",
				id, reportID, candidateID, indexer.ErrorCode(err),
			)
			return nil, fmt.Errorf("%w: %w", ErrReportCandidateExpired, err)
		case errors.Is(err, indexer.ErrReference):
			logging.Warnf(
				"taskruntime: report candidate unavailable task=%s report=%s candidate=%s code=%s reason=%s",
				id, reportID, candidateID, indexer.ErrorCode(err), reportFetchFailureReason(err),
			)
			return nil, fmt.Errorf("%w: %w", ErrReportCandidateInvalid, err)
		default:
			return nil, err
		}
	}
	fetcher, ok := s.resourceAccess.(interface {
		FetchReportResource(context.Context, indexer.ResourceRef) (indexer.Artifact, string, error)
	})
	if !ok {
		return nil, ErrSourcingUnavailable
	}
	fetchCtx := indexer.WithDiagnosticContext(ctx, indexer.DiagnosticContext{Trigger: "SELECTED", TaskID: id, Code: t.Code})
	artifact, name, err := fetcher.FetchReportResource(fetchCtx, ref)
	if err != nil {
		logging.Warnf(
			"taskruntime: acquire report resource failed task=%s report=%s candidate=%s instance=%s code=%s reason=%s",
			id, reportID, candidateID, ref.InstanceID, indexer.ErrorCode(err), reportFetchFailureReason(err),
		)
		return nil, classifyReportFetchError(err)
	}
	row := indexer.SelectionFromRelease(indexer.Release{Resource: ref, Title: ref.Locator.Title, InstanceName: name, InfoHash: ref.Locator.InfoHash})
	c := candidateFromSearchResult(row)
	facts := report.Candidates[i].Facts
	c.Size, c.Seeders = facts.Size, facts.Seeders
	if c.Title == "" {
		c.Title = facts.Title
	}
	target := &reportReplacement{Candidate: c, Torrent: artifact.TorrentBytes}
	switch {
	case len(target.Torrent) > 0 && len(target.Torrent) <= MaxTorrentBytes && artifact.Magnet == "":
		metadata, err := parseTorrentMetadata(target.Torrent)
		if err != nil {
			return nil, ErrInvalidTorrentInput
		}
		prepared, err := prepareTorrentFile(t.Code, c, metadata)
		if err != nil {
			return nil, err
		}
		target.Candidate = prepared.candidate
	case len(target.Torrent) == 0 && normalizeMagnetURI(artifact.Magnet) != "":
		if _, err = s.prepareTorrent(ctx, t.Code, c, artifact.Magnet); err != nil {
			return nil, err
		}
		hash := normalizeInfoHash(infoHashFromMagnet(artifact.Magnet))
		if hash == "" || (c.InfoHash != "" && normalizeInfoHash(c.InfoHash) != hash) {
			return nil, ErrInvalidTorrentInput
		}
		target.Candidate.InfoHash = hash
		target.Candidate.MagnetURI = artifact.Magnet
	default:
		return nil, ErrInvalidTorrentInput
	}
	identity := torrentIdentityFromCandidate(target.Candidate, "")
	if identity.InfoHash == "" || (t.Stage == TaskStageDownloading && identity.InfoHash == normalizeInfoHash(restartTorrentHash(t))) {
		return nil, ErrDuplicateTorrentTask
	}
	if err = s.ensureTaskIdentityAvailable(ctx, id, identity); err != nil {
		return nil, err
	}
	hashes := []string{strings.ToLower(identity.InfoHash)}
	if old := restartTorrentHash(t); old != "" {
		hashes = append(hashes, strings.ToLower(old))
	}
	torrents, err := s.qbt.GetTorrentList(ctx, &qbittorrent.TorrentListOptions{Hashes: hashes})
	if err != nil {
		return nil, err
	}
	oldPresent := false
	for _, torrent := range torrents {
		if strings.EqualFold(torrent.Hash, identity.InfoHash) {
			return nil, ErrDuplicateTorrentTask
		}
		if strings.EqualFold(torrent.Hash, restartTorrentHash(t)) {
			oldPresent = true
			if torrent.Progress >= 1 {
				return nil, ErrSourcingUnavailable
			}
		}
	}
	if s.libraryCodeChecker != nil {
		exists, err := s.libraryCodeChecker.HasCode(ctx, t.Code)
		if err != nil {
			return nil, candidateError(TaskStageErrorLibraryCheck, "unable to check Stash library")
		}
		if exists {
			return nil, ErrDuplicateLibraryCode
		}
	}
	// A queued choice can have a verified hash before qB has seen it.
	// guardSubmission checks for an unresolved add in the same core write.
	if t.Stage == TaskStageDownloading && restartTorrentHash(t) != "" && (oldPresent || t.SourcingCompletedAt != nil || t.TorrentHash != "" || t.ContentPath != "" || t.MojiSourcePath != "") {
		return s.restartWithTarget(ctx, t, nil, target)
	}
	if t.ContentPath != "" || t.MojiSourcePath != "" {
		return nil, ErrSourcingUnavailable
	}
	t.Generation++
	next := s.resetForSourcing(t)
	next.SelectionReportJSON = t.SelectionReportJSON
	return s.commitReportChoice(ctx, next, target)
}

func reportFetchFailureReason(err error) string {
	if reason := indexer.ReferenceInvalidReason(err); reason != "" {
		return reason
	}
	switch {
	case errors.Is(err, indexer.ErrReference):
		return "reference_invalid"
	case errors.Is(err, indexer.ErrExpired):
		return "expired"
	case errors.Is(err, indexer.ErrCatalogNotLoaded):
		return "catalog_not_loaded"
	case errors.Is(err, indexer.ErrNotConfigured):
		return "not_configured"
	case errors.Is(err, indexer.ErrInvalidScope):
		return "invalid_scope"
	case errors.Is(err, indexer.ErrInvalidQuery):
		return "invalid_query"
	case errors.Is(err, indexer.ErrInvalidSettings):
		return "invalid_settings"
	case errors.Is(err, indexer.ErrUnsupported):
		return "unsupported"
	case errors.Is(err, indexer.ErrIncomplete):
		return "incomplete"
	case errors.Is(err, indexerdefs.ErrNotInstalled),
		errors.Is(err, indexerdefs.ErrUnavailable),
		errors.Is(err, indexerdefs.ErrInvalidBundle),
		errors.Is(err, indexerdefs.ErrIncompatible):
		return "definition_unavailable"
	case errors.Is(err, indexer.ErrAuthentication):
		return "authentication_failed"
	case errors.Is(err, indexer.ErrChallenge):
		return "challenge_required"
	case errors.Is(err, indexer.ErrCoolingDown):
		return "cooling_down"
	case errors.Is(err, indexer.ErrBusy):
		return "busy"
	case errors.Is(err, indexer.ErrTransport):
		return "transport_failed"
	case errors.Is(err, indexer.ErrUnsafeURL):
		return "unsafe_url"
	case errors.Is(err, indexer.ErrResponseBudget):
		return "response_budget_exceeded"
	case errors.Is(err, indexer.ErrSolver):
		return "solver_failed"
	case errors.Is(err, indexer.ErrStateUnavailable):
		return "state_unavailable"
	case errors.Is(err, indexer.ErrTimeout), errors.Is(err, context.DeadlineExceeded):
		return "timeout"
	case errors.Is(err, indexer.ErrCancelled), errors.Is(err, context.Canceled):
		return "cancelled"
	default:
		return "fetch_failed"
	}
}

func classifyReportFetchError(err error) error {
	if indexer.ReferenceInvalidReason(err) == "invalid_artifact" {
		return candidateError(TaskStageErrorTorrentMetadata, "unable to acquire report resource")
	}
	switch {
	case errors.Is(err, indexer.ErrReference):
		return fmt.Errorf("%w: %w", ErrReportCandidateInvalid, err)
	case errors.Is(err, indexer.ErrExpired):
		return fmt.Errorf("%w: %w", ErrReportCandidateExpired, err)
	case errors.Is(err, context.DeadlineExceeded):
		return fmt.Errorf("%w: %w", indexer.ErrTimeout, err)
	case errors.Is(err, context.Canceled):
		return fmt.Errorf("%w: %w", indexer.ErrCancelled, err)
	case errors.Is(err, indexer.ErrCatalogNotLoaded),
		errors.Is(err, indexer.ErrNotConfigured),
		errors.Is(err, indexer.ErrInvalidScope),
		errors.Is(err, indexer.ErrInvalidQuery),
		errors.Is(err, indexer.ErrInvalidSettings),
		errors.Is(err, indexer.ErrUnsupported),
		errors.Is(err, indexer.ErrIncomplete),
		errors.Is(err, indexerdefs.ErrNotInstalled),
		errors.Is(err, indexerdefs.ErrUnavailable),
		errors.Is(err, indexerdefs.ErrInvalidBundle),
		errors.Is(err, indexerdefs.ErrIncompatible),
		errors.Is(err, indexer.ErrAuthentication),
		errors.Is(err, indexer.ErrChallenge),
		errors.Is(err, indexer.ErrCoolingDown),
		errors.Is(err, indexer.ErrBusy),
		errors.Is(err, indexer.ErrTransport),
		errors.Is(err, indexer.ErrUnsafeURL),
		errors.Is(err, indexer.ErrResponseBudget),
		errors.Is(err, indexer.ErrSolver),
		errors.Is(err, indexer.ErrStateUnavailable),
		errors.Is(err, indexer.ErrTimeout),
		errors.Is(err, indexer.ErrCancelled):
		return err
	default:
		return candidateError(TaskStageErrorTorrentMetadata, "unable to acquire report resource")
	}
}

func (s *Service) commitReportChoice(ctx context.Context, next *Task, target *reportReplacement) (*Task, error) {
	if target.Candidate.Source == nil {
		return nil, ErrInvalidTorrentInput
	}
	if err := ensureSourcingRequest(next); err != nil {
		return nil, err
	}
	next.Candidate = target.Candidate
	next.SelectedResourceID = target.Candidate.Source.ResourceID
	next.TorrentURL = firstNonEmpty([]string{target.Candidate.MagnetURI, target.Candidate.Link})
	next.TorrentFileData = target.Torrent
	next.TorrentIdentityHash = target.Candidate.InfoHash
	next.TorrentIdentityMagnet = normalizeMagnetURI(target.Candidate.MagnetURI)
	next.SourcingMode = "USER_SELECTED"
	next.ResourceConfirmed = true
	setTaskStage(next, TaskStageDownloading, TaskStageStatusPending)
	if err := s.store.Update(ctx, next); err != nil {
		return nil, err
	}
	s.wakeSourcing()
	return next, nil
}

func (s *Service) resumeReportChoices(ctx context.Context) {
	err := walkTaskWork(ctx, s.store, "REPORT_REPLACEMENT", func(header *Task) error {
		if header.StageErrorCode != TaskStageErrorRestartPending {
			return nil
		}
		unlock := s.lockTask(header.ID)
		defer unlock()
		task, err := s.store.Find(ctx, header.ID)
		if err != nil {
			return err
		}
		if task == nil || !hasPendingRestartTarget(task) {
			return nil
		}
		work, cancel := context.WithTimeout(ctx, 30*time.Second)
		defer cancel()
		if _, err = s.restartTaskSourcingLocked(work, task, nil); err != nil {
			logging.Warnf("taskruntime: report replacement pending task=%s: %v", header.ID, err)
		}
		return nil
	})
	if err != nil && ctx.Err() == nil {
		logging.Warnf("taskruntime: could not scan pending report replacements")
	}
}

func hasPendingRestartTarget(t *Task) bool {
	if t == nil || t.RestartStateJSON == "" {
		return false
	}
	var state restartState
	if json.Unmarshal([]byte(t.RestartStateJSON), &state) != nil {
		return false
	}
	return (state.Replacement != nil && state.Replacement.Candidate.InfoHash != "") ||
		state.ManualReplacement != nil ||
		state.UploadedMedia != nil
}

func replacementHash(t *Task) string {
	var state struct {
		Replacement       *struct{ Candidate struct{ InfoHash string } }
		ManualReplacement *struct{ Candidate struct{ InfoHash string } }
	}
	if t.RestartStateJSON != "" && json.Unmarshal([]byte(t.RestartStateJSON), &state) == nil {
		if state.Replacement != nil && state.Replacement.Candidate.InfoHash != "" {
			return state.Replacement.Candidate.InfoHash
		}
		if state.ManualReplacement != nil {
			return state.ManualReplacement.Candidate.InfoHash
		}
	}
	return ""
}
