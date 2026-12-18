import { CardSelectionControl } from "../common/CardSelectionControl";
import { useAppTimezone } from "../../hooks/useAppTimezone";
import { memo, useSyncExternalStore } from "react";
import {
  formatDateTime, formatDeadReasons, formatRelative, taskFailureSummary, taskCardPresentation,
  taskSourceLabel, taskSummary, type DashboardTask
} from "../../utils";
import { taskProgressTime } from "../../utils/taskProgressTime";
import { useTranslation } from "react-i18next";
import { TaskPrimaryAction } from "./TaskPrimaryAction";
import { getMinuteClockSnapshot, subscribeMinuteClock, TaskStallDuration } from "./TaskStallDuration";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faTrashCan } from "@fortawesome/free-solid-svg-icons";

// Only the relative labels tick; stable cards need no task events to age correctly.
function TaskCardTime({ value, label }: { value: string; label: string }) {
  useAppTimezone();
  const { t } = useTranslation();
  useSyncExternalStore(subscribeMinuteClock, getMinuteClockSnapshot, getMinuteClockSnapshot);
  return <time dateTime={value} title={t(label, { time: formatDateTime(value) })}>
    {t(label, { time: formatRelative(value) ?? formatDateTime(value) })}
  </time>;
}

interface TaskCardProps {
  task: DashboardTask;
  compact?: boolean;
  pendingRetryId?: string | null;
  pendingDeleteId?: string | null;
  onOpen: (taskId: string) => void;
  onRetry?: (taskId: string) => void;
  onResolve?: (taskId: string) => void;
  onDelete?: (taskId: string) => void;
  selectionMode?: boolean;
  selected?: boolean;
  onToggleSelection?: (taskId: string) => void;
}

export const TaskCard = memo(function TaskCard({ task, compact = false, pendingRetryId, pendingDeleteId,
  onOpen, onRetry, onResolve, onDelete, selectionMode = false, selected = false, onToggleSelection
}: TaskCardProps) {
  useAppTimezone();
  const { t } = useTranslation();
  const presentation = taskCardPresentation(task);
  const failure = taskFailureSummary(task);
  const progressTime = taskProgressTime(task);
  const cardTime = progressTime ?? task.createdAt;
  const timeLabel = progressTime ? "taskExperience.updated" : "taskExperience.created";
  const blocked = task.stageStatus === "BLOCKED";
  const deadScore = !blocked && (task.deadScore ?? 0) >= 30 ? task.deadScore! : null;
  const deadReasonText = deadScore !== null ? formatDeadReasons(task.deadReasons, t) : "";
  const activateCard = () => selectionMode && onToggleSelection ? onToggleSelection(task.id) : onOpen(task.id);
  const selectionLabel = t(selected ? "taskBatch.deselectTask" : "taskBatch.selectTask", { task: taskSummary(task) });

  return <article
    className={`task-card selection-card ${presentation.tone} ${compact ? "task-card--compact" : ""} ${selectionMode ? "is-selection-mode" : ""} ${selected ? "is-selected" : ""}`}
    onClick={event => {
      if (!selectionMode) event.currentTarget.querySelector<HTMLButtonElement>(".task-card__open")?.focus();
      activateCard();
    }}
  >
    {selectionMode ? <CardSelectionControl checked={selected} label={selectionLabel} inputClassName="task-card__checkbox"
      onChange={() => onToggleSelection?.(task.id)} /> : null}
    <div className="task-card__head">
      <div className="task-card__identity">
        <h3><button type="button" className="task-card__open"
          data-task-id={task.id}
          tabIndex={selectionMode ? -1 : 0}
          aria-label={selectionMode ? selectionLabel : t("taskUi.card.aria", { task: taskSummary(task), status: presentation.label })}
          aria-pressed={selectionMode ? selected : undefined}
        >{taskSummary(task)}</button></h3>
        {presentation.metaLine ? <p>{presentation.metaLine}</p> : null}
      </div>
      <div className="profile-card__icons">
        <span className="status-chip tone-neutral">{taskSourceLabel(task.source)}</span>
        <span className={`status-chip ${presentation.tone}`}>{presentation.label}</span>
      </div>
    </div>
    <div className="task-card__status">
      {blocked ? <div className={`task-status-error ${failure.tone}`}>
        <strong>{failure.title}</strong><span className="task-card__error-summary">{failure.detail}</span>
      </div> : presentation.showDownloadProgress ? <div className="task-status-progress">
        <div className="task-status-progress__copy">
          <strong>{presentation.progressLabel}</strong>
          {(task.stallSeconds ?? 0) >= 60 || task.stallCounting || deadScore !== null ? <span className="task-status-progress__meta">
            {(task.stallSeconds ?? 0) >= 60 || task.stallCounting ? <TaskStallDuration className="task-status-progress__stall" stallSeconds={task.stallSeconds} stallCounting={task.stallCounting} version={task.version} /> : null}
            {deadScore !== null ? <span className={`task-dead-score${deadScore >= 60 ? " is-high" : ""}`} title={deadReasonText || undefined}>{t("taskExperience.deadScore", { score: deadScore })}</span> : null}
          </span> : null}
        </div>
        <div className="progress-shell" role="progressbar" aria-label={t("taskModel.states.downloading")}
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={presentation.progressPercent}>
          <div className={`progress-fill${presentation.animateDownloadProgress ? " is-animating" : ""}`} style={{ width: `${presentation.progressPercent}%` }} />
        </div>
      </div> : <div className={presentation.phase === "completed" ? "task-status-completed" : "task-status-pending"}>
        <strong>{presentation.summary}</strong>
      </div>}
    </div>
    {task.sourcingNextCheckAt ? <p className="task-card__tracking">
      {t("resourceTracking.nextCheck", { time: formatDateTime(task.sourcingNextCheckAt) })}
    </p> : null}
    <div className="task-card__actions">
      <TaskCardTime value={cardTime} label={timeLabel} />
      <div className="task-card__right" aria-hidden={selectionMode} inert={selectionMode} style={{ visibility: selectionMode ? "hidden" : undefined }} onClick={event => event.stopPropagation()}>
        <TaskPrimaryAction task={task} compact pendingRetry={pendingRetryId === task.id}
          onResolve={onResolve} onFiles={onOpen} onRetry={onRetry} />
        {onDelete ? <button type="button" className="ghost-button task-card__delete"
          title={t("taskActionHints.delete")}
          disabled={pendingDeleteId === task.id} aria-busy={pendingDeleteId === task.id}
          aria-label={t("taskUi.card.deleteLabel", { task: taskSummary(task) })}
          onClick={event => { event.stopPropagation(); onDelete(task.id); }}>
          <FontAwesomeIcon icon={faTrashCan} /><span>{t(pendingDeleteId === task.id ? "taskCardActions.deleting" : "taskCardActions.delete")}</span>
        </button> : null}
      </div>
    </div>
  </article>;
});
