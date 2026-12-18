import { PAGE_SIZE_OPTIONS } from "../constants/pagination";
import type { TaskSortKey, TaskStatusFilter } from "../types";

export type TaskStatusParam = "all" | "active" | "completed" | "failed" | "waiting";
export type TaskSortParam = "title" | "created" | "release_date" | "progress" | "stalled_duration" | "dead_score";

const taskStatusFromParam: Record<TaskStatusParam, TaskStatusFilter> = {
  all: "all", active: "running", completed: "completed", failed: "failed", waiting: "waiting"
};
const taskStatusToParam = Object.fromEntries(
  Object.entries(taskStatusFromParam).map(([key, value]) => [value, key])
) as Record<TaskStatusFilter, TaskStatusParam>;

const taskSortFromParam: Record<TaskSortParam, TaskSortKey> = {
  title: "title", created: "createdAt", release_date: "releaseDate", progress: "progress", stalled_duration: "stalledDuration", dead_score: "deadScore"
};
const taskSortToParam = Object.fromEntries(
  Object.entries(taskSortFromParam).map(([key, value]) => [value, key])
) as Record<TaskSortKey, TaskSortParam>;

export interface TaskSearchState {
  q: string;
  status: TaskStatusFilter;
  sort: TaskSortKey;
  direction: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export function parseTaskSearchParams(params: URLSearchParams): TaskSearchState {
  const status = params.get("status") as TaskStatusParam | "pending-scan" | null;
  const sort = params.get("sort") as TaskSortParam | null;
  return {
    page: positiveInt(params.get("page"), 1),
    pageSize: PAGE_SIZE_OPTIONS.some(size => size === positiveInt(params.get("pageSize"),24)) ? positiveInt(params.get("pageSize"),24) : 24,
    q: params.get("q")?.trim() ?? "",
    status: status === "pending-scan" ? "running" : status && taskStatusFromParam[status] ? taskStatusFromParam[status] : "all",
    sort: sort && taskSortFromParam[sort] ? taskSortFromParam[sort] : "createdAt",
    direction: params.get("direction") === "asc" ? "asc" : "desc"
  };
}

export function serializeTaskSearchParams(state: TaskSearchState): URLSearchParams {
  const params = new URLSearchParams();
  if ((state.page ?? 1) !== 1) params.set("page", String(state.page));
  if ((state.pageSize ?? 24) !== 24) params.set("pageSize", String(state.pageSize));
  if (state.q.trim()) params.set("q", state.q.trim());
  if (state.status !== "all") params.set("status", taskStatusToParam[state.status]);
  if (state.sort !== "createdAt") params.set("sort", taskSortToParam[state.sort]);
  if (state.direction === "asc") params.set("direction", "asc");
  return params;
}

export interface PerformerSearchState {
  filter: "all" | "subscribed" | "favorite" | "review" | "error";
  sort: "name" | "created" | "scene_count" | "activity";
  direction: "asc" | "desc";
  q: string;
  page: number;
  pageSize: number;
  sceneQ: string;
  cast: "all" | "solo" | "group";
  source: "all" | "stash" | "stashbox";
  library: "all" | "in-library" | "not-in-library";
  scenePage: number;
  scenePageSize: number;
}

function positiveInt(value: string | null, fallback: number) {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function parsePerformerSearchParams(params: URLSearchParams): PerformerSearchState {
  const pageSize = positiveInt(params.get("pageSize"), 24);
  const scenePageSize = positiveInt(params.get("scenePageSize"), 24);
  const source = params.get("source");
  const library = params.get("library");
  const filter = params.get("filter");
  const sort = params.get("sort");
  return {
    filter: filter === "subscribed" || filter === "favorite" || filter === "review" || filter === "error" ? filter : "all",
    sort: sort === "created" || sort === "scene_count" || sort === "activity" ? sort : "name",
    direction: params.get("direction") === "desc" ? "desc" : "asc",
    q: params.get("q")?.trim() ?? "",
    page: positiveInt(params.get("page"), 1),
    pageSize: PAGE_SIZE_OPTIONS.some(size => size === pageSize) ? pageSize : 24,
    sceneQ: params.get("sceneQ")?.trim() ?? "",
    cast: params.get("cast") === "solo" ? "solo" : params.get("cast") === "group" ? "group" : "all",
    source: source === "stash" || source === "stashbox" ? source : "all",
    library: library === "in-library" || library === "not-in-library" ? library : "all",
    scenePage: positiveInt(params.get("scenePage"), 1),
    scenePageSize: PAGE_SIZE_OPTIONS.some(size => size === scenePageSize) ? scenePageSize : 24
  };
}

export function serializePerformerSearchParams(state: PerformerSearchState): URLSearchParams {
  const params = new URLSearchParams();
  if (state.q) params.set("q", state.q);
  if (state.filter !== "all") params.set("filter", state.filter);
  if (state.sort !== "name") params.set("sort", state.sort);
  if (state.direction === "desc") params.set("direction", "desc");
  if (state.page !== 1) params.set("page", String(state.page));
  if (state.pageSize !== 24) params.set("pageSize", String(state.pageSize));
  if (state.sceneQ) params.set("sceneQ", state.sceneQ);
  if (state.cast !== "all") params.set("cast", state.cast);
  if (state.source !== "all") params.set("source", state.source);
  if (state.library !== "all") params.set("library", state.library);
  if (state.scenePage !== 1) params.set("scenePage", String(state.scenePage));
  if (state.scenePageSize !== 24) params.set("scenePageSize", String(state.scenePageSize));
  return params;
}

export interface DiscoverSearchState {
  q: string;
  source: "stashbox" | "indexers";
  sort: string;
  page: number;
  instances: string[];
  run: string;
  ruleGroup?: string;
  trendingSource?: string;
}

const STASHBOX_SORTS = new Set(["relevance", "date-desc", "date-asc", "duration-desc", "title-asc"]);
const INDEXER_SORTS = new Set(["relevance", "seeders-desc", "size-desc", "date-desc"]);

export function parseDiscoverSearchParams(params: URLSearchParams): DiscoverSearchState {
  const source = ["indexers", "jackett"].includes(params.get("source") ?? "") ? "indexers" : "stashbox";
  const rawSort = params.get("sort") ?? "relevance";
  const allowed = source === "stashbox" ? STASHBOX_SORTS : INDEXER_SORTS;
  return {
    q: params.get("q")?.trim() ?? "",
    source,
    sort: allowed.has(rawSort) ? rawSort : "relevance",
    page: source === "indexers" ? Math.min(100,positiveInt(params.get("page"), 1)) : positiveInt(params.get("page"), 1),
    instances: [...new Set((params.get("sites") ?? params.get("trackers") ?? "").split(",").map((item) => item.trim()).filter(Boolean).map(id => !params.has("sites") && !id.startsWith("jackett/") ? `jackett/${id}` : id))].sort(),
    run: (params.get("run") ?? "").slice(0,128),
    trendingSource: params.get("trendingSource") ?? undefined,
    ruleGroup: params.get("ruleGroup") ?? undefined
  };
}

export function serializeDiscoverSearchParams(state: DiscoverSearchState): URLSearchParams {
  const params = new URLSearchParams();
  if (state.q) params.set("q", state.q);
  if (state.source !== "stashbox") params.set("source", state.source);
  if (state.sort !== "relevance") params.set("sort", state.sort);
  if (state.page !== 1) params.set("page", String(state.page));
  if (state.instances.length) params.set("sites", [...new Set(state.instances)].sort().join(","));
  if (state.run) params.set("run", state.run);
  if (state.ruleGroup) params.set("ruleGroup",state.ruleGroup);
  if (state.trendingSource) params.set("trendingSource",state.trendingSource);
  return params;
}
