import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowRotateLeft,
  faArrowUpRightFromSquare,
  faMagnifyingGlass,
  faRotateRight,
  faTrash,
  faUpload,
} from "@fortawesome/free-solid-svg-icons";
import { useState } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { ConfirmDeleteDrawer } from "../../components/drawers/ConfirmDeleteDrawer";
import { Drawer } from "../../components/layout/Drawer";
import { BlockedSourcingResolution } from "../../components/tasks/BlockedSourcingResolution";
import { TaskMediaUpload } from "../../components/tasks/TaskMediaUpload";
import { TaskDeletionSettingsDocument } from "../../graphql/generated/graphql";
import { useFreshQuery } from "../../hooks/useFreshQuery";
import { useTaskDetail } from "../../hooks/useTaskDetail";
import { useTaskMutations } from "../../hooks/useTaskMutations";
import { describeQueryError } from "../../services/queryError";
import {
  canReplaceTaskSource,
  canUploadTaskMedia,
  taskSummary,
  type DashboardTask,
} from "../../utils/taskUtils";
import {
  estimateCompactButtonWidth,
  partitionActionsIntoBalancedRows,
  rowTotalWidth,
} from "../utils/balancedActionRows";
import type { V2OutletContext } from "../V2AppLayout";

export type V2TaskDialogMode = "resolve" | "upload" | "restart" | "delete";

export interface V2TaskActionButtonsProps {
  readonly task: DashboardTask;
  readonly iconOnly?: boolean;
  readonly compact?: boolean;
  readonly wrap?: boolean;
  /** When true, partitions 3+ buttons into 2 balanced rows to preserve Film column width. */
  readonly balancedTwoRows?: boolean;
  readonly disabled?: boolean;
  readonly retrying?: boolean;
  readonly onRetry: (taskId: string) => void;
  readonly onOpenDialog: (task: DashboardTask, mode: V2TaskDialogMode) => void;
}

/**
 * Computes the single-row width needed by a task's visible action buttons
 * so the table can decide whether the Film & Code column would become too narrow.
 */
export function estimateTaskSingleRowActionWidth(
  task: DashboardTask,
  t: (key: string) => string,
): number {
  const widths: { key: string; estWidth: number }[] = [];
  if (task.stage === "COMPLETED" && task.stashSceneUrl) {
    widths.push({ key: "stash", estWidth: estimateCompactButtonWidth(t("v2.tasks.openInStash")) });
  }
  if (task.stageStatus === "BLOCKED") {
    widths.push({ key: "retry", estWidth: estimateCompactButtonWidth(t("taskUi.card.retry")) });
  }
  if (canReplaceTaskSource(task)) {
    widths.push({ key: "replace", estWidth: estimateCompactButtonWidth(t("v2.tasks.replaceSource")) });
  }
  if (canUploadTaskMedia(task)) {
    widths.push({ key: "upload", estWidth: estimateCompactButtonWidth(t("v2.tasks.uploadMedia")) });
  }
  if (task.stage === "DOWNLOADING") {
    widths.push({ key: "restart", estWidth: estimateCompactButtonWidth(t("v2.tasks.restartSourcing")) });
  }
  widths.push({ key: "delete", estWidth: estimateCompactButtonWidth(t("v2.tasks.deleteAction")) });
  return rowTotalWidth(widths);
}

/**
 * Shared task action button strip synchronized across Task Inspector,
 * Task List rows, and Task Grid cards.
 */
