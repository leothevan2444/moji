import { serializeTaskSearchParams } from "../../app/searchParams";
import { taskSummary, type DashboardTask } from "../../utils/taskUtils";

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
