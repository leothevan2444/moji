import { taskHref } from "../../components/tasks/taskLocation";
import { LoadingIndicator } from "../../components/common/LoadingIndicator";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useOutletContext, useSearchParams } from "react-router";

import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import { Drawer } from "../../components/layout/Drawer";
import { TasksPage } from "../../pages/TasksPage";
import { useEventCallback } from "../../hooks/useEventCallback";
import { useTaskMutations } from "../../hooks/useTaskMutations";
import { useTaskSnapshotRecoveryGeneration } from "../../graphql/taskRecovery";
import { describeQueryError } from "../../services/queryError";
import { parseTaskSearchParams, serializeTaskSearchParams } from "../searchParams";
import { mergeTaskSelection, taskSummary, type TaskGroupKey } from "../../utils/taskUtils";
import {
  TaskDeletePolicy,
  TasksWorkspaceDocument, TaskListStatus, TaskListSort, SortDirection, TaskSelectionSummariesDocument, TaskAttentionQueueDocument
} from "../../graphql/generated/graphql";
import type { TaskSortKey, TaskStatusFilter } from "../../types";
import type { AppOutletContext } from "../AppLayout";
import { useDebounce } from "../../hooks/useDebounce";
import { latestTaskEvent, subscribeTaskBatches, taskStreamCursor } from "../../graphql/taskRealtime";
import { taskSummaryToDashboard } from "../../utils/taskSummary";
import { useTranslation } from "react-i18next";
import type { TaskBatchResultView } from "../../components/drawers/TaskBatchResultDrawer";

const ConfirmDeleteDrawer = lazy(() => import("../../components/drawers/ConfirmDeleteDrawer").then((m) => ({ default: m.ConfirmDeleteDrawer })));
const TaskBatchResultDrawer = lazy(() => import("../../components/drawers/TaskBatchResultDrawer").then((m) => ({ default: m.TaskBatchResultDrawer })));
const TaskProcessingQueueDrawer = lazy(() => import("../../components/drawers/TaskProcessingQueueDrawer").then(m => ({ default: m.TaskProcessingQueueDrawer })));

export function queueCloseTarget(state: unknown, searchParams: URLSearchParams) {
  const background = (state as { backgroundLocation?: { pathname: string; search?: string } } | null)?.backgroundLocation;
  return background ? `${background.pathname}${background.search ?? ""}` : `/tasks${searchParams.size ? `?${searchParams}` : ""}`;
}

