/**
 * Task-related utility functions and types.
 */

import type { TaskDetailDocumentQuery } from "../graphql/generated/graphql";
import { transferActionLabel } from "./ingestUtils";
import { qbittorrentStateLabel } from "./qbittorrentState";
import { mergeSelection } from "./selection";
import i18n from "../i18n/i18n";

const tr = (key: string, options?: Record<string, unknown>) => i18n.t(key, options);

// ── Re-usable type aliases ──────────────────────────────────────────

export type DashboardTask = {releaseDate?:string|null} & Omit<NonNullable<TaskDetailDocumentQuery["taskDetailSnapshot"]["task"]>, "selectionReport" | "candidate" | "revision" | "version" | "film" | "sourcingMode" | "stallSeconds" | "stallCounting" | "deadScore" | "deadReasons" | "performerLinks" | "stashSceneUrl"> & { selectionReport?: NonNullable<TaskDetailDocumentQuery["taskDetailSnapshot"]["task"]>["selectionReport"]; revision?: number; version?: string; film?: NonNullable<TaskDetailDocumentQuery["taskDetailSnapshot"]["task"]>["film"]; sourcingMode?: string; stallSeconds?: number; stallCounting?: boolean; deadScore?: number; deadReasons?: string[]; performerLinks?: NonNullable<TaskDetailDocumentQuery["taskDetailSnapshot"]["task"]>["performerLinks"]; stashSceneUrl?: string | null };

export type TaskGroupKey = "attention" | "waiting" | "active" | "completed";

export type TaskFailureSummary = {
  title: string;
  detail: string;
  tone: "tone-danger" | "tone-warn" | "tone-info" | "tone-neutral";
};

export type TaskLifecycleState = "done" | "current" | "error" | "upcoming";

export type TaskLifecycleStep = {
  key: string;
  label: string;
  detail: string;
  state: TaskLifecycleState;
  tone: "tone-success" | "tone-danger" | "tone-info" | "tone-warn" | "tone-neutral";
  time?: string | null;
};

export type TaskPresentation = {
  phase: "queued" | "downloading" | "transferRunning" | "scanPending" | "scanRunning" | "completed" | "failed";
  label: string;
  tone: "tone-success" | "tone-danger" | "tone-info" | "tone-warn" | "tone-neutral";
  summary: string;
  detail: string;
  progressPercent: number;
  progressLabel: string;
  showDownloadProgress: boolean;
  animateDownloadProgress: boolean;
  metaLine: string;
  lifecycle: TaskLifecycleStep[];
};

/**
 * Visual state for a task card body. Driving the four exclusive branches
 * (error / pending / progress / completed) keeps the card render explicit
 * instead of relying on overlapping ad-hoc booleans.
 */
export type TaskCardState = "error" | "pending" | "progress" | "completed";

const TASK_STAGE_SEQUENCE = [
  "sourcing",
  "downloading",
  "pending_ingest",
  "transferring",
  "scanning",
  "generating",
  "identifying",
  "verifying",
  "completed"
] as const;

type TaskStageKey = typeof TASK_STAGE_SEQUENCE[number];

export function stashIngestLabel(task: Pick<DashboardTask, "stashIngestPhase">) {
  const phase = task.stashIngestPhase;
  return tr(`taskModel.ingest.${phase === "GENERATE" ? "generate" : phase === "IDENTIFY" ? "identify" : phase === "VERIFY" ? "verify" : "scan"}`);
}

// ── Simple helpers ──────────────────────────────────────────────────

export function normalizeStatus(value?: string | null) {
  return (value ?? "").trim().toLowerCase();
}

export function stageValue(task: Pick<DashboardTask, "stage">) {
  return normalizeStatus(task.stage);
}

export function stageStatusValue(task: Pick<DashboardTask, "stageStatus">) {
  return normalizeStatus(task.stageStatus);
}

export function isStatus(task: DashboardTask, ...values: string[]) {
  const status = stageValue(task);
  return values.some((value) => status === value || status.includes(value));
}

export function isTaskActive(task: TaskPrimaryStateInput) {
  return stageStatusValue(task) !== "blocked" && stageValue(task) !== "completed" && !isWaitingForResource(task);
}

export function isScanPending(task: DashboardTask) {
  return stageValue(task) === "pending_ingest"
    || (stageValue(task) === "scanning" && stageStatusValue(task) === "pending")
    || stageValue(task) === "transferring";
}

export function isMagnetLink(value?: string | null) {
  return Boolean(value && /^magnet:\?/i.test(value.trim()));
}

