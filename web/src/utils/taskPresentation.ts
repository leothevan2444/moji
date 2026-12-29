import { serializeTaskSearchParams } from "../app/searchParams";
import { qbittorrentStateLabel } from "./qbittorrentState";
import {
  normalizeStatus,
  taskFailureSummary,
  taskGroup,
  taskSummary,
  type DashboardTask,
} from "./taskUtils";
import type { BadgeTone } from "../components/common/StatusBadge";

export function runningTasksHref(): string {
  const params = serializeTaskSearchParams({
    q: "",
    status: "running",
    sort: "createdAt",
    direction: "desc",
  });
  return `/tasks?${params}`;
}

export function attentionTasksHref(): string {
  const params = serializeTaskSearchParams({
    q: "",
    status: "failed",
    sort: "createdAt",
    direction: "desc",
  });
  return `/tasks?${params}`;
}

/**
 * Produce non-duplicate primary/secondary display copy for task list rows
 * based on fields actually returned by TaskListSummary.
 */
export function taskRowLabels(task: DashboardTask): {
  readonly code: string;
  readonly subtitle: string | null;
} {
  const primary = taskSummary(task);
  const torrent = task.torrentName?.trim() || "";
  const filmTitle = task.film?.title?.trim() || "";
  const candidate = filmTitle || torrent;
  if (!candidate) return { code: primary, subtitle: null };
  if (candidate.toUpperCase() === primary.toUpperCase()) {
    return { code: primary, subtitle: null };
  }
  return { code: primary, subtitle: candidate };
}

const COMPLETED_MISSING_QB_STATES = new Set(["missing", "missingfiles", "removed"]);

/**
 * Derive the two-badge "stage & substate" model for task list rows:
 * - Stage (colored): strictly one of completed / active / waiting / attention
 * - Substate (gray, omitted when absent): missing torrent on completed tasks,
 *   failure reason on attention tasks, or mapped qBittorrent state on active tasks.
 */
export function taskStageAndSubstate(
  task: DashboardTask,
  translate: (key: string) => string,
): {
  readonly stageLabel: string;
  readonly stageTone: BadgeTone;
  readonly substateLabel: string | null;
} {
  const group = taskGroup(task);
  const rawQb = task.qbittorrentState?.trim() ?? "";
  const normQb = normalizeStatus(rawQb);

  if (group === "completed") {
    return {
      stageLabel: translate("tasks.filters.completed"),
      stageTone: "success",
      substateLabel: COMPLETED_MISSING_QB_STATES.has(normQb)
        ? qbittorrentStateLabel(rawQb, translate)
        : null,
    };
  }
  if (group === "attention") {
    const hasErrorContext = Boolean(
      task.stageErrorCode?.trim() ||
        task.stageErrorMessage?.trim() ||
        task.transferError?.trim() ||
        task.stashScanError?.trim(),
    );
    const reasonLabel = hasErrorContext
      ? taskFailureSummary(task, translate).title
      : rawQb
        ? qbittorrentStateLabel(rawQb, translate)
        : translate("taskModel.failure.blocked");
    return {
      stageLabel: translate("tasks.filters.failed"),
      stageTone: "danger",
      substateLabel: reasonLabel || null,
    };
  }
  if (group === "waiting") {
    return {
      stageLabel: translate("tasks.filters.waiting"),
      stageTone: "warning",
      substateLabel: null,
    };
  }
  return {
    stageLabel: translate("tasks.filters.running"),
    stageTone: "accent",
    substateLabel: rawQb ? qbittorrentStateLabel(rawQb, translate) : null,
  };
}