export function Component() {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { pushToast, copyText } = useOutletContext<AppOutletContext>();
  const recoveryGeneration = useTaskSnapshotRecoveryGeneration();
  const observedRecoveryGeneration = useRef(recoveryGeneration);
  const filter = parseTaskSearchParams(searchParams);
  const [groups, setGroups] = useState<Record<TaskGroupKey, boolean>>({ attention: true, waiting: true, active: true, completed: true });
  const [pendingRetry, setPendingRetry] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [confirmDeleteIds, setConfirmDeleteIds] = useState<string[]>([]);
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [batchResult, setBatchResult] = useState<TaskBatchResultView | null>(null);
  const [queueOpen, setQueueOpen] = useState(searchParams.get("workbench") === "1");

  const search = useDebounce(filter.q, 250);
  const [deleteGeneration, setDeleteGeneration] = useState(0);
  const input = useMemo(() => ({ search, page: filter.page ?? 1, pageSize: filter.pageSize ?? 24,
    status: ({ all: TaskListStatus.All, running: TaskListStatus.Active, failed: TaskListStatus.Attention, waiting: TaskListStatus.Waiting, completed: TaskListStatus.Completed })[filter.status],
    sort: ({ title:TaskListSort.Title, createdAt: TaskListSort.Created, releaseDate:TaskListSort.ReleaseDate, progress: TaskListSort.Progress, stalledDuration: TaskListSort.StalledDuration, deadScore: TaskListSort.DeadScore })[filter.sort],
    direction:filter.direction==="asc"?SortDirection.Asc:SortDirection.Desc,
    completedWithin24Hours: searchParams.get("completedWithin") === "24h"
  }), [search, filter.page, filter.pageSize, filter.status, filter.sort, filter.direction, searchParams]);
  const [{ data, fetching, pending, error }, refresh] = useQuery({ query: TasksWorkspaceDocument, variables: { input }, requestPolicy: "cache-and-network" });
  const selectionKey = selectedTaskIds.slice().sort().join("\u0000");
  const selectionIDs = useMemo(() => selectionKey ? selectionKey.split("\u0000") : [], [selectionKey]);
  const [{ data: selectionData, fetching: selectionFetching, pending: selectionPending }, refreshSelection] = useQuery({ query: TaskSelectionSummariesDocument, variables: { ids: selectionIDs }, pause: !selectionIDs.length, requestPolicy: "cache-and-network" });
  useEffect(() => {
    const snapshot = selectionData?.taskSelection; const cursor = taskStreamCursor();
    if (!selectionPending && snapshot && cursor.readyGeneration && (snapshot.streamId !== cursor.streamId || snapshot.sequence < cursor.journalFloor)) refreshSelection({requestPolicy:"network-only",silent:true});
  }, [selectionData, selectionPending, refreshSelection]);
  const selectedTasks = useMemo(() => (selectionData?.taskSelection.items ?? []).map(taskSummaryToDashboard).filter(task => selectedTaskIds.includes(task.id)), [selectionData, selectedTaskIds]);
  const { deleteTask, retryTask, retryTasks, retryingTasks, deleteTasks, deletingTasks } = useTaskMutations();
  const tasks = useMemo(() => (data?.taskPage.items ?? []).map(taskSummaryToDashboard).filter(task => latestTaskEvent(task.id)?.type !== "DELETED"), [data?.taskPage.items, deleteGeneration]);
  const deleteTarget = confirmDeleteIds.length === 1 ? tasks.find((task) => task.id === confirmDeleteIds[0]) ?? null : null;
  const deleteTasksByID = new Map([...tasks, ...selectedTasks].map(task => [task.id, task]));
  const deleteHasStashScenes = confirmDeleteIds.some(id => Boolean(deleteTasksByID.get(id)?.stashSceneIds.length));
  const deletePolicy = data?.settings.system.taskDeletePolicy ?? TaskDeletePolicy.KeepOnly;

  const requery = () => refresh({ requestPolicy: "network-only" });
  const recoveryRef = useRef({ pending, refresh, input });
  recoveryRef.current = { pending, refresh, input };
  const deferredRefresh = useRef(false);
  const recoveryBoundary = useRef<{streamId:string;sequence:number} | null>(null);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => subscribeTaskBatches(events => {
    const state = recoveryRef.current;
    const deleted = new Set(events.filter(e => e.type === "DELETED").map(e => e.taskId));
    if (deleted.size) { setSelectedTaskIds(ids => ids.filter(id => !deleted.has(id))); setDeleteGeneration(value => value+1); }
    const affectsMembership = events.some(event => event.listChanged);
    const dynamicSort = state.input.sort === TaskListSort.Progress || state.input.sort === TaskListSort.StalledDuration || state.input.sort === TaskListSort.DeadScore;
    if (!affectsMembership && !dynamicSort) return;
    deferredRefresh.current = true;
    if (!state.pending && !refreshTimer.current) refreshTimer.current = setTimeout(() => {
      refreshTimer.current = null;
      if (!recoveryRef.current.pending) { deferredRefresh.current = false; recoveryBoundary.current = null; recoveryRef.current.refresh({ requestPolicy: "network-only", silent: true }); }
    }, dynamicSort ? 1000 : 300);
  }), []);
  useEffect(() => () => { if (refreshTimer.current) clearTimeout(refreshTimer.current); }, []);
  useEffect(() => {
    const page = data?.taskPage;
    const cursor = taskStreamCursor();
    if (observedRecoveryGeneration.current !== recoveryGeneration) {
      observedRecoveryGeneration.current = recoveryGeneration;
      recoveryBoundary.current = {streamId:cursor.streamId,sequence:cursor.sequence};
      if (selectionIDs.length) refreshSelection({ requestPolicy: "network-only", silent: true });
    }
    const boundary = recoveryBoundary.current;
    if (boundary && page && page.streamId === boundary.streamId && page.sequence >= boundary.sequence) recoveryBoundary.current = null;
    const needsRecovery = Boolean(recoveryBoundary.current) || Boolean(page && cursor.readyGeneration && (page.streamId !== cursor.streamId || page.sequence < cursor.journalFloor || page.sequence < cursor.membershipSequence));
    if (!pending && !error && (deferredRefresh.current || needsRecovery) && !refreshTimer.current) refreshTimer.current = setTimeout(() => {
      refreshTimer.current = null;
      if (!recoveryRef.current.pending) { deferredRefresh.current = false; recoveryBoundary.current = null; recoveryRef.current.refresh({ requestPolicy: "network-only", silent: true }); }
    }, input.sort === TaskListSort.Progress || input.sort === TaskListSort.StalledDuration || input.sort === TaskListSort.DeadScore ? 1000 : 300);
  }, [data, pending, error, recoveryGeneration, refresh, refreshSelection, selectionIDs]);
  useEffect(() => {
    if (!data?.taskPage || fetching || data.taskPage.page === (filter.page ?? 1)) return;
    const next = new URLSearchParams(searchParams); if (data.taskPage.page === 1) next.delete("page"); else next.set("page", String(data.taskPage.page)); setSearchParams(next, { replace: true });
  }, [data?.taskPage.page, fetching, filter.page]);
  const openTask = (id: string, resolve = false) => navigate(taskHref(location, id, resolve ? "resolve" : "details"), { preventScrollReset: true });
  const updateFilter = (patch: Partial<{ q: string; status: TaskStatusFilter; sort: TaskSortKey; direction:"asc"|"desc" }>) => {
    const next = serializeTaskSearchParams({ ...filter, ...patch, page: 1 });
    if (searchParams.get("completedWithin") === "24h") next.set("completedWithin", "24h");
    setSearchParams(next);
  };

  const runRetry = async (id: string) => {
    setPendingRetry(id);
    try {
      const result = await retryTask({ id });
      if (result.error) pushToast("tone-danger", describeQueryError(result.error));
      else if (!result.data?.retryTask?.id) pushToast("tone-danger", t("taskRoute.retryNoResult"));
      else { pushToast("tone-success", t("taskRoute.retried", { task: tasks.find((task) => task.id === id) ? taskSummary(tasks.find((task) => task.id === id)!) : id })); requery(); if (selectionIDs.length) refreshSelection({requestPolicy:"network-only"}); }
    } finally { setPendingRetry(null); }
  };
  const runDelete = async (id: string, deleteStashScene: boolean) => {
    setPendingDelete(id);
    try {
      const result = await deleteTask({ id, deleteStashScene });
      if (result.error) { pushToast("tone-danger", describeQueryError(result.error)); return; }
      if (!result.data?.deleteTask?.id) { pushToast("tone-danger", t("taskRoute.deleteNoResult")); return; }
      pushToast("tone-success", t("taskRoute.deleted", { task: deleteTarget ? taskSummary(deleteTarget) : id }));
      setSelectedTaskIds(ids => ids.filter(item => item !== id)); requery();
      setConfirmDeleteIds([]);
    } finally { setPendingDelete(null); }
  };
  const showBatchResult = (payload: TaskBatchResultView | undefined) => {
    if (!payload) return;
    if (payload.summary.failedCount || payload.summary.skippedCount) setBatchResult(payload);
    else pushToast("tone-success", t("taskBatch.batchComplete", { count: payload.summary.succeededCount }));
  };
  const runBatchRetry = async (ids: string[]) => { const result = await retryTasks({ ids }); if (result.error) pushToast("tone-danger", describeQueryError(result.error)); else { showBatchResult(result.data?.retryTasks); requery(); refreshSelection({requestPolicy:"network-only"}); } };
  const runBatchDelete = async (ids: string[], deleteStashScene: boolean) => {
    const result = await deleteTasks({ ids, deleteStashScene });
    if (result.error) { pushToast("tone-danger", describeQueryError(result.error)); return; }
    const payload = result.data?.deleteTasks;
    if (payload) {
      const deleted = new Set(payload.results.filter((item) => item.status === "SUCCEEDED").map((item) => item.taskId));
      setSelectedTaskIds((current) => current.filter((id) => !deleted.has(id)));
      showBatchResult(payload);
    }
    setConfirmDeleteIds([]);
    requery();
  };
  const toggleSelection = (id: string) => setSelectedTaskIds((current) => current.includes(id) ? current.filter((item) => item !== id) : current.length >= 100 ? (pushToast("tone-info", t("taskBatch.limit", { count: 100 })), current) : [...current, id]);
  const selectVisible = (ids: string[]) => {
    const requestedCount = new Set([...selectedTaskIds, ...ids]).size;
    if (requestedCount > 100) pushToast("tone-info", t("taskBatch.limit", { count: 100 }));
    setSelectedTaskIds((current) => mergeTaskSelection(current, ids));
  };

  const handleOpenTask = useEventCallback((id: string) => openTask(id));
  const handleResolveTask = useEventCallback((id: string) => openTask(id, true));
  const handleRetryTask = useEventCallback((id: string) => { void runRetry(id); });
  const handleDeleteTask = useEventCallback((id: string) => setConfirmDeleteIds([id]));
  const handleToggleSelection = useEventCallback(toggleSelection);

  if (error && !data) return <div className="empty-card"><h3>{t("taskRoute.loadFailed")}</h3><p>{describeQueryError(error)}</p><button type="button" onClick={requery}>{t("common.retry")}</button></div>;
  return <>
    {error ? <p className="inline-error" role="alert">{describeQueryError(error)} <button type="button" onClick={requery}>{t("common.retry")}</button></p> : null}
    <TasksPage tasks={tasks} serverPage={data?.taskPage ? { ...data.taskPage, stats: data.taskPage.stats } : null}
      selectedTasks={selectedTasks} selectionLoading={selectionFetching}
      onPageChange={page => { const next = serializeTaskSearchParams({ ...filter, page }); if (input.completedWithin24Hours) next.set("completedWithin", "24h"); setSearchParams(next); }}
      onPageSizeChange={pageSize => { const next = serializeTaskSearchParams({ ...filter, pageSize, page: 1 }); if (input.completedWithin24Hours) next.set("completedWithin", "24h"); setSearchParams(next); }} completedWithin24Hours={searchParams.get("completedWithin") === "24h"}
      onClearCompletedWindow={() => { const next = new URLSearchParams(searchParams); next.delete("completedWithin"); setSearchParams(next); }}
      taskSearch={filter.q} taskStatus={filter.status} taskSort={filter.sort} taskDirection={filter.direction} onDirectionChange={direction=>updateFilter({direction})} taskGroupOpen={groups}
      pendingTaskRetryId={pendingRetry} pendingTaskDeleteId={pendingDelete} selectedTaskIds={selectedTaskIds}
      batchPending={retryingTasks || deletingTasks} refreshing={fetching || search !== filter.q}
      onSearchChange={(q) => updateFilter({ q })} onStatusChange={(status) => updateFilter({ status })} onSortChange={(sort) => updateFilter({ sort })}
      onToggleGroup={(group) => setGroups((current) => ({ ...current, [group]: !current[group] }))}
      onRefresh={requery}
      onOpenQueue={() => setQueueOpen(true)}
      onOpenTask={handleOpenTask}
      onRetryTask={handleRetryTask} onResolveTask={handleResolveTask}
      onDeleteTask={handleDeleteTask} onToggleTaskSelection={handleToggleSelection} onSelectVisibleTasks={selectVisible} onClearTaskSelection={() => setSelectedTaskIds([])}
      onBatchRetry={(ids) => void runBatchRetry(ids)} onBatchDelete={setConfirmDeleteIds} />
    {queueOpen && data ? <Suspense fallback={<Drawer visibleDrawer="task-queue" closing={false} title={t("taskProcessingQueue.title")} onClose={() => { setQueueOpen(false); if (searchParams.get("workbench") === "1") navigate(queueCloseTarget(location.state, new URLSearchParams("status=failed")), { replace: true }); }}><LoadingIndicator label={t("common.loading")} /></Drawer>}>
      <TaskQueueLoader autoAdvance={searchParams.get("workbench") !== "1"} onCopy={copyText} onNotify={pushToast} onClose={() => { requery(); setQueueOpen(false); if (searchParams.get("workbench") === "1") navigate(queueCloseTarget(location.state, new URLSearchParams("status=failed")), { replace: true }); }} />
    </Suspense> : null}
    {confirmDeleteIds.length ? <Drawer className="drawer--task-delete" visibleDrawer="confirm" closing={false} title={t("taskRoute.deleteTitle")} onClose={() => { if (!pendingDelete && !deletingTasks) setConfirmDeleteIds([]); }}><Suspense fallback={null}><ConfirmDeleteDrawer hasStashScenes={deleteHasStashScenes} onConfigure={() => navigate("/settings/tasks?panel=deletion")} key={confirmDeleteIds.join(",")} taskLabel={deleteTarget ? taskSummary(deleteTarget) : undefined} count={confirmDeleteIds.length > 1 ? confirmDeleteIds.length : undefined} deletePolicy={deletePolicy} pending={Boolean(pendingDelete) || deletingTasks} onConfirm={deleteStashScene => confirmDeleteIds.length === 1 ? void runDelete(confirmDeleteIds[0], deleteStashScene) : void runBatchDelete(confirmDeleteIds, deleteStashScene)} onCancel={() => { if (!pendingDelete && !deletingTasks) setConfirmDeleteIds([]); }} /></Suspense></Drawer> : null}
    {batchResult ? <Drawer visibleDrawer="task-batch-result" closing={false} title={t("taskBatch.resultTitle")} onClose={() => setBatchResult(null)}><Suspense fallback={null}><TaskBatchResultDrawer payload={batchResult} onOpenTask={(id) => { setBatchResult(null); openTask(id); }} /></Suspense></Drawer> : null}
  </>;
}

