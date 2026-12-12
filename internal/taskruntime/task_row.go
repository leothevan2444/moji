package taskruntime

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/leothevan2444/moji/internal/film"
	"github.com/leothevan2444/moji/internal/storage"
)

const taskSelectSQL = `
SELECT
  film_json, sourcing_mode, resource_confirmed,
  id,
  source,
  code,
  stage,
  stage_status,
  stage_error_code,
  stage_error_message,
  selection_report_json,
  sourcing_request_json,
  restart_state_json,
  torrent_file_data,
  sourcing_last_checked_at, sourcing_next_check_at,
  file_plan_json,
  torrent_url,
  save_path,
  category,
  tags,
  torrent_identity_hash,
  torrent_identity_magnet,
  torrent_hash,
  torrent_name,
  progress,
  qbittorrent_state,
  content_path,
  last_progress_at, sourcing_completed_at, download_completed_at, ingest_completed_at,
  moji_source_path,
  transfer_action,
  moji_transfer_path,
  transfer_error,
  stash_scan_job_id,
  stash_ingest_phase,
  stash_generate_job_id,
  stash_identify_job_id,
  stash_scene_ids_json,
  stash_scene_recovery_count,
  stash_scan_path,
  stash_scan_error,
  stash_scan_hint,
  stash_scan_started_at,
  selected_title,
  selected_tracker,
  selected_info_hash,
  selected_link,
  selected_magnet_uri,
  selected_size,
  selected_seeders,
  selected_peers,
  created_at,
  updated_at
FROM tasks`

type sqliteTaskRow struct {
	FilmReleaseDate         sql.NullString `db:"film_release_date"`
	FilmJSON                sql.NullString `db:"film_json"`
	SourcingMode            string         `db:"sourcing_mode"`
	ResourceConfirmed       bool           `db:"resource_confirmed"`
	SelectedResourceID      sql.NullString `db:"selected_resource_id"`
	IndexerResourceJSON     sql.NullString `db:"indexer_resource_json"`
	IndexerSelectionVersion sql.NullInt64  `db:"indexer_selection_version"`
	SourceEvidenceJSON      sql.NullString `db:"source_evidence_json"`
	CheckpointVersion       int            `db:"checkpoint_version"`
	FilePlanVersion         int            `db:"file_plan_version"`
	Revision                int64          `db:"revision"`
	Generation              int64          `db:"generation"`
	RestartStateJSON        sql.NullString `db:"restart_state_json"`
	TorrentFileData         []byte         `db:"torrent_file_data"`
	SourcingLastCheckedAt   sql.NullString `db:"sourcing_last_checked_at"`
	SourcingNextCheckAt     sql.NullString `db:"sourcing_next_check_at"`
	SelectionReportJSON     sql.NullString `db:"selection_report_json"`
	SourcingRequestJSON     sql.NullString `db:"sourcing_request_json"`
	FilePlanJSON            sql.NullString `db:"file_plan_json"`
	ID                      string         `db:"id"`
	Source                  string         `db:"source"`
	Code                    string         `db:"code"`
	Stage                   string         `db:"stage"`
	StageStatus             string         `db:"stage_status"`
	StageErrorCode          sql.NullString `db:"stage_error_code"`
	StageErrorMessage       sql.NullString `db:"stage_error_message"`
	TorrentURL              string         `db:"torrent_url"`
	SavePath                sql.NullString `db:"save_path"`
	Category                sql.NullString `db:"category"`
	Tags                    sql.NullString `db:"tags"`
	TorrentIdentityHash     sql.NullString `db:"torrent_identity_hash"`
	TorrentIdentityMagnet   sql.NullString `db:"torrent_identity_magnet"`
	TorrentHash             sql.NullString `db:"torrent_hash"`
	TorrentName             sql.NullString `db:"torrent_name"`
	Progress                float64        `db:"progress"`
	QBittorrentState        sql.NullString `db:"qbittorrent_state"`
	ContentPath             sql.NullString `db:"content_path"`
	LastProgressAt          sql.NullString `db:"last_progress_at"`
	SourcingCompletedAt     sql.NullString `db:"sourcing_completed_at"`
	DownloadCompletedAt     sql.NullString `db:"download_completed_at"`
	IngestCompletedAt       sql.NullString `db:"ingest_completed_at"`
	MojiSourcePath          sql.NullString `db:"moji_source_path"`
	TransferAction          sql.NullString `db:"transfer_action"`
	MojiTransferPath        sql.NullString `db:"moji_transfer_path"`
	TransferError           sql.NullString `db:"transfer_error"`
	StashScanJobID          sql.NullString `db:"stash_scan_job_id"`
	StashIngestPhase        sql.NullString `db:"stash_ingest_phase"`
	StashGenerateJobID      sql.NullString `db:"stash_generate_job_id"`
	StashIdentifyJobID      sql.NullString `db:"stash_identify_job_id"`
	StashSceneIDsJSON       sql.NullString `db:"stash_scene_ids_json"`
	StashSceneRecoveryCount int            `db:"stash_scene_recovery_count"`
	StashScanPath           sql.NullString `db:"stash_scan_path"`
	StashScanError          sql.NullString `db:"stash_scan_error"`
	StashScanHint           sql.NullString `db:"stash_scan_hint"`
	StashScanStartedAt      sql.NullString `db:"stash_scan_started_at"`
	SelectedTitle           string         `db:"selected_title"`
	SelectedTracker         string         `db:"selected_tracker"`
	SelectedInfoHash        string         `db:"selected_info_hash"`
	SelectedLink            string         `db:"selected_link"`
	SelectedMagnetURI       string         `db:"selected_magnet_uri"`
	SelectedSize            int64          `db:"selected_size"`
	SelectedSeeders         int            `db:"selected_seeders"`
	SelectedPeers           int            `db:"selected_peers"`
	CreatedAt               string         `db:"created_at"`
	UpdatedAt               string         `db:"updated_at"`
}

