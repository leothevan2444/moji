import { LoadingIndicator } from "../components/common/LoadingIndicator";
import { reviewHref } from "../components/reviews/reviewLocation";
import { useAppTimezone } from "../hooks/useAppTimezone";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faMagnifyingGlass, faArrowRight, faCheck, faCircleExclamation, faRotate, faArrowUpRightFromSquare, faBolt } from "@fortawesome/free-solid-svg-icons";
import { HomeSubscriptions, type HomeChecksView } from "../components/home/HomeSubscriptions";
import { HomeStash } from "../components/home/HomeStash";
import { TaskPrimaryAction } from "../components/tasks/TaskPrimaryAction";
import { formatDateTime, formatRelative, taskFailureSummary, taskPresentation, taskSourceLabel, taskSummary, type DashboardTask } from "../utils";
import type { GraphQLConnectionStatus } from "../graphql/client";
import type { SettingsTab } from "../types";
import type { HomePageDocumentQuery, HomeServiceStatusQuery, HomeSubscriptionSummaryQuery } from "../graphql/generated/graphql";

const settingsForService = (service: string): SettingsTab => service === "qbittorrent" ? "downloader" : "stash";

export interface HomePageProps {
  releaseSummary?: { pendingCount: number; upcomingCount?: number | null } | null;
  releaseSummaryError?: string | null;
 downloader?: ReactNode;
 indexers?: ReactNode;
  checks?: HomeChecksView | null;
  checksError?: string | null;
  onRefreshChecks?: () => void;
  onOpenCheck?: (id: string) => void;
  overview: (Omit<HomePageDocumentQuery["homeOverview"], "attentionTasks" | "activeTasks" | "recentTasks" | "sequence" | "streamId"> & { attentionTasks: DashboardTask[]; activeTasks: DashboardTask[]; recentTasks: DashboardTask[] }) | null;
  runtimeSettings: HomePageDocumentQuery["settings"] | null;
  runtimeStatus: HomeServiceStatusQuery["settingsStatus"] | null;
  subscription: HomeSubscriptionSummaryQuery["homeSubscriptionSummary"] | null;
  overviewError: string | null;
  statusError: string | null;
  statusFetching?: boolean;
  subscriptionError: string | null;
  fetching: boolean;
  connectionStatus: GraphQLConnectionStatus;
  pendingTaskRetryId: string | null;
  onRefresh: () => void;
  onRefreshStatus: () => void;
  onRefreshSubscription: () => void;
  search?: ReactNode;
  onOpenTask: (id: string) => void;
  onConfirmFiles: (id: string) => void;
  onRetryTask: (id: string) => void;
  onResolveTask: (id: string) => void;
  onOpenQueue: () => void;
  onOpenSettings: (tab: SettingsTab) => void;
}

