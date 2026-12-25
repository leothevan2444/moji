import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowDown,
  faArrowRight,
  faArrowUpRightFromSquare,
  faBinoculars,
  faBolt,
  faBroom,
  faCheck,
  faChevronDown,
  faCircleExclamation,
} from "@fortawesome/free-solid-svg-icons";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useOutletContext } from "react-router";
import { useTranslation } from "react-i18next";
import { Provider, useMutation } from "urql";
import { fileBlockMessage } from "../../components/downloader/fileBlock";
import type { ReviewFilm } from "../../components/reviews/reviewActions";
import { taskHref } from "../../components/tasks/taskLocation";
import { settingsClient } from "../../graphql/client";
import { useFragment as readFragment } from "../../graphql/generated/fragment-masking";
import {
  DownloaderSummaryDocumentDocument,
  HomeServiceStatusDocument,
  HomeSubscriptionCheckRunFieldsFragmentDoc,
  HomeSubscriptionSummaryDocument,
  HomeTaskFragmentDoc,
  ProcessReleaseReviewsDocument,
  ReleaseReviewAction,
  ReleaseReviewsDocument,
  ReleaseReviewSort,
  ReleaseReviewStatus,
  ReleaseReviewView,
  SortDirection,
} from "../../graphql/generated/graphql";
import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import { useHomeIndexers } from "../../hooks/useHomeIndexers";
import { usePerformerSubscriptionEvents } from "../../hooks/usePerformerSubscriptionEvents";
import { useServiceStatusEvents } from "../../hooks/useServiceStatusEvents";
import { useTaskMutations } from "../../hooks/useTaskMutations";
import { describeQueryError } from "../../services/queryError";
import { formatBytes, formatBytesRate, formatDateTime } from "../../utils/formatters";
import { qbittorrentStateLabel } from "../../utils/qbittorrentState";
import { taskSummaryToDashboard } from "../../utils/taskSummary";
import { taskCardPresentation, type DashboardTask } from "../../utils/taskUtils";
import { V2LoadingBar, V2LoadingState } from "../components/V2LoadingState";
import { V2ReviewListTable } from "../components/V2ReviewListTable";
import { V2SceneThumb } from "../components/V2SceneThumb";
import {
  V2TaskActionDialog,
  type V2TaskDialogMode,
} from "../components/V2TaskActions";
import { V2TaskListTable } from "../components/V2TaskListTable";
import { v2RunningTasksHref } from "../utils/v2RouteMap";
import type { V2OutletContext } from "../V2AppLayout";
import { useV2ShellSummary } from "../V2ShellSummaryContext";

type InboxTab = "tasks" | "reviews";

const INBOX_INITIAL_ROWS = 3;
const INBOX_EXPAND_STEP = 5;

