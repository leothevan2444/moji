import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faClipboardCheck, faGrip, faList, faRotate } from "@fortawesome/free-solid-svg-icons";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useOutletContext, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { parseTaskSearchParams, serializeTaskSearchParams } from "../../app/searchParams";
import { ToolbarSearch } from "../../components/common/workspace-toolbar/ToolbarSearch";
import type { TaskBatchResultView } from "../../components/drawers/TaskBatchResultDrawer";
import { Drawer } from "../../components/layout/Drawer";
import { closeTaskHref, readTaskWindow, taskHref } from "../../components/tasks/taskLocation";
import {
  SortDirection,
  TaskDeletePolicy,
  TaskListSort,
  TaskListStatus,
  TaskSelectionSummariesDocument,
  TasksWorkspaceDocument,
} from "../../graphql/generated/graphql";
import {
  latestTaskEvent,
  subscribeTaskBatches,
  taskStreamCursor,
} from "../../graphql/taskRealtime";
import { useTaskSnapshotRecoveryGeneration } from "../../graphql/taskRecovery";
import { useDebounce } from "../../hooks/useDebounce";
import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import { useTaskMutations } from "../../hooks/useTaskMutations";
import { describeQueryError } from "../../services/queryError";
import type { TaskSortKey, TaskStatusFilter } from "../../types";
import { taskSummaryToDashboard } from "../../utils/taskSummary";
import {
  mergeTaskSelection,
  taskBatchEligibility,
  taskCardPresentation,
  taskSummary,
  type DashboardTask,
} from "../../utils/taskUtils";
import { V2MasterDetail } from "../components/V2MasterDetail";
import {
  V2MediaGridCard,
  V2MediaListRow,
  V2SortDirectionButton,
} from "../components/V2MediaPrimitives";
import { V2Pagination } from "../components/V2Pagination";
import { V2StatusBadge } from "../components/V2StatusBadge";
import {
  V2TaskActionButtons,
  V2TaskActionDialog,
  type V2TaskDialogMode,
} from "../components/V2TaskActions";
import { V2TaskInspector } from "../components/V2TaskInspector";
import { V2WorkspaceShell } from "../components/V2WorkspaceShell";
import { normalizeActorLinks, type ActorDisplayItem } from "../utils/actorDisplay";
import { v2TaskRowLabels, v2TaskStageAndSubstate } from "../utils/v2RouteMap";
import { resolveViewMode, writeStoredViewMode } from "../utils/viewPreference";
import type { V2OutletContext } from "../V2AppLayout";
import { useV2ShellSummary } from "../V2ShellSummaryContext";

const ConfirmDeleteDrawer = lazy(() =>
  import("../../components/drawers/ConfirmDeleteDrawer").then((m) => ({
    default: m.ConfirmDeleteDrawer,
  })),
);
const TaskBatchResultDrawer = lazy(() =>
  import("../../components/drawers/TaskBatchResultDrawer").then((m) => ({
    default: m.TaskBatchResultDrawer,
  })),
);

const TASKS_VIEW_KEY = "moji:v2:view:tasks";
const TASKS_VIEWS = ["list", "grid"] as const;
type TasksLayout = (typeof TASKS_VIEWS)[number];

const STATUS_TABS: readonly { readonly id: TaskStatusFilter; readonly key: string }[] = [
  { id: "all", key: "tasks.filters.all" },
  { id: "running", key: "tasks.filters.running" },
  { id: "waiting", key: "tasks.filters.waiting" },
  { id: "completed", key: "tasks.filters.completed" },
  { id: "failed", key: "tasks.filters.failed" },
];

const SORT_OPTIONS: readonly TaskSortKey[] = [
  "createdAt",
  "deadScore",
  "stalledDuration",
  "progress",
  "releaseDate",
  "title",
];

