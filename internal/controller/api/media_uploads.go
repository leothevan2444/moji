package api

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"
	"strings"

	"github.com/google/uuid"
	"github.com/leothevan2444/moji/internal/downloader"
	"github.com/leothevan2444/moji/internal/logging"
	"github.com/leothevan2444/moji/internal/taskruntime"
	"github.com/leothevan2444/moji/internal/torrentguard"
)

type MediaUploadService interface {
	CreateMediaUploadSession(ctx context.Context, taskID string, req taskruntime.CreateMediaUploadRequest) (*taskruntime.MediaUploadSession, error)
	WriteMediaUploadChunk(ctx context.Context, taskID, sessionID string, fileIndex int, offset int64, body io.Reader) (*taskruntime.MediaUploadFileState, error)
	CommitMediaUpload(ctx context.Context, taskID, sessionID string) (*taskruntime.Task, error)
	CancelMediaUpload(ctx context.Context, taskID, sessionID string) error
}

func WithMediaUploads(service MediaUploadService) Option {
	return func(h *Handler) {
		h.mediaUploads = service
	}
}

type uploadErrorResponse struct {
	Code          string `json:"code"`
	Message       string `json:"message"`
	CorrelationID string `json:"correlationId"`
}

type commitMediaUploadResponse struct {
	ID             string `json:"id"`
	Stage          string `json:"stage"`
	StageStatus    string `json:"stageStatus"`
	Revision       int64  `json:"revision"`
	SourcingMode   string `json:"sourcingMode"`
	RestartPending bool   `json:"restartPending"`
}

func (h *Handler) handleCreateMediaUpload(w http.ResponseWriter, r *http.Request) {
	taskID := strings.TrimSpace(r.PathValue("id"))
	if taskID == "" {
		writeUploadError(w, http.StatusBadRequest, "INVALID_TASK_ID", "task id is required", nil)
		return
	}
	var req taskruntime.CreateMediaUploadRequest
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&req); err != nil {
		writeUploadError(w, http.StatusBadRequest, "MEDIA_UPLOAD_INVALID_FILES", "invalid upload session payload", err)
		return
	}
	session, err := h.mediaUploads.CreateMediaUploadSession(r.Context(), taskID, req)
	if err != nil {
		writeMappedUploadError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, session)
}

func (h *Handler) handleWriteMediaUploadChunk(w http.ResponseWriter, r *http.Request) {
	taskID := strings.TrimSpace(r.PathValue("id"))
	sessionID := strings.TrimSpace(r.PathValue("sessionId"))
	index, err := strconv.Atoi(strings.TrimSpace(r.PathValue("index")))
	if err != nil || index < 0 {
		writeUploadError(w, http.StatusBadRequest, "MEDIA_UPLOAD_INVALID_FILES", "invalid file index", err)
		return
	}
	offset, ok := parseUploadOffset(r)
	if !ok {
		writeUploadError(w, http.StatusBadRequest, "MEDIA_UPLOAD_OFFSET_MISMATCH", "valid Content-Range or X-Upload-Offset header is required", nil)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, taskruntime.MaxMediaUploadChunkSize+4096)
	state, err := h.mediaUploads.WriteMediaUploadChunk(r.Context(), taskID, sessionID, index, offset, r.Body)
	if err != nil {
		writeMappedUploadError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, state)
}

func (h *Handler) handleCommitMediaUpload(w http.ResponseWriter, r *http.Request) {
	taskID := strings.TrimSpace(r.PathValue("id"))
	sessionID := strings.TrimSpace(r.PathValue("sessionId"))
	task, err := h.mediaUploads.CommitMediaUpload(r.Context(), taskID, sessionID)
	if err != nil {
		writeMappedUploadError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, commitMediaUploadResponse{
		ID:             task.ID,
		Stage:          string(task.Stage),
		StageStatus:    string(task.StageStatus),
		Revision:       task.Revision,
		SourcingMode:   task.SourcingMode,
		RestartPending: task.RestartStateJSON != "",
	})
}