func (r sqliteTaskRow) toTask() (*Task, error) {
	var snapshot *film.Snapshot
	if r.FilmJSON.Valid {
		snapshot = &film.Snapshot{}
		if err := json.Unmarshal([]byte(r.FilmJSON.String), snapshot); err != nil {
			return nil, err
		}
	}
	if r.CheckpointVersion > 1 || r.FilePlanVersion > 1 {
		return nil, fmt.Errorf("taskruntime: unsupported checkpoint version for task %q", r.ID)
	}
	task := &Task{filmReleaseDate: nullableStringValue(r.FilmReleaseDate), Film: snapshot, SourcingMode: r.SourcingMode, ResourceConfirmed: r.ResourceConfirmed,
		Revision:                r.Revision,
		Generation:              r.Generation,
		RestartStateJSON:        nullableStringValue(r.RestartStateJSON),
		TorrentFileData:         r.TorrentFileData,
		SourcingRequestJSON:     r.SourcingRequestJSON.String,
		SelectionReportJSON:     r.SelectionReportJSON.String,
		FilePlanJSON:            nullableStringValue(r.FilePlanJSON),
		ID:                      r.ID,
		Source:                  TaskSource(r.Source),
		Code:                    r.Code,
		Stage:                   TaskStage(r.Stage),
		StageStatus:             TaskStageStatus(r.StageStatus),
		StageErrorCode:          nullableStringValue(r.StageErrorCode),
		StageErrorMessage:       nullableStringValue(r.StageErrorMessage),
		TorrentURL:              r.TorrentURL,
		SavePath:                nullableStringValue(r.SavePath),
		Category:                nullableStringValue(r.Category),
		Tags:                    nullableStringValue(r.Tags),
		TorrentIdentityHash:     nullableStringValue(r.TorrentIdentityHash),
		TorrentIdentityMagnet:   nullableStringValue(r.TorrentIdentityMagnet),
		TorrentHash:             nullableStringValue(r.TorrentHash),
		TorrentName:             nullableStringValue(r.TorrentName),
		Progress:                r.Progress,
		QBittorrentState:        nullableStringValue(r.QBittorrentState),
		ContentPath:             nullableStringValue(r.ContentPath),
		MojiSourcePath:          nullableStringValue(r.MojiSourcePath),
		TransferAction:          nullableStringValue(r.TransferAction),
		MojiTransferPath:        nullableStringValue(r.MojiTransferPath),
		TransferError:           nullableStringValue(r.TransferError),
		StashScanJobID:          nullableStringValue(r.StashScanJobID),
		StashIngestPhase:        nullableStringValue(r.StashIngestPhase),
		StashGenerateJobID:      nullableStringValue(r.StashGenerateJobID),
		StashIdentifyJobID:      nullableStringValue(r.StashIdentifyJobID),
		StashSceneIDsJSON:       nullableStringValue(r.StashSceneIDsJSON),
		StashSceneRecoveryCount: r.StashSceneRecoveryCount,
		StashScanPath:           nullableStringValue(r.StashScanPath),
		StashScanError:          nullableStringValue(r.StashScanError),
		StashScanHint:           nullableStringValue(r.StashScanHint),
		Candidate: Candidate{
			Title:     r.SelectedTitle,
			Tracker:   r.SelectedTracker,
			InfoHash:  r.SelectedInfoHash,
			Link:      r.SelectedLink,
			MagnetURI: r.SelectedMagnetURI,
			Size:      r.SelectedSize,
			Seeders:   r.SelectedSeeders,
			Peers:     r.SelectedPeers,
		},
	}
	if r.IndexerSelectionVersion.Valid {
		if r.IndexerSelectionVersion.Int64 != 1 {
			return nil, fmt.Errorf("taskruntime: unsupported selected resource version")
		}
		task.SelectedResourceID = r.SelectedResourceID.String
		if r.IndexerResourceJSON.Valid {
			if len(r.IndexerResourceJSON.String) > 256<<10 {
				return nil, fmt.Errorf("taskruntime: oversized accepted resource")
			}
			if err := json.Unmarshal([]byte(r.IndexerResourceJSON.String), &task.IndexerResource); err != nil || task.IndexerResource == nil || task.IndexerResource.Validate() != nil || task.IndexerResource.Ref.ID != task.SelectedResourceID {
				return nil, fmt.Errorf("taskruntime: invalid accepted indexer resource")
			}
		}
	}
	if r.SourceEvidenceJSON.Valid {
		if err := json.Unmarshal([]byte(r.SourceEvidenceJSON.String), &task.Candidate.Source); err != nil || task.Candidate.Source == nil || task.Candidate.Source.Version != 1 {
			return nil, fmt.Errorf("taskruntime: unsupported indexer provenance for task %q", r.ID)
		}
	}
	if r.IndexerSelectionVersion.Valid {
		if err := validateSelectedResource(task); err != nil {
			return nil, err
		}
	}
	if task.Source == "" {
		task.Source = TaskSourceManual
	}

	var err error
	if task.LastProgressAt, err = parseOptionalSQLiteTimestamp(r.LastProgressAt); err != nil {
		return nil, fmt.Errorf("taskruntime: parse last_progress_at for task %q: %w", task.ID, err)
	}
	if task.SourcingLastCheckedAt, err = parseOptionalSQLiteTimestamp(r.SourcingLastCheckedAt); err != nil {
		return nil, err
	}
	if task.SourcingNextCheckAt, err = parseOptionalSQLiteTimestamp(r.SourcingNextCheckAt); err != nil {
		return nil, err
	}
	if task.SourcingCompletedAt, err = parseOptionalSQLiteTimestamp(r.SourcingCompletedAt); err != nil {
		return nil, fmt.Errorf("taskruntime: parse sourcing_completed_at for task %q: %w", task.ID, err)
	}
	if task.DownloadCompletedAt, err = parseOptionalSQLiteTimestamp(r.DownloadCompletedAt); err != nil {
		return nil, fmt.Errorf("taskruntime: parse download_completed_at for task %q: %w", task.ID, err)
	}
	if task.IngestCompletedAt, err = parseOptionalSQLiteTimestamp(r.IngestCompletedAt); err != nil {
		return nil, fmt.Errorf("taskruntime: parse ingest_completed_at for task %q: %w", task.ID, err)
	}
	if task.StashScanStartedAt, err = parseOptionalSQLiteTimestamp(r.StashScanStartedAt); err != nil {
		return nil, fmt.Errorf("taskruntime: parse stash_scan_started_at for task %q: %w", task.ID, err)
	}
	if task.CreatedAt, err = parseSQLiteTimestamp(r.CreatedAt); err != nil {
		return nil, fmt.Errorf("taskruntime: parse created_at for task %q: %w", task.ID, err)
	}
	if task.UpdatedAt, err = parseSQLiteTimestamp(r.UpdatedAt); err != nil {
		return nil, fmt.Errorf("taskruntime: parse updated_at for task %q: %w", task.ID, err)
	}
	refreshTaskStageFields(task)
	return task, nil
}