function TaskQueueLoader(props: Omit<React.ComponentProps<typeof TaskProcessingQueueDrawer>, "tasks">) {
 const { t } = useTranslation();
 const [{data, fetching, error}, refresh] = useQuery({query:TaskAttentionQueueDocument,requestPolicy:"network-only"});
 const recovery = useTaskSnapshotRecoveryGeneration();
 const previous = useRef(recovery);
 useEffect(() => { if (previous.current !== recovery) { previous.current = recovery; refresh({requestPolicy:"network-only",silent:true}); } },[recovery,refresh]);
 if (!data) return <Drawer visibleDrawer="task-queue" closing={false} title={t("taskProcessingQueue.title")} onClose={props.onClose}>{error ? <><p role="alert">{describeQueryError(error)}</p><button type="button" disabled={fetching} onClick={() => refresh({requestPolicy:"network-only"})}>{t("common.retry")}</button></> : <LoadingIndicator label={t("common.loading")} />}</Drawer>;
 return <TaskProcessingQueueDrawer {...props} tasks={data.taskAttentionQueue.items.map(entry => taskSummaryToDashboard({ ...entry, stageLabel:"", stageStatusLabel:"", performerNames: [], performerLinks: [], stallSeconds: 0, stallCounting: false, deadScore: 0, deadReasons: [] }))} />;
}