const ASCII_ALNUM = /^[A-Z0-9]$/;
const MAGNET_CODE_PATTERN = /\b([A-Z]{2,10}-\d{2,6})\b/g;

export function matchFilmCode(code?: string | null, text?: string | null) {
  const normalizedCode = (code ?? "").trim().toUpperCase();
  if (!normalizedCode || !text) return false;
  const upper = text.toUpperCase();
  let start = 0;
  while (start <= upper.length - normalizedCode.length) {
    const idx = upper.indexOf(normalizedCode, start);
    if (idx < 0) return false;
    const end = idx + normalizedCode.length;
    const leftOk = idx === 0 || !ASCII_ALNUM.test(upper[idx - 1]);
    const rightOk = end === upper.length || !ASCII_ALNUM.test(upper[end]);
    if (leftOk && rightOk) return true;
    start = idx + 1;
  }
  return false;
}

export type ManualMagnetCodeStatus = "not_magnet" | "match" | "missing_dn" | "missing_code" | "different_code";

export function inspectManualMagnetCode(magnetUrl: string, taskCode?: string | null): {
  status: ManualMagnetCodeStatus;
  dn: string;
  detectedCode: string;
} {
  const trimmed = magnetUrl.trim();
  if (!isMagnetLink(trimmed)) {
    return { status: "not_magnet", dn: "", detectedCode: "" };
  }
  const queryStart = trimmed.indexOf("?");
  const params = queryStart >= 0 ? new URLSearchParams(trimmed.slice(queryStart + 1)) : new URLSearchParams();
  const dn = (params.get("dn") ?? "").trim();
  if (!dn) {
    return { status: "missing_dn", dn: "", detectedCode: "" };
  }
  if (matchFilmCode(taskCode, dn)) {
    return { status: "match", dn, detectedCode: (taskCode ?? "").trim().toUpperCase() };
  }
  const upperTask = (taskCode ?? "").trim().toUpperCase();
  const matches = dn.toUpperCase().match(MAGNET_CODE_PATTERN) ?? [];
  const other = matches.find(candidate => candidate !== upperTask) ?? "";
  if (other) {
    return { status: "different_code", dn, detectedCode: other };
  }
  return { status: "missing_code", dn, detectedCode: "" };
}

export function taskQueryLabel(task: DashboardTask) {
  if (task.code?.trim()) return task.code.trim();
  if (isMagnetLink(task.torrentUrl)) {
    return tr("taskModel.manualMagnet");
  }
  return task.id;
}

export function isCopyableTaskValue(value?: string | null) {
  return Boolean(value && value.trim() !== "");
}

export function taskSummary(task: DashboardTask) {
  return task.code?.trim() || task.torrentName?.trim() || taskQueryLabel(task);
}

export function taskSourceLabel(source: string) {
  const normalized = source.trim().toUpperCase();
  if (normalized === "SEARCH") return tr("taskModel.sources.search");
  if (normalized === "SUBSCRIPTION") return tr("taskModel.sources.subscription");
  return tr("taskModel.sources.manual");
}

// ── Task grouping ───────────────────────────────────────────────────

export function taskGroup(task: DashboardTask): TaskGroupKey {
  if (stageValue(task) === "completed") return "completed";
  if (stageStatusValue(task) === "blocked") return "attention";
  if (isWaitingForResource(task)) return "waiting";
  return "active";
}

export function taskGroupTone(group: TaskGroupKey) {
  if (group === "attention") return "tone-danger";
  if (group === "active") return "tone-info";
  if (group === "waiting") return "tone-warn";
  return "tone-success";
}


// ── Task actions ────────────────────────────────────────────────────

export function canRestartTaskSourcing(task: DashboardTask) {
  return Boolean(task.code) && task.stage !== "COMPLETED" && task.stage !== "SOURCING"
    && (task.stage === "DOWNLOADING" || task.stageStatus === "BLOCKED"
      || (task.stage === "PENDING_INGEST" && task.stageStatus === "PENDING"));
}

export function canReplaceTaskSource(task: Pick<DashboardTask, "stage" | "stageStatus" | "stageErrorCode" | "progress" | "downloadCompletedAt"> & { sourcingNextCheckAt?: string | null }) {
  if (task.stageErrorCode === "TASK_RESTART_CLEANUP_PENDING") return false;
  if (task.stage === "SOURCING") {
    return task.stageStatus === "BLOCKED" || isWaitingForResource(task);
  }
  if (task.stage === "DOWNLOADING") {
    return (task.progress ?? 0) < 1 && !task.downloadCompletedAt
      && (task.stageStatus === "PENDING" || task.stageStatus === "RUNNING" || task.stageStatus === "BLOCKED");
  }
  return false;
}