type sqliteTaskParams struct {
	FilmJSON                any     `db:"film_json"`
	SourcingMode            string  `db:"sourcing_mode"`
	ResourceConfirmed       bool    `db:"resource_confirmed"`
	RestartStateJSON        any     `db:"restart_state_json"`
	TorrentFileData         []byte  `db:"torrent_file_data"`
	SourcingLastCheckedAt   any     `db:"sourcing_last_checked_at"`
	SourcingNextCheckAt     any     `db:"sourcing_next_check_at"`
	SelectionReportJSON     any     `db:"selection_report_json"`
	SourcingRequestJSON     any     `db:"sourcing_request_json"`
	FilePlanJSON            any     `db:"file_plan_json"`
	ID                      string  `db:"id"`
	Source                  string  `db:"source"`
	Code                    string  `db:"code"`
	Stage                   string  `db:"stage"`
	StageStatus             string  `db:"stage_status"`
	StageErrorCode          any     `db:"stage_error_code"`
	StageErrorMessage       any     `db:"stage_error_message"`
	TorrentURL              string  `db:"torrent_url"`
	SavePath                any     `db:"save_path"`
	Category                any     `db:"category"`
	Tags                    any     `db:"tags"`
	TorrentIdentityHash     any     `db:"torrent_identity_hash"`
	TorrentIdentityMagnet   any     `db:"torrent_identity_magnet"`
	TorrentHash             any     `db:"torrent_hash"`
	TorrentName             any     `db:"torrent_name"`
	Progress                float64 `db:"progress"`
	QBittorrentState        any     `db:"qbittorrent_state"`
	ContentPath             any     `db:"content_path"`
	LastProgressAt          any     `db:"last_progress_at"`
	SourcingCompletedAt     any     `db:"sourcing_completed_at"`
	DownloadCompletedAt     any     `db:"download_completed_at"`
	IngestCompletedAt       any     `db:"ingest_completed_at"`
	MojiSourcePath          any     `db:"moji_source_path"`
	TransferAction          any     `db:"transfer_action"`
	MojiTransferPath        any     `db:"moji_transfer_path"`
	TransferError           any     `db:"transfer_error"`
	StashScanJobID          any     `db:"stash_scan_job_id"`
	StashIngestPhase        any     `db:"stash_ingest_phase"`
	StashGenerateJobID      any     `db:"stash_generate_job_id"`
	StashIdentifyJobID      any     `db:"stash_identify_job_id"`
	StashSceneIDsJSON       any     `db:"stash_scene_ids_json"`
	StashSceneRecoveryCount int     `db:"stash_scene_recovery_count"`
	StashScanPath           any     `db:"stash_scan_path"`
	StashScanError          any     `db:"stash_scan_error"`
	StashScanHint           any     `db:"stash_scan_hint"`
	StashScanStartedAt      any     `db:"stash_scan_started_at"`
	SelectedTitle           string  `db:"selected_title"`
	SelectedTracker         string  `db:"selected_tracker"`
	SelectedInfoHash        string  `db:"selected_info_hash"`
	SelectedLink            string  `db:"selected_link"`
	SelectedMagnetURI       string  `db:"selected_magnet_uri"`
	SelectedSize            int64   `db:"selected_size"`
	SelectedSeeders         int     `db:"selected_seeders"`
	SelectedPeers           int     `db:"selected_peers"`
	CreatedAt               string  `db:"created_at"`
	UpdatedAt               string  `db:"updated_at"`
}