export function HomePage(props: HomePageProps) {
  const location = useLocation();
  const searchRoot = useRef<HTMLDivElement>(null);
  useAppTimezone();
  const { t } = useTranslation();
  const { overview, runtimeSettings: settings, runtimeStatus: status } = props;
  const metrics = [
    { key: "attention", count: overview?.attention, to: "/tasks?status=failed", tone: "attention" },
    { key: "active", count: overview?.active, to: "/tasks?status=active", tone: "active" },
    { key: "waiting", count: overview?.waiting, to: "/tasks?status=waiting", tone: "waiting" },
    { key: "completed", count: overview?.completedLast24Hours, to: "/tasks?status=completed&completedWithin=24h", tone: "completed" },
    { key: "review", count: props.releaseSummary?.pendingCount, to: reviewHref(location), tone: "active" },
    { key: "upcoming", count: props.releaseSummary?.upcomingCount, to: "/?upcoming=1", tone: "waiting" }
  ];
  const unconfigured = status ? (["stash", "qbittorrent"] as const).filter(service => !status[service].configured) : [];
  const needsSetup = Boolean(status && (!status.ingest?.configured || unconfigured.length));
  const serviceNames = { stash: "Stash", qbittorrent: "qBittorrent" };
  const [connectionInterrupted, setConnectionInterrupted] = useState(() => ["disconnected", "error"].includes(props.connectionStatus));
  useEffect(() => {
    if (props.connectionStatus === "connected") setConnectionInterrupted(false);
    else if (["disconnected", "error"].includes(props.connectionStatus)) setConnectionInterrupted(true);
  }, [props.connectionStatus]);
  const error = (message: string | null, retry: () => void, hasData = false) => message ? <div className="home-module-error" role="status">{hasData ? <strong>{t("workbench.refreshFailed")}</strong> : null}<p>{message}</p><button type="button" className="ghost-button" onClick={retry}>{t("common.retry")}</button></div> : null;
  const loading = <LoadingIndicator variant="section" label={t("common.loading")} />;

  return <div className="home-workspace">
    <section className="home-intro section-band">
      {connectionInterrupted ? <aside className="home-alert home-connection-alert" role="status">
        <FontAwesomeIcon icon={faCircleExclamation} aria-hidden="true" />
        <div><strong>{t("workbench.offline")}</strong></div>
        <button type="button" className="ghost-button" disabled={props.fetching} onClick={props.onRefresh}>{t("common.retry")}</button>
      </aside> : null}
      <div ref={searchRoot}>{props.search}</div>
      <div className="home-metrics" aria-label={t("workbench.overview")}>
        {metrics.map(metric => <Link key={metric.key} to={metric.to} className={`home-metric home-metric--${metric.tone}`} title={metric.key==="review"||metric.key==="upcoming"?props.releaseSummaryError??(metric.key==="upcoming"&&metric.count==null?t("releaseReview.unknownUpcoming"):undefined):undefined}><span>{metric.key==="review"?t("releaseReview.title"):metric.key==="upcoming"?t("upcoming.title"):t(`workbench.metrics.${metric.key}`)}</span><strong>{metric.count ?? "—"}</strong><FontAwesomeIcon icon={faArrowRight} aria-hidden="true" /></Link>)}
      </div>
      {error(props.releaseSummaryError ?? null, props.onRefresh, Boolean(props.releaseSummary))}
    </section>

    {needsSetup ? <section className="home-alert home-alert--setup" aria-label={t("workbench.setupTitle")}><FontAwesomeIcon icon={faBolt} aria-hidden="true" /><div><strong>{t("workbench.setupTitle")}</strong><p>{t("workbench.setupDetail")}</p><div className="home-setup-steps">{(["stash", "qbittorrent", "ingest"] as const).map(service => <button type="button" key={service} onClick={() => props.onOpenSettings(settingsForService(service))}><FontAwesomeIcon icon={status?.[service]?.configured ? faCheck : faCircleExclamation} aria-hidden="true" />{service === "ingest" ? t("workbench.delivery") : serviceNames[service]} · {t(status?.[service]?.configured ? "workbench.configured" : "workbench.configure")}</button>)}</div></div></section>
      : null}

    <div className="home-grid">
      <div className="home-main">
      <section className="home-panel home-attention" aria-labelledby="home-attention-title">
        <div className="home-panel-heading"><h2 id="home-attention-title">{t("workbench.attention")} {overview && overview.attention > 0 ? <span className="home-count">{overview.attention}</span> : null}</h2>{overview && overview.attention > 0 ? <button type="button" className="ghost-button" onClick={props.onOpenQueue}>{t("workbench.handleQueue")}<FontAwesomeIcon icon={faArrowRight} aria-hidden="true" /></button> : <FontAwesomeIcon icon={faCheck} className="home-success" aria-hidden="true" />}</div>
        {error(props.overviewError, props.onRefresh, Boolean(overview))}
        {!overview ? !props.overviewError && loading : overview.attentionTasks.length ? <><div className="home-task-list">{overview.attentionTasks.map(task => <HomeTaskRow key={task.id} task={task} attention {...props} />)}</div><Link className="home-more" to="/tasks?status=failed">{t("workbench.allAttention")}<FontAwesomeIcon icon={faArrowRight} aria-hidden="true" /></Link></> : <p className="home-empty home-empty--compact">{t("workbench.noAttention")}</p>}
      </section>

      <div className="home-task-columns">
      <section className="home-panel home-active" aria-labelledby="home-active-title">
        <div className="home-panel-heading"><h2 id="home-active-title">{t("workbench.active")}</h2><Link to="/tasks?status=active">{t("workbench.allTasks")} <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" /></Link></div>
        {!overview ? !props.overviewError && loading : overview.activeTasks.length ? <div className="home-task-list">{overview.activeTasks.map(task => <HomeTaskRow key={task.id} task={task} {...props} />)}</div> : <div className="home-empty"><FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden="true" /><strong>{t(overview.waiting ? "workbench.waitingTitle" : "workbench.emptyTitle")}</strong><p>{t(overview.waiting ? "workbench.waitingDetail" : "workbench.emptyDetail")}</p><button type="button" className="ghost-button" onClick={() => searchRoot.current?.querySelector("input")?.focus()}>{t("workbench.findMovie")} <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" /></button></div>}
      </section>

      <section className="home-panel home-recent" aria-labelledby="home-recent-title">
        <div className="home-panel-heading"><h2 id="home-recent-title">{t("workbench.recent")}</h2><Link to="/tasks?status=completed">{t("workbench.allCompleted")} <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" /></Link></div>
        {!overview ? !props.overviewError && loading : overview.recentTasks.length ? <div className="home-task-list">{overview.recentTasks.map(task => {
          const base = settings?.stash.url;
          const sceneId = task.stashSceneIds[0];
          const url = base && /^https?:\/\//i.test(base) && sceneId ? `${base.replace(/\/$/, "")}/scenes/${encodeURIComponent(sceneId)}` : null;
          return <div key={task.id} className="home-task-row"><span className="home-complete-icon"><FontAwesomeIcon icon={faCheck} aria-hidden="true" /></span><div className="home-task-copy"><div className="home-task-title-line"><button type="button" className="home-task-title" data-task-id={task.id} onClick={() => props.onOpenTask(task.id)}>{taskSummary(task)}</button><span className="home-task-source">{taskSourceLabel(task.source)}</span></div><time className="home-muted" dateTime={task.ingestCompletedAt ?? undefined} title={formatDateTime(task.ingestCompletedAt)}>{t("workbench.completedAt", { time: formatRelative(task.ingestCompletedAt) })}</time></div>{url ? <a className="home-stash-link" href={url} target="_blank" rel="noopener noreferrer">{t("workbench.openStash")}<FontAwesomeIcon icon={faArrowUpRightFromSquare} aria-hidden="true" /></a> : null}</div>;
        })}</div> : <p className="home-empty home-empty--compact">{t("workbench.noRecent")}</p>}
      </section>
      </div>

      </div>
      <aside className="home-sidebar">
      <HomeSubscriptions subscription={props.subscription} subscriptionError={props.subscriptionError} onRetrySubscription={props.onRefreshSubscription} snapshot={props.checks ?? null} error={props.checksError ?? null} onRetry={props.onRefreshChecks ?? props.onRefresh} onOpenRun={id => props.onOpenCheck?.(id)} />
      <HomeStash status={status} url={settings?.stash.url ?? ""} error={props.statusError} refreshing={props.statusFetching} onRefresh={props.onRefreshStatus} />
      {props.indexers}
      {props.downloader}
      </aside>
    </div>
  </div>;
}

function HomeTaskRow({ task, attention = false, onOpenTask, onConfirmFiles, onRetryTask, onResolveTask, pendingTaskRetryId }: Pick<HomePageProps, "onOpenTask" | "onConfirmFiles" | "onRetryTask" | "onResolveTask" | "pendingTaskRetryId"> & { task: DashboardTask; attention?: boolean }) {
  const { t, i18n } = useTranslation();
  const title = taskSummary(task);
  const issueKey = `workbench.issues.${task.stageErrorCode ?? ""}`;
  const failure = i18n.exists(issueKey) ? t(issueKey) : taskFailureSummary(task).title;
  const presentation = taskPresentation(task);
  const trimmedTorrent = task.torrentName?.trim() ?? "";
  const torrentTitle = trimmedTorrent && trimmedTorrent !== title ? trimmedTorrent : null;
  return <div className={`home-task-row ${attention ? "home-task-row--attention" : ""}`}>
    <span className={`home-task-marker ${attention ? "home-warning" : ""}`}><FontAwesomeIcon icon={attention ? faCircleExclamation : faBolt} aria-hidden="true" /></span>
    <div className="home-task-copy">
      {attention ? <>
        <div className="home-task-primary">
          <div className="home-task-title-line">
            <button type="button" data-task-id={task.id} className="home-task-title" onClick={() => onOpenTask(task.id)}>{title}</button>
            <span className="home-task-source">{taskSourceLabel(task.source)}</span>
          </div>
        </div>
        <div className="home-task-context">
          <span className="home-muted">{failure}</span>
          <div className="home-task-meta">
            <time dateTime={task.createdAt} title={formatDateTime(task.createdAt)}>{t("taskExperience.created", { time: formatRelative(task.createdAt) })}</time>
            {torrentTitle ? <span className="home-task-torrent" title={torrentTitle}>{torrentTitle}</span> : null}
          </div>
        </div>
      </> : <>
        <div className="home-task-title-line">
          <button type="button" data-task-id={task.id} className="home-task-title" onClick={() => onOpenTask(task.id)}>{title}</button>
          <span className="home-task-source">{taskSourceLabel(task.source)}</span>
        </div>
        <span className="home-muted">{presentation.label}</span>
        {presentation.showDownloadProgress ? <div className="home-progress" role="progressbar" aria-label={t("taskModel.states.downloading")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={presentation.progressPercent}><span style={{ width: `${presentation.progressPercent}%` }} /></div> : null}
      </>}
    </div>
    {attention ? <TaskPrimaryAction task={task} pendingRetry={pendingTaskRetryId === task.id} onResolve={onResolveTask} onFiles={onConfirmFiles} onRetry={onRetryTask} /> : presentation.showDownloadProgress ? <span className="home-progress-value">{presentation.progressPercent}%</span> : <button className="home-inline-button" type="button" aria-label={t("taskUi.card.aria", { task: title, status: presentation.label })} onClick={() => onOpenTask(task.id)}><FontAwesomeIcon icon={faArrowRight} /></button>}
  </div>;
}