export function canUploadTaskMedia(task: Pick<DashboardTask, "code" | "stage" | "stageStatus" | "stageErrorCode">) {
  if (!task.code || task.stageErrorCode === "TASK_RESTART_CLEANUP_PENDING") return false;
  if (task.stage === "SOURCING" || task.stage === "DOWNLOADING" || task.stage === "PENDING_INGEST") {
    return task.stageStatus !== "DONE";
  }
  return task.stage === "TRANSFERRING" && task.stageStatus === "BLOCKED";
}

export function needsTaskFileSelection(task: DashboardTask) {
  return task.stage === "DOWNLOADING" && task.stageStatus === "BLOCKED"
    && (task.stageErrorCode === "FILE_SELECTION_REQUIRED"
      || (!task.stageErrorCode && Boolean(task.files?.some(file => file.kind === "UNKNOWN_VIDEO" && file.reason === "IDENTITY_UNCERTAIN"))));
}

export function isWaitingForResource(task: TaskPrimaryStateInput) {
  return task.stage === "SOURCING" && task.stageStatus === "PENDING" && Boolean(task.sourcingNextCheckAt);
}

export function taskPrimaryAction(task: DashboardTask): "resolve" | "files" | "retry" | null {
  if (isWaitingForResource(task)) return "retry";
  if (task.stageStatus === "BLOCKED") {
    if (task.stage === "SOURCING") return "resolve";
    if (needsTaskFileSelection(task)) return "files";
    return task.stage === "COMPLETED" ? null : "retry";
  }
  return null;
}

export function taskBatchEligibility(tasks: DashboardTask[]) {
  return {
    retryIds: tasks.filter((task) => (task.stageStatus === "BLOCKED" || isWaitingForResource(task)) && task.stage !== "COMPLETED").map((task) => task.id)
  };
}

export function mergeTaskSelection(current: string[], added: string[], limit = 100) {
  return mergeSelection(current, added, limit);
}

// ── Task presentation helpers ───────────────────────────────────────

function simplifyMessage(message: string) {
  return message.replace(/^downloader:\s*/i, "").replace(/^stashsync:\s*/i, "").trim();
}

