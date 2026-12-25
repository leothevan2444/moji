import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowDown,
  faArrowUp,
  faArrowUpRightFromSquare,
  faCheck,
  faChevronDown,
  faChevronUp,
  faCircleCheck,
  faCircleMinus,
  faCircleQuestion,
  faClock,
  faCopy,
  faPause,
  faPlay,
  faRotate,
  faSpinner,
  faTriangleExclamation,
} from "@fortawesome/free-solid-svg-icons";
import { useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext } from "react-router";
import { useTranslation } from "react-i18next";
import { Provider, useMutation } from "urql";
import { SceneArtwork } from "../../components/common/SceneArtwork";
import {
  TorrentIdentity,
  TorrentInformation,
} from "../../components/downloader/TorrentInformation";
import { TorrentPieces } from "../../components/downloader/TorrentPieces";
import { Drawer } from "../../components/layout/Drawer";
import { TaskFiles } from "../../components/tasks/TaskFiles";
import type { TaskWindowMode } from "../../components/tasks/taskLocation";
import { settingsClient } from "../../graphql/client";
import {
  ControlTorrentDocumentDocument,
  DownloaderDocumentDocument,
  SelectTaskReportCandidateDocument,
  TaskStashScenesDocumentDocument,
  TorrentAction,
  type TaskStashScenesDocumentQuery,
} from "../../graphql/generated/graphql";
import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import { useTaskDetail } from "../../hooks/useTaskDetail";
import { describeQueryError } from "../../services/queryError";
import { formatBytes, formatBytesRate, formatDateTime } from "../../utils/formatters";
import { transferActionLabel } from "../../utils/ingestUtils";
import { qbittorrentStateLabel } from "../../utils/qbittorrentState";
import { taskDiagnostics } from "../../utils/taskDiagnostics";
import {
  isWaitingForResource,
  taskFailureSummary,
  taskPresentation,
  taskSourceLabel,
  type DashboardTask,
} from "../../utils/taskUtils";
import { normalizeActorLinks } from "../utils/actorDisplay";
import { isCodeVr } from "../utils/upcomingGrouping";
import { v2TaskStageAndSubstate } from "../utils/v2RouteMap";
import type { V2OutletContext } from "../V2AppLayout";
import { V2ActorList } from "./V2ActorList";
import { V2LoadingBar, V2LoadingState } from "./V2LoadingState";
import { V2InspectorHeader } from "./V2MediaPrimitives";
import { V2StatusBadge, type V2BadgeTone } from "./V2StatusBadge";
import {
  V2TaskActionButtons,
  V2TaskActionDialog,
  type V2TaskDialogMode,
} from "./V2TaskActions";

export interface V2TaskInspectorProps {
  readonly taskId: string | null;
  readonly initialTask?: DashboardTask | null;
  readonly initialMode?: TaskWindowMode;
  readonly onClose: () => void;
  readonly onRetry: (id: string) => void;
  readonly retrying: boolean;
  readonly onDeleted?: (id: string) => void;
  readonly onUpdated?: () => void;
  readonly pushToast?: V2OutletContext["pushToast"];
  readonly copyText?: V2OutletContext["copyText"];
}

type InspectorTab = "overview" | "files" | "report";
type ReportFilter = "all" | "acceptable" | "excluded";
type ReportEvaluation = NonNullable<DashboardTask["selectionReport"]>["evaluations"][number];
type MajorStageState = "done" | "current" | "waiting" | "blocked" | "upcoming";

interface ReportChoiceState {
  readonly target: ReportEvaluation;
  readonly revision: number;
  readonly reportId: string;
  readonly replacing: boolean;
}

interface IngestSubstep {
  readonly key: "pending" | "transfer" | "scan" | "generate" | "verify";
  readonly label: string;
  readonly state: MajorStageState;
  readonly detail?: string | null;
  readonly error?: string | null;
}

interface MajorStageItem {
  readonly key: "sourcing" | "download" | "ingest";
  readonly label: string;
  readonly state: MajorStageState;
  readonly time?: string | null;
  readonly summary: string;
  readonly errorText?: string | null;
}

