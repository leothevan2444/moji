import { createPortal } from "react-dom";
import { HomeSearch } from "../../components/search/HomeSearch";
import { LoadingIndicator } from "../../components/common/LoadingIndicator";
import { LoadingContent } from "../../components/common/LoadingContent";
import { ReleaseWorkSummaryDocument } from "../../graphql/generated/graphql";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useOutletContext, useSearchParams } from "react-router";

import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import { useTranslation } from "react-i18next";
import { HomeIndexers } from "../../components/home/HomeIndexers";
import { HomeDownloader } from "../../components/home/HomeDownloader";
import { HomePage } from "../../pages/HomePage";
import { Drawer } from "../../components/layout/Drawer";
import { useSubscriptionCheckPolling } from "../../hooks/useSubscriptionCheckPolling";
import { useTaskMutations } from "../../hooks/useTaskMutations";
import { useServiceStatusEvents } from "../../hooks/useServiceStatusEvents";
import { useTaskSnapshotRecoveryGeneration } from "../../graphql/taskRecovery";
import { subscribeTaskBatches, taskStreamCursor } from "../../graphql/taskRealtime";
import { useTaskDetail } from "../../hooks/useTaskDetail";
import { taskSummaryToDashboard } from "../../utils/taskSummary";
import { useTaskEvents } from "../../hooks/useTaskEvents";
import { usePerformerSubscriptionEvents } from "../../hooks/usePerformerSubscriptionEvents";
import { describeQueryError } from "../../services/queryError";
import { taskSummary } from "../../utils/taskUtils";
import { useFragment as readFragment } from "../../graphql/generated/fragment-masking";
import { HomePageDocumentDocument, HomeSubscriptionChecksDocument, HomeSubscriptionCheckRunFieldsFragmentDoc, SubscriptionCheckDetailDocument, SubscriptionCheckFieldsFragmentDoc, HomeServiceStatusDocument, HomeSubscriptionSummaryDocument, HomeTaskFragmentDoc, TaskDeletePolicy } from "../../graphql/generated/graphql";
import type { AppOutletContext } from "../AppLayout";

const SubscriptionCheckDrawer = lazy(() => import("../../components/drawers/SubscriptionCheckDrawer").then(m => ({ default: m.SubscriptionCheckDrawer })));
const TaskFiles = lazy(() => import("../../components/tasks/TaskFiles").then(m => ({ default: m.TaskFiles })));
const TaskDrawer = lazy(() => import("../../components/drawers/TaskDrawer").then(m => ({ default: m.TaskDrawer })));
const SourcingResolutionDrawer = lazy(() => import("../../components/drawers/SourcingResolutionDrawer").then(m => ({ default: m.SourcingResolutionDrawer })));
const ConfirmDeleteDrawer = lazy(() => import("../../components/drawers/ConfirmDeleteDrawer").then(m => ({ default: m.ConfirmDeleteDrawer })));

const UpcomingReleases = lazy(() => import("../../components/discovery/UpcomingReleases").then(m=>({default:m.UpcomingReleases})));

const DownloadManager = lazy(() => import("../../components/downloader/DownloadManager").then(m => ({default:m.DownloadManager})));

