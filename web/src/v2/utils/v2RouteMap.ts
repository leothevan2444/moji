import { serializeTaskSearchParams } from "../../app/searchParams";
import { qbittorrentStateLabel } from "../../utils/qbittorrentState";
import {
  normalizeStatus,
  taskGroup,
  taskSummary,
  type DashboardTask,
} from "../../utils/taskUtils";
import type { V2BadgeTone } from "../components/V2StatusBadge";

export interface RouteLocationLike {
  readonly pathname: string;
  readonly search: string;
}

/**
 * Map a v2-only route back to an equivalent v1 URL when switching to classic UI
 * so users never land on a 404 page after reload.
 */
export function mapV2PathToV1(location: RouteLocationLike): string {
  const { pathname, search } = location;
  const params = new URLSearchParams(search);

  if (pathname === "/reviews") {
    const next = new URLSearchParams();
    next.set("review", "1");
    for (const [key, value] of params.entries()) {
      if (key === "layout") continue;
      next.append(`review.${key}`, value);
    }
    return `/?${next}`;
  }

  if (pathname === "/upcoming") {
    const next = new URLSearchParams();
    next.set("upcoming", "1");
    const q = params.get("q");
    if (q) next.set("upcomingSearch", q);
    const performer = params.get("performer");
    if (performer) next.set("upcomingPerformer", performer);
    const days = params.get("days");
    if (days) next.set("upcomingDays", days);
    const sort = params.get("sort");
    if (sort) next.set("upcomingSort", sort);
    const direction = params.get("direction");
    if (direction) next.set("upcomingDirection", direction);
    return `/?${next}`;
  }

  if (pathname === "/ops/stats") {
    return `/stats${search}`;
  }

  if (pathname === "/ops/logs") {
    return "/settings/logs";
  }

  if (pathname === "/ops/torrents" || pathname === "/ops/performance") {
    return "/";
  }

  if (pathname === "/tasks/triage") {
    const next = serializeTaskSearchParams({
      q: "",
      status: "failed",
      sort: "createdAt",
      direction: "desc",
    });
    next.set("workbench", "1");
    return `/tasks?${next}`;
  }

  return `${pathname}${search}`;
}

export function v2RunningTasksHref(): string {
  const params = serializeTaskSearchParams({
    q: "",
    status: "running",
    sort: "createdAt",
    direction: "desc",
  });
  return `/tasks?${params}`;
}

export function v2AttentionTasksHref(): string {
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
export function v2TaskRowLabels(task: DashboardTask): {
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
 *   or mapped qBittorrent state on active tasks.
 */
export function v2TaskStageAndSubstate(
  task: DashboardTask,
  translate: (key: string) => string,
): {
  readonly stageLabel: string;
  readonly stageTone: V2BadgeTone;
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
    return {
      stageLabel: translate("tasks.filters.failed"),
      stageTone: "danger",
      substateLabel: null,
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