func taskToSQLiteParams(task *Task) sqliteTaskParams {
	task = cloneTask(task)
	source := task.Source
	if source == "" {
		source = TaskSourceManual
	}
	var snapshot any
	if task.Film != nil {
		b, _ := json.Marshal(task.Film)
		snapshot = string(b)
	}
	mode := task.SourcingMode
	if mode == "" {
		mode = "AUTO"
	}
	return sqliteTaskParams{FilmJSON: snapshot, SourcingMode: mode, ResourceConfirmed: task.ResourceConfirmed,
		RestartStateJSON:        nullableStringParam(task.RestartStateJSON),
		TorrentFileData:         task.TorrentFileData,
		SourcingRequestJSON:     nullableStringParam(task.SourcingRequestJSON),
		SelectionReportJSON:     nullableStringParam(task.SelectionReportJSON),
		FilePlanJSON:            nullableStringParam(task.FilePlanJSON),
		ID:                      task.ID,
		Source:                  string(source),
		Code:                    task.Code,
		Stage:                   string(task.Stage),
		StageStatus:             string(task.StageStatus),
		StageErrorCode:          nullableStringParam(task.StageErrorCode),
		StageErrorMessage:       nullableStringParam(task.StageErrorMessage),
		TorrentURL:              task.TorrentURL,
		SavePath:                nullableStringParam(task.SavePath),
		Category:                nullableStringParam(task.Category),
		Tags:                    nullableStringParam(task.Tags),
		TorrentIdentityHash:     nullableStringParam(task.TorrentIdentityHash),
		TorrentIdentityMagnet:   nullableStringParam(task.TorrentIdentityMagnet),
		TorrentHash:             nullableStringParam(task.TorrentHash),
		TorrentName:             nullableStringParam(task.TorrentName),
		Progress:                task.Progress,
		QBittorrentState:        nullableStringParam(task.QBittorrentState),
		ContentPath:             nullableStringParam(task.ContentPath),
		LastProgressAt:          formatOptionalSQLiteTimestamp(task.LastProgressAt),
		SourcingCompletedAt:     formatOptionalSQLiteTimestamp(task.SourcingCompletedAt),
		SourcingNextCheckAt:     formatOptionalSQLiteTimestamp(task.SourcingNextCheckAt),
		SourcingLastCheckedAt:   formatOptionalSQLiteTimestamp(task.SourcingLastCheckedAt),
		DownloadCompletedAt:     formatOptionalSQLiteTimestamp(task.DownloadCompletedAt),
		IngestCompletedAt:       formatOptionalSQLiteTimestamp(task.IngestCompletedAt),
		MojiSourcePath:          nullableStringParam(task.MojiSourcePath),
		TransferAction:          nullableStringParam(task.TransferAction),
		MojiTransferPath:        nullableStringParam(task.MojiTransferPath),
		TransferError:           nullableStringParam(task.TransferError),
		StashScanJobID:          nullableStringParam(task.StashScanJobID),
		StashIngestPhase:        nullableStringParam(task.StashIngestPhase),
		StashGenerateJobID:      nullableStringParam(task.StashGenerateJobID),
		StashIdentifyJobID:      nullableStringParam(task.StashIdentifyJobID),
		StashSceneIDsJSON:       nullableStringParam(task.StashSceneIDsJSON),
		StashSceneRecoveryCount: task.StashSceneRecoveryCount,
		StashScanPath:           nullableStringParam(task.StashScanPath),
		StashScanError:          nullableStringParam(task.StashScanError),
		StashScanHint:           nullableStringParam(task.StashScanHint),
		StashScanStartedAt:      formatOptionalSQLiteTimestamp(task.StashScanStartedAt),
		SelectedTitle:           task.Candidate.Title,
		SelectedTracker:         task.Candidate.Tracker,
		SelectedInfoHash:        task.Candidate.InfoHash,
		SelectedLink:            task.Candidate.Link,
		SelectedMagnetURI:       task.Candidate.MagnetURI,
		SelectedSize:            task.Candidate.Size,
		SelectedSeeders:         task.Candidate.Seeders,
		SelectedPeers:           task.Candidate.Peers,
		CreatedAt:               formatSQLiteTimestamp(task.CreatedAt),
		UpdatedAt:               formatSQLiteTimestamp(task.UpdatedAt),
	}
}