function formatEtaSeconds(seconds?: number | null): string {
  if (seconds == null || seconds < 0 || seconds >= 8_640_000) return "∞";
  if (seconds === 0) return "0s";
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function formatDurationShort(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return "—";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${Math.max(1, m)}m`;
}

function majorStateBadge(
  state: MajorStageState,
  t: (key: string) => string,
): { label: string; tone: V2BadgeTone } {
  switch (state) {
    case "done":
      return { label: t("v2.taskDetail.completedStage"), tone: "success" };
    case "current":
      return { label: t("v2.taskDetail.currentStage"), tone: "accent" };
    case "waiting":
      return { label: t("v2.taskDetail.waitingStage"), tone: "warning" };
    case "blocked":
      return { label: t("v2.taskDetail.blockedStage"), tone: "danger" };
    default:
      return { label: t("v2.taskDetail.pendingStage"), tone: "neutral" };
  }
}

function buildThreeStageModel(
  task: DashboardTask,
  t: (key: string, opts?: Record<string, unknown>) => string,
): {
  stages: MajorStageItem[];
  ingestSubsteps: IngestSubstep[];
  inIngest: boolean;
  isCompleted: boolean;
} {
  const stage = (task.stage || "").toUpperCase();
  const blocked = (task.stageStatus || "").toUpperCase() === "BLOCKED";
  const waiting = isWaitingForResource(task);
  const failure = blocked ? taskFailureSummary(task) : null;

  const isSourcing = stage === "SOURCING";
  const isDownloading = stage === "DOWNLOADING";
  const inIngest = stage === "PENDING_INGEST" || stage === "TRANSFERRING" || stage === "SCANNING";
  const isCompleted = stage === "COMPLETED";

  const sourcingState: MajorStageState = isSourcing
    ? blocked
      ? "blocked"
      : waiting
        ? "waiting"
        : "current"
    : "done";

  const downloadState: MajorStageState = isSourcing
    ? "upcoming"
    : isDownloading
      ? blocked
        ? "blocked"
        : "current"
      : "done";

  const ingestState: MajorStageState = isCompleted
    ? "done"
    : inIngest
      ? blocked
        ? "blocked"
        : "current"
      : "upcoming";

  const sourcingSummary = (() => {
    if (sourcingState === "blocked" && failure) return failure.title;
    if (sourcingState === "waiting") {
      return task.sourcingNextCheckAt
        ? `${t("v2.taskDetail.waitingStage")} · ${formatDateTime(task.sourcingNextCheckAt, "compact")}`
        : t("v2.taskDetail.waitingStage");
    }
    if (sourcingState === "done") {
      return task.torrentName?.trim() || t("v2.taskDetail.completedStage");
    }
    return t("v2.taskDetail.currentStage");
  })();

  const downloadSummary = (() => {
    if (downloadState === "upcoming") return t("v2.taskDetail.pendingStage");
    if (downloadState === "blocked" && failure) return failure.title;
    if (downloadState === "done") {
      return task.downloadCompletedAt
        ? formatDateTime(task.downloadCompletedAt, "compact")
        : t("v2.taskDetail.completedStage");
    }
    const pct = `${(Math.min(1, Math.max(0, task.progress ?? 0)) * 100).toFixed(1)}%`;
    const qbLabel = task.qbittorrentState ? qbittorrentStateLabel(task.qbittorrentState, t) : "";
    return [qbLabel, pct].filter(Boolean).join(" · ");
  })();

  const ingestPhase = (task.stashIngestPhase || "").toUpperCase();
  const activeIngestIdx = isCompleted
    ? 5
    : stage === "PENDING_INGEST"
      ? 0
      : stage === "TRANSFERRING"
        ? 1
        : stage === "SCANNING"
          ? ingestPhase === "GENERATE"
            ? 3
            : ingestPhase === "IDENTIFY" || ingestPhase === "VERIFY"
              ? 4
              : 2
          : -1;

  const substepState = (idx: number): MajorStageState => {
    if (activeIngestIdx < 0) return "upcoming";
    if (idx < activeIngestIdx) return "done";
    if (idx === activeIngestIdx) return blocked ? "blocked" : "current";
    return "upcoming";
  };

  const ingestSubsteps: IngestSubstep[] = [
    {
      key: "pending",
      label: t("v2.taskDetail.ingestPending"),
      state: substepState(0),
      detail: task.stashScanHint || null,
    },
    {
      key: "transfer",
      label: t("v2.taskDetail.ingestTransfer"),
      state: substepState(1),
      detail: [
        task.transferAction ? transferActionLabel(task.transferAction) : null,
        task.mojiTransferPath || null,
      ]
        .filter(Boolean)
        .join(" · ") || null,
      error: task.transferError || null,
    },
    {
      key: "scan",
      label: t("v2.taskDetail.ingestScan"),
      state: substepState(2),
      detail: [
        task.stashScanJobId ? `#${task.stashScanJobId}` : null,
        task.stashScanPath || null,
      ]
        .filter(Boolean)
        .join(" · ") || null,
      error: task.stashScanError || null,
    },
    {
      key: "generate",
      label: t("v2.taskDetail.ingestGenerate"),
      state: substepState(3),
      detail: task.stashGenerateJobId ? `#${task.stashGenerateJobId}` : null,
    },
    {
      key: "verify",
      label: t("v2.taskDetail.ingestVerify"),
      state: substepState(4),
      detail: task.stashSceneIds?.length
        ? task.stashSceneIds.map((id) => `#${id}`).join(", ")
        : task.stashIdentifyJobId
          ? `#${task.stashIdentifyJobId}`
          : null,
    },
  ];

  const ingestSummary = (() => {
    if (ingestState === "upcoming") return t("v2.taskDetail.pendingStage");
    if (ingestState === "blocked" && failure) return failure.title;
    if (ingestState === "done") {
      return task.stashSceneIds?.length
        ? `${t("v2.taskDetail.completedStage")} · Stash #${task.stashSceneIds.join(", #")}`
        : t("v2.taskDetail.completedStage");
    }
    const currentSub = ingestSubsteps[activeIngestIdx];
    return currentSub ? `${t("v2.taskDetail.currentStage")}: ${currentSub.label}` : t("v2.taskDetail.currentStage");
  })();

  const stages: MajorStageItem[] = [
    {
      key: "sourcing",
      label: t("v2.taskDetail.stageSourcing"),
      state: sourcingState,
      time: task.sourcingCompletedAt || task.sourcingLastCheckedAt || null,
      summary: sourcingSummary,
      errorText: sourcingState === "blocked" ? task.stageErrorMessage || failure?.detail : null,
    },
    {
      key: "download",
      label: t("v2.taskDetail.stageDownload"),
      state: downloadState,
      time: task.downloadCompletedAt || null,
      summary: downloadSummary,
      errorText: downloadState === "blocked" ? task.stageErrorMessage || failure?.detail : null,
    },
    {
      key: "ingest",
      label: t("v2.taskDetail.stageIngest"),
      state: ingestState,
      time: task.ingestCompletedAt || task.stashScanStartedAt || null,
      summary: ingestSummary,
      errorText:
        ingestState === "blocked"
          ? task.transferError || task.stashScanError || task.stageErrorMessage || failure?.detail
          : null,
    },
  ];

  return { stages, ingestSubsteps, inIngest, isCompleted };
}

function StageStateIcon({ state }: { readonly state: MajorStageState }) {
  if (state === "done") return <FontAwesomeIcon icon={faCheck} aria-hidden="true" />;
  if (state === "blocked") return <FontAwesomeIcon icon={faTriangleExclamation} aria-hidden="true" />;
  if (state === "waiting") return <FontAwesomeIcon icon={faClock} aria-hidden="true" />;
  if (state === "current") return <FontAwesomeIcon icon={faSpinner} spin aria-hidden="true" />;
  return <span className="v2-stage-dot" aria-hidden="true" />;
}