export function taskFailureSummary(
  task: DashboardTask,
  translate: (key: string, options?: Record<string, unknown>) => string = tr,
): TaskFailureSummary {
  if (task.stageErrorCode === "TORRENT_MANAGEMENT_TAG_MISSING") return {title: translate("downloader.managementTagMissing"), detail: translate("downloader.managementTagMissingHint"), tone:"tone-danger"};
  if (task.stageErrorCode === "TORRENT_MISSING") return {title: qbittorrentStateLabel("missing", translate), detail: translate("downloader.missingHint"), tone: "tone-danger"};
  if (task.stageErrorCode === "TORRENT_ERROR") return {title: qbittorrentStateLabel(normalizeStatus(task.qbittorrentState) === "missingfiles" ? "missingFiles" : "error", translate), detail: translate("downloader.torrentErrorHint"), tone: "tone-danger"};
  if (task.stageErrorCode === "TASK_RESTART_CLEANUP_PENDING") return { title: translate("taskRestart.cleanup"), detail: translate("taskRestart.cleanupDetail"), tone: "tone-danger" };
  const sourcingInfrastructure: Record<string, string> = { LIBRARY_CHECK_FAILED: "libraryCheck", SOURCING_STATE_UNAVAILABLE: "sourcingState" };
  const infrastructure = sourcingInfrastructure[task.stageErrorCode || ""];
  if (infrastructure) return { title: translate(`sourcingErrors.${infrastructure}`), detail: translate(`sourcingErrors.${infrastructure}Detail`), tone: "tone-danger" };
  const sourcingFailures: Record<string, string> = {
    CANDIDATE_CODE_MISMATCH: "candidateMismatch",
    CANDIDATE_IDENTITY_UNVERIFIED: "candidateUnverified",
    TORRENT_METADATA_FAILED: "torrentMetadata",
  };
  const sourcingFailure = sourcingFailures[task.stageErrorCode || ""];
  if (sourcingFailure) {
    return { title: translate(`taskModel.failure.${sourcingFailure}`), detail: translate(`taskModel.failure.${sourcingFailure}Detail`), tone: "tone-warn" };
  }
  if (task.stageErrorCode === "FILE_SELECTION_REQUIRED") return { title: translate("mediaFiles.blocked"), detail: translate("mediaFiles.blockedDetail"), tone: "tone-warn" };
  if (["MEDIA_PREPARATION_FAILED", "FILE_SELECTION_FAILED"].includes(task.stageErrorCode || "")) return { title: translate("mediaFiles.prepareFailed"), detail: translate("mediaFiles.prepareFailedDetail"), tone: "tone-danger" };
  if (task.stageErrorCode === "NO_CANDIDATE" || task.stageErrorCode === "NO_DOWNLOADABLE_CANDIDATE") {
    return { title: translate("taskModel.failure.noCandidate"), detail: translate("taskModel.failure.noCandidateDetail"), tone: "tone-warn" };
  }
  if (task.stageErrorCode === "DUPLICATE_TORRENT") {
    return { title: translate("taskModel.failure.duplicateTorrent"), detail: translate("taskModel.failure.duplicateTorrentDetail"), tone: "tone-warn" };
  }
  if (task.stageErrorCode === "DUPLICATE_CODE") {
    return { title: translate("taskModel.failure.duplicateCode"), detail: translate("taskModel.failure.duplicateCodeDetail"), tone: "tone-warn" };
  }
  if (task.stageErrorCode === "DUPLICATE_LIBRARY_CODE") {
    return { title: translate("performerUi.inLibrary"), detail: translate("errors.backend.DUPLICATE_LIBRARY_CODE"), tone: "tone-warn" };
  }
  if (task.stageErrorCode === "TASK_CODE_REQUIRED") {
    return { title: translate("taskModel.failure.codeMissing"), detail: translate("taskModel.failure.codeMissingDetail"), tone: "tone-warn" };
  }
  const transferError = simplifyMessage(task.transferError || "");
  const stashError = simplifyMessage(task.stashScanError || "");
  const taskError = simplifyMessage(task.stageErrorMessage || "");
  const qbtState = normalizeStatus(task.qbittorrentState || "");

  const ingestErrors: Record<string, string> = {
    STASH_CODE_NOT_FOUND: "codeNotFound",
    STASH_CODE_AMBIGUOUS: "codeAmbiguous",
    STASH_CODE_RELATIONS_REQUIRED: "codeRelations",
    STASH_CODE_PLAN_CHANGED: "codeChanged",
    STASH_CODE_IDENTIFY_FAILED: "codeFailed",
    STASH_STUDIO_CONFLICT: "studioConflict",
    STASH_SCENE_MISSING: "sceneMissing",
    STASH_SCENE_CHANGED: "sceneChanged",
    STASH_IDENTIFY_SOURCES_MISSING: "sourcesMissing",
  };
  const ingestError = ingestErrors[task.stageErrorCode || ""];
  if (ingestError) {
    return { title: translate(`workbench.issues.${task.stageErrorCode}`), detail: translate(`taskModel.ingest.${ingestError}`), tone: "tone-danger" };
  }
  if (["STASH_GENERATE_FAILED", "STASH_IDENTIFY_FAILED", "STASH_INGEST_INCOMPLETE"].includes(task.stageErrorCode || "")) {
    const fields = task.stageErrorMessage?.match(/; missing fields: ([a-z_, ]+)$/)?.[1].split(", ");
    const known = ["media_file", "title", "code", "date", "studio", "performers"];
    const detail = task.stageErrorCode === "STASH_INGEST_INCOMPLETE" && fields?.length && fields.every(field => known.includes(field))
      ? translate("taskModel.ingest.missingFields", { fields: fields.map(field => translate(`taskModel.ingest.fields.${field}`)).join(translate("taskModel.ingest.fieldSeparator")) })
      : translate(task.stageErrorCode === "STASH_INGEST_INCOMPLETE" ? "taskModel.ingest.incomplete" : "taskModel.ingest.failed");
    return { title: translate(`workbench.issues.${task.stageErrorCode}`), detail, tone: "tone-danger" };
  }

  const transferFailure = describeTransferFailure(transferError, translate);
  if (transferFailure) return transferFailure;
  if (task.stageErrorCode === "TRANSFER_PLAN_FAILED" || task.stageErrorCode === "TRANSFER_FAILED") {
    return { title: translate("taskModel.failure.transfer"), detail: taskError || translate("taskModel.failure.transfer"), tone: "tone-danger" };
  }

  const scanFailure = describeScanFailure(stashError, translate);
  if (scanFailure) return scanFailure;
  if (task.stageErrorCode === "SCAN_TRIGGER_FAILED") {
    return { title: translate("taskModel.failure.scan"), detail: taskError || translate("taskModel.failure.scan"), tone: "tone-danger" };
  }

  if (task.stageErrorCode === "TORRENT_SUBMIT_FAILED") {
    const submitSpecific = describeTaskFailure(taskError, translate);
    if (submitSpecific && submitSpecific.title !== translate("taskModel.failure.generic")) {
      return submitSpecific;
    }
    return { title: translate("taskModel.failure.submit"), detail: taskError || translate("taskModel.failure.submit"), tone: "tone-danger" };
  }

  const taskFailure = describeTaskFailure(taskError, translate);
  if (taskFailure) return taskFailure;

  if (stageStatusValue(task) === "blocked") {
    return {
      title: translate("taskModel.failure.blocked"),
      detail: task.stageErrorMessage || translate("taskModel.failure.blockedDetail"),
      tone: "tone-danger"
    };
  }

  if (task.stashScanJobId || task.stashScanStartedAt) {
    return {
      title: translate("taskModel.failure.scanPending"),
      detail: task.stashScanHint || translate("taskModel.failure.scanPendingDetail"),
      tone: "tone-warn"
    };
  }

  if (qbtState) {
    return {
      title: translate("taskModel.failure.downloading"),
      detail: qbittorrentStateLabel(task.qbittorrentState, translate),
      tone: "tone-info"
    };
  }

  return {
    title: translate("taskModel.failure.healthy"),
    detail: translate("taskModel.failure.healthyDetail"),
    tone: "tone-neutral"
  };
}

