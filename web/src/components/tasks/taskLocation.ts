import type { Location } from "react-router";

export type TaskWindowMode = "details" | "resolve" | "files" | "upload";
type TaskLocation = Pick<Location, "pathname" | "search">;
const sourcingKeys = ["sourcingTask", "sourcingRun", "sourcingPage", "sourcingSort", "sourcingSite", "sourcingKeyword"];
const taskPath = /^\/tasks\/([^/]+)(\/resolve)?$/;

export function readTaskWindow(location: TaskLocation) {
  const params = new URLSearchParams(location.search);
  const path = taskPath.exec(location.pathname);
  const id = params.get("task") || (path ? decodeURIComponent(path[1]) : null);
  const mode: TaskWindowMode = params.get("files") === "1" ? "files"
    : params.get("upload") === "1" ? "upload"
    : params.get("resolve") === "1" || path?.[2] ? "resolve" : "details";
  return id ? { id, mode } : null;
}

export function taskHref(location: TaskLocation, id: string, mode: TaskWindowMode = "details") {
  const params = new URLSearchParams(location.search);
  if (params.get("task") !== id || mode !== "resolve") for (const key of sourcingKeys) params.delete(key);
  params.set("task", id);
  params.delete("resolve");
  params.delete("files");
  params.delete("upload");
  if (mode !== "details") params.set(mode, "1");
  const pathname = taskPath.test(location.pathname) ? "/tasks" : location.pathname;
  return `${pathname}?${params}`;
}

export function closeTaskHref(location: TaskLocation & { state?: unknown }) {
  const params = new URLSearchParams(location.search);
  for (const key of ["task", "resolve", "files", "upload", ...sourcingKeys]) params.delete(key);
  if (taskPath.test(location.pathname)) {
    const background = (location.state as { backgroundLocation?: TaskLocation } | null)?.backgroundLocation;
    if (background && !taskPath.test(background.pathname)) return `${background.pathname}${background.search}`;
    return `/tasks${params.size ? `?${params}` : ""}`;
  }
  return `${location.pathname}${params.size ? `?${params}` : ""}`;
}