function V2TaskLiveDownloadCard({
  task,
  pushToast,
}: {
  readonly task: DashboardTask;
  readonly pushToast: V2OutletContext["pushToast"];
}) {
  const { t } = useTranslation();
  const isActiveDownload = task.stage === "DOWNLOADING" && task.stageStatus !== "DONE";
  const [{ data, fetching }, requery] = useQuery({
    query: DownloaderDocumentDocument,
    variables: { offset: 0, limit: 1, taskId: task.id },
    requestPolicy: "cache-and-network",
  });
  const [{ fetching: controlling }, controlTorrent] = useMutation(ControlTorrentDocumentDocument);

  useEffect(() => {
    if (!isActiveDownload) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        requery({ requestPolicy: "network-only", silent: true });
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [isActiveDownload, requery]);

  const torrent = data?.downloader.torrents[0] ?? null;

  if (!torrent) {
    if (!task.torrentHash) return null;
    if (fetching) return <V2LoadingState compact />;
    return (
      <div className="v2-live-dl-empty">
        <span>{t("v2.taskDetail.noActiveTorrent")}</span>
      </div>
    );
  }

  const isPaused = /paused|stopped/i.test(torrent.state || "");
  const progressPct = Math.min(100, Math.max(0, (torrent.progress ?? 0) * 100));

  const runControl = async (action: TorrentAction) => {
    const res = await controlTorrent({ hash: torrent.hash, action });
    if (res.error) {
      pushToast("tone-danger", describeQueryError(res.error));
    } else {
      pushToast("tone-success", t("v2.taskDetail.completedStage"));
      requery({ requestPolicy: "network-only", silent: true });
    }
  };

  return (
    <section className="v2-live-dl-card" aria-label={t("v2.taskDetail.liveDownload")}>
      <div className="v2-live-dl-card__head">
        <div className="v2-live-dl-card__title-row">
          <span className="v2-live-dl-card__title">{t("v2.taskDetail.liveDownload")}</span>
          <V2StatusBadge
            label={qbittorrentStateLabel(torrent.state, t)}
            tone={torrent.needsAttention ? "warning" : isPaused ? "neutral" : "accent"}
          />
        </div>
        {torrent.present ? (
          <div className="v2-live-dl-card__controls">
            <button
              type="button"
              className="v2-btn v2-btn--sm"
              disabled={controlling}
              title={t(isPaused ? "downloader.resume" : "downloader.pause")}
              onClick={() => void runControl(isPaused ? TorrentAction.Resume : TorrentAction.Pause)}
            >
              <FontAwesomeIcon icon={isPaused ? faPlay : faPause} aria-hidden="true" />
              <span>{t(isPaused ? "downloader.resume" : "downloader.pause")}</span>
            </button>
            <button
              type="button"
              className="v2-btn v2-btn--sm"
              disabled={controlling}
              title={t("downloader.recheck")}
              onClick={() => void runControl(TorrentAction.Recheck)}
            >
              <FontAwesomeIcon icon={faRotate} aria-hidden="true" />
              <span>{t("downloader.recheck")}</span>
            </button>
          </div>
        ) : null}
      </div>

      <div className="v2-live-dl-card__progress-row">
        <div className="v2-progress v2-progress--thin" style={{ flex: 1 }}>
          <div className="v2-progress__fill" style={{ width: `${progressPct}%` }} />
        </div>
        <span className="v2-mono" style={{ fontSize: 12, fontWeight: 600 }}>
          {progressPct.toFixed(1)}%
        </span>
      </div>

      <div className="v2-live-dl-card__stats v2-mono">
        <span>
          <FontAwesomeIcon icon={faArrowDown} aria-hidden="true" style={{ fontSize: 10, marginRight: 3 }} />
          {formatBytesRate(torrent.downloadSpeed)}
        </span>
        <span>
          <FontAwesomeIcon icon={faArrowUp} aria-hidden="true" style={{ fontSize: 10, marginRight: 3 }} />
          {formatBytesRate(torrent.uploadSpeed)}
        </span>
        <span>ETA {formatEtaSeconds(torrent.eta)}</span>
        <span>
          S {torrent.seeds}/{torrent.seedsTotal} · P {torrent.peers}/{torrent.peersTotal}
        </span>
      </div>

      {torrent.present ? (
        <div className="v2-live-dl-card__pieces v2-settings-host">
          <TorrentPieces
            hash={torrent.hash}
            observedAt={torrent.lastSeenAt || ""}
            enabled={torrent.present}
          />
        </div>
      ) : null}
    </section>
  );
}

type StashSceneRecord = TaskStashScenesDocumentQuery["taskStashScenes"][number];

function V2TaskStashVerification({ task }: { readonly task: DashboardTask }) {
  const { t } = useTranslation();
  const ids = useMemo(() => [...new Set(task.stashSceneIds ?? [])], [task.stashSceneIds]);
  const knownIds = useMemo(() => new Set(ids), [ids]);
  const linked = ids.length > 0;
  const [result, reload] = useQuery({
    query: TaskStashScenesDocumentDocument,
    variables: { id: task.id },
    pause: !linked,
    requestPolicy: "network-only",
  });
  const [confirmed, setConfirmed] = useState<StashSceneRecord[]>([]);
  const refreshKey = [task.id, task.stage, task.stageStatus, task.stashIngestPhase, ...ids].join(
    ":",
  );
  const previous = useRef({ taskId: task.id, refreshKey, linked });

  useEffect(() => {
    if (previous.current.taskId !== task.id) {
      setConfirmed([]);
    } else if (previous.current.refreshKey !== refreshKey && previous.current.linked && linked) {
      reload({ requestPolicy: "network-only", silent: true });
    }
    previous.current = { taskId: task.id, refreshKey, linked };
  }, [task.id, refreshKey, linked, reload]);

  useEffect(() => {
    if (result.data && !result.error && !result.fetching) {
      setConfirmed(result.data.taskStashScenes);
    }
  }, [result.data, result.error, result.fetching]);

  if (!linked && task.stage !== "COMPLETED") return null;

  const refreshing = linked && result.fetching;
  const scenes = (result.error ? confirmed : result.data?.taskStashScenes ?? confirmed).filter(
    (scene) => knownIds.has(scene.id),
  );
  const missing = Math.max(0, ids.length - scenes.length);

  return (
    <section className="v2-stash-verify" aria-label="Stash" aria-busy={refreshing}>
      <div className="v2-stash-verify__head">
        <span className="v2-stash-verify__title">Stash</span>
        {linked ? (
          <V2StatusBadge
            label={`${scenes.length}/${ids.length}`}
            tone={result.error || missing > 0 ? "warning" : "success"}
            mono
          />
        ) : null}
        {refreshing ? (
          <FontAwesomeIcon
            icon={faSpinner}
            spin
            style={{ fontSize: 11, color: "var(--v2-secondary)" }}
            aria-label={t("taskStash.loading")}
          />
        ) : null}
      </div>

      {linked && result.error ? (
        <div className="v2-stash-verify__alert" role="status">
          <span>{t("taskStash.failed")}</span>
          <button
            type="button"
            className="v2-btn v2-btn--sm"
            disabled={result.fetching}
            onClick={() => reload({ requestPolicy: "network-only" })}
          >
            {t("taskStash.retry")}
          </button>
        </div>
      ) : null}

      {scenes.length > 0 ? (
        <ul className="v2-stash-verify__list">
          {scenes.map((scene) => {
            const title = scene.title?.trim() || t("taskStash.untitled");
            const missingFields = [
              !scene.title?.trim() && "title",
              !scene.code?.trim() && "code",
              !scene.date && "date",
              !scene.studio && "studio",
              !scene.performers.length && "performers",
            ].filter((field): field is string => Boolean(field));
            return (
              <li key={scene.id} className="v2-stash-verify__item">
                <div className="v2-stash-verify__item-main">
                  <div className="v2-stash-verify__item-title">{title}</div>
                  {scene.date || scene.studio || scene.performers.length > 0 ? (
                    <div className="v2-stash-verify__item-meta">
                      {[scene.date, scene.studio, scene.performers.join("、")]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  ) : null}
                  {missingFields.length > 0 ? (
                    <div className="v2-stash-verify__warn">
                      <FontAwesomeIcon icon={faTriangleExclamation} aria-hidden="true" />
                      <span>
                        {t("taskModel.ingest.missingFields", {
                          fields: missingFields
                            .map((field) => t(`taskModel.ingest.fields.${field}`))
                            .join(t("taskModel.ingest.fieldSeparator")),
                        })}
                      </span>
                    </div>
                  ) : null}
                </div>
                {scene.url ? (
                  <a
                    className="v2-btn v2-btn--ghost v2-btn--sm"
                    href={scene.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={t("taskStash.open")}
                    aria-label={t("taskStash.openLabel", { title })}
                  >
                    <FontAwesomeIcon icon={faArrowUpRightFromSquare} aria-hidden="true" />
                  </a>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}

      {linked && !refreshing && !result.error && missing > 0 ? (
        <div className="v2-stash-verify__warn">
          <FontAwesomeIcon icon={faTriangleExclamation} aria-hidden="true" />
          <span>{t(scenes.length ? "taskStash.missing" : "taskStash.notFound", { count: missing })}</span>
        </div>
      ) : null}

      {!linked && task.stage === "COMPLETED" ? (
        <div className="v2-stash-verify__warn">
          <FontAwesomeIcon icon={faTriangleExclamation} aria-hidden="true" />
          <span>{t("taskStash.empty")}</span>
        </div>
      ) : null}
    </section>
  );
}

export function V2TaskInspector({
  taskId,
  initialTask = null,
  initialMode = "details",
  onClose,
  onRetry,
  retrying,
  onDeleted,
  onUpdated,
  pushToast: pushToastProp,
  copyText: copyTextProp,
}: Readonly<V2TaskInspectorProps>) {
  const { t, i18n } = useTranslation();
  const safeTranslate = (key: string, fallback: string) => (i18n.exists(key) ? t(key) : fallback);
  const outlet = useOutletContext<V2OutletContext | null>();
  const pushToast: V2OutletContext["pushToast"] =
    pushToastProp ?? outlet?.pushToast ?? (() => undefined);
  const copyText: V2OutletContext["copyText"] =
    copyTextProp ?? outlet?.copyText ?? (async () => undefined);

  const [tab, setTab] = useState<InspectorTab>(initialMode === "files" ? "files" : "overview");
  const [dialogMode, setDialogMode] = useState<V2TaskDialogMode | null>(
    initialMode === "resolve" ? "resolve" : initialMode === "upload" ? "upload" : null,
  );
  const [editingFiles, setEditingFiles] = useState(false);
  const [showCompletedIngest, setShowCompletedIngest] = useState(false);
  const [reportFilter, setReportFilter] = useState<ReportFilter>("all");
  const [reportChoice, setReportChoice] = useState<ReportChoiceState | null>(null);
  const [{ fetching: selectingCandidate }, selectReportCandidate] = useMutation(
    SelectTaskReportCandidateDocument,
  );

  useEffect(() => {
    setTab(initialMode === "files" ? "files" : "overview");
    setDialogMode(
      initialMode === "resolve" ? "resolve" : initialMode === "upload" ? "upload" : null,
    );
    setEditingFiles(false);
    setShowCompletedIngest(false);
    setReportFilter("all");
    setReportChoice(null);
  }, [taskId, initialMode]);

  const [read, refresh] = useTaskDetail(taskId);

  const reload = () => {
    refresh({ requestPolicy: "network-only", silent: true });
    onUpdated?.();
  };

  const loadedTask = read.data?.task as DashboardTask | null | undefined;
  const task = loadedTask ?? (initialTask && initialTask.id === taskId ? initialTask : null);
  const loadingDetail = read.fetching;
  const presentation = task ? taskPresentation(task) : null;
  const stageBadges = task ? v2TaskStageAndSubstate(task, t) : null;
  const hasReport = Boolean(task?.selectionReport);
  const activeTab: InspectorTab = tab === "report" && !hasReport ? "overview" : tab;
  const busy = retrying || editingFiles || selectingCandidate;

  const report = task?.selectionReport ?? null;
  const reportStats = useMemo(() => {
    if (!report) return { total: 0, acceptable: 0, excluded: 0, unknown: 0 };
    let acceptable = 0;
    let excluded = 0;
    let unknown = 0;
    for (const ev of report.evaluations) {
      if (ev.status === "ACCEPTABLE") acceptable++;
      else if (ev.status === "EXCLUDED") excluded++;
      else unknown++;
    }
    return { total: report.evaluations.length, acceptable, excluded, unknown };
  }, [report]);

  const sortedFilteredEvaluations = useMemo(() => {
    if (!report) return [];
    const filtered = report.evaluations.filter((ev) => {
      if (reportFilter === "acceptable") return ev.status === "ACCEPTABLE";
      if (reportFilter === "excluded") return ev.status !== "ACCEPTABLE";
      return true;
    });
    return [...filtered].sort((a, b) => Number(Boolean(b.selected)) - Number(Boolean(a.selected)));
  }, [report, reportFilter]);

  if (!taskId) {
    return (
      <aside className="v2-inspector" aria-label={t("taskRoute.details")}>
        <div className="v2-inspector__body" style={{ color: "var(--v2-secondary)" }}>
          {t("v2.tasks.inspectorEmpty")}
        </div>
      </aside>
    );
  }

  const reportChoiceStale = Boolean(
    reportChoice &&
      (!task ||
        !report ||
        reportChoice.revision !== task.revision ||
        reportChoice.reportId !== report.reportId ||
        !report.canSelect),
  );

  const openReportChoice = (target: ReportEvaluation) => {
    if (!task || !report || !task.revision || !report.reportId || !report.canSelect) return;
    setReportChoice({
      target,
      revision: task.revision,
      reportId: report.reportId,
      replacing: task.stage === "DOWNLOADING",
    });
  };

  const confirmReportChoice = async () => {
    if (!task || !reportChoice?.target.candidateId || selectingCandidate || reportChoiceStale) {
      return;
    }
    try {
      const result = await selectReportCandidate({
        id: task.id,
        reportId: reportChoice.reportId,
        candidateId: reportChoice.target.candidateId,
        expectedRevision: reportChoice.revision,
      });
      if (result.error) throw result.error;
      if (!result.data?.selectTaskReportCandidate) throw new Error();
      pushToast(
        "tone-success",
        t(reportChoice.replacing ? "sourcingManual.replaced" : "sourcingManual.accepted"),
      );
      setReportChoice(null);
    } catch (error) {
      pushToast("tone-danger", describeQueryError(error));
    } finally {
      reload();
    }
  };

  const formatReportReason = (evaluation: ReportEvaluation, reason: string) => {
    if (reason === "TIER_MATCHED" && evaluation.tierName) {
      return t("resourceSelection.tierReason", { name: evaluation.tierName });
    }
    if (reason === "FALLBACK_ALLOWED") {
      return t("resourceSelection.fallbackReason");
    }
    if (reason === "EXCLUDED_RULE_MATCHED") {
      return t("resourceSelection.excludedReason", {
        rules: evaluation.excludedRules.join(", ") || t("resourceSelection.exclusionUnrecorded"),
      });
    }
    return safeTranslate(`resourceSelection.reasons.${reason}`, reason);
  };

  const threeStage = task ? buildThreeStageModel(task, t) : null;

  return (
    <>
      <aside className="v2-inspector" aria-label={t("taskRoute.details")}>
        <V2InspectorHeader
          code={task?.code || taskId}
          vr={task ? isCodeVr(task.code) : false}
          badges={
            stageBadges ? (
              <>
                <V2StatusBadge label={stageBadges.stageLabel} tone={stageBadges.stageTone} />
                {stageBadges.substateLabel ? (
                  <V2StatusBadge label={stageBadges.substateLabel} tone="neutral" />
                ) : null}
              </>
            ) : null
          }
          closeDisabled={busy}
          onClose={onClose}
        />

        <div className="v2-inspector__scroll">
          <V2LoadingBar active={loadingDetail && Boolean(task)} />
          {read.error ? (
            <div className="v2-inspector__body">
              <div
                role="alert"
                style={{
                  padding: 10,
                  borderRadius: 6,
                  background: "var(--v2-danger-wash)",
                  border: "1px solid var(--v2-danger-border)",
                  color: "var(--v2-danger)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <span>{describeQueryError(read.error)}</span>
                <button
                  type="button"
                  className="v2-btn v2-btn--sm"
                  onClick={() => refresh({ requestPolicy: "network-only" })}
                >
                  {t("common.retry")}
                </button>
              </div>
            </div>
          ) : null}

          {read.fetching && !task ? (
            <div className="v2-inspector__body">
              <V2LoadingState label={t("taskRoute.loading")} />
            </div>
          ) : null}

          {!read.fetching && !task && !read.error ? (
            <div className="v2-inspector__body" style={{ color: "var(--v2-secondary)" }}>
              {t("taskRoute.notFound")}
            </div>
          ) : null}

          {task && presentation && threeStage ? (
            <>
              <div className="v2-inspector__summary">
                {task.film?.imageUrl ? (
                  <div className="v2-inspector__cover">
                    <SceneArtwork
                      className="v2-inspector__cover-img"
                      src={task.film.imageUrl}
                      alt={task.code}
                      loading="eager"
                    />
                    {isCodeVr(task.code) ? (
                      <div className="v2-media-card__overlay-br">
                        <span className="v2-media-card__pill v2-media-card__pill--vr">VR</span>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <div className="v2-inspector__meta">
                  <div className="v2-inspector__title">
                    {task.film?.title || task.torrentName || task.code}
                  </div>
                  {task.performerLinks?.length || task.film?.performers?.length ? (
                    <div className="v2-inspector__actors">
                      <V2ActorList
                        actors={normalizeActorLinks(
                          task.performerLinks,
                          task.film?.performers,
                          undefined,
                        )}
                        layout="wrap"
                      />
                    </div>
                  ) : null}
                  <div className="v2-mono v2-inspector__date">
                    {[task.film?.studio, task.film?.date || task.releaseDate]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </div>
                </div>

                <div className="v2-inspector__actions">
                  <V2TaskActionButtons
                    task={task}
                    compact
                    disabled={busy}
                    retrying={retrying}
                    onRetry={onRetry}
                    onOpenDialog={(_target, mode) => setDialogMode(mode)}
                  />
                </div>
              </div>

              <div className="v2-inspector__tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "overview"}
                  className={`v2-inspector__tab${activeTab === "overview" ? " is-active" : ""}`}
                  onClick={() => setTab("overview")}
                >
                  {t("v2.tasks.inspectorOverview")}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "files"}
                  className={`v2-inspector__tab${activeTab === "files" ? " is-active" : ""}`}
                  onClick={() => setTab("files")}
                >
                  {t("v2.tasks.inspectorFiles")}
                </button>
                {hasReport ? (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "report"}
                    className={`v2-inspector__tab${activeTab === "report" ? " is-active" : ""}`}
                    onClick={() => setTab("report")}
                  >
                    {t("v2.tasks.inspectorReport")}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="v2-btn v2-btn--ghost v2-btn--sm v2-inspector__tabs-action"
                  title={t("taskInfo.copyDiagnostics")}
                  onClick={() =>
                    void copyText(taskDiagnostics(task), t("taskInfo.diagnosticsCopied"))
                  }
                >
                  <FontAwesomeIcon icon={faCopy} aria-hidden="true" />
                  <span>{t("taskInfo.copyDiagnostics")}</span>
                </button>
              </div>

              <div className="v2-inspector__body">
                {activeTab === "overview" ? (
                  <div className="v2-pipeline-wrap">
                    {/* Horizontal 3-stage pipeline rail */}
                    <ol className="v2-pipeline-rail" aria-label={t("v2.tasks.inspectorOverview")}>
                      {threeStage.stages.map((st, idx) => (
                        <li
                          key={st.key}
                          className={`v2-pipeline-rail__node is-${st.state}`}
                        >
                          <span className="v2-pipeline-rail__icon">
                            <StageStateIcon state={st.state} />
                          </span>
                          <span className="v2-pipeline-rail__label">{st.label}</span>
                          {idx < threeStage.stages.length - 1 ? (
                            <span
                              className={`v2-pipeline-rail__connector${st.state === "done" ? " is-done" : ""}`}
                              aria-hidden="true"
                            />
                          ) : null}
                        </li>
                      ))}
                    </ol>

                    {/* 3 major stage cards (emphasizing current stage; expanding 5 ingest sub-stages during ingest) */}
                    <div className="v2-stage-list">
                      {threeStage.stages.map((st) => {
                        const badge = majorStateBadge(st.state, t);
                        const isEmphasized =
                          st.state === "current" || st.state === "blocked" || st.state === "waiting";
                        const showIngestPipeline =
                          st.key === "ingest" &&
                          (threeStage.inIngest || (threeStage.isCompleted && showCompletedIngest));

                        return (
                          <section
                            key={st.key}
                            className={`v2-stage-card is-${st.state}${isEmphasized ? " is-emphasized" : ""}`}
                            data-stage={st.key}
                          >
                            <div className="v2-stage-card__head">
                              <div className="v2-stage-card__title-group">
                                <span className={`v2-stage-card__icon is-${st.state}`}>
                                  <StageStateIcon state={st.state} />
                                </span>
                                <span className="v2-stage-card__title">{st.label}</span>
                                <V2StatusBadge label={badge.label} tone={badge.tone} />
                              </div>
                              <div className="v2-stage-card__right">
                                {st.time ? (
                                  <span className="v2-mono v2-stage-card__time">
                                    {formatDateTime(st.time, "compact")}
                                  </span>
                                ) : null}
                                {st.key === "ingest" && threeStage.isCompleted ? (
                                  <button
                                    type="button"
                                    className="v2-btn v2-btn--ghost v2-btn--sm"
                                    onClick={() => setShowCompletedIngest((v) => !v)}
                                  >
                                    <span>
                                      {t(
                                        showCompletedIngest
                                          ? "v2.taskDetail.hideIngestSteps"
                                          : "v2.taskDetail.showIngestSteps",
                                      )}
                                    </span>
                                    <FontAwesomeIcon
                                      icon={showCompletedIngest ? faChevronUp : faChevronDown}
                                      aria-hidden="true"
                                    />
                                  </button>
                                ) : null}
                              </div>
                            </div>

                            <div className="v2-stage-card__summary">{st.summary}</div>

                            {st.key === "download" && isEmphasized && presentation.showDownloadProgress ? (
                              <div className="v2-stage-card__progress">
                                <div className="v2-progress v2-progress--thin">
                                  <div
                                    className="v2-progress__fill"
                                    style={{
                                      width: `${Math.min(100, Math.max(0, presentation.progressPercent))}%`,
                                    }}
                                  />
                                </div>
                              </div>
                            ) : null}

                            {st.errorText ? (
                              <div className="v2-stage-card__error" role="alert">
                                {st.errorText}
                              </div>
                            ) : null}

                            {showIngestPipeline ? (
                              <ol
                                className="v2-ingest-substeps"
                                aria-label={t("v2.taskDetail.ingestSubsteps")}
                              >
                                {threeStage.ingestSubsteps.map((sub) => (
                                  <li
                                    key={sub.key}
                                    className={`v2-ingest-substep is-${sub.state}`}
                                    data-ingest-substep={sub.key}
                                  >
                                    <span className={`v2-ingest-substep__dot is-${sub.state}`}>
                                      <StageStateIcon state={sub.state} />
                                    </span>
                                    <div className="v2-ingest-substep__body">
                                      <div className="v2-ingest-substep__head">
                                        <span className="v2-ingest-substep__label">{sub.label}</span>
                                        {sub.state === "current" || sub.state === "blocked" ? (
                                          <V2StatusBadge
                                            label={majorStateBadge(sub.state, t).label}
                                            tone={majorStateBadge(sub.state, t).tone}
                                          />
                                        ) : null}
                                      </div>
                                      {sub.detail ? (
                                        <div className="v2-mono v2-ingest-substep__detail">
                                          {sub.detail}
                                        </div>
                                      ) : null}
                                      {sub.error ? (
                                        <div className="v2-ingest-substep__error">{sub.error}</div>
                                      ) : null}
                                    </div>
                                  </li>
                                ))}
                              </ol>
                            ) : null}
                          </section>
                        );
                      })}
                    </div>

                    {/* Stash ingested scene verification */}
                    <V2TaskStashVerification task={task} />

                    {/* Compact task metadata footer */}
                    <dl className="v2-pipeline-meta v2-mono">
                      <div>
                        <dt>{t("taskDetail.source")}</dt>
                        <dd>{taskSourceLabel(task.source)}</dd>
                      </div>
                      <div>
                        <dt>{t("tasks.sorts.createdAt")}</dt>
                        <dd>{formatDateTime(task.createdAt, "compact")}</dd>
                      </div>
                      {task.stallSeconds && task.stallSeconds > 0 ? (
                        <div>
                          <dt>{t("v2.tasks.colHealth")}</dt>
                          <dd style={{ color: task.deadScore ? "var(--v2-danger)" : undefined }}>
                            {formatDurationShort(task.stallSeconds)}
                            {task.deadScore ? ` · ${task.deadScore}/100` : ""}
                          </dd>
                        </div>
                      ) : null}
                    </dl>

                    {/* Collapsible extended task metadata */}
                    <details key={`v2-meta:${task.id}`} className="v2-tech-collapse">
                      <summary>{t("taskDetail.moreInformation")}</summary>
                      <div className="v2-tech-collapse__body">
                        <dl className="v2-kv-grid">
                          <div className="v2-kv-item">
                            <dt>{t("taskDetail.sourcingMode")}</dt>
                            <dd>
                              {t(
                                task.files?.some((file) => file.reason === "USER_UPLOADED")
                                  ? "taskUpload.sourcingModeLabel"
                                  : task.sourcingMode === "USER_SELECTED"
                                    ? "filmCreation.specifiedResource"
                                    : "filmCreation.automatic",
                              )}
                            </dd>
                          </div>
                          <div className="v2-kv-item">
                            <dt>{t("taskDetail.updated")}</dt>
                            <dd className="v2-mono">{formatDateTime(task.updatedAt, "compact")}</dd>
                          </div>
                          {presentation.metaLine ? (
                            <div className="v2-kv-item" style={{ gridColumn: "1 / -1" }}>
                              <dt>{t("taskDetail.category")}</dt>
                              <dd>{presentation.metaLine}</dd>
                            </div>
                          ) : null}
                          {task.film?.endpoint ? (
                            <div className="v2-kv-item" style={{ gridColumn: "1 / -1" }}>
                              <dt>{t("taskDetail.originalMetadataSource")}</dt>
                              <dd className="v2-kv-copy">
                                <span className="v2-mono">{task.film.endpoint}</span>
                                <button
                                  type="button"
                                  className="v2-btn v2-btn--ghost v2-btn--sm v2-btn--icon"
                                  aria-label={t("taskExperience.copy", {
                                    label: t("taskDetail.originalMetadataSource"),
                                  })}
                                  title={t("taskExperience.copy", {
                                    label: t("taskDetail.originalMetadataSource"),
                                  })}
                                  onClick={() =>
                                    void copyText(
                                      task.film!.endpoint,
                                      t("taskExperience.copied", {
                                        label: t("taskDetail.originalMetadataSource"),
                                      }),
                                    )
                                  }
                                >
                                  <FontAwesomeIcon icon={faCopy} aria-hidden="true" />
                                </button>
                              </dd>
                            </div>
                          ) : null}
                          {task.stashScanPath?.trim() ? (
                            <div className="v2-kv-item" style={{ gridColumn: "1 / -1" }}>
                              <dt>{t("taskInfo.libraryLocation")}</dt>
                              <dd className="v2-kv-copy">
                                <span className="v2-mono">{task.stashScanPath.trim()}</span>
                                <button
                                  type="button"
                                  className="v2-btn v2-btn--ghost v2-btn--sm v2-btn--icon"
                                  aria-label={t("taskExperience.copy", {
                                    label: t("taskInfo.libraryLocation"),
                                  })}
                                  title={t("taskExperience.copy", {
                                    label: t("taskInfo.libraryLocation"),
                                  })}
                                  onClick={() =>
                                    void copyText(
                                      task.stashScanPath!.trim(),
                                      t("taskExperience.copied", {
                                        label: t("taskInfo.libraryLocation"),
                                      }),
                                    )
                                  }
                                >
                                  <FontAwesomeIcon icon={faCopy} aria-hidden="true" />
                                </button>
                              </dd>
                            </div>
                          ) : null}
                        </dl>
                      </div>
                    </details>
                  </div>
                ) : null}

                {activeTab === "files" ? (
                  <div className="v2-files-tab">
                    {!loadedTask && loadingDetail ? (
                      <V2LoadingState compact />
                    ) : (
                      <>
                        {/* Layer 1: Live qB transfer metrics & pieces bar */}
                        <Provider value={settingsClient}>
                          <V2TaskLiveDownloadCard task={task} pushToast={pushToast} />
                        </Provider>

                        {/* Layer 2: Structured media file selection & delivery list */}
                        {task.files?.length ? (
                          <div className="v2-settings-host">
                            <TaskFiles
                              key={task.id}
                              task={task}
                              torrentControls={<span className="v2-sr-only" />}
                              onCopy={copyText}
                              onBusyChange={setEditingFiles}
                              onResolved={() => {
                                setEditingFiles(false);
                                reload();
                              }}
                            />
                          </div>
                        ) : !task.torrentHash && !task.torrentName && !task.savePath && !task.contentPath && !task.torrentUrl ? (
                          <div className="v2-live-dl-empty">
                            <span>{t("v2.taskDetail.noActiveTorrent")}</span>
                          </div>
                        ) : null}

                        {/* Layer 3: Collapsed torrent & path technical details */}
                        {task.torrentName || task.torrentHash || task.torrentUrl || task.savePath || task.contentPath ? (
                          <details className="v2-tech-collapse v2-settings-host">
                            <summary>{t("v2.taskDetail.technicalDetails")}</summary>
                            <div className="v2-tech-collapse__body">
                              <TorrentIdentity task={task} onCopy={copyText} />
                              <TorrentInformation task={task} onCopy={copyText} />
                            </div>
                          </details>
                        ) : null}
                      </>
                    )}
                  </div>
                ) : null}

                {activeTab === "report" && report ? (
                  <div className="v2-report-tab">
                    {/* Top decision summary card */}
                    <section className="v2-report-summary">
                      <div className="v2-report-summary__head">
                        <span className="v2-report-summary__group">
                          {report.groupName == null
                            ? t("resourceSelection.unrecordedGroup")
                            : report.groupName || t("resourceSelection.noGroupUsed")}
                        </span>
                        <V2StatusBadge
                          label={safeTranslate(
                            `resourceSelection.ends.${
                              report.end === "PREFERRED" && report.groupName === ""
                                ? "BEST_AVAILABLE"
                                : report.end
                            }`,
                            report.end,
                          )}
                          tone={report.end === "NONE" ? "warning" : "accent"}
                        />
                      </div>

                      <div className="v2-report-summary__counts v2-mono">
                        <span>{t("resourceSelection.evaluatedResources", { count: reportStats.total })}</span>
                        <span className="v2-report-summary__dot">·</span>
                        <span style={{ color: "var(--v2-success)" }}>
                          {t("v2.taskDetail.filterAccepted", { count: reportStats.acceptable })}
                        </span>
                        <span className="v2-report-summary__dot">·</span>
                        <span>
                          {t("v2.taskDetail.filterRejected", {
                            count: reportStats.excluded + reportStats.unknown,
                          })}
                        </span>
                      </div>

                      {report.partial ? (
                        <div className="v2-report-summary__partial">
                          <FontAwesomeIcon icon={faTriangleExclamation} aria-hidden="true" />
                          <span>{t("resourceSelection.partial")}</span>
                        </div>
                      ) : null}
                    </section>

                    {/* Filter pill strip */}
                    <div className="v2-report-filters" role="group" aria-label={t("v2.tasks.inspectorReport")}>
                      {(
                        [
                          { id: "all", label: t("v2.taskDetail.filterAll", { count: reportStats.total }) },
                          {
                            id: "acceptable",
                            label: t("v2.taskDetail.filterAccepted", { count: reportStats.acceptable }),
                          },
                          {
                            id: "excluded",
                            label: t("v2.taskDetail.filterRejected", {
                              count: reportStats.excluded + reportStats.unknown,
                            }),
                          },
                        ] as const
                      ).map((pill) => (
                        <button
                          key={pill.id}
                          type="button"
                          className={`v2-btn v2-btn--sm${reportFilter === pill.id ? " v2-btn--active" : ""}`}
                          aria-pressed={reportFilter === pill.id}
                          onClick={() => setReportFilter(pill.id)}
                        >
                          {pill.label}
                        </button>
                      ))}
                    </div>

                    {/* Pinned selected + evaluated candidates list */}
                    {sortedFilteredEvaluations.length === 0 ? (
                      <div className="v2-report-empty">{t("v2.taskDetail.noMatchingCandidates")}</div>
                    ) : (
                      <ol className="v2-report-list">
                        {sortedFilteredEvaluations.map((evaluation, index) => {
                          const canChoose = Boolean(
                            report.canSelect && report.reportId && task.revision && !evaluation.selected,
                          );
                          const unavailableText = evaluation.unavailableReason
                            ? t(
                                evaluation.unavailableReason === "IDENTITY"
                                  ? "reportChoice.identity"
                                  : "reportChoice.missing",
                              )
                            : null;
                          const statusIcon =
                            evaluation.status === "ACCEPTABLE"
                              ? faCircleCheck
                              : evaluation.status === "EXCLUDED"
                                ? faCircleMinus
                                : faCircleQuestion;
                          const statusColor =
                            evaluation.status === "ACCEPTABLE"
                              ? "var(--v2-success)"
                              : evaluation.status === "EXCLUDED"
                                ? "var(--v2-ash)"
                                : "var(--v2-warning)";

                          return (
                            <li
                              key={evaluation.candidateId || `${evaluation.title}-${index}`}
                              className={`v2-report-card${evaluation.selected ? " is-selected" : ""}`}
                            >
                              <div className="v2-report-card__head">
                                <span className="v2-report-card__icon" style={{ color: statusColor }}>
                                  <FontAwesomeIcon icon={statusIcon} aria-hidden="true" />
                                </span>
                                <div className="v2-mono v2-report-card__title">
                                  {evaluation.title || t("resourceSelection.unnamedResource")}
                                </div>
                                <div className="v2-report-card__action">
                                  {evaluation.selected ? (
                                    <V2StatusBadge
                                      label={t("v2.taskDetail.selectedCandidate")}
                                      tone="success"
                                    />
                                  ) : canChoose ? (
                                    <button
                                      type="button"
                                      className="v2-btn v2-btn--sm"
                                      disabled={Boolean(unavailableText || !evaluation.candidateId)}
                                      title={unavailableText ?? evaluation.title}
                                      onClick={() => openReportChoice(evaluation)}
                                    >
                                      {t("reportChoice.choose")}
                                    </button>
                                  ) : null}
                                </div>
                              </div>

                              <div className="v2-report-card__meta v2-mono">
                                <span>
                                  {evaluation.size != null
                                    ? formatBytes(evaluation.size)
                                    : t("resourceSelection.truth.UNKNOWN")}{" "}
                                  · S{" "}
                                  {evaluation.seeders != null
                                    ? evaluation.seeders
                                    : t("resourceSelection.truth.UNKNOWN")}
                                </span>
                                <span className="v2-report-card__badges">
                                  {evaluation.recommended && !evaluation.selected ? (
                                    <V2StatusBadge label={t("reportChoice.recommended")} tone="accent" />
                                  ) : null}
                                  <V2StatusBadge
                                    label={
                                      evaluation.tierName ||
                                      safeTranslate(
                                        `resourceSelection.statuses.${evaluation.status}`,
                                        evaluation.status,
                                      )
                                    }
                                    tone={evaluation.status === "ACCEPTABLE" ? "info" : "neutral"}
                                  />
                                </span>
                              </div>

                              {evaluation.reasons.length > 0 ? (
                                <ul className="v2-report-card__reasons">
                                  {evaluation.reasons.map((reason, rIdx) => (
                                    <li key={rIdx}>{formatReportReason(evaluation, reason)}</li>
                                  ))}
                                </ul>
                              ) : null}

                              {canChoose && unavailableText ? (
                                <small className="v2-report-card__unavailable">{unavailableText}</small>
                              ) : null}
                            </li>
                          );
                        })}
                      </ol>
                    )}
                  </div>
                ) : null}
              </div>
            </>
          ) : null}
        </div>
      </aside>

      {/* Secondary task actions & confirmations always open in standalone Portal modals */}
      <V2TaskActionDialog
        taskId={taskId}
        initialTask={task}
        mode={dialogMode}
        onClose={() => setDialogMode(null)}
        onUpdated={reload}
        onDeleted={(id) => {
          onDeleted?.(id);
          onClose();
        }}
        pushToast={pushToast}
      />

      {reportChoice ? (
        <Drawer
          visibleDrawer="confirm"
          closing={false}
          title={t(reportChoice.replacing ? "reportChoice.replace" : "reportChoice.confirm")}
          closeDisabled={selectingCandidate}
          onClose={() => {
            if (!selectingCandidate) {
              setReportChoice(null);
            }
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {report?.evaluations.find((item) => item.selected) ? (
              <div
                style={{
                  padding: 10,
                  borderRadius: 6,
                  background: "var(--v2-recessed)",
                  border: "1px solid var(--v2-rule)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                }}
              >
                <span style={{ fontSize: 11, fontWeight: 600, color: "var(--v2-secondary)" }}>
                  {t("reportChoice.current")}
                </span>
                <span className="v2-mono" style={{ fontSize: 12, wordBreak: "break-all" }}>
                  {report.evaluations.find((item) => item.selected)?.title ||
                    t("resourceSelection.unnamedResource")}
                </span>
              </div>
            ) : null}
            <div
              style={{
                padding: 10,
                borderRadius: 6,
                background: "var(--v2-accent-wash)",
                border: "1px solid var(--v2-accent-border)",
                display: "flex",
                flexDirection: "column",
                gap: 4,
              }}
            >
              <span style={{ fontSize: 11, fontWeight: 600, color: "var(--v2-accent)" }}>
                {t("reportChoice.target")}
              </span>
              <span className="v2-mono" style={{ fontSize: 12, fontWeight: 600, wordBreak: "break-all" }}>
                {reportChoice.target.title || t("resourceSelection.unnamedResource")}
              </span>
              <span className="v2-mono" style={{ fontSize: 11, color: "var(--v2-secondary)" }}>
                {reportChoice.target.size != null ? formatBytes(reportChoice.target.size) : "—"} · S{" "}
                {reportChoice.target.seeders ?? "—"}
              </span>
            </div>
            {reportChoice.target.status !== "ACCEPTABLE" ? (
              <p style={{ margin: 0, fontSize: 12, color: "var(--v2-warning)" }}>
                {t("reportChoice.override")}
              </p>
            ) : null}
            {reportChoice.replacing ? (
              <p style={{ margin: 0, fontSize: 12, color: "var(--v2-danger)" }}>
                {t("reportChoice.warning")}
              </p>
            ) : null}
            {reportChoiceStale && !selectingCandidate ? (
              <div
                role="alert"
                style={{
                  padding: 8,
                  borderRadius: 6,
                  background: "var(--v2-warning-wash)",
                  border: "1px solid var(--v2-warning-border)",
                  color: "var(--v2-warning)",
                  fontSize: 12,
                }}
              >
                {t("reportChoice.changed")}
              </div>
            ) : null}
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button
                type="button"
                className="v2-btn"
                disabled={selectingCandidate}
                onClick={() => {
                  setReportChoice(null);
                }}
              >
                {t("taskRoute.cancel")}
              </button>
              <button
                type="button"
                className={`v2-btn ${reportChoice.replacing ? "v2-btn--danger" : "v2-btn--primary"}`}
                disabled={selectingCandidate || reportChoiceStale}
                aria-busy={selectingCandidate}
                onClick={() => void confirmReportChoice()}
              >
                {t(
                  selectingCandidate
                    ? "reportChoice.pending"
                    : reportChoice.replacing
                      ? "reportChoice.replace"
                      : "reportChoice.confirm",
                )}
              </button>
            </div>
          </div>
        </Drawer>
      ) : null}
    </>
  );
}