function describeTransferFailure(
  transferError: string,
  translate: (key: string, options?: Record<string, unknown>) => string = tr,
): TaskFailureSummary | null {
  if (!transferError) return null;
  if (transferError.includes("resolve qB relative path failed")) {
    return {
      title: translate("taskModel.failure.qbPath"),
      detail: transferError,
      tone: "tone-danger"
    };
  }
  if (transferError.includes("build Moji transfer source path failed")) {
    return {
      title: translate("taskModel.failure.sourcePath"),
      detail: transferError,
      tone: "tone-danger"
    };
  }
  if (transferError.includes("build Moji transfer target path failed")) {
    return {
      title: translate("taskModel.failure.targetPath"),
      detail: transferError,
      tone: "tone-danger"
    };
  }
  return {
    title: translate("taskModel.failure.transfer"),
    detail: transferError,
    tone: "tone-danger"
  };
}

function describeScanFailure(
  stashError: string,
  translate: (key: string, options?: Record<string, unknown>) => string = tr,
): TaskFailureSummary | null {
  if (!stashError) return null;
  if (stashError.includes("build Stash scan path failed")) {
    return {
      title: translate("taskModel.failure.scanPath"),
      detail: stashError,
      tone: "tone-danger"
    };
  }
  if (stashError.includes("at least one scan path is required")) {
    return {
      title: translate("taskModel.failure.missingScanPath"),
      detail: translate("taskModel.failure.missingScanPathDetail"),
      tone: "tone-danger"
    };
  }
  if (stashError.includes("not configured")) {
    return {
      title: translate("taskModel.failure.stashMissing"),
      detail: translate("taskModel.failure.stashMissingDetail"),
      tone: "tone-danger"
    };
  }
  return {
    title: translate("taskModel.failure.scan"),
    detail: stashError,
    tone: "tone-danger"
  };
}

function describeTaskFailure(
  taskError: string,
  translate: (key: string, options?: Record<string, unknown>) => string = tr,
): TaskFailureSummary | null {
  if (!taskError) return null;
  if (taskError.includes("no downloadable torrent candidate found")) {
    return {
      title: translate("taskModel.failure.noCandidate"),
      detail: translate("taskModel.failure.noCandidateDetail"),
      tone: "tone-warn"
    };
  }
  if (taskError.includes("tracker is not configured")) {
    return {
      title: translate("taskModel.failure.trackerMissing"),
      detail: translate("taskModel.failure.trackerMissingDetail"),
      tone: "tone-danger"
    };
  }
  if (taskError.includes("torrent url is required")) {
    return {
      title: translate("taskModel.failure.torrentMissing"),
      detail: translate("taskModel.failure.torrentMissingDetail"),
      tone: "tone-warn"
    };
  }
  if (taskError.includes("duplicate torrent task")) {
    return {
      title: translate("taskModel.failure.duplicateTorrent"),
      detail: translate("taskModel.failure.duplicateTorrentDetail"),
      tone: "tone-warn"
    };
  }
  if (taskError.includes("duplicate code task")) {
    return {
      title: translate("taskModel.failure.duplicateCode"),
      detail: translate("taskModel.failure.duplicateCodeDetail"),
      tone: "tone-warn"
    };
  }
  if (taskError.includes("task code is required")) {
    return {
      title: translate("taskModel.failure.codeMissing"),
      detail: translate("taskModel.failure.codeMissingDetail"),
      tone: "tone-warn"
    };
  }
  if (taskError.includes("qBittorrent client is required") || taskError.includes("qBittorrent client is not configured")) {
    return {
      title: translate("taskModel.failure.downloaderMissing"),
      detail: translate("taskModel.failure.downloaderMissingDetail"),
      tone: "tone-danger"
    };
  }
  if (taskError.includes("add torrent")) {
    return {
      title: translate("taskModel.failure.submit"),
      detail: taskError,
      tone: "tone-danger"
    };
  }
  return {
    title: translate("taskModel.failure.generic"),
    detail: taskError,
    tone: "tone-danger"
  };
}