func (h *Handler) handleCancelMediaUpload(w http.ResponseWriter, r *http.Request) {
	taskID := strings.TrimSpace(r.PathValue("id"))
	sessionID := strings.TrimSpace(r.PathValue("sessionId"))
	if err := h.mediaUploads.CancelMediaUpload(r.Context(), taskID, sessionID); err != nil {
		writeMappedUploadError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func parseUploadOffset(r *http.Request) (int64, bool) {
	rangeHeader := strings.TrimSpace(r.Header.Get("Content-Range"))
	offsetHeader := strings.TrimSpace(r.Header.Get("X-Upload-Offset"))
	var rangeOffset int64
	hasRange := false
	if rangeHeader != "" {
		if !strings.HasPrefix(strings.ToLower(rangeHeader), "bytes ") {
			return 0, false
		}
		spec := strings.TrimSpace(rangeHeader[len("bytes "):])
		parts := strings.SplitN(spec, "/", 2)
		if len(parts) != 2 {
			return 0, false
		}
		bounds := strings.SplitN(parts[0], "-", 2)
		if len(bounds) != 2 {
			return 0, false
		}
		start, err1 := strconv.ParseInt(strings.TrimSpace(bounds[0]), 10, 64)
		end, err2 := strconv.ParseInt(strings.TrimSpace(bounds[1]), 10, 64)
		total, err3 := strconv.ParseInt(strings.TrimSpace(parts[1]), 10, 64)
		if err1 != nil || err2 != nil || err3 != nil || start < 0 || end < start || end >= total {
			return 0, false
		}
		if (end - start + 1) > taskruntime.MaxMediaUploadChunkSize {
			return 0, false
		}
		rangeOffset = start
		hasRange = true
	}
	var headerOffset int64
	hasHeader := false
	if offsetHeader != "" {
		parsed, err := strconv.ParseInt(offsetHeader, 10, 64)
		if err != nil || parsed < 0 {
			return 0, false
		}
		headerOffset = parsed
		hasHeader = true
	}
	if hasRange && hasHeader && rangeOffset != headerOffset {
		return 0, false
	}
	if hasRange {
		return rangeOffset, true
	}
	if hasHeader {
		return headerOffset, true
	}
	return 0, false
}

func writeMappedUploadError(w http.ResponseWriter, err error) {
	var block *torrentguard.Block
	switch {
	case errors.Is(err, taskruntime.ErrTaskNotFound):
		writeUploadError(w, http.StatusNotFound, "TASK_NOT_FOUND", "task not found", err)
	case errors.Is(err, taskruntime.ErrMediaUploadSessionNotFound):
		writeUploadError(w, http.StatusNotFound, "MEDIA_UPLOAD_SESSION_NOT_FOUND", "upload session not found", err)
	case errors.Is(err, taskruntime.ErrTaskRevisionConflict):
		writeUploadError(w, http.StatusConflict, "TASK_REVISION_CONFLICT", "task state changed since it was read", err)
	case errors.Is(err, taskruntime.ErrMediaUploadUnavailable):
		writeUploadError(w, http.StatusConflict, "MEDIA_UPLOAD_UNAVAILABLE", "task cannot accept uploaded media in its current stage", err)
	case errors.Is(err, taskruntime.ErrRestartCleanup):
		writeUploadError(w, http.StatusConflict, "TASK_RESTART_CLEANUP_PENDING", "existing torrent cleanup is incomplete", err)
	case errors.Is(err, taskruntime.ErrRestartUnavailable):
		writeUploadError(w, http.StatusConflict, "TASK_RESTART_UNAVAILABLE", "task cannot replace active files", err)
	case errors.Is(err, downloader.ErrUnsafeFiles), errors.As(err, &block):
		writeUploadError(w, http.StatusConflict, "TORRENT_FILES_PROTECTED", "torrent files are shared with another torrent", err)
	case errors.Is(err, taskruntime.ErrMediaUploadRootNotConfigured):
		writeUploadError(w, http.StatusBadRequest, "MEDIA_UPLOAD_ROOT_NOT_CONFIGURED", "Moji download root is not configured", err)
	case errors.Is(err, taskruntime.ErrMediaUploadInvalidFiles):
		writeUploadError(w, http.StatusBadRequest, "MEDIA_UPLOAD_INVALID_FILES", err.Error(), err)
	case errors.Is(err, taskruntime.ErrMediaUploadOffsetMismatch):
		writeUploadError(w, http.StatusBadRequest, "MEDIA_UPLOAD_OFFSET_MISMATCH", "upload chunk offset mismatch", err)
	case errors.Is(err, taskruntime.ErrMediaUploadIncomplete):
		writeUploadError(w, http.StatusBadRequest, "MEDIA_UPLOAD_INCOMPLETE", "uploaded files are incomplete", err)
	case errors.Is(err, taskruntime.ErrInsufficientDiskSpace):
		writeUploadError(w, http.StatusInsufficientStorage, "INSUFFICIENT_DISK_SPACE", "insufficient disk space for media upload", err)
	default:
		writeUploadError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "media upload failed", err)
	}
}

func writeUploadError(w http.ResponseWriter, status int, code, message string, err error) {
	correlationID := uuid.NewString()
	if err != nil {
		logging.Errorf("api media upload failed correlation_id=%s code=%s: %v", correlationID, code, err)
	}
	writeJSON(w, status, uploadErrorResponse{
		Code:          code,
		Message:       message,
		CorrelationID: correlationID,
	})
}
