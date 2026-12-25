import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { taskCardPresentation, type DashboardTask } from "../../utils/taskUtils";
import { normalizeActorLinks } from "../utils/actorDisplay";
import { v2TaskRowLabels, v2TaskStageAndSubstate } from "../utils/v2RouteMap";
import { V2MediaListRow } from "./V2MediaPrimitives";
import { V2StatusBadge } from "./V2StatusBadge";
import {
  estimateTaskSingleRowActionWidth,
  V2TaskActionButtons,
  type V2TaskDialogMode,
} from "./V2TaskActions";

function formatStall(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return "—";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${Math.max(1, m)}m`;
}

// Minimum comfortable width for the "Film & Code" column (96px thumb + 12px gap + >=272px text/badges)
// before switching the Actions column to balanced 2-row button partitioning.
const FILM_COL_COMFORT_WIDTH_PX = 380;
// Fixed width budget of non-film, non-action columns (releaseDate + progress + health + cell padding).
const OTHER_COLS_BASE_PX = 324;
const CHECKBOX_COL_PX = 34;
const ACTION_CELL_PADDING_PX = 24;

export interface V2TaskListTableProps {
  readonly tasks: readonly DashboardTask[];
  readonly activeTaskId?: string | null;
  readonly selectable?: boolean;
  readonly selectedIds?: readonly string[];
  readonly batchBusy?: boolean;
  readonly pendingRetryId?: string | null;
  readonly onToggleSelect?: (taskId: string) => void;
  readonly onOpenTask: (taskId: string) => void;
  readonly onRetryTask: (taskId: string) => void;
  readonly onOpenDialog: (task: DashboardTask, mode: V2TaskDialogMode) => void;
}

/**
 * Single shared task list table used identically by both Tasks and Console
 * (with `selectable={false}` on Console to omit only the leading checkbox column).
 * Observes container width and switches action buttons into balanced 2-row layout
 * whenever keeping actions on 1 row would squeeze the Film & Code column below
 * its comfortable reading width.
 */
export function V2TaskListTable({
  tasks,
  activeTaskId = null,
  selectable = false,
  selectedIds = [],
  batchBusy = false,
  pendingRetryId = null,
  onToggleSelect,
  onOpenTask,
  onRetryTask,
  onOpenDialog,
}: Readonly<V2TaskListTableProps>) {
  const { t } = useTranslation();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(0);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => setContainerWidth(el.clientWidth);
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const maxSingleRowActionWidth = useMemo(() => {
    let maxW = 0;
    for (const task of tasks) {
      const w = estimateTaskSingleRowActionWidth(task, t);
      if (w > maxW) maxW = w;
    }
    return maxW;
  }, [tasks, t]);

  // Trigger balanced 2-row wrapping strictly when the Film & Code column would
  // be squeezed below FILM_COL_COMFORT_WIDTH_PX under single-row actions.
  const balancedTwoRows = useMemo(() => {
    if (containerWidth <= 0) return false;
    const fixedCols = OTHER_COLS_BASE_PX + (selectable ? CHECKBOX_COL_PX : 0);
    const availableForFilm =
      containerWidth - fixedCols - (maxSingleRowActionWidth + ACTION_CELL_PADDING_PX);
    return availableForFilm < FILM_COL_COMFORT_WIDTH_PX;
  }, [containerWidth, selectable, maxSingleRowActionWidth]);

  return (
    <div ref={wrapRef} className="v2-table-wrap">
      <table className="v2-table v2-table--responsive v2-table--media">
        <thead>
          <tr>
            {selectable ? <th style={{ width: 34 }} /> : null}
            <th>{t("v2.tasks.colFilm")}</th>
            <th>{t("v2.tasks.colReleaseDate")}</th>
            <th>{t("v2.tasks.colProgress")}</th>
            <th>{t("v2.tasks.colHealth")}</th>
            <th className="v2-col-task-actions">{t("v2.tasks.colAction")}</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((task) => {
            const pres = taskCardPresentation(task);
            const rowLabels = v2TaskRowLabels(task);
            const stageBadges = v2TaskStageAndSubstate(task, t);
            const isSelected = activeTaskId === task.id;
            const isChecked = selectable && selectedIds.includes(task.id);
            const coverSrc = `/api/tasks/${encodeURIComponent(task.id)}/cover`;
            const actors = normalizeActorLinks(
              task.performerLinks,
              task.film?.performers,
              undefined,
            );
            return (
              <V2MediaListRow
                key={task.id}
                active={isSelected || isChecked}
                checked={isChecked}
                checkboxLabel={t("v2.tasks.selectRow", { code: task.code })}
                onToggleCheck={selectable && onToggleSelect ? () => onToggleSelect(task.id) : undefined}
                onOpen={() => onOpenTask(task.id)}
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
                actors={actors}
                extraCells={
                  <>
                    <td
                      className="v2-mono v2-media-row__date-cell"
                      style={{ fontSize: 12, color: "var(--v2-secondary)", whiteSpace: "nowrap" }}
                    >
                      {task.releaseDate || task.film?.date || "—"}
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
                    balancedTwoRows={balancedTwoRows}
                    disabled={batchBusy}
                    retrying={pendingRetryId === task.id}
                    onRetry={onRetryTask}
                    onOpenDialog={onOpenDialog}
                  />
                }
              />
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