export function progressPercent(value: number) {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 1) return 100;
  return Math.min(99, Math.floor(value * 100 + 1e-9));
}

export function taskProgressPercent(task: DashboardTask) {
  if (stageValue(task) === "completed") return 100;
  return progressPercent(task.progress);
}

type TaskPrimaryStateInput = Pick<DashboardTask, "stage" | "stageStatus"> & Partial<Pick<DashboardTask, "sourcingNextCheckAt" | "stashIngestPhase" | "qbittorrentState">>;

function downloadSubstateTone(state: string): TaskPresentation["tone"] {
  switch (state) {
    case "downloading":
    case "forceddl":
    case "metadl":
    case "forcedmetadl":
    case "uploading":
    case "forcedup":
      return "tone-info";
    case "stalleddl":
    case "stalledup":
      return "tone-warn";
    case "error":
    case "missingfiles":
    case "missing":
    case "removed":
      return "tone-danger";
    default:
      return "tone-neutral";
  }
}

export function taskPrimaryState(task: TaskPrimaryStateInput): Pick<TaskPresentation, "phase" | "label" | "tone"> {
  if (isWaitingForResource(task)) return { phase: "queued", label: tr("resourceTracking.waiting"), tone: "tone-neutral" };
  if (stageStatusValue(task) === "blocked") {
    return { phase: "failed", label: tr("taskModel.states.blocked"), tone: "tone-danger" as const };
  }

  if (stageValue(task) === "sourcing") {
    const pending = stageStatusValue(task) === "pending";
    return { phase: "queued", label: tr(pending ? "taskQueue.pending" : "taskQueue.running"), tone: pending ? "tone-neutral" : "tone-info" };
  }

  if (stageValue(task) === "transferring") {
    return { phase: "transferRunning", label: tr("taskModel.states.transferring"), tone: "tone-info" as const };
  }

  if (stageValue(task) === "scanning" && stageStatusValue(task) === "running") {
    return { phase: "scanRunning", label: stashIngestLabel(task), tone: "tone-info" as const };
  }

  if (stageValue(task) === "pending_ingest" || (stageValue(task) === "scanning" && stageStatusValue(task) === "pending")) {
    return { phase: "scanPending", label: tr("taskModel.states.pendingIngest"), tone: "tone-warn" as const };
  }

  if (stageValue(task) === "completed") {
    return { phase: "completed", label: tr("taskModel.states.completed"), tone: "tone-success" as const };
  }

  if (stageValue(task) === "downloading" || isTaskActive(task)) {
    const rawState = task.qbittorrentState?.trim();
    if (stageValue(task) === "downloading" && rawState) {
      return { phase: "downloading", label: qbittorrentStateLabel(rawState), tone: downloadSubstateTone(normalizeStatus(rawState)) };
    }
    return { phase: "downloading", label: tr("taskModel.states.downloading"), tone: "tone-info" as const };
  }

  return { phase: "queued", label: tr("taskModel.states.queued"), tone: "tone-neutral" as const };
}

export function taskMetaLine(task: DashboardTask) {
  return task.category?.trim() || "";
}

function lifecycleStageValue(task: DashboardTask): TaskStageKey {
  if (stageValue(task) === "scanning") {
    if (task.stashIngestPhase === "GENERATE") return "generating";
    if (task.stashIngestPhase === "IDENTIFY") return "identifying";
    if (task.stashIngestPhase === "VERIFY") return "verifying";
  }
  return stageValue(task) as TaskStageKey;
}

