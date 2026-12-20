import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useOutletContext, useParams, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { parseTaskSearchParams, serializeTaskSearchParams } from "../../app/searchParams";
import {
  SortDirection,
  TaskListSort,
  TaskListStatus,
  TasksWorkspaceDocument,
} from "../../graphql/generated/graphql";
import { latestTaskEvent, subscribeTaskBatches } from "../../graphql/taskRealtime";
import { useDebounce } from "../../hooks/useDebounce";
import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import { useTaskMutations } from "../../hooks/useTaskMutations";
import { describeQueryError } from "../../services/queryError";
import type { TaskSortKey, TaskStatusFilter } from "../../types";
import { qbittorrentStateLabel } from "../../utils/qbittorrentState";
import { taskSummaryToDashboard } from "../../utils/taskSummary";
import { taskCardPresentation, taskSummary } from "../../utils/taskUtils";
import { V2SceneThumb } from "../components/V2SceneThumb";
import { mapTaskToneToV2, V2StatusBadge } from "../components/V2StatusBadge";
import { V2TaskInspector } from "../components/V2TaskInspector";
import type { V2OutletContext } from "../V2AppLayout";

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

export function Component() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { taskId: routeTaskId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { pushToast } = useOutletContext<V2OutletContext>();
  const filter = parseTaskSearchParams(searchParams);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pendingRetry, setPendingRetry] = useState<string | null>(null);
  const [deleteGeneration, setDeleteGeneration] = useState(0);

  const search = useDebounce(filter.q, 250);
  const completedWithin24h = searchParams.get("completedWithin") === "24h";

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
      }[filter.status],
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
    [search, filter.page, filter.pageSize, filter.status, filter.sort, filter.direction, completedWithin24h]
  );

  const [{ data, fetching, error }, refresh] = useQuery({
    query: TasksWorkspaceDocument,
    variables: { input },
    requestPolicy: "cache-and-network",
  });

  const { retryTask, retryTasks, retryingTasks } = useTaskMutations();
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
    [refresh]
  );

  useEffect(() => () => {
    if (refreshTimer.current !== null) window.clearTimeout(refreshTimer.current);
  }, []);

  const tasks = useMemo(
    () =>
      (data?.taskPage.items ?? [])
        .map(taskSummaryToDashboard)
        .filter((task) => latestTaskEvent(task.id)?.type !== "DELETED"),
    [data?.taskPage.items, deleteGeneration]
  );

  const activeTaskId = routeTaskId ?? searchParams.get("task") ?? null;
  const counts = data?.taskPage.filterCounts;
  const pageInfo = data?.taskPage;

  const updateFilter = (
    patch: Partial<{ q: string; status: TaskStatusFilter; sort: TaskSortKey; direction: "asc" | "desc"; page: number; pageSize: number }>
  ) => {
    const next = serializeTaskSearchParams({
      ...filter,
      ...patch,
      page: patch.page ?? 1,
    });
    if (completedWithin24h) next.set("completedWithin", "24h");
    setSearchParams(next);
  };

  const toggle24h = () => {
    const next = new URLSearchParams(searchParams);
    if (completedWithin24h) next.delete("completedWithin");
    else next.set("completedWithin", "24h");
    next.delete("page");
    setSearchParams(next);
  };

  const toggleSelection = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 100) return prev;
      return [...prev, id];
    });
  };

  const selectTask = (id: string) => {
    const suffix = searchParams.size ? `?${searchParams}` : "";
    navigate(`/tasks/${encodeURIComponent(id)}${suffix}`, { preventScrollReset: true });
  };

  const closeInspector = () => {
    const next = new URLSearchParams(searchParams);
    next.delete("task");
    next.delete("resolve");
    next.delete("files");
    const suffix = next.size ? `?${next}` : "";
    navigate(`/tasks${suffix}`, { replace: true, preventScrollReset: true });
  };

  const handleRetrySingle = async (id: string) => {
    setPendingRetry(id);
    try {
      const result = await retryTask({ id });
      if (result.error) {
        pushToast("tone-danger", describeQueryError(result.error));
      } else {
        const target = tasks.find((item) => item.id === id);
        pushToast("tone-success", t("taskRoute.retried", { task: target ? taskSummary(target) : id }));
        refresh({ requestPolicy: "network-only", silent: true });
      }
    } finally {
      setPendingRetry(null);
    }
  };

  const handleBatchRetry = async () => {
    if (!selectedIds.length) return;
    const result = await retryTasks({ ids: selectedIds });
    if (result.error) {
      pushToast("tone-danger", describeQueryError(result.error));
      return;
    }
    const succeeded = result.data?.retryTasks.summary.succeededCount ?? 0;
    pushToast("tone-success", t("taskBatch.batchComplete", { count: succeeded }));
    setSelectedIds([]);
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
    <div className="v2-master-detail">
      <div className="v2-master-column">
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 10 }}>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }} role="group" aria-label={t("filterCount.tasksLabel")}>
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`v2-btn v2-btn--sm${filter.status === tab.id ? " v2-btn--active" : ""}`}
                aria-pressed={filter.status === tab.id}
                onClick={() => updateFilter({ status: tab.id })}
              >
                <span>{t(tab.key)}</span>
                <span className="v2-mono" style={{ opacity: 0.78 }}>{countFor(tab.id)}</span>
              </button>
            ))}
            <button
              type="button"
              className={`v2-btn v2-btn--sm${completedWithin24h ? " v2-btn--active" : ""}`}
              aria-pressed={completedWithin24h}
              onClick={toggle24h}
            >
              {t("v2.tasks.completedWithin24h")}
            </button>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              type="search"
              className="v2-input"
              value={filter.q}
              placeholder={t("tasks.searchPlaceholder")}
              aria-label={t("tasks.searchPlaceholder")}
              onChange={(event) => updateFilter({ q: event.target.value })}
            />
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
            <button
              type="button"
              className="v2-btn v2-btn--sm v2-mono"
              onClick={() => updateFilter({ direction: filter.direction === "asc" ? "desc" : "asc" })}
            >
              {filter.direction === "asc" ? "↑" : "↓"}
            </button>
          </div>
        </div>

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
            <button type="button" className="v2-btn v2-btn--sm" onClick={() => refresh({ requestPolicy: "network-only" })}>
              {t("common.retry")}
            </button>
          </div>
        ) : null}

        <section className="v2-panel">
          {fetching && tasks.length === 0 ? (
            <div style={{ padding: 24, color: "var(--v2-secondary)" }}>{t("common.loading")}</div>
          ) : tasks.length === 0 ? (
            <div style={{ padding: 24, color: "var(--v2-secondary)" }}>
              <div style={{ fontWeight: 600, color: "var(--v2-ink)", marginBottom: 4 }}>{t("tasks.empty.title")}</div>
              <div>{t("tasks.empty.detail")}</div>
            </div>
          ) : (
            <div className="v2-table-wrap">
              <table className="v2-table">
                <thead>
                  <tr>
                    <th style={{ width: 34 }} />
                    <th>{t("v2.tasks.colFilm")}</th>
                    <th>{t("v2.tasks.colStage")}</th>
                    <th>{t("v2.tasks.colProgress")}</th>
                    <th>{t("v2.tasks.colHealth")}</th>
                    <th style={{ textAlign: "right" }}>{t("v2.tasks.colAction")}</th>
                  </tr>
                </thead>
                <tbody>
                  {tasks.map((task) => {
                    const pres = taskCardPresentation(task);
                    const isSelected = task.id === activeTaskId;
                    const isChecked = selectedIds.includes(task.id);
                    return (
                      <tr
                        key={task.id}
                        className={isSelected ? "is-selected" : undefined}
                        style={{ cursor: "pointer" }}
                        onClick={() => selectTask(task.id)}
                      >
                        <td onClick={(event) => event.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isChecked}
                            aria-label={t("v2.tasks.selectRow", { code: task.code })}
                            onChange={() => toggleSelection(task.id)}
                          />
                        </td>
                        <td>
                          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <V2SceneThumb src={task.film?.imageUrl} alt={task.code} code={task.code} />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                <span className="v2-mono" style={{ fontWeight: 600 }}>{task.code}</span>
                                <span style={{ fontWeight: 500 }}>{task.film?.title || task.torrentName || task.code}</span>
                              </div>
                              <div style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
                                {[task.film?.studio, task.releaseDate].filter(Boolean).join(" · ") || pres.summary}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                            <V2StatusBadge label={pres.label} tone={mapTaskToneToV2(pres.tone)} />
                            {task.qbittorrentState ? (
                              <V2StatusBadge label={qbittorrentStateLabel(task.qbittorrentState, t)} mono />
                            ) : null}
                          </div>
                        </td>
                        <td style={{ minWidth: 132 }}>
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
                            <span className="v2-mono" style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
                              {pres.label}
                            </span>
                          )}
                        </td>
                        <td className="v2-mono" style={{ fontSize: 12 }}>
                          {task.deadScore ? (
                            <span style={{ color: "var(--v2-danger)" }}>
                              {formatStall(task.stallSeconds)} · {task.deadScore}/100
                            </span>
                          ) : (
                            <span style={{ color: "var(--v2-ash)" }}>{formatStall(task.stallSeconds)}</span>
                          )}
                        </td>
                        <td style={{ textAlign: "right" }} onClick={(event) => event.stopPropagation()}>
                          {task.stageStatus === "BLOCKED" ? (
                            <button
                              type="button"
                              className="v2-btn v2-btn--sm"
                              disabled={pendingRetry === task.id}
                              onClick={() => void handleRetrySingle(task.id)}
                            >
                              {pendingRetry === task.id ? t("taskUi.card.retrying") : t("taskUi.card.retry")}
                            </button>
                          ) : (
                            <button type="button" className="v2-btn v2-btn--ghost v2-btn--sm" onClick={() => selectTask(task.id)}>
                              {t("taskRoute.details")}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {pageInfo ? (
            <div
              style={{
                padding: "10px 14px",
                borderTop: "1px solid var(--v2-rule)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              <span className="v2-mono" style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
                {t("pagination.status", {
                  page: pageInfo.page,
                  pages: Math.max(1, pageInfo.totalPages),
                  total: t("pagination.items", { total: pageInfo.totalCount }),
                })}
              </span>
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <select
                  className="v2-select"
                  aria-label={t("pagination.pageSize")}
                  value={filter.pageSize ?? 24}
                  onChange={(event) => updateFilter({ pageSize: Number(event.target.value), page: 1 })}
                >
                  {[12, 24, 48, 96].map((size) => (
                    <option key={size} value={size}>
                      {t("pagination.sizeOption", { size })}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="v2-btn v2-btn--sm"
                  disabled={pageInfo.page <= 1}
                  onClick={() => updateFilter({ page: pageInfo.page - 1 })}
                >
                  {t("pagination.previous")}
                </button>
                <button
                  type="button"
                  className="v2-btn v2-btn--sm"
                  disabled={pageInfo.page >= Math.max(1, pageInfo.totalPages)}
                  onClick={() => updateFilter({ page: pageInfo.page + 1 })}
                >
                  {t("pagination.next")}
                </button>
              </div>
            </div>
          ) : null}
        </section>

        {selectedIds.length > 0 ? (
          <div
            className="v2-panel"
            style={{
              borderTop: "2px solid var(--v2-accent)",
              padding: "10px 14px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 10,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span className="v2-mono" style={{ fontWeight: 600 }}>
                {t("v2.tasks.selectedCount", { count: selectedIds.length })}
              </span>
              <button type="button" className="v2-btn v2-btn--ghost v2-btn--sm" onClick={() => setSelectedIds([])}>
                {t("taskBatch.clear")}
              </button>
            </div>
            <button
              type="button"
              className="v2-btn v2-btn--primary v2-btn--sm"
              disabled={retryingTasks}
              onClick={() => void handleBatchRetry()}
            >
              {t("taskBatch.retry", { count: selectedIds.length })}
            </button>
          </div>
        ) : null}
      </div>

      {activeTaskId ? (
        <V2TaskInspector
          taskId={activeTaskId}
          onClose={closeInspector}
          onRetry={(id) => void handleRetrySingle(id)}
          retrying={pendingRetry === activeTaskId}
          onDeleted={() => refresh({ requestPolicy: "network-only", silent: true })}
          onUpdated={() => refresh({ requestPolicy: "network-only", silent: true })}
        />
      ) : null}
    </div>
  );
}
