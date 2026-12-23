import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowDown, faArrowRight, faBinoculars } from "@fortawesome/free-solid-svg-icons";
import { useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useOutletContext } from "react-router";
import { useTranslation } from "react-i18next";
import { Provider } from "urql";
import { taskHref } from "../../components/tasks/taskLocation";
import { settingsClient } from "../../graphql/client";
import { useFragment as readFragment } from "../../graphql/generated/fragment-masking";
import {
  DownloaderSummaryDocumentDocument,
  HomeServiceStatusDocument,
  HomeSubscriptionCheckRunFieldsFragmentDoc,
  HomeSubscriptionSummaryDocument,
  HomeTaskFragmentDoc,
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
import { V2SceneThumb } from "../components/V2SceneThumb";
import { V2StatusBadge } from "../components/V2StatusBadge";
import { mapTaskToneToV2 } from "../components/V2StatusBadge";
import { isCodeVr } from "../utils/upcomingGrouping";
import { v2RunningTasksHref, v2TaskRowLabels } from "../utils/v2RouteMap";
import type { V2OutletContext } from "../V2AppLayout";
import { useV2ShellSummary } from "../V2ShellSummaryContext";

function formatStall(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return "—";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${Math.max(1, m)}m`;
}

function DownloaderHealthCell() {
  const { t } = useTranslation();
  const [{ data, error }] = useQuery({
    query: DownloaderSummaryDocumentDocument,
    requestPolicy: "network-only",
  });
  const snap = data?.downloader;
  const healthy = Boolean(snap?.connected && !snap.stale && !error);
  return (
    <div className="v2-health-cell">
      <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
        <span className={`v2-dot ${error ? "v2-dot--danger" : healthy ? "v2-dot--success" : "v2-dot--warning"}`} />
        <span style={{ fontWeight: 600 }}>{t("downloader.title")}</span>
      </div>
      <span className="v2-mono" style={{ fontSize: 12, color: "var(--v2-secondary)", whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: 4 }}>
        {error ? (
          t("v2.console.stashUnavailable")
        ) : snap ? (
          <>
            <FontAwesomeIcon icon={faArrowDown} aria-hidden="true" style={{ fontSize: 10 }} />
            <span>
              {formatBytesRate(snap.downloadSpeed)} ·{" "}
              {snap.freeSpace == null ? "—" : t("v2.console.qbFreeSpace", { size: formatBytes(snap.freeSpace) })}
            </span>
          </>
        ) : (
          "—"
        )}
      </span>
    </div>
  );
}

export function Component() {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const { pushToast } = useOutletContext<V2OutletContext>();
  const [pendingRetry, setPendingRetry] = useState<string | null>(null);
  const openTaskInPlace = (taskId: string) =>
    navigate(taskHref(location, taskId), { preventScrollReset: true });

  const {
    homeData: data,
    homeError: error,
    homeFetching: fetching,
    refreshHome: refreshOverview,
    releaseData,
    checksData,
  } = useV2ShellSummary();

  const [{ data: statusData, error: statusError }, refreshStatus] = useQuery({
    query: HomeServiceStatusDocument,
    requestPolicy: "cache-and-network",
  });
  const [{ data: subData }, refreshSub] = useQuery({
    query: HomeSubscriptionSummaryDocument,
    requestPolicy: "cache-and-network",
  });
  const indexers = useHomeIndexers(72);
  const { retryTask } = useTaskMutations();

  useServiceStatusEvents({
    onRefresh: () => refreshStatus({ requestPolicy: "network-only", silent: true }),
  });

  usePerformerSubscriptionEvents({
    enabled: true,
    onRefresh: () => {
      refreshSub({ requestPolicy: "network-only", silent: true });
    },
  });

  const activeCheckCount = checksData?.homeSubscriptionChecks.activeCount ?? 0;

  const overview = useMemo(() => {
    if (!data?.homeOverview) return null;
    return {
      ...data.homeOverview,
      attentionTasks: data.homeOverview.attentionTasks.map((item) =>
        taskSummaryToDashboard(readFragment(HomeTaskFragmentDoc, item))
      ),
      activeTasks: data.homeOverview.activeTasks.map((item) =>
        taskSummaryToDashboard(readFragment(HomeTaskFragmentDoc, item))
      ),
      recentTasks: data.homeOverview.recentTasks.map((item) =>
        taskSummaryToDashboard(readFragment(HomeTaskFragmentDoc, item))
      ),
    };
  }, [data?.homeOverview]);

  const latestScheduled = checksData?.homeSubscriptionChecks.latestScheduled
    ? readFragment(HomeSubscriptionCheckRunFieldsFragmentDoc, checksData.homeSubscriptionChecks.latestScheduled)
    : null;

  const pendingReviewCount = releaseData?.releaseWorkSummary.pendingCount ?? 0;
  const attentionTasks = overview?.attentionTasks ?? [];
  const activeTasks = overview?.activeTasks ?? [];
  const recentTasks = overview?.recentTasks ?? [];

  const handleRetry = async (task: DashboardTask) => {
    if (pendingRetry) return;
    setPendingRetry(task.id);
    try {
      const result = await retryTask({ id: task.id });
      if (result.error) {
        pushToast("tone-danger", describeQueryError(result.error));
      } else {
        pushToast("tone-success", t("home.retried", { task: task.code || task.id }));
        refreshOverview({ requestPolicy: "network-only", silent: true });
      }
    } finally {
      setPendingRetry(null);
    }
  };

  const stashOk = Boolean(statusData?.settingsStatus.stash.ready && !statusError);
  const stashConfigured = Boolean(statusData?.settingsStatus.stash.configured);

  return (
    <>
      <section className="v2-health-strip" aria-label={t("home.services")}>
        <div className="v2-health-cell">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className={`v2-dot ${stashOk ? "v2-dot--success" : "v2-dot--warning"}`} />
            <span style={{ fontWeight: 600 }}>Stash</span>
            <span style={{ color: "var(--v2-secondary)", fontSize: 12 }}>
              {stashOk ? t("v2.console.stashConnected") : t("v2.console.stashUnavailable")}
            </span>
          </div>
          <span className="v2-mono" style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
            {stashConfigured ? (stashOk ? "OK" : "!") : "—"}
          </span>
        </div>

        <div className="v2-health-cell">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span
              className={`v2-dot ${
                indexers.error ? "v2-dot--danger" : indexers.snapshot ? "v2-dot--success" : "v2-dot--warning"
              }`}
            />
            <span style={{ fontWeight: 600 }}>{t("homeIndexers.title")}</span>
          </div>
          <span className="v2-mono" style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
            {indexers.snapshot
              ? t("v2.console.indexersEnabled", { count: indexers.snapshot.total })
              : "—"}
          </span>
        </div>

        <Provider value={settingsClient}>
          <DownloaderHealthCell />
        </Provider>

        <div className="v2-health-cell">
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            <FontAwesomeIcon icon={faBinoculars} style={{ color: "var(--v2-accent)" }} aria-hidden="true" />
            <span className="v2-mono" style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
              {activeCheckCount > 0
                ? t("v2.console.checkingAll")
                : latestScheduled?.startedAt
                  ? formatDateTime(latestScheduled.startedAt, "compact")
                  : subData?.homeSubscriptionSummary.total != null
                    ? `${subData.homeSubscriptionSummary.total}`
                    : "—"}
            </span>
          </div>
          <Link className="v2-btn v2-btn--sm" to="/performers">
            {t("v2.console.checkAll")}
          </Link>
        </div>
      </section>

      {error ? (
        <div
          className="v2-panel"
          role="alert"
          style={{
            padding: "12px 16px",
            borderColor: "var(--v2-danger-border)",
            background: "var(--v2-danger-wash)",
            color: "var(--v2-danger)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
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

      <section className="v2-panel" aria-label={t("v2.console.triageTitle")}>
        <div className="v2-panel__header">
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{t("v2.console.triageTitle")}</h2>
            <V2StatusBadge
              label={t("v2.console.attentionTab", { count: attentionTasks.length })}
              tone={attentionTasks.length > 0 ? "warning" : "neutral"}
              mono
            />
            {pendingReviewCount > 0 ? (
              <Link className="v2-btn v2-btn--sm" to="/reviews">
                {t("v2.console.reviewsTab", { count: pendingReviewCount })}
              </Link>
            ) : null}
          </div>
          {attentionTasks.length > 0 ? (
            <Link className="v2-btn v2-btn--primary v2-btn--sm" to="/tasks/triage">
              {t("v2.console.openQueue")}
            </Link>
          ) : null}
        </div>

        {fetching && !overview ? (
          <div style={{ padding: 20, color: "var(--v2-secondary)" }}>{t("common.loading")}</div>
        ) : !error && attentionTasks.length === 0 ? (
          <div style={{ padding: "14px 16px", display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
            <span style={{ fontWeight: 500 }}>{t("v2.console.triageClear")}</span>
            <span style={{ fontSize: 12, color: "var(--v2-secondary)" }}>{t("v2.console.triageClearDetail")}</span>
          </div>
        ) : attentionTasks.length > 0 ? (
          <div className="v2-table-wrap">
            <table className="v2-table v2-table--responsive">
              <thead>
                <tr>
                  <th>{t("v2.tasks.colFilm")}</th>
                  <th>{t("v2.tasks.colStage")}</th>
                  <th>{t("v2.tasks.colHealth")}</th>
                  <th style={{ textAlign: "right" }}>{t("v2.tasks.colAction")}</th>
                </tr>
              </thead>
              <tbody>
                {attentionTasks.map((task) => {
                  const pres = taskCardPresentation(task);
                  const rowLabels = v2TaskRowLabels(task);
                  return (
                    <tr key={task.id} style={{ cursor: "pointer" }} onClick={() => openTaskInPlace(task.id)}>
                      <td>
                        <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                            <button
                              type="button"
                              className="v2-row-link v2-mono"
                              onClick={(event) => {
                                event.stopPropagation();
                                openTaskInPlace(task.id);
                              }}
                            >
                              {rowLabels.code}
                            </button>
                            {isCodeVr(task.code) ? (
                              <span className="v2-media-card__pill v2-media-card__pill--vr">VR</span>
                            ) : null}
                          </div>
                          {rowLabels.subtitle ? (
                            <div className="v2-row-truncate" title={rowLabels.subtitle}>
                              {rowLabels.subtitle}
                            </div>
                          ) : null}
                          <div className="v2-row-meta">{pres.summary}</div>
                        </div>
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          <V2StatusBadge label={pres.label} tone={mapTaskToneToV2(pres.tone)} />
                          {task.qbittorrentState ? (
                            <V2StatusBadge label={qbittorrentStateLabel(task.qbittorrentState, t)} />
                          ) : null}
                        </div>
                      </td>
                      <td className="v2-mono" style={{ fontSize: 12 }}>
                        {task.deadScore ? (
                          <span style={{ color: "var(--v2-danger)" }}>
                            {formatStall(task.stallSeconds)} · {t("v2.tasks.deadScore", { score: task.deadScore })}
                          </span>
                        ) : (
                          <span style={{ color: "var(--v2-secondary)" }}>{formatStall(task.stallSeconds)}</span>
                        )}
                      </td>
                      <td style={{ textAlign: "right" }} onClick={(event) => event.stopPropagation()}>
                        <button
                          type="button"
                          className="v2-btn v2-btn--sm"
                          disabled={pendingRetry === task.id}
                          onClick={() => void handleRetry(task)}
                        >
                          {pendingRetry === task.id ? t("taskUi.card.retrying") : t("taskUi.card.retry")}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <div className="v2-console-split">
        <section className="v2-panel">
          <div className="v2-panel__header">
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>
              {t("v2.console.activeTitle", { count: activeTasks.length })}
            </h3>
            <Link to={v2RunningTasksHref()} className="v2-inline-link">
              <span>{t("v2.console.viewAllTasks")}</span>
              <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
            </Link>
          </div>
          {activeTasks.length === 0 ? (
            <div style={{ padding: 16, color: "var(--v2-ash)", fontSize: 12 }}>—</div>
          ) : (
            <div className="v2-table-wrap">
              <table className="v2-table">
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
                                {task.qbittorrentState ? qbittorrentStateLabel(task.qbittorrentState, t) : pres.label}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td style={{ width: 170 }}>
                          <div className="v2-progress">
                            <div className="v2-progress__fill" style={{ width: `${Math.min(100, Math.max(0, pres.progressPercent))}%` }} />
                          </div>
                          <div className="v2-mono" style={{ fontSize: 11, color: "var(--v2-secondary)", marginTop: 4, textAlign: "right" }}>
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
          <div className="v2-panel__header">
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>
              {t("v2.console.recentTitle", { count: overview?.completedLast24Hours ?? recentTasks.length })}
            </h3>
            <Link to="/ops/stats" className="v2-inline-link">
              <span>{t("v2.console.viewStats")}</span>
              <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
            </Link>
          </div>
          {recentTasks.length === 0 ? (
            <div style={{ padding: 16, color: "var(--v2-ash)", fontSize: 12 }}>—</div>
          ) : (
            <div className="v2-table-wrap">
              <table className="v2-table">
                <tbody>
                  {recentTasks.map((task) => {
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
                              <div className="v2-row-meta">
                                {formatDateTime(task.updatedAt, "compact")}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td style={{ textAlign: "right" }}>
                          <V2StatusBadge label={t("taskModel.states.completed")} tone="success" />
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
    </>
  );
}