function taskStageIndex(task: DashboardTask) {
  const index = TASK_STAGE_SEQUENCE.indexOf(lifecycleStageValue(task));
  return index >= 0 ? index : 0;
}

function lifecycleLabel(stage: TaskStageKey) {
  return tr(`taskModel.lifecycle.${stage}`);
}

function lifecycleTime(task: DashboardTask, stage: TaskStageKey) {
  // Only show timestamps explicitly recorded for this milestone.
  if (stage === "sourcing") return task.sourcingCompletedAt;
  if (stage === "downloading") return task.downloadCompletedAt;
  if (stage === "completed") return task.ingestCompletedAt;
  if (stage === "scanning") return task.stashScanStartedAt;
  return null;
}

function lifecycleDetail(task: DashboardTask, stage: TaskStageKey, failure: TaskFailureSummary, progress: number) {
  const currentStage = lifecycleStageValue(task);
  const currentStatus = stageStatusValue(task);
  const isCurrent = currentStage === stage;
  const isBlocked = isCurrent && currentStatus === "blocked";

  if (stage === "sourcing") {
    if (isCurrent && isWaitingForResource(task)) return tr("resourceTracking.waitingDetail");
    if (isBlocked) return failure.detail;
    if (isCurrent) return tr("taskModel.lifecycle.sourcingCurrent");
    return tr("taskModel.lifecycle.sourcingUpcoming");
  }

  if (stage === "downloading") {
    if (isBlocked) return failure.detail;
    if (currentStage === "sourcing") return tr("taskModel.lifecycle.downloadUpcoming");
    if (isCurrent) {
      return task.qbittorrentState
        ? `${qbittorrentStateLabel(task.qbittorrentState)} · ${progress}%`
        : tr("taskModel.lifecycle.downloadProgress", { progress });
    }
    if (task.contentPath) return tr("taskModel.lifecycle.landed", { path: task.contentPath });
    return tr("taskModel.lifecycle.downloadDone");
  }

  if (stage === "pending_ingest") {
    if (isBlocked) return failure.detail;
    if (currentStage === "sourcing" || currentStage === "downloading") return tr("taskModel.lifecycle.ingestUpcoming");
    if (isCurrent) return task.stashScanHint || tr("taskModel.lifecycle.ingestCurrent");
    return task.stashScanHint || tr("taskModel.lifecycle.ingestDone");
  }

  if (stage === "transferring") {
    if (isBlocked) return failure.detail;
    if (currentStage === "sourcing" || currentStage === "downloading" || currentStage === "pending_ingest") {
      return tr("taskModel.lifecycle.transferUpcoming");
    }
    if (isCurrent) {
      return task.mojiTransferPath
        ? `${transferActionLabel(task.transferAction ?? "") || tr("taskModel.lifecycle.delivery")} -> ${task.mojiTransferPath}`
        : tr("taskModel.lifecycle.preparingTarget");
    }
    if (task.mojiTransferPath) return tr("taskModel.lifecycle.transferDonePath", { path: task.mojiTransferPath });
    return tr("taskModel.lifecycle.transferDone");
  }

  if (stage === "scanning") {
    if (isBlocked) return failure.detail;
    if (currentStage === "sourcing" || currentStage === "downloading" || currentStage === "pending_ingest") {
      return tr("taskModel.lifecycle.scanUpcoming");
    }
    if (isCurrent) {
      return tr("taskFlow.running.scanning");
    }
    if (task.stashScanPath) return tr("taskModel.lifecycle.scanPath", { path: task.stashScanPath });
    return tr("taskModel.lifecycle.scanDone");
  }

  if (stage === "generating" || stage === "identifying" || stage === "verifying") {
    if (isBlocked) return failure.detail;
    if (isCurrent) {
      return tr(`taskFlow.running.${stage}`);
    }
    return tr(taskStageIndex(task) > TASK_STAGE_SEQUENCE.indexOf(stage) ? "taskModel.ingest.stepDone" : "taskModel.ingest.stepUpcoming");
  }

  if (isCurrent && currentStatus === "done") return task.stashScanPath || task.contentPath || tr("taskModel.lifecycle.closed");
  if (currentStage === "completed") return task.stashScanPath || task.contentPath || tr("taskModel.lifecycle.closed");
  return tr("taskModel.lifecycle.completeUpcoming");
}