func translateTaskConstraintError(err error) error {
	if err == nil {
		return nil
	}
	message := strings.ToLower(err.Error())
	switch {
	case strings.Contains(message, "idx_tasks_code_unique"),
		strings.Contains(message, "tasks.code"), strings.Contains(message, "tasks_code"), strings.Contains(message, "tasks_film"):
		return ErrDuplicateCodeTask
	case strings.Contains(message, "idx_tasks_torrent_identity_hash_unique"),
		strings.Contains(message, "idx_tasks_torrent_identity_magnet_unique"),
		strings.Contains(message, "tasks.torrent_identity_hash"),
		strings.Contains(message, "tasks.torrent_identity_magnet"),
		strings.Contains(message, "task_downloads.torrent_identity_hash"),
		strings.Contains(message, "task_downloads.torrent_identity_magnet"):
		return ErrDuplicateTorrentTask
	default:
		return err
	}
}

func nullableStringParam(value string) any {
	return storage.NullableStringParam(value)
}

func nullableStringValue(value sql.NullString) string {
	return storage.NullableStringValue(value)
}

func formatSQLiteTimestamp(value time.Time) string {
	return value.UTC().Format(time.RFC3339Nano)
}

func formatOptionalSQLiteTimestamp(value *time.Time) any {
	if value == nil {
		return nil
	}
	return formatSQLiteTimestamp(*value)
}

func parseOptionalSQLiteTimestamp(raw sql.NullString) (*time.Time, error) {
	if !raw.Valid || strings.TrimSpace(raw.String) == "" {
		return nil, nil
	}
	parsed, err := time.Parse(time.RFC3339Nano, raw.String)
	if err != nil {
		return nil, err
	}
	utc := parsed.UTC()
	return &utc, nil
}

func parseSQLiteTimestamp(raw string) (time.Time, error) {
	parsed, err := time.Parse(time.RFC3339Nano, raw)
	if err != nil {
		return time.Time{}, err
	}
	return parsed.UTC(), nil
}