function formatStall(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return "—";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${Math.max(1, m)}m`;
}

function taskActors(task: DashboardTask): ActorDisplayItem[] {
  return normalizeActorLinks(task.performerLinks, task.film?.performers, undefined);
}

export function Component() {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { pushToast } = useOutletContext<V2OutletContext>();
  const { openTriageModal } = useV2ShellSummary();
  const recoveryGeneration = useTaskSnapshotRecoveryGeneration();
  const observedRecoveryGeneration = useRef(recoveryGeneration);

  const filter = parseTaskSearchParams(searchParams);
  // completedWithin=24h only applies to completed tasks; never combine with active/waiting/failed.
  const rawCompleted24h = searchParams.get("completedWithin") === "24h";
  const completedWithin24h =
    rawCompleted24h && (filter.status === "completed" || filter.status === "all");
  const effectiveStatus: TaskStatusFilter = completedWithin24h ? "completed" : filter.status;
  const layout: TasksLayout = resolveViewMode(
    searchParams.get("layout"),
    TASKS_VIEW_KEY,
    TASKS_VIEWS,
    "list",
  );
  const taskWindow = readTaskWindow(location);
  const activeTaskId = taskWindow?.id ?? null;
  const activeTaskMode = taskWindow?.mode ?? "details";

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDeleteIds, setConfirmDeleteIds] = useState<string[]>([]);
  const [batchResult, setBatchResult] = useState<TaskBatchResultView | null>(null);
  const [pendingRetry, setPendingRetry] = useState<string | null>(null);
  const [deleteGeneration, setDeleteGeneration] = useState(0);
  const [rowDialog, setRowDialog] = useState<{
    task: DashboardTask;
    mode: V2TaskDialogMode;
  } | null>(null);

  // Clear cross-page selection when changing scope filters so hidden tasks from another
  // filter bucket are never accidentally acted upon.
  const filterScopeKey = `${effectiveStatus}|${filter.q}|${completedWithin24h ? "24h" : ""}`;
  const prevFilterScope = useRef(filterScopeKey);
  useEffect(() => {
    if (prevFilterScope.current !== filterScopeKey) {
      prevFilterScope.current = filterScopeKey;
      setSelectedIds([]);
    }
  }, [filterScopeKey]);

  const search = useDebounce(filter.q, 250);

  const input = useMemo(
    () => ({
      search,
      page: filter.page ?? 1,
      pageSize: filter.pageSize ?? 24,
      status: {
        all: TaskListStatus.All,
        running: TaskListStatus.Active,
        failed: TaskListStatus.Attention,
        waiting: TaskListStatus.Waiting,
        completed: TaskListStatus.Completed,
      }[effectiveStatus],
      sort: {
        title: TaskListSort.Title,
        createdAt: TaskListSort.Created,
        releaseDate: TaskListSort.ReleaseDate,
        progress: TaskListSort.Progress,
        stalledDuration: TaskListSort.StalledDuration,
        deadScore: TaskListSort.DeadScore,
      }[filter.sort],
      direction: filter.direction === "asc" ? SortDirection.Asc : SortDirection.Desc,
      completedWithin24Hours: completedWithin24h,
    }),
    [search, filter.page, filter.pageSize, effectiveStatus, filter.sort, filter.direction, completedWithin24h],
  );

  const [{ data, fetching, error }, refresh] = useQuery({
    query: TasksWorkspaceDocument,
    variables: { input },
    requestPolicy: "cache-and-network",
  });

  const selectionKey = selectedIds.slice().sort().join("\u0000");
  const selectionIDs = useMemo(() => (selectionKey ? selectionKey.split("\u0000") : []), [selectionKey]);
  const [{ data: selectionData, fetching: selectionFetching, pending: selectionPending }, refreshSelection] =
    useQuery({
      query: TaskSelectionSummariesDocument,
      variables: { ids: selectionIDs },
      pause: !selectionIDs.length,
      requestPolicy: "cache-and-network",
    });

  useEffect(() => {
    const snapshot = selectionData?.taskSelection;
    const cursor = taskStreamCursor();
    if (
      !selectionPending &&
      snapshot &&
      cursor.readyGeneration &&
      (snapshot.streamId !== cursor.streamId || snapshot.sequence < cursor.journalFloor)
    ) {
      refreshSelection({ requestPolicy: "network-only", silent: true });
    }
  }, [selectionData, selectionPending, refreshSelection]);

  useEffect(() => {
    if (observedRecoveryGeneration.current !== recoveryGeneration) {
      observedRecoveryGeneration.current = recoveryGeneration;
      refresh({ requestPolicy: "network-only", silent: true });
      if (selectionIDs.length) refreshSelection({ requestPolicy: "network-only", silent: true });
    }
  }, [recoveryGeneration, refresh, refreshSelection, selectionIDs.length]);

  const { retryTask, retryTasks, retryingTasks, deleteTasks, deletingTasks } = useTaskMutations();
  const refreshTimer = useRef<number | null>(null);

  useEffect(
    () =>
      subscribeTaskBatches((events) => {
        const deleted = new Set(events.filter((e) => e.type === "DELETED").map((e) => e.taskId));
        if (deleted.size) {
          setSelectedIds((prev) => prev.filter((id) => !deleted.has(id)));
          setDeleteGeneration((g) => g + 1);
        }
        if (events.some((e) => e.listChanged) && refreshTimer.current === null) {
          refreshTimer.current = window.setTimeout(() => {
            refreshTimer.current = null;
            refresh({ requestPolicy: "network-only", silent: true });
          }, 400);
        }
      }),
    [refresh],
  );

  useEffect(
    () => () => {
      if (refreshTimer.current !== null) window.clearTimeout(refreshTimer.current);
    },
    [],
  );

  const tasks = useMemo(
    () =>
      (data?.taskPage.items ?? [])
        .map(taskSummaryToDashboard)
        .filter((task) => latestTaskEvent(task.id)?.type !== "DELETED"),
    [data?.taskPage.items, deleteGeneration],
  );

  const selectedTasks = useMemo(() => {
    const fromSelection = (selectionData?.taskSelection.items ?? []).map(taskSummaryToDashboard);
    const byId = new Map([...tasks, ...fromSelection].map((item) => [item.id, item]));
    return selectedIds
      .map((id) => byId.get(id))
      .filter((item): item is (typeof tasks)[number] => Boolean(item));
  }, [selectionData, tasks, selectedIds]);

  const { retryIds: eligibleRetryIds } = useMemo(
    () => taskBatchEligibility(selectedTasks),
    [selectedTasks],
  );
  const deletePolicy = data?.settings.system.taskDeletePolicy ?? TaskDeletePolicy.KeepOnly;
  const deleteHasStashScenes = useMemo(() => {
    const byId = new Map([...tasks, ...selectedTasks].map((item) => [item.id, item]));
    return confirmDeleteIds.some((id) => Boolean(byId.get(id)?.stashSceneIds.length));
  }, [confirmDeleteIds, tasks, selectedTasks]);

  const counts = data?.taskPage.filterCounts;
  const pageInfo = data?.taskPage;
  const batchBusy = retryingTasks || deletingTasks;

  const updateFilter = (
    patch: Partial<{
      q: string;
      status: TaskStatusFilter;
      sort: TaskSortKey;
      direction: "asc" | "desc";
      page: number;
      pageSize: number;
      completedWithin24h: boolean;
    }>,
    replace = false,
  ) => {
    const nextStatus = patch.status ?? effectiveStatus;
    const nextCompleted24h =
      patch.completedWithin24h !== undefined
        ? patch.completedWithin24h && nextStatus === "completed"
        : nextStatus === "completed" && completedWithin24h;

    const next = serializeTaskSearchParams({
      ...filter,
      ...patch,
      status: nextStatus,
      page: patch.page ?? 1,
    });
    if (nextCompleted24h) next.set("completedWithin", "24h");
    if (searchParams.has("layout")) next.set("layout", layout);
    setSearchParams(next, { replace, preventScrollReset: true });
  };

  const setLayout = (nextLayout: TasksLayout) => {
    writeStoredViewMode(TASKS_VIEW_KEY, nextLayout);
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set("layout", nextLayout);
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  };

  const toggleSelection = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 100) {
        pushToast("tone-info", t("taskBatch.limit", { count: 100 }));
        return prev;
      }
      return [...prev, id];
    });
  };

  const selectVisiblePage = () => {
    const visibleIds = tasks.map((item) => item.id);
    if (new Set([...selectedIds, ...visibleIds]).size > 100) {
      pushToast("tone-info", t("taskBatch.limit", { count: 100 }));
    }
    setSelectedIds((current) => mergeTaskSelection(current, visibleIds));
  };

  const openTask = (id: string, mode: "details" | "resolve" | "files" | "upload" = "details") => {
    navigate(taskHref(location, id, mode), { preventScrollReset: true });
  };

  const closeInspector = () => {
    navigate(closeTaskHref(location), { replace: true, preventScrollReset: true });
  };

  const handleRetrySingle = async (id: string) => {
    setPendingRetry(id);
    try {
      const result = await retryTask({ id });
      if (result.error) {
        pushToast("tone-danger", describeQueryError(result.error));
      } else if (!result.data?.retryTask?.id) {
        pushToast("tone-danger", t("taskRoute.retryNoResult"));
      } else {
        const target = tasks.find((item) => item.id === id);
        pushToast("tone-success", t("taskRoute.retried", { task: target ? taskSummary(target) : id }));
        refresh({ requestPolicy: "network-only", silent: true });
        if (selectionIDs.length) refreshSelection({ requestPolicy: "network-only", silent: true });
      }
    } finally {
      setPendingRetry(null);
    }
  };

  const presentBatchResult = (payload: TaskBatchResultView | undefined) => {
    if (!payload) return;
    if (payload.summary.failedCount || payload.summary.skippedCount) {
      setBatchResult(payload);
    } else {
      pushToast("tone-success", t("taskBatch.batchComplete", { count: payload.summary.succeededCount }));
    }
  };

  const handleBatchRetry = async () => {
    if (!eligibleRetryIds.length || batchBusy) return;
    const result = await retryTasks({ ids: eligibleRetryIds });
    if (result.error) {
      pushToast("tone-danger", describeQueryError(result.error));
      return;
    }
    const payload = result.data?.retryTasks;
    if (payload) {
      const succeeded = new Set(
        payload.results.filter((item) => item.status === "SUCCEEDED").map((item) => item.taskId),
      );
      setSelectedIds((current) => current.filter((id) => !succeeded.has(id)));
      presentBatchResult(payload);
    }
    refresh({ requestPolicy: "network-only", silent: true });
    if (selectionIDs.length) refreshSelection({ requestPolicy: "network-only", silent: true });
  };

  const handleBatchDelete = async (deleteStashScene: boolean) => {
    if (!confirmDeleteIds.length || batchBusy) return;
    const result = await deleteTasks({ ids: confirmDeleteIds, deleteStashScene });
    if (result.error) {
      pushToast("tone-danger", describeQueryError(result.error));
      return;
    }
    const payload = result.data?.deleteTasks;
    if (payload) {
      const deleted = new Set(
        payload.results.filter((item) => item.status === "SUCCEEDED").map((item) => item.taskId),
      );
      setSelectedIds((current) => current.filter((id) => !deleted.has(id)));
      presentBatchResult(payload);
    }
    setConfirmDeleteIds([]);
    refresh({ requestPolicy: "network-only", silent: true });
  };

  const countFor = (id: TaskStatusFilter) => {
    if (!counts) return "—";
    const map: Record<TaskStatusFilter, number> = {
      all: counts.total,
      running: counts.active,
      waiting: counts.waiting,
      completed: counts.completed,
      failed: counts.attention,
    };
    return String(map[id]);
  };

  return (
    <V2MasterDetail
      inspectorOpen={Boolean(activeTaskId)}
      onCloseInspector={closeInspector}
      inspector={
        activeTaskId ? (
          <V2TaskInspector
            taskId={activeTaskId}
            initialMode={activeTaskMode}
            onClose={closeInspector}
            onRetry={(id) => void handleRetrySingle(id)}
            retrying={pendingRetry === activeTaskId}
            onDeleted={() => refresh({ requestPolicy: "network-only", silent: true })}
            onUpdated={() => refresh({ requestPolicy: "network-only", silent: true })}
          />
        ) : null
      }
    >
      <V2WorkspaceShell
        headerLeft={
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }} role="group" aria-label={t("filterCount.tasksLabel")}>
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`v2-btn v2-btn--sm${effectiveStatus === tab.id ? " v2-btn--active" : ""}`}
                aria-pressed={effectiveStatus === tab.id}
                onClick={() => updateFilter({ status: tab.id, completedWithin24h: false })}
              >
                <span>{t(tab.key)}</span>
                <span className="v2-mono" style={{ opacity: 0.78 }}>{countFor(tab.id)}</span>
              </button>
            ))}
          </div>
        }
        headerRight={
          <div className="v2-toolbar-inline">
            {(counts?.attention ?? 0) > 0 ? (
              <button
                type="button"
                className="v2-btn v2-btn--primary"
                title={t("v2.console.openQueue")}
                onClick={openTriageModal}
              >
                <FontAwesomeIcon icon={faClipboardCheck} aria-hidden="true" />
                <span>{t("v2.tasks.triageQueue")}</span>
                <span className="v2-mono">{counts?.attention}</span>
              </button>
            ) : null}
            <div className="v2-segmented" role="group" aria-label={t("v2.tasks.layoutToggle")}>
              <button
                type="button"
                className={`v2-segmented__btn${layout === "list" ? " is-active" : ""}`}
                aria-pressed={layout === "list"}
                title={t("v2.reviews.layoutList")}
                onClick={() => setLayout("list")}
              >
                <FontAwesomeIcon icon={faList} aria-hidden="true" />
                <span>{t("v2.reviews.layoutList")}</span>
              </button>
              <button
                type="button"
                className={`v2-segmented__btn${layout === "grid" ? " is-active" : ""}`}
                aria-pressed={layout === "grid"}
                title={t("v2.reviews.layoutGrid")}
                onClick={() => setLayout("grid")}
              >
                <FontAwesomeIcon icon={faGrip} aria-hidden="true" />
                <span>{t("v2.reviews.layoutGrid")}</span>
              </button>
            </div>
            <button
              type="button"
              className="v2-btn"
              disabled={fetching}
              title={t("common.refresh")}
              onClick={() => refresh({ requestPolicy: "network-only" })}
            >
              <FontAwesomeIcon icon={faRotate} aria-hidden="true" />
              <span>{t("common.refresh")}</span>
            </button>
          </div>
        }
        toolbar={
          <div className="v2-toolbar-row v2-toolbar-controls">
            <ToolbarSearch
              label={t("tasks.searchPlaceholder")}
              value={filter.q}
              onChange={(q) => updateFilter({ q }, true)}
            />
            {effectiveStatus === "completed" ? (
              <select
                className="v2-select"
                aria-label={t("v2.tasks.timeScopeLabel")}
                value={completedWithin24h ? "24h" : "all"}
                onChange={(event) =>
                  updateFilter({
                    status: "completed",
                    completedWithin24h: event.target.value === "24h",
                  })
                }
              >
                <option value="all">{t("v2.tasks.timeScopeAll")}</option>
                <option value="24h">{t("v2.tasks.timeScope24h")}</option>
              </select>
            ) : null}
            <select
              className="v2-select"
              aria-label={t("tasks.sortLabel")}
              value={filter.sort}
              onChange={(event) => updateFilter({ sort: event.target.value as TaskSortKey })}
            >
              {SORT_OPTIONS.map((key) => (
                <option key={key} value={key}>
                  {t(`tasks.sorts.${key}`)}
                </option>
              ))}
            </select>
            <V2SortDirectionButton
              direction={filter.direction}
              onToggle={() =>
                updateFilter({ direction: filter.direction === "asc" ? "desc" : "asc" })
              }
            />
            <button
              type="button"
              className="v2-btn"
              disabled={batchBusy || tasks.length === 0}
              onClick={selectVisiblePage}
            >
              {t("v2.common.selectPageCount", { count: tasks.length })}
            </button>
          </div>
        }
        error={error ? describeQueryError(error) : null}
        onRetry={() => refresh({ requestPolicy: "network-only" })}
        pagination={
          pageInfo ? (
            <V2Pagination
              label={t("v2.nav.tasks")}
              page={pageInfo.page}
              pageSize={filter.pageSize ?? 24}
              totalPages={Math.max(1, pageInfo.totalPages)}
              totalCount={pageInfo.totalCount}
              loading={fetching}
              onPageChange={(nextPage) => updateFilter({ page: nextPage })}
              onPageSizeChange={(nextPageSize) => updateFilter({ pageSize: nextPageSize, page: 1 })}
            />
          ) : null
        }
        batchBar={
          selectedIds.length > 0 ? (
            <div className="v2-batch-bar">
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <span className="v2-mono" style={{ fontWeight: 600 }}>
                  {t("taskBatch.selected", { count: selectedIds.length })}
                </span>
                <button
                  type="button"
                  className="v2-btn v2-btn--ghost v2-btn--sm"
                  disabled={batchBusy}
                  onClick={() => setSelectedIds([])}
                >
                  {t("taskBatch.clear")}
                </button>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="v2-btn v2-btn--primary v2-btn--sm"
                  disabled={batchBusy || selectionFetching || eligibleRetryIds.length === 0}
                  onClick={() => void handleBatchRetry()}
                >
                  {t("taskBatch.retry", { count: eligibleRetryIds.length })}
                </button>
                <button
                  type="button"
                  className="v2-btn v2-btn--danger v2-btn--sm"
                  disabled={batchBusy || selectionFetching}
                  onClick={() => setConfirmDeleteIds([...selectedIds])}
                >
                  {t("taskBatch.delete", { count: selectedIds.length })}
                </button>
              </div>
            </div>
          ) : null
        }
      >
      <section className="v2-panel">
        {fetching && tasks.length === 0 ? (
          <div style={{ padding: 24, color: "var(--v2-secondary)" }}>{t("common.loading")}</div>
        ) : !error && tasks.length === 0 ? (
          <div style={{ padding: 24, color: "var(--v2-secondary)" }}>
            <div style={{ fontWeight: 600, color: "var(--v2-ink)", marginBottom: 4 }}>{t("tasks.empty.title")}</div>
            <div>{t("tasks.empty.detail")}</div>
          </div>
        ) : tasks.length > 0 && layout === "list" ? (
          <div className="v2-table-wrap">
            <table className="v2-table v2-table--responsive v2-table--media">
              <thead>
                <tr>
                  <th style={{ width: 34 }} />
                  <th>{t("v2.tasks.colFilm")}</th>
                  <th>{t("v2.tasks.colReleaseDate")}</th>
                  <th>{t("v2.tasks.colProgress")}</th>
                  <th>{t("v2.tasks.colHealth")}</th>
                  <th style={{ width: 224 }}>{t("v2.tasks.colAction")}</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((task) => {
                  const pres = taskCardPresentation(task);
                  const rowLabels = v2TaskRowLabels(task);
                  const stageBadges = v2TaskStageAndSubstate(task, t);
                  const isSelected = task.id === activeTaskId;
                  const isChecked = selectedIds.includes(task.id);
                  const coverSrc = `/api/tasks/${encodeURIComponent(task.id)}/cover`;
                  return (
                    <V2MediaListRow
                      key={task.id}
                      active={isSelected || isChecked}
                      checked={isChecked}
                      checkboxLabel={t("v2.tasks.selectRow", { code: task.code })}
                      onToggleCheck={() => toggleSelection(task.id)}
                      onOpen={() => openTask(task.id)}
                      coverSrc={coverSrc}
                      code={rowLabels.code}
                      headerBadges={
                        <>
                          <V2StatusBadge label={stageBadges.stageLabel} tone={stageBadges.stageTone} />
                          {stageBadges.substateLabel ? (
                            <V2StatusBadge label={stageBadges.substateLabel} tone="neutral" />
                          ) : null}
                        </>
                      }
                      title={rowLabels.subtitle}
                      actors={taskActors(task)}
                      extraCells={
                        <>
                          <td
                            className="v2-mono v2-media-row__date-cell"
                            style={{ fontSize: 12, color: "var(--v2-secondary)", whiteSpace: "nowrap" }}
                          >
                            {task.releaseDate || "—"}
                          </td>
                          <td style={{ minWidth: 112 }}>
                            {pres.showDownloadProgress ? (
                              <>
                                <div className="v2-progress">
                                  <div
                                    className="v2-progress__fill"
                                    style={{ width: `${Math.min(100, Math.max(0, pres.progressPercent))}%` }}
                                  />
                                </div>
                                <div className="v2-mono" style={{ fontSize: 11, color: "var(--v2-secondary)", marginTop: 4 }}>
                                  {pres.progressPercent.toFixed(1)}%
                                </div>
                              </>
                            ) : (
                              <span className="v2-mono" style={{ fontSize: 12, color: "var(--v2-ash)" }}>
                                —
                              </span>
                            )}
                          </td>
                          <td className="v2-mono" style={{ fontSize: 12, whiteSpace: "nowrap" }}>
                            {task.deadScore ? (
                              <span style={{ color: "var(--v2-danger)" }}>
                                {formatStall(task.stallSeconds)} · {task.deadScore}/100
                              </span>
                            ) : (
                              <span style={{ color: "var(--v2-ash)" }}>{formatStall(task.stallSeconds)}</span>
                            )}
                          </td>
                        </>
                      }
                      actions={
                        <V2TaskActionButtons
                          task={task}
                          compact
                          wrap
                          disabled={batchBusy}
                          retrying={pendingRetry === task.id}
                          onRetry={(id) => void handleRetrySingle(id)}
                          onOpenDialog={(target, mode) => setRowDialog({ task: target, mode })}
                        />
                      }
                    />
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : tasks.length > 0 ? (
          <div style={{ padding: 16 }}>
            <div className={`v2-media-grid${activeTaskId ? " v2-media-grid--with-inspector" : ""}`}>
              {tasks.map((task) => {
                const pres = taskCardPresentation(task);
                const rowLabels = v2TaskRowLabels(task);
                const stageBadges = v2TaskStageAndSubstate(task, t);
                const isSelected = task.id === activeTaskId;
                const isChecked = selectedIds.includes(task.id);
                const coverSrc = `/api/tasks/${encodeURIComponent(task.id)}/cover`;
                return (
                  <V2MediaGridCard
                    key={task.id}
                    active={isSelected}
                    selected={isChecked}
                    onOpen={() => openTask(task.id)}
                    coverSrc={coverSrc}
                    coverAlt={rowLabels.subtitle || rowLabels.code}
                    code={rowLabels.code}
                    releaseDate={task.releaseDate}
                    title={rowLabels.subtitle || rowLabels.code}
                    actors={taskActors(task)}
                    topLeft={
                      <label className="v2-media-card__check">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          aria-label={t("v2.tasks.selectRow", { code: task.code })}
                          onChange={() => toggleSelection(task.id)}
                        />
                      </label>
                    }
                    topRightBadges={
                      <>
                        <V2StatusBadge label={stageBadges.stageLabel} tone={stageBadges.stageTone} />
                        {stageBadges.substateLabel ? (
                          <V2StatusBadge label={stageBadges.substateLabel} tone="neutral" />
                        ) : null}
                      </>
                    }
                    extraBody={
                      pres.showDownloadProgress ? (
                        <div style={{ marginTop: 2 }}>
                          <div className="v2-progress">
                            <div
                              className="v2-progress__fill"
                              style={{ width: `${Math.min(100, Math.max(0, pres.progressPercent))}%` }}
                            />
                          </div>
                          <div className="v2-mono" style={{ fontSize: 11, color: "var(--v2-secondary)", marginTop: 3 }}>
                            {pres.progressPercent.toFixed(1)}%
                          </div>
                        </div>
                      ) : null
                    }
                    footerMeta={
                      <span
                        className="v2-mono"
                        style={{
                          fontSize: 11,
                          color: task.deadScore ? "var(--v2-danger)" : "var(--v2-ash)",
                        }}
                      >
                        {task.deadScore
                          ? `${formatStall(task.stallSeconds)} · ${task.deadScore}/100`
                          : formatStall(task.stallSeconds)}
                      </span>
                    }
                    footerActions={
                      <V2TaskActionButtons
                        task={task}
                        iconOnly
                        compact
                        disabled={batchBusy}
                        retrying={pendingRetry === task.id}
                        onRetry={(id) => void handleRetrySingle(id)}
                        onOpenDialog={(target, mode) => setRowDialog({ task: target, mode })}
                      />
                    }
                  />
                );
              })}
            </div>
          </div>
        ) : null}
      </section>
      </V2WorkspaceShell>

      <V2TaskActionDialog
        taskId={rowDialog?.task.id ?? null}
        initialTask={rowDialog?.task ?? null}
        mode={rowDialog?.mode ?? null}
        onClose={() => setRowDialog(null)}
        onUpdated={() => {
          refresh({ requestPolicy: "network-only", silent: true });
          if (selectionIDs.length) refreshSelection({ requestPolicy: "network-only", silent: true });
        }}
        onDeleted={(id) => {
          setSelectedIds((prev) => prev.filter((entry) => entry !== id));
          if (activeTaskId === id) closeInspector();
        }}
        pushToast={pushToast}
      />

      {confirmDeleteIds.length > 0 ? (
        <Drawer
          className="drawer--task-delete"
          visibleDrawer="confirm"
          closing={false}
          title={t("taskRoute.deleteTitle")}
          closeDisabled={deletingTasks}
          onClose={() => {
            if (!deletingTasks) setConfirmDeleteIds([]);
          }}
        >
          <Suspense fallback={null}>
            <div className="v2-settings-host">
              <ConfirmDeleteDrawer
                key={confirmDeleteIds.join(",")}
                hasStashScenes={deleteHasStashScenes}
                count={confirmDeleteIds.length}
                deletePolicy={deletePolicy}
                pending={deletingTasks}
                onConfigure={() => navigate("/settings/tasks?panel=deletion")}
                onConfirm={(deleteStashScene) => void handleBatchDelete(deleteStashScene)}
                onCancel={() => {
                  if (!deletingTasks) setConfirmDeleteIds([]);
                }}
              />
            </div>
          </Suspense>
        </Drawer>
      ) : null}

      {batchResult ? (
        <Drawer
          visibleDrawer="task-batch-result"
          closing={false}
          title={t("taskBatch.resultTitle")}
          onClose={() => setBatchResult(null)}
        >
          <Suspense fallback={null}>
            <div className="v2-settings-host">
              <TaskBatchResultDrawer
                payload={batchResult}
                onOpenTask={(id) => {
                  setBatchResult(null);
                  openTask(id);
                }}
              />
            </div>
          </Suspense>
        </Drawer>
      ) : null}
    </V2MasterDetail>
  );
}