export function taskLifecycle(task: DashboardTask, failure: TaskFailureSummary = taskFailureSummary(task)): TaskLifecycleStep[] {
  const progress = taskProgressPercent(task);
  const currentStage = lifecycleStageValue(task);
  const currentStatus = stageStatusValue(task);
  const currentIndex = taskStageIndex(task);

  return TASK_STAGE_SEQUENCE.map((stage) => {
    const stageIndex = TASK_STAGE_SEQUENCE.indexOf(stage);
    const isCurrent = currentStage === stage;

    let state: TaskLifecycleState = "upcoming";
    let tone: TaskLifecycleStep["tone"] = "tone-neutral";

    if (stageIndex < currentIndex) {
      state = "done";
      tone = "tone-success";
    } else if (isCurrent) {
      if (stage === "sourcing" && currentStatus === "pending") {
        state = "upcoming";
      } else if (currentStatus === "blocked") {
        state = "error";
        tone = "tone-danger";
      } else if (stage === "completed" && currentStatus === "done") {
        state = "done";
        tone = "tone-success";
      } else {
        state = "current";
        tone = stage === "pending_ingest" ? "tone-warn" : "tone-info";
      }
    }

    return {
      key: stage,
      label: lifecycleLabel(stage),
      detail: lifecycleDetail(task, stage, failure, progress),
      state,
      tone,
      time: lifecycleTime(task, stage)
    };
  });
}

export function taskCardPresentation(task: DashboardTask): Omit<TaskPresentation, "lifecycle"> {
  const primary = taskPrimaryState(task);
  const failure = taskFailureSummary(task);
  const progress = taskProgressPercent(task);

  let summary = "";
  let detail = "";

  if (primary.phase === "failed") {
    summary = failure.title;
    detail = failure.detail;
  } else if (primary.phase === "transferRunning") {
    summary = tr("taskModel.presentation.transfer");
    detail = task.mojiTransferPath ? `${transferActionLabel(task.transferAction ?? "") || tr("taskModel.lifecycle.delivery")} -> ${task.mojiTransferPath}` : tr("taskModel.presentation.target");
  } else if (primary.phase === "scanRunning") {
    summary = stashIngestLabel(task);
    detail = lifecycleDetail(task, lifecycleStageValue(task), failure, progress);
  } else if (primary.phase === "scanPending") {
    summary = tr("taskModel.presentation.pending");
    detail = task.stashScanHint || tr("taskModel.presentation.noScan");
  } else if (primary.phase === "completed") {
    summary = tr("taskModel.presentation.completed");
    detail = task.stashScanPath || task.contentPath || tr("taskModel.presentation.closed");
  } else if (primary.phase === "downloading") {
    summary = tr("taskModel.states.downloading");
    detail = tr("taskExperience.afterDownload");
  } else {
    summary = stageValue(task) === "sourcing" ? primary.label : tr("taskModel.presentation.queued");
    detail = isWaitingForResource(task) ? tr("resourceTracking.waitingDetail") : stageValue(task) === "sourcing" && stageStatusValue(task) === "pending" ? tr("taskQueue.waiting") : tr("taskModel.presentation.stageWaiting");
  }

  const showDownloadProgress = stageValue(task) === "downloading";
  return {
    phase: primary.phase,
    label: primary.label,
    tone: primary.tone,
    summary,
    detail,
    progressPercent: progress,
    showDownloadProgress,
    animateDownloadProgress: showDownloadProgress && stageStatusValue(task) === "running" && progress > 0 && progress < 100
      && (!task.qbittorrentState || ["downloading", "forceddl", "metadl", "forcedmetadl"].includes(normalizeStatus(task.qbittorrentState))),
    progressLabel: showDownloadProgress
      ? tr("taskExperience.downloadProgress", { progress })
      : primary.label,
    metaLine: taskMetaLine(task)
  };
}

// Detail views explicitly opt into the full lifecycle calculation.
export function taskPresentation(task: DashboardTask): TaskPresentation {
  return { ...taskCardPresentation(task), lifecycle: taskLifecycle(task) };
}

/**
 * Collapse a task into one of four mutually-exclusive card states so the
 * card body has exactly one branch to render. Order matters: real failures
 * win over pending/progress, completed wins over pending.
 */
export function taskCardState(
  presentation: Pick<TaskPresentation, "phase">,
  failure: Pick<TaskFailureSummary, "tone">
): TaskCardState {
  if (presentation.phase === "failed" || failure.tone === "tone-danger") {
    return "error";
  }
  if (presentation.phase === "completed") {
    return "completed";
  }
  if (presentation.phase === "downloading" || presentation.phase === "scanRunning") {
    return "progress";
  }
  return "pending";
}