function DownloaderHealthCell() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [{ data, error }, requery] = useQuery({
    query: DownloaderSummaryDocumentDocument,
    requestPolicy: "network-only",
  });

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        requery({ requestPolicy: "network-only", silent: true });
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [requery]);

  const snap = data?.downloader;
  const healthy = Boolean(snap?.connected && !snap.stale && !error);
  const attention = snap?.attentionCount ?? 0;
  const cleanupUnavailable = Boolean(!snap || snap.stale || !snap.connected || error);
  const showCleanup = Boolean(snap && snap.cleanup.enabled);
  const cleanupPhase = cleanupUnavailable ? "WARNING" : (snap?.cleanup.phase ?? "IDLE");
  const cleanupReason = cleanupUnavailable ? "STATUS_UNKNOWN" : (snap?.cleanup.reason ?? "");
  const cleanupPhaseKey = `downloader.cleanupUi.phases.${cleanupPhase}`;
  const cleanupPhaseLabel = i18n.exists(cleanupPhaseKey) ? t(cleanupPhaseKey) : cleanupPhase;
  const cleanupDetail =
    (!cleanupUnavailable && snap && fileBlockMessage(t, snap.cleanup.fileBlock)) ||
    (cleanupReason && i18n.exists(`downloader.cleanupUi.reasons.${cleanupReason}`)
      ? t(`downloader.cleanupUi.reasons.${cleanupReason}`)
      : t("downloader.cleanupUi.enabled"));
  const cleanupLine = showCleanup
    ? `${t("downloader.cleanupUi.label", { state: cleanupPhaseLabel })}: ${cleanupDetail}`
    : null;
  const cleanupToneClass =
    cleanupPhase === "RUNNING"
      ? "is-running"
      : cleanupPhase === "WARNING" || cleanupPhase === "ERROR"
        ? "is-blocked"
        : "is-idle";

  const tooltip = snap
    ? [
        `${t("downloader.title")} · ${snap.connectionStatus || (healthy ? t("v2.console.stashConnected") : t("v2.console.stashUnavailable"))}`,
        `${t("downloader.download")}: ${formatBytesRate(snap.downloadSpeed)} · ${t("downloader.upload")}: ${formatBytesRate(snap.uploadSpeed)}`,
        `${t("downloader.torrentList")}: ${snap.total}${attention > 0 ? ` · ${t("v2.console.indexersIssues", { count: attention })}` : ""}`,
        cleanupLine,
      ]
        .filter(Boolean)
        .join("\n")
    : t("v2.console.openTorrents");

  return (
    <Link to="/ops/torrents" className="v2-health-cell v2-health-cell--link" title={tooltip}>
      <div className="v2-health-cell__primary">
        <span
          className={`v2-dot ${
            error ? "v2-dot--danger" : healthy ? "v2-dot--success" : "v2-dot--warning"
          }`}
        />
        <span className="v2-health-cell__name">{t("downloader.title")}</span>
        <span className="v2-mono v2-health-cell__metric">
          {error ? (
            t("v2.console.stashUnavailable")
          ) : snap ? (
            <>
              <FontAwesomeIcon icon={faArrowDown} aria-hidden="true" style={{ fontSize: 10 }} />
              <span>{formatBytesRate(snap.downloadSpeed)}</span>
            </>
          ) : (
            "—"
          )}
        </span>
      </div>
      <div className="v2-health-cell__meta">
        {snap && !error ? (
          <span className="v2-mono">
            {snap.freeSpace == null
              ? "—"
              : t("v2.console.qbFreeSpace", { size: formatBytes(snap.freeSpace) })}
          </span>
        ) : null}
        {showCleanup ? (
          <button
            type="button"
            className={`v2-health-cell__cleanup ${cleanupToneClass}`}
            title={cleanupLine ?? undefined}
            aria-label={t("downloader.cleanupUi.label", { state: cleanupPhaseLabel })}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              navigate("/settings/downloader?panel=cleanup");
            }}
          >
            <FontAwesomeIcon icon={faBroom} aria-hidden="true" />
          </button>
        ) : null}
        {attention > 0 ? (
          <span className="v2-health-cell__alert">
            {t("v2.console.indexersIssues", { count: attention })}
          </span>
        ) : null}
      </div>
    </Link>
  );
}