export function V2TaskActionButtons({
  task,
  iconOnly = false,
  compact = false,
  wrap = false,
  balancedTwoRows = false,
  disabled = false,
  retrying = false,
  onRetry,
  onOpenDialog,
}: Readonly<V2TaskActionButtonsProps>) {
  const { t } = useTranslation();
  const sizeClass = compact ? " v2-btn--sm" : "";
  const iconClass = iconOnly ? " v2-btn--icon" : "";
  const retryLabel = retrying ? t("taskUi.card.retrying") : t("taskUi.card.retry");
  const replaceLabel = t("v2.tasks.replaceSource");
  const uploadLabel = t("v2.tasks.uploadMedia");
  const restartLabel = t("v2.tasks.restartSourcing");
  const deleteLabel = t("v2.tasks.deleteAction");
  const openStashLabel = t("v2.tasks.openInStash");
  const stashUrl = task.stage === "COMPLETED" ? task.stashSceneUrl : null;

  const entries: Array<{
    key: string;
    estWidth: number;
    priority: "primary" | "normal" | "danger";
    node: React.ReactNode;
  }> = [];

  if (stashUrl) {
    entries.push({
      key: "stash",
      estWidth: estimateCompactButtonWidth(openStashLabel),
      priority: "normal",
      node: (
        <a
          key="stash"
          className={`v2-btn${sizeClass}${iconClass}`}
          href={stashUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={openStashLabel}
          title={openStashLabel}
          onClick={(event) => event.stopPropagation()}
        >
          <FontAwesomeIcon icon={faArrowUpRightFromSquare} aria-hidden="true" />
          {!iconOnly ? <span>{openStashLabel}</span> : null}
        </a>
      ),
    });
  }

  if (task.stageStatus === "BLOCKED") {
    entries.push({
      key: "retry",
      estWidth: estimateCompactButtonWidth(retryLabel),
      priority: "primary",
      node: (
        <button
          key="retry"
          type="button"
          className={`v2-btn v2-btn--primary${sizeClass}${iconClass}`}
          disabled={disabled || retrying}
          aria-label={retryLabel}
          title={retryLabel}
          onClick={() => onRetry(task.id)}
        >
          <FontAwesomeIcon icon={faRotateRight} spin={retrying} aria-hidden="true" />
          {!iconOnly ? <span>{retryLabel}</span> : null}
        </button>
      ),
    });
  }

  if (canReplaceTaskSource(task)) {
    entries.push({
      key: "replace",
      estWidth: estimateCompactButtonWidth(replaceLabel),
      priority: "normal",
      node: (
        <button
          key="replace"
          type="button"
          className={`v2-btn${sizeClass}${iconClass}`}
          disabled={disabled}
          aria-label={replaceLabel}
          title={replaceLabel}
          onClick={() => onOpenDialog(task, "resolve")}
        >
          <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden="true" />
          {!iconOnly ? <span>{replaceLabel}</span> : null}
        </button>
      ),
    });
  }

  if (canUploadTaskMedia(task)) {
    entries.push({
      key: "upload",
      estWidth: estimateCompactButtonWidth(uploadLabel),
      priority: "normal",
      node: (
        <button
          key="upload"
          type="button"
          className={`v2-btn${sizeClass}${iconClass}`}
          disabled={disabled}
          aria-label={uploadLabel}
          title={uploadLabel}
          onClick={() => onOpenDialog(task, "upload")}
        >
          <FontAwesomeIcon icon={faUpload} aria-hidden="true" />
          {!iconOnly ? <span>{uploadLabel}</span> : null}
        </button>
      ),
    });
  }

  if (task.stage === "DOWNLOADING") {
    entries.push({
      key: "restart",
      estWidth: estimateCompactButtonWidth(restartLabel),
      priority: "normal",
      node: (
        <button
          key="restart"
          type="button"
          className={`v2-btn${sizeClass}${iconClass}`}
          disabled={disabled}
          aria-label={restartLabel}
          title={restartLabel}
          onClick={() => onOpenDialog(task, "restart")}
        >
          <FontAwesomeIcon icon={faArrowRotateLeft} aria-hidden="true" />
          {!iconOnly ? <span>{restartLabel}</span> : null}
        </button>
      ),
    });
  }

  entries.push({
    key: "delete",
    estWidth: estimateCompactButtonWidth(deleteLabel),
    priority: "danger",
    node: (
      <button
        key="delete"
        type="button"
        className={`v2-btn v2-btn--danger${sizeClass}${iconClass}`}
        disabled={disabled}
        aria-label={deleteLabel}
        title={deleteLabel}
        onClick={() => onOpenDialog(task, "delete")}
      >
        <FontAwesomeIcon icon={faTrash} aria-hidden="true" />
        {!iconOnly ? <span>{deleteLabel}</span> : null}
      </button>
    ),
  });

  if (balancedTwoRows && !iconOnly && entries.length >= 3) {
    const [row1, row2] = partitionActionsIntoBalancedRows(entries);
    return (
      <div className="v2-action-rows" data-balanced-rows="2">
        <div className="v2-action-row">{row1.map((item) => item.node)}</div>
        {row2.length > 0 ? (
          <div className="v2-action-row">{row2.map((item) => item.node)}</div>
        ) : null}
      </div>
    );
  }

  return (
    <div className={wrap ? "v2-action-group v2-action-group--wrap" : "v2-action-group"}>
      {entries.map((item) => item.node)}
    </div>
  );
}

export interface V2TaskActionDialogProps {
  readonly taskId: string | null;
  readonly initialTask?: DashboardTask | null;
  readonly mode: V2TaskDialogMode | null;
  readonly onClose: () => void;
  readonly onUpdated?: () => void;
  readonly onDeleted?: (taskId: string) => void;
  readonly pushToast: V2OutletContext["pushToast"];
}

/**
 * Standalone Portal Drawer modal for secondary task flows and confirmations
 * (replace source, upload media, restart sourcing, delete confirmation).
 * Never replaces or unmounts the underlying Task Inspector.
 */
export function V2TaskActionDialog({
  taskId,
  initialTask,
  mode,
  onClose,
  onUpdated,
  onDeleted,
  pushToast,
}: Readonly<V2TaskActionDialogProps>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);

  const needsFullDetail = Boolean(
    taskId && (mode === "resolve" || mode === "upload") && !initialTask?.film?.endpoint,
  );
  const [detailRead] = useTaskDetail(needsFullDetail ? taskId : null);
  const task = (detailRead.data?.task as DashboardTask | null | undefined) ?? initialTask ?? null;

  const { deleteTask, deletingTask, restartTaskSourcing, restartingTaskSourcing } =
    useTaskMutations();
  const [policy, refreshPolicy] = useFreshQuery({
    query: TaskDeletionSettingsDocument,
    pause: mode !== "delete" || !taskId,
    requestPolicy: "cache-and-network",
  });

  if (!taskId || !mode) return null;

  const busy = editing || deletingTask || restartingTaskSourcing;

  const title =
    mode === "resolve"
      ? t("v2.tasks.replaceSource")
      : mode === "upload"
        ? t("v2.tasks.uploadMedia")
        : mode === "restart"
          ? t("taskRestart.title")
          : t("taskRoute.deleteTitle");

  const handleRestart = async () => {
    if (busy || !taskId) return;
    const result = await restartTaskSourcing({ id: taskId });
    if (result.error) {
      pushToast("tone-danger", describeQueryError(result.error));
      return;
    }
    if (!result.data?.restartTaskSourcing?.id) {
      pushToast("tone-danger", t("taskRestart.noResult"));
      return;
    }
    pushToast(
      "tone-success",
      t("taskRestart.ready", { task: taskSummary(result.data.restartTaskSourcing) }),
    );
    onClose();
    onUpdated?.();
  };

  const handleDelete = async (deleteStashScene: boolean) => {
    if (busy || !taskId || !policy.data) return;
    const hasScenes = Boolean(task?.stashSceneIds?.length);
    const result = await deleteTask({
      id: taskId,
      deleteStashScene: hasScenes && deleteStashScene,
    });
    if (result.error) {
      pushToast("tone-danger", describeQueryError(result.error));
      return;
    }
    if (!result.data?.deleteTask?.id) {
      pushToast("tone-danger", t("taskRoute.deleteNoResult"));
      return;
    }
    pushToast("tone-success", t("taskRoute.deleted", { task: task ? taskSummary(task) : taskId }));
    onClose();
    onDeleted?.(taskId);
    onUpdated?.();
  };

  return (
    <Drawer
      visibleDrawer={mode === "delete" || mode === "restart" ? "confirm" : "task-resolution"}
      className={mode === "delete" ? "drawer--task-delete" : undefined}
      closing={false}
      title={task?.code ? `${title} · ${task.code}` : title}
      closeDisabled={busy}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <div className="v2-settings-host">
        {mode === "resolve" ? (
          needsFullDetail && detailRead.fetching && !detailRead.data?.task ? (
            <div style={{ color: "var(--v2-secondary)" }}>{t("common.loading")}</div>
          ) : task && canReplaceTaskSource(task) ? (
            <BlockedSourcingResolution
              key={task.id}
              task={task}
              onNotify={pushToast}
              onBusyChange={setEditing}
              onResolved={() => {
                setEditing(false);
                onClose();
                onUpdated?.();
              }}
            />
          ) : (
            <div style={{ color: "var(--v2-secondary)" }}>{t("taskUi.cannotResolveDetail")}</div>
          )
        ) : mode === "upload" ? (
          needsFullDetail && detailRead.fetching && !detailRead.data?.task ? (
            <div style={{ color: "var(--v2-secondary)" }}>{t("common.loading")}</div>
          ) : task && canUploadTaskMedia(task) ? (
            <TaskMediaUpload
              key={task.id}
              task={task}
              onNotify={pushToast}
              onBusyChange={setEditing}
              onCancel={onClose}
              onUploaded={() => {
                setEditing(false);
                onClose();
                onUpdated?.();
              }}
            />
          ) : (
            <div style={{ color: "var(--v2-secondary)" }}>{t("taskUpload.unavailableDetail")}</div>
          )
        ) : mode === "restart" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <p style={{ margin: 0, fontSize: 13, color: "var(--v2-secondary)" }}>
              {t("taskRestart.description")}
            </p>
            <p style={{ margin: 0, fontSize: 12, color: "var(--v2-warning)" }}>
              {t("taskRestart.warning")}
            </p>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button
                type="button"
                className="v2-btn"
                disabled={busy}
                onClick={onClose}
              >
                {t("taskRoute.cancel")}
              </button>
              <button
                type="button"
                className="v2-btn v2-btn--danger"
                disabled={busy}
                onClick={() => void handleRestart()}
              >
                {t(restartingTaskSourcing ? "taskRestart.pending" : "taskRestart.confirm")}
              </button>
            </div>
          </div>
        ) : mode === "delete" ? (
          policy.fetching ? (
            <div style={{ color: "var(--v2-secondary)" }}>{t("common.loading")}</div>
          ) : policy.error ? (
            <div role="alert" style={{ color: "var(--v2-danger)" }}>
              <p>{describeQueryError(policy.error)}</p>
              <button
                type="button"
                className="v2-btn v2-btn--sm"
                onClick={() => refreshPolicy({ requestPolicy: "network-only" })}
              >
                {t("common.retry")}
              </button>
            </div>
          ) : policy.data ? (
            <ConfirmDeleteDrawer
              taskLabel={task ? taskSummary(task) : taskId}
              hasStashScenes={Boolean(task?.stashSceneIds?.length)}
              deletePolicy={policy.data.settings.system.taskDeletePolicy}
              pending={busy}
              onConfirm={(deleteStash) => void handleDelete(deleteStash)}
              onCancel={onClose}
              onConfigure={() => {
                onClose();
                navigate("/settings/tasks?panel=deletion");
              }}
            />
          ) : null
        ) : null}
      </div>
    </Drawer>
  );
}
