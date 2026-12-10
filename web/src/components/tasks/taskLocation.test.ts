import { describe, expect, it } from "vitest";
import { closeTaskHref, readTaskWindow, taskHref } from "./taskLocation";

describe("task windows preserve their source", () => {
  it.each(["/", "/tasks", "/performers/actor", "/discover", "/settings/downloader"])("opens and closes on %s", pathname => {
    const source = { pathname, search: "?q=abc&page=2&review=1&review.film=film&search.remote.source=indexers" };
    const opened = new URL(taskHref(source, "task/one", "resolve"), "http://moji.invalid");
    const location = { pathname: opened.pathname, search: opened.search };
    expect(opened.pathname).toBe(pathname);
    expect(readTaskWindow(location)).toEqual({ id: "task/one", mode: "resolve" });
    expect(closeTaskHref(location)).toBe(`${source.pathname}${source.search}`);
  });
  it("supports direct task URLs and clears only task-scoped search parameters", () => {
    expect(readTaskWindow({ pathname: "/tasks/id/resolve", search: "?page=2" })).toEqual({ id: "id", mode: "resolve" });
    expect(closeTaskHref({ pathname: "/tasks/id", search: "?page=2&sourcingTask=id&sourcingSite=site&sourcingKeyword=term" })).toBe("/tasks?page=2");
    expect(taskHref({ pathname: "/tasks/id/resolve", search: "?q=abc&sourcingRun=run" }, "id")).toBe("/tasks?q=abc&task=id");
  });
});