export function Component() {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const { pushToast } = useOutletContext<V2OutletContext>();
  const [inboxTab, setInboxTab] = useState<InboxTab>("tasks");
  const [visibleTaskCount, setVisibleTaskCount] = useState(INBOX_INITIAL_ROWS);
  const [visibleReviewCount, setVisibleReviewCount] = useState(INBOX_INITIAL_ROWS);
  const [pendingRetry, setPendingRetry] = useState<string | null>(null);
  const [rowDialog, setRowDialog] = useState<{
    task: DashboardTask;
    mode: V2TaskDialogMode;
  } | null>(null);
  const [pendingReviewKeys, setPendingReviewKeys] = useState<Set<string>>(() => new Set());

  const openTaskInPlace = (taskId: string) =>
    navigate(taskHref(location, taskId), { preventScrollReset: true });

  const {
    homeData: data,
    homeError: error,
    homeFetching: fetching,
    refreshHome: refreshOverview,
    releaseData,
    refreshRelease,
    checksData,
    openCheckHistory,
    openTriageModal,
    openReviewQueue,
  } = useV2ShellSummary();

  const [{ data: statusData, error: statusError }, refreshStatus] = useQuery({
    query: HomeServiceStatusDocument,
    requestPolicy: "cache-and-network",
  });
  const [{ data: subData }, refreshSub] = useQuery({
    query: HomeSubscriptionSummaryDocument,
    requestPolicy: "cache-and-network",
  });
  const [{ data: reviewsData, fetching: reviewsFetching, error: reviewsError }, refreshReviews] =
    useQuery({
      query: ReleaseReviewsDocument,
      variables: {
        input: {
          status: ReleaseReviewStatus.All,
          view: ReleaseReviewView.Pending,
          page: 1,
          pageSize: 50,
          sort: ReleaseReviewSort.Seen,
          direction: SortDirection.Desc,
        },
      },
      pause: inboxTab !== "reviews",
      requestPolicy: "cache-and-network",
    });

  const indexers = useHomeIndexers(72);
  const { retryTask } = useTaskMutations();
  const [, processReviews] = useMutation(ProcessReleaseReviewsDocument);

  useServiceStatusEvents({
    onRefresh: () => refreshStatus({ requestPolicy: "network-only", silent: true }),
  });

  usePerformerSubscriptionEvents({
    enabled: true,
    onRefresh: () => {
      refreshSub({ requestPolicy: "network-only", silent: true });
      if (inboxTab === "reviews") {
        refreshReviews({ requestPolicy: "network-only", silent: true });
      }
    },
  });

  const activeCheckCount = checksData?.homeSubscriptionChecks.activeCount ?? 0;

  const overview = useMemo(() => {
    if (!data?.homeOverview) return null;
    return {
      ...data.homeOverview,
      attentionTasks: data.homeOverview.attentionTasks.map((item) =>
        taskSummaryToDashboard(readFragment(HomeTaskFragmentDoc, item)),
      ),
      activeTasks: data.homeOverview.activeTasks.map((item) =>
        taskSummaryToDashboard(readFragment(HomeTaskFragmentDoc, item)),
      ),
      recentTasks: data.homeOverview.recentTasks.map((item) =>
        taskSummaryToDashboard(readFragment(HomeTaskFragmentDoc, item)),
      ),
    };
  }, [data?.homeOverview]);

  const latestScheduled = checksData?.homeSubscriptionChecks.latestScheduled
    ? readFragment(
        HomeSubscriptionCheckRunFieldsFragmentDoc,
        checksData.homeSubscriptionChecks.latestScheduled,
      )
    : null;
  const nextRunAt = checksData?.homeSubscriptionChecks.nextRunAt ?? null;

  const pendingReviewCount = releaseData?.releaseWorkSummary.pendingCount ?? 0;
  const attentionTasks = overview?.attentionTasks ?? [];
  const activeTasks = overview?.activeTasks ?? [];
  const recentTasks = overview?.recentTasks ?? [];
  const pendingReviewItems = reviewsData?.releaseReviews.items ?? [];

  const handleRetry = async (taskId: string) => {
    if (pendingRetry) return;
    const task = attentionTasks.find((item) => item.id === taskId);
    setPendingRetry(taskId);
    try {
      const result = await retryTask({ id: taskId });
      if (result.error) {
        pushToast("tone-danger", describeQueryError(result.error));
      } else {
        pushToast("tone-success", t("home.retried", { task: task?.code || taskId }));
        refreshOverview({ requestPolicy: "network-only", silent: true });
      }
    } finally {
      setPendingRetry(null);
    }
  };

  const handleReviewAction = async (item: ReviewFilm, action: ReleaseReviewAction) => {
    if (pendingReviewKeys.has(item.key)) return;
    setPendingReviewKeys((prev) => new Set(prev).add(item.key));
    try {
      const result = await processReviews({ input: { keys: [item.key], action } });
      if (result.error) {
        pushToast("tone-danger", describeQueryError(result.error));
      } else {
        const payload = result.data?.processReleaseReviews;
        if (!payload) {
          pushToast("tone-danger", t("releaseReview.noResult"));
        } else {
          pushToast(
            payload.failedCount
              ? "tone-danger"
              : payload.skippedCount
                ? "tone-info"
                : "tone-success",
            t("releaseReview.resultSummary", {
              succeeded: payload.succeededCount,
              skipped: payload.skippedCount,
              failed: payload.failedCount,
            }),
          );
        }
        refreshReviews({ requestPolicy: "network-only", silent: true });
        refreshRelease({ requestPolicy: "network-only", silent: true });
        refreshOverview({ requestPolicy: "network-only", silent: true });
      }
    } finally {
      setPendingReviewKeys((prev) => {
        const next = new Set(prev);
        next.delete(item.key);
        return next;
      });
    }
  };

  const formatInt = (value: number) => new Intl.NumberFormat(i18n.language).format(value);

  // Stash cell telemetry
  const runtimeStatus = statusData?.settingsStatus ?? null;
  const stashOk = Boolean(runtimeStatus?.stash.ready && !statusError);
  const stashStats = runtimeStatus?.stashStats;
  const stashBaseUrl = data?.settings.stash.url ?? "";
  const needsSetup = Boolean(
    runtimeStatus &&
      (!runtimeStatus.stash.configured ||
        !runtimeStatus.qbittorrent.configured ||
        !runtimeStatus.ingest?.configured),
  );
  const setupItems = runtimeStatus
    ? ([
        {
          key: "stash",
          label: "Stash",
          configured: runtimeStatus.stash.configured,
          to: "/settings/stash?panel=connection",
        },
        {
          key: "qbittorrent",
          label: "qBittorrent",
          configured: runtimeStatus.qbittorrent.configured,
          to: "/settings/downloader?panel=connection",
        },
        {
          key: "ingest",
          label: t("workbench.delivery"),
          configured: Boolean(runtimeStatus.ingest?.configured),
          to: "/settings/stash?panel=delivery",
        },
      ] as const)
    : [];
  const resolveStashSceneUrl = (task: DashboardTask): string | null => {
    if (task.stashSceneUrl && /^https?:\/\//i.test(task.stashSceneUrl)) {
      return task.stashSceneUrl;
    }
    const sceneId = task.stashSceneIds[0];
    if (stashBaseUrl && /^https?:\/\//i.test(stashBaseUrl) && sceneId) {
      return `${stashBaseUrl.replace(/\/graphql\/?$/i, "").replace(/\/$/, "")}/scenes/${encodeURIComponent(sceneId)}`;
    }
    return null;
  };
  const stashTooltip = [
    `Stash · ${stashOk ? t("v2.console.stashConnected") : t("v2.console.stashUnavailable")}`,
    stashStats?.version ? `v${stashStats.version}` : null,
    stashStats?.sceneCount != null
      ? t("v2.console.scenesCount", { count: formatInt(stashStats.sceneCount) })
      : null,
    stashStats?.pendingMojiScanCount
      ? `${t("homeStash.pendingScans")}: ${stashStats.pendingMojiScanCount}`
      : null,
    !stashOk && stashStats?.okAt
      ? t("homeStash.lastSuccess", { time: formatDateTime(stashStats.okAt) })
      : null,
    stashStats?.lastError ? stashStats.lastError : null,
  ]
    .filter(Boolean)
    .join("\n");

  // Indexer cell telemetry
  const idxSnap = indexers.snapshot;
  const idxStats = idxSnap?.statistics;
  const idxSuccessRate =
    idxStats && idxStats.searches > 0 && idxStats.successRate != null
      ? `${idxStats.successRate.toFixed(1)}%`
      : null;
  const idxIssue = Boolean(
    indexers.error ||
      idxSnap?.statisticsErrorCode ||
      (idxStats && idxStats.searches > 0 && idxStats.successRate != null && idxStats.successRate < 80),
  );
  const idxTooltip = idxSnap
    ? [
        `${t("homeIndexers.title")} · ${t("v2.console.indexersEnabled", { count: idxSnap.total })}`,
        idxStats
          ? `${t("indexerOverview.searches")}: ${idxStats.searches} · ${t("indexerOverview.successRate")}: ${idxSuccessRate ?? "—"} · ${t("indexerOverview.averageElapsed")}: ${idxStats.averageElapsedMs != null ? `${(idxStats.averageElapsedMs / 1000).toFixed(1)}s` : "—"}`
          : null,
        idxSnap.statisticsErrorCode ? idxSnap.statisticsErrorCode : null,
      ]
        .filter(Boolean)
        .join("\n")
    : t("v2.console.openIndexerSettings");

  // Subscription schedule telemetry
  const subAttentionCount = subData?.homeSubscriptionSummary.attention ?? 0;
  const subTotal = subData?.homeSubscriptionSummary.total ?? null;
  const scheduleDisplay =
    activeCheckCount > 0
      ? t("v2.console.checkingAll")
      : nextRunAt
        ? formatDateTime(nextRunAt, "compact")
        : latestScheduled?.startedAt
          ? formatDateTime(latestScheduled.startedAt, "compact")
          : subTotal != null
            ? `${subTotal}`
            : "—";
  const scheduleTooltip = [
    t("v2.console.subscriptionSchedule"),
    subTotal != null
      ? `${t("performerWorkspace.filters.subscribed")}: ${formatInt(subTotal)}`
      : null,
    nextRunAt ? t("v2.console.nextCheck", { time: formatDateTime(nextRunAt, "compact") }) : null,
    latestScheduled?.startedAt
      ? `${t("v2.performers.lastChecked")}: ${formatDateTime(latestScheduled.startedAt, "compact")}`
      : null,
    t("v2.console.openCheckHistory"),
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <>
      <section className="v2-health-strip" aria-label={t("home.services")}>
        {/* 1. Stash */}
        <Link to="/settings/stash" className="v2-health-cell v2-health-cell--link" title={stashTooltip}>
          <div className="v2-health-cell__primary">
            <span className={`v2-dot ${stashOk ? "v2-dot--success" : "v2-dot--warning"}`} />
            <span className="v2-health-cell__name">Stash</span>
            <span
              className="v2-health-cell__status"
              style={{ color: stashOk ? "var(--v2-success)" : "var(--v2-warning)" }}
            >
              {stashOk ? t("v2.console.stashConnected") : t("v2.console.stashUnavailable")}
            </span>
          </div>
          <div className="v2-health-cell__meta">
            <span className="v2-mono">
              {stashOk && stashStats?.sceneCount != null
                ? t("v2.console.scenesCount", { count: formatInt(stashStats.sceneCount) })
                : !stashOk && stashStats?.okAt
                  ? formatDateTime(stashStats.okAt, "compact")
                  : stashOk
                    ? "OK"
                    : "—"}
            </span>
          </div>
        </Link>

        {/* 2. Indexers */}
        <Link to="/settings/indexers" className="v2-health-cell v2-health-cell--link" title={idxTooltip}>
          <div className="v2-health-cell__primary">
            <span
              className={`v2-dot ${
                indexers.error
                  ? "v2-dot--danger"
                  : idxIssue
                    ? "v2-dot--warning"
                    : idxSnap
                      ? "v2-dot--success"
                      : "v2-dot--warning"
              }`}
            />
            <span className="v2-health-cell__name">{t("homeIndexers.title")}</span>
            <span className="v2-mono v2-health-cell__metric">
              {idxSnap ? t("v2.console.indexersEnabled", { count: idxSnap.total }) : "—"}
            </span>
          </div>
          <div className="v2-health-cell__meta">
            {idxSuccessRate ? <span className="v2-mono">{idxSuccessRate}</span> : null}
            {idxSnap?.statisticsErrorCode || indexers.error ? (
              <span className="v2-health-cell__alert">
                {t("v2.console.indexersIssues", { count: 1 })}
              </span>
            ) : null}
          </div>
        </Link>

        {/* 3. Downloader (qBittorrent) */}
        <Provider value={settingsClient}>
          <DownloaderHealthCell />
        </Provider>

        {/* 4. Subscription schedule */}
        <div
          role="button"
          tabIndex={0}
          className="v2-health-cell v2-health-cell--link v2-health-cell--interactive"
          title={scheduleTooltip}
          onClick={() => openCheckHistory(null)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              openCheckHistory(null);
            }
          }}
        >
          <div className="v2-health-cell__primary">
            <FontAwesomeIcon
              icon={faBinoculars}
              style={{ color: "var(--v2-accent)", flexShrink: 0 }}
              aria-hidden="true"
            />
            <span className="v2-health-cell__name">{t("v2.console.subscriptionSchedule")}</span>
            <span className="v2-mono v2-health-cell__metric">{scheduleDisplay}</span>
          </div>
          {subTotal != null || subAttentionCount > 0 ? (
            <div className="v2-health-cell__meta">
              {subTotal != null ? (
                <span className="v2-mono">
                  {t("performerWorkspace.filters.subscribed")} {formatInt(subTotal)}
                </span>
              ) : null}
              {subAttentionCount > 0 ? (
                <Link
                  to="/performers?filter=error"
                  className="v2-health-cell__alert"
                  title={t("performerWorkspace.filters.error")}
                  onClick={(event) => event.stopPropagation()}
                >
                  {t("v2.console.performersAttention", { count: subAttentionCount })}
                </Link>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>

      {needsSetup ? (
        <section className="v2-panel v2-console-setup" aria-label={t("workbench.setupTitle")}>
          <div className="v2-console-setup__head">
            <span className="v2-console-setup__icon" aria-hidden="true">
              <FontAwesomeIcon icon={faBolt} />
            </span>
            <div className="v2-console-setup__copy">
              <strong className="v2-console-setup__title">{t("workbench.setupTitle")}</strong>
              <span className="v2-console-setup__desc">{t("workbench.setupDetail")}</span>
            </div>
          </div>
          <div className="v2-console-setup__steps">
            {setupItems.map((item) => (
              <Link
                key={item.key}
                to={item.to}
                className={`v2-setup-step${item.configured ? " is-done" : ""}`}
              >
                <FontAwesomeIcon
                  icon={item.configured ? faCheck : faCircleExclamation}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
                <span className="v2-setup-step__state">
                  {t(item.configured ? "workbench.configured" : "workbench.configure")}
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {error ? (
        <div
          className="v2-panel v2-workspace-shell__error"
          role="alert"
        >
          <span>{describeQueryError(error)}</span>
          <button
            type="button"
            className="v2-btn v2-btn--sm"
            onClick={() => refreshOverview({ requestPolicy: "network-only" })}
          >
            {t("common.retry")}
          </button>
        </div>
      ) : null}

      {/* Intervention Inbox with Stitch borderless blue-underline tabs & 3 -> +5 expansion */}
      <section className="v2-panel" aria-label={t("v2.console.triageTitle")}>
        <V2LoadingBar
          active={
            inboxTab === "tasks"
              ? fetching && Boolean(overview)
              : reviewsFetching && pendingReviewItems.length > 0
          }
        />
        <div className="v2-panel__header v2-console-inbox__header">
          <div className="v2-console-inbox__left">
            <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>
              {t("v2.console.triageTitle")}
            </h2>
            <div className="v2-inbox-tabs" role="tablist" aria-label={t("v2.console.triageTitle")}>
              <button
                type="button"
                role="tab"
                aria-selected={inboxTab === "tasks"}
                className={`v2-inbox-tab${inboxTab === "tasks" ? " is-active" : ""}`}
                onClick={() => setInboxTab("tasks")}
              >
                <span>
                  {t("v2.console.attentionTab", {
                    count: overview?.attention ?? attentionTasks.length,
                  })}
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={inboxTab === "reviews"}
                className={`v2-inbox-tab${inboxTab === "reviews" ? " is-active" : ""}`}
                onClick={() => setInboxTab("reviews")}
              >
                <span>{t("v2.console.reviewsTab", { count: pendingReviewCount })}</span>
              </button>
            </div>
          </div>

          <div className="v2-console-inbox__right">
            {inboxTab === "tasks" && (overview?.attention ?? attentionTasks.length) > 0 ? (
              <button
                type="button"
                className="v2-btn v2-btn--primary v2-btn--sm"
                title={t("v2.console.openQueue")}
                onClick={openTriageModal}
              >
                <span>{t("v2.console.openQueue")}</span>
              </button>
            ) : null}
            {inboxTab === "reviews" && pendingReviewCount > 0 ? (
              <button
                type="button"
                className="v2-btn v2-btn--primary v2-btn--sm"
                title={t("v2.console.openQueue")}
                onClick={openReviewQueue}
              >
                <span>{t("v2.console.openQueue")}</span>
              </button>
            ) : null}
          </div>
        </div>

        {inboxTab === "tasks" ? (
          fetching && !overview ? (
            <V2LoadingState />
          ) : !error && attentionTasks.length === 0 ? (
            <div className="v2-console-inbox__empty">
              <span style={{ fontWeight: 500 }}>{t("v2.console.triageClear")}</span>
              <span style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
                {t("v2.console.triageClearDetail")}
              </span>
            </div>
          ) : attentionTasks.length > 0 ? (
            <>
              <V2TaskListTable
                tasks={attentionTasks.slice(0, visibleTaskCount)}
                selectable={false}
                pendingRetryId={pendingRetry}
                onOpenTask={openTaskInPlace}
                onRetryTask={(id) => void handleRetry(id)}
                onOpenDialog={(target, mode) => setRowDialog({ task: target, mode })}
              />
              {attentionTasks.length > visibleTaskCount ? (
                <button
                  type="button"
                  className="v2-inbox-expand-btn"
                  title={t("v2.console.showMoreRows", {
                    count: attentionTasks.length - visibleTaskCount,
                  })}
                  onClick={() => setVisibleTaskCount((n) => n + INBOX_EXPAND_STEP)}
                >
                  <FontAwesomeIcon icon={faChevronDown} aria-hidden="true" />
                  <span>
                    {t("v2.console.showMoreRows", {
                      count: attentionTasks.length - visibleTaskCount,
                    })}
                  </span>
                </button>
              ) : null}
            </>
          ) : null
        ) : reviewsError ? (
          <div style={{ padding: 16, color: "var(--v2-danger)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <span>{describeQueryError(reviewsError)}</span>
            <button
              type="button"
              className="v2-btn v2-btn--sm"
              onClick={() => refreshReviews({ requestPolicy: "network-only" })}
            >
              {t("common.retry")}
            </button>
          </div>
        ) : reviewsFetching && pendingReviewItems.length === 0 ? (
          <V2LoadingState />
        ) : pendingReviewItems.length === 0 ? (
          <div className="v2-console-inbox__empty">
            <span style={{ fontWeight: 500 }}>{t("v2.console.reviewsClear")}</span>
            <span style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
              {t("v2.console.reviewsClearDetail")}
            </span>
          </div>
        ) : (
          <>
            <V2ReviewListTable
              items={pendingReviewItems.slice(0, visibleReviewCount)}
              selectable={false}
              pendingKeys={pendingReviewKeys}
              onOpenFilm={(item) => navigate(`/reviews?film=${encodeURIComponent(item.key)}`)}
              onRunAction={(item, action) => void handleReviewAction(item, action)}
              onOpenTask={openTaskInPlace}
            />
            {pendingReviewItems.length > visibleReviewCount ? (
              <button
                type="button"
                className="v2-inbox-expand-btn"
                title={t("v2.console.showMoreRows", {
                  count: pendingReviewItems.length - visibleReviewCount,
                })}
                onClick={() => setVisibleReviewCount((n) => n + INBOX_EXPAND_STEP)}
              >
                <FontAwesomeIcon icon={faChevronDown} aria-hidden="true" />
                <span>
                  {t("v2.console.showMoreRows", {
                    count: pendingReviewItems.length - visibleReviewCount,
                  })}
                </span>
              </button>
            ) : null}
          </>
        )}
      </section>

      <div className="v2-console-split">
        <section className="v2-panel">
          <V2LoadingBar active={fetching && Boolean(overview)} />
          <div className="v2-panel__header">
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>
              {t("v2.console.activeTitle", { count: overview?.active ?? activeTasks.length })}
            </h3>
            <Link to={v2RunningTasksHref()} className="v2-inline-link">
              <span>{t("v2.console.viewAllTasks")}</span>
              <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
            </Link>
          </div>
          {fetching && !overview ? (
            <V2LoadingState compact />
          ) : activeTasks.length === 0 ? (
            <div style={{ padding: 16, color: "var(--v2-ash)", fontSize: 12 }}>—</div>
          ) : (
            <div className="v2-table-wrap">
              <table className="v2-table v2-table--fixed">
                <tbody>
                  {activeTasks.map((task) => {
                    const pres = taskCardPresentation(task);
                    const coverSrc = `/api/tasks/${encodeURIComponent(task.id)}/cover`;
                    return (
                      <tr key={task.id} style={{ cursor: "pointer" }} onClick={() => openTaskInPlace(task.id)}>
                        <td>
                          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                            <V2SceneThumb
                              src={coverSrc}
                              alt={task.code}
                              code={task.code}
                              width={66}
                              height={44}
                            />
                            <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                <button
                                  type="button"
                                  className="v2-row-link v2-mono"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    openTaskInPlace(task.id);
                                  }}
                                >
                                  {task.code}
                                </button>
                              </div>
                              <div className="v2-row-meta">
                                {task.qbittorrentState
                                  ? qbittorrentStateLabel(task.qbittorrentState, t)
                                  : pres.label}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td style={{ width: 170 }}>
                          <div className="v2-progress">
                            <div
                              className="v2-progress__fill"
                              style={{ width: `${Math.min(100, Math.max(0, pres.progressPercent))}%` }}
                            />
                          </div>
                          <div
                            className="v2-mono"
                            style={{ fontSize: 11, color: "var(--v2-secondary)", marginTop: 4, textAlign: "right" }}
                          >
                            {pres.showDownloadProgress ? `${pres.progressPercent.toFixed(1)}%` : pres.label}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="v2-panel">
          <V2LoadingBar active={fetching && Boolean(overview)} />
          <div className="v2-panel__header">
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>
              {t("v2.console.recentTitle", {
                count: overview?.completedLast24Hours ?? recentTasks.length,
              })}
            </h3>
            <Link to="/ops/stats" className="v2-inline-link">
              <span>{t("v2.console.viewStats")}</span>
              <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
            </Link>
          </div>
          {fetching && !overview ? (
            <V2LoadingState compact />
          ) : recentTasks.length === 0 ? (
            <div style={{ padding: 16, color: "var(--v2-ash)", fontSize: 12 }}>—</div>
          ) : (
            <div className="v2-table-wrap">
              <table className="v2-table v2-table--fixed">
                <tbody>
                  {recentTasks.map((task) => {
                    const coverSrc = `/api/tasks/${encodeURIComponent(task.id)}/cover`;
                    const ingestedTime = task.ingestCompletedAt || task.updatedAt;
                    const stashUrl = resolveStashSceneUrl(task);
                    return (
                      <tr key={task.id} style={{ cursor: "pointer" }} onClick={() => openTaskInPlace(task.id)}>
                        <td>
                          <div className="v2-recent-item">
                            <V2SceneThumb
                              src={coverSrc}
                              alt={task.code}
                              code={task.code}
                              width={66}
                              height={44}
                            />
                            <div className="v2-recent-item__body">
                              <div className="v2-recent-item__top">
                                <button
                                  type="button"
                                  className="v2-row-link v2-mono"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    openTaskInPlace(task.id);
                                  }}
                                >
                                  {task.code}
                                </button>
                                <time
                                  className="v2-mono v2-recent-item__time"
                                  dateTime={ingestedTime ?? undefined}
                                  title={ingestedTime ? formatDateTime(ingestedTime) : undefined}
                                >
                                  {ingestedTime ? formatDateTime(ingestedTime, "compact") : "—"}
                                </time>
                              </div>
                              <div className="v2-recent-item__bottom">
                                <div
                                  className="v2-row-meta v2-recent-item__title"
                                  title={task.film?.title || t("tasks.filters.completed")}
                                >
                                  {task.film?.title || t("tasks.filters.completed")}
                                </div>
                                {stashUrl ? (
                                  <a
                                    className="v2-recent-item__stash"
                                    href={stashUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={t("v2.tasks.openInStash")}
                                    aria-label={t("v2.tasks.openInStash")}
                                    onClick={(event) => event.stopPropagation()}
                                  >
                                    <FontAwesomeIcon icon={faArrowUpRightFromSquare} aria-hidden="true" />
                                    <span>{t("workbench.openStash")}</span>
                                  </a>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <V2TaskActionDialog
        taskId={rowDialog?.task.id ?? null}
        initialTask={rowDialog?.task ?? null}
        mode={rowDialog?.mode ?? null}
        onClose={() => setRowDialog(null)}
        onUpdated={() => refreshOverview({ requestPolicy: "network-only", silent: true })}
        onDeleted={() => refreshOverview({ requestPolicy: "network-only", silent: true })}
        pushToast={pushToast}
      />
    </>
  );
}