export function Component() {
 const [torrentsOpen,setTorrentsOpen]=useState(false);
 const [torrentCount,setTorrentCount]=useState<number|null>(null);
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const closeUpcoming=useCallback(()=>setParams(previous=>{const next=new URLSearchParams(previous);for(const key of [...next.keys()])if(key.startsWith("upcoming"))next.delete(key);return next;}),[setParams]);
  const checkId = params.get("check");
  const taskId = checkId ? null : params.get("task");
  const resolve = params.get("resolve") === "1";
  const filesOnly = params.get("files") === "1";
  const [filesBusy, setFilesBusy] = useState(false);
  const { pushToast, copyText } = useOutletContext<AppOutletContext>();
  const [pendingRetry, setPendingRetry] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [{ data, error, fetching, pending }, refresh] = useQuery({ query: HomePageDocumentDocument, requestPolicy: "cache-and-network" });
  const [{ data: status, error: statusError, fetching: statusFetching }, refreshStatus] = useQuery({ query: HomeServiceStatusDocument, requestPolicy: "cache-and-network" });
  const [{ data: subscriptions, fetching: subscriptionsFetching, error: subscriptionError }, refreshSubscriptions] = useQuery({ query: HomeSubscriptionSummaryDocument, requestPolicy: "cache-and-network" });
  const [releaseSummary, refreshReleaseSummary] = useQuery({ query: ReleaseWorkSummaryDocument, requestPolicy: "cache-and-network" });
  const [{ data: checkData, fetching: checksFetching, error: checksError }, refreshChecks] = useQuery({ query: HomeSubscriptionChecksDocument, requestPolicy: "network-only" });
  const [{ data: checkDetailData, error: checkDetailError, fetching: checkDetailFetching }, refreshCheckDetail] = useQuery({ query: SubscriptionCheckDetailDocument, variables: { id: checkId ?? "" }, pause: !checkId, requestPolicy: "network-only" });
  const loadedCheckRun = checkDetailData?.subscriptionCheck ? readFragment(SubscriptionCheckFieldsFragmentDoc, checkDetailData.subscriptionCheck) : null;
  const checkRun = !checkDetailFetching && loadedCheckRun?.id === checkId ? loadedCheckRun : null;
  const checks = useMemo(() => checkData?.homeSubscriptionChecks ? {
    ...checkData.homeSubscriptionChecks,
    latestFinishedScheduled: checkData.homeSubscriptionChecks.latestFinishedScheduled ? readFragment(HomeSubscriptionCheckRunFieldsFragmentDoc, checkData.homeSubscriptionChecks.latestFinishedScheduled) : null,
    latestScheduled: checkData.homeSubscriptionChecks.latestScheduled ? readFragment(HomeSubscriptionCheckRunFieldsFragmentDoc, checkData.homeSubscriptionChecks.latestScheduled) : null,
    activeRuns: checkData.homeSubscriptionChecks.activeRuns.map(run => readFragment(HomeSubscriptionCheckRunFieldsFragmentDoc, run)),
    recentRuns: checkData.homeSubscriptionChecks.recentRuns.map(run => readFragment(HomeSubscriptionCheckRunFieldsFragmentDoc, run))
  } : null, [checkData?.homeSubscriptionChecks]);
  const readHomeChecks = useCallback((silent: boolean) => { refreshChecks({ requestPolicy: "network-only", silent }); if (checkId) refreshCheckDetail({ requestPolicy: "network-only", silent }); }, [refreshChecks, refreshCheckDetail, checkId]);
  const refreshHomeChecks = useCallback(() => readHomeChecks(false), [readHomeChecks]);
  const pollHomeChecks = useCallback(() => readHomeChecks(true), [readHomeChecks]);
  useSubscriptionCheckPolling(true, Boolean(checks?.activeCount || checkRun?.status === "RUNNING"), pollHomeChecks);
  const [{ data: detail, error: detailError, fetching: detailFetching }, refreshDetail] = useTaskDetail(taskId);
  const { retryTask, deleteTask, deletingTask } = useTaskMutations();
  const timer = useRef<number | null>(null);
  const refreshRef = useRef((_silent = true) => {});
  refreshRef.current = (silent = true) => { refresh({ requestPolicy: "network-only", silent }); if (taskId) refreshDetail({ requestPolicy: "network-only", silent }); };
  const scheduleRefresh = useCallback(() => {
    if (timer.current !== null) return;
    timer.current = window.setTimeout(() => { timer.current = null; refreshRef.current(); }, 800);
  }, []);
  const taskEvents = useTaskEvents();
  useEffect(() => subscribeTaskBatches(events => { if (events.some(event => event.listChanged)) scheduleRefresh(); }), [scheduleRefresh]);
  const recovery = useTaskSnapshotRecoveryGeneration();
  const previousRecovery = useRef(recovery);
  const recoveryPending = useRef<{streamId:string;sequence:number} | null>(null);
  useEffect(() => {
    if (previousRecovery.current !== recovery) {
      previousRecovery.current = recovery;
      const cursor = taskStreamCursor();
      recoveryPending.current = {streamId:cursor.streamId,sequence:cursor.sequence};
    }
    const cursor = taskStreamCursor();
    const boundary = recoveryPending.current;
    if (boundary && data?.homeOverview && data.homeOverview.streamId === boundary.streamId && data.homeOverview.sequence >= boundary.sequence) recoveryPending.current=null;
    if (data?.homeOverview && cursor.readyGeneration && (data.homeOverview.streamId !== cursor.streamId || data.homeOverview.sequence < cursor.journalFloor)) recoveryPending.current = {streamId:cursor.streamId,sequence:cursor.journalFloor};
    if (!pending && recoveryPending.current) { recoveryPending.current = null; scheduleRefresh(); }
  }, [recovery, data, pending, scheduleRefresh]);
  const serviceEvents = useServiceStatusEvents({ onRefresh: () => refreshStatus({ requestPolicy: "network-only", silent: true }) });
  const subscriptionEvents = usePerformerSubscriptionEvents({ enabled: true, onRefresh: () => refreshSubscriptions({ requestPolicy: "network-only", silent: true }) });
  useEffect(() => { if (subscriptionEvents.event) { refreshReleaseSummary({ requestPolicy: "network-only", silent: true }); refreshSubscriptions({ requestPolicy: "network-only", silent: true }); pollHomeChecks(); } }, [subscriptionEvents.event, refreshSubscriptions, pollHomeChecks, refreshReleaseSummary]);
  useEffect(() => () => { if (timer.current !== null) window.clearTimeout(timer.current); }, []);
  // Keep the bounded snapshot current even when a subscription drops silently.
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      refreshRef.current();
      refreshStatus({ requestPolicy: "network-only", silent: true });
      refreshSubscriptions({ requestPolicy: "network-only", silent: true });
      refreshReleaseSummary({ requestPolicy: "network-only", silent: true });
    }, 30000);
    const onVisible = () => { if (document.visibilityState === "visible") { refreshReleaseSummary({ requestPolicy: "network-only", silent: true }); refreshRef.current(); refreshStatus({ requestPolicy: "network-only", silent: true }); refreshSubscriptions({ requestPolicy: "network-only", silent: true }); } };
    document.addEventListener("visibilitychange", onVisible);
    return () => { window.clearInterval(interval); document.removeEventListener("visibilitychange", onVisible); };
  }, [refreshStatus, refreshSubscriptions, refreshReleaseSummary]);
  const overview = useMemo(() => data?.homeOverview ? {
    ...data.homeOverview,
    attentionTasks: data.homeOverview.attentionTasks.map(task => taskSummaryToDashboard(readFragment(HomeTaskFragmentDoc, task))),
    activeTasks: data.homeOverview.activeTasks.map(task => taskSummaryToDashboard(readFragment(HomeTaskFragmentDoc, task))),
    recentTasks: data.homeOverview.recentTasks.map(task => taskSummaryToDashboard(readFragment(HomeTaskFragmentDoc, task)))
  } : null, [data?.homeOverview]);
  const tasks = overview ? [...overview.attentionTasks, ...overview.activeTasks, ...overview.recentTasks] : [];
  const task = detail ? detail.task ?? null : tasks.find(entry => entry.id === taskId) ?? null;
  const openTask = (id: string, resolution = false, files = false) => { const next = new URLSearchParams(params); next.set("task", id); if (resolution) next.set("resolve", "1"); else next.delete("resolve"); if (files) next.set("files", "1"); else next.delete("files"); setParams(next, { preventScrollReset: true }); };
  const closeTask = () => { if (pendingRetry || deletingTask || filesBusy) return; const next = new URLSearchParams(params); next.delete("task"); next.delete("resolve"); next.delete("files"); setParams(next, { replace: true, preventScrollReset: true }); };
  const retry = async (id: string) => {
    if (pendingRetry) return;
    setPendingRetry(id);
    try {
      const result = await retryTask({ id });
      if (result.error) pushToast("tone-danger", describeQueryError(result.error));
      else if (!result.data?.retryTask?.id) pushToast("tone-danger", t("home.retryNoResult"));
      else if (result.data.retryTask.stageStatus === "BLOCKED") { pushToast("tone-danger", t("taskProcessingQueue.stillBlocked")); refreshRef.current(); }
      else { pushToast("tone-success", t("home.retried", { task: tasks.find(entry => entry.id === id)?.code || id })); refreshRef.current(); }
    } catch { pushToast("tone-danger", t("home.retryNoResult")); }
    finally { setPendingRetry(null); }
  };
  const confirmDelete = async (deleteStashScene: boolean) => {
    if (!deleteId) return;
    try {
      const result = await deleteTask({ id: deleteId, deleteStashScene });
      if (result.error) pushToast("tone-danger", describeQueryError(result.error));
      else if (!result.data?.deleteTask?.id) pushToast("tone-danger", t("taskRoute.deleteNoResult"));
      else {
        setDeleteId(null);
        const next = new URLSearchParams(params);
        next.delete("task"); next.delete("resolve"); next.delete("files");
        setParams(next, { replace: true, preventScrollReset: true });
        pushToast("tone-success", t("taskRoute.deleted", { task: task ? taskSummary(task) : deleteId }));
        refreshRef.current();
      }
    } catch { pushToast("tone-danger", t("taskRoute.deleteNoResult")); }
  };
  const openCheck = (id: string) => { const next = new URLSearchParams(params); next.set("check", id); next.delete("task"); next.delete("resolve"); next.delete("files"); setParams(next, { preventScrollReset: true }); };
  const closeCheck = () => { const next = new URLSearchParams(params); next.delete("check"); setParams(next, { replace: true, preventScrollReset: true }); };
  const refreshAll = () => { refreshReleaseSummary({ requestPolicy: "network-only" }); refreshRef.current(false); refreshStatus({ requestPolicy: "network-only" }); refreshSubscriptions({ requestPolicy: "network-only" }); refreshHomeChecks(); };
  return <>
    <HomePage releaseSummary={releaseSummary.fetching ? null : releaseSummary.data?.releaseWorkSummary??null} releaseSummaryError={releaseSummary.error?describeQueryError(releaseSummary.error):null} indexers={<HomeIndexers />} downloader={<HomeDownloader onOpenList={() => { setTorrentCount(null); setTorrentsOpen(true); }} />} checks={checksFetching ? null : checks} checksError={checksError ? describeQueryError(checksError) : null} onRefreshChecks={refreshHomeChecks} onOpenCheck={openCheck} search={<HomeSearch interactionOpen={Boolean(taskId || checkId || torrentsOpen || params.get("torrent") || params.get("upcoming") || params.get("review"))} />} overview={fetching ? null : overview} runtimeSettings={data?.settings ?? null} runtimeStatus={statusFetching ? null : status?.settingsStatus ?? null} subscription={subscriptionsFetching ? null : subscriptions?.homeSubscriptionSummary ?? null}
      overviewError={error ? describeQueryError(error) : null} statusError={statusError ? describeQueryError(statusError) : null} statusFetching={statusFetching} subscriptionError={subscriptionError ? describeQueryError(subscriptionError) : null}
      fetching={fetching || statusFetching} connectionStatus={taskEvents.error || serviceEvents.error || subscriptionEvents.error ? "error" : taskEvents.connectionStatus} pendingTaskRetryId={pendingRetry}
      onRefresh={refreshAll} onRefreshStatus={() => refreshStatus({ requestPolicy: "network-only" })} onRefreshSubscription={() => refreshSubscriptions({ requestPolicy: "network-only" })}
      onOpenTask={id => openTask(id)} onConfirmFiles={id => openTask(id, false, true)} onRetryTask={id => void retry(id)} onResolveTask={id => openTask(id, true)}
      onOpenQueue={() => navigate("/tasks?status=failed&workbench=1", { state: { backgroundLocation: { pathname: "/", search: "" } } })} onOpenSettings={tab => navigate(`/settings/${tab}`)} />
    {params.get("upcoming")==="1"?createPortal(<Suspense fallback={<Drawer visibleDrawer="upcoming" closing={false} title={t("upcoming.title")} onClose={closeUpcoming}><LoadingIndicator label={t("common.loading")}/></Drawer>}><UpcomingReleases onClose={closeUpcoming}/></Suspense>, document.body):null}
    {params.get("torrent") ? createPortal(<Drawer visibleDrawer="torrents" closing={false} title={t("downloader.torrentList")} onClose={() => setParams(previous => { const next = new URLSearchParams(previous); next.delete("torrent"); return next; }, { preventScrollReset: true })}><Suspense fallback={<LoadingIndicator label={t("common.loading")} />}><DownloadManager key={params.get("torrent")} initialHash={params.get("torrent")!} /></Suspense></Drawer>, document.body) : null}
    {torrentsOpen ? <Drawer visibleDrawer="torrents" closing={false} title={torrentCount === null ? t("downloader.torrentList") : t("downloader.torrentListCount", { count: torrentCount })} onClose={() => setTorrentsOpen(false)}><Suspense fallback={<LoadingIndicator label={t("common.loading")} />}><DownloadManager onCountChange={setTorrentCount} /></Suspense></Drawer> : null}
    {checkId ? <Drawer visibleDrawer="subscription-check" closing={false} title={t("subscriptionChecks.title")} onClose={closeCheck}>
      <Suspense fallback={<LoadingIndicator label={t("common.loading")} />}>
        {checkDetailError ? <div className="home-module-error" role="alert"><p>{describeQueryError(checkDetailError)}</p><button type="button" onClick={refreshHomeChecks}>{t("common.retry")}</button></div> : null}
        {checkRun ? <SubscriptionCheckDrawer run={checkRun} /> : checkDetailFetching ? <LoadingIndicator label={t("common.loading")} /> : !checkDetailError ? <p>{t("subscriptionChecks.notFound")}</p> : null}
      </Suspense>
    </Drawer> : null}
    {taskId ? createPortal(<Drawer visibleDrawer={resolve ? "task-resolution" : "task"} closing={false} title={task ? taskSummary(task) : t("taskRoute.details")} onClose={closeTask} closeDisabled={Boolean(pendingRetry) || deletingTask || filesBusy}>
      <Suspense fallback={<LoadingIndicator label={t("common.loading")} />}>
        <LoadingContent loading={detailFetching} preserve>
        {detailError && !task ? <div className="home-module-error"><p>{describeQueryError(detailError)}</p><button type="button" onClick={() => refreshDetail({ requestPolicy: "network-only" })}>{t("common.retry")}</button></div> : detailFetching && !task ? <LoadingIndicator label={t("common.loading")} /> : !task ? <p>{t("taskRoute.notFound")}</p> : filesOnly ? <TaskFiles key={task.id} task={task} onCopy={copyText} onBusyChange={setFilesBusy} onResolved={() => { setFilesBusy(false); pushToast("tone-success", t("mediaFiles.selectionSaved")); openTask(task.id); refreshRef.current(); }} /> : resolve ? <SourcingResolutionDrawer task={task} onNotify={pushToast} onResolved={async () => { openTask(task.id); refreshRef.current(); }} /> : <TaskDrawer task={task} pendingRetry={pendingRetry === task.id} pendingDelete={deletingTask} onCopy={copyText} onResolveTask={id => openTask(id, true)} onRetryTask={id => void retry(id)} onDeleteTask={setDeleteId} />}
        {task ? <LinkToTask id={task.id} /> : null}
      </LoadingContent>
      </Suspense>
    </Drawer>, document.body) : null}
    {deleteId ? createPortal(<Drawer className="drawer--task-delete" visibleDrawer="confirm" closing={false} title={t("taskRoute.deleteTitle")} onClose={() => { if (!deletingTask) setDeleteId(null); }} closeDisabled={deletingTask}><Suspense fallback={null}><ConfirmDeleteDrawer hasStashScenes={Boolean(task?.id === deleteId && task.stashSceneIds.length)} onConfigure={() => navigate("/settings/tasks?panel=deletion")} key={deleteId} taskLabel={task ? taskSummary(task) : deleteId} deletePolicy={data?.settings.system.taskDeletePolicy ?? TaskDeletePolicy.KeepOnly} pending={deletingTask} onConfirm={deleteStashScene => void confirmDelete(deleteStashScene)} onCancel={() => { if (!deletingTask) setDeleteId(null); }} /></Suspense></Drawer>, document.body) : null}
  </>;
}

function LinkToTask({ id }: { id: string }) {
  const { t } = useTranslation();
  return <Link className="home-more" to={`/tasks/${encodeURIComponent(id)}`}>{t("workbench.openTaskCenter")} →</Link>;
}
