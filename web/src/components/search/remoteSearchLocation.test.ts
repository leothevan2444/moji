import { describe, expect, it } from "vitest";
import {
  closeRemoteSearch,
  openRemoteSearch,
  readRemoteSearch,
  writeRemoteSearch,
} from "./remoteSearchLocation";

describe("remote search window location", () => {
  it("keeps the local search and unrelated window state when opening or closing", () => {
    const original = new URLSearchParams({
      search: "Local & query",
      torrent: "hash",
      review: "1",
    });
    const opened = openRemoteSearch(original, "stashbox", " New & keyword ");
    expect(readRemoteSearch(opened)).toMatchObject({
      q: "New & keyword",
      source: "stashbox",
      page: 1,
      run: "",
    });
    expect(opened.get("search")).toBe("Local & query");
    expect(closeRemoteSearch(opened).toString()).toBe(original.toString());
    expect(original.has("search.remote.source")).toBe(false);
  });
  it("restores an existing indexer run and isolates its filters and pagination", () => {
    const params = openRemoteSearch(
      new URLSearchParams({ search: "Local" }),
      "indexers",
      "Remote",
      "run-1",
    );
    const state = readRemoteSearch(params)!;
    const updated = writeRemoteSearch(params, {
      ...state,
      page: 3,
      instances: ["site-b", "site-a"],
      sort: "size-desc",
      ruleGroup: "group-1",
    });
    expect(readRemoteSearch(updated)).toMatchObject({
      q: "Remote",
      source: "indexers",
      run: "run-1",
      page: 3,
      instances: ["site-a", "site-b"],
      sort: "size-desc",
      ruleGroup: "group-1",
    });
    expect(updated.has("page")).toBe(false);
    expect(closeRemoteSearch(updated).toString()).toBe("search=Local");
  });
  it("a new search drops the previous remote run, filters and page", () => {
    const initial = new URLSearchParams(
      "search=Local&search.remote.source=indexers&search.remote.q=Old&search.remote.run=old-run&search.remote.page=4&search.remote.sites=old-site",
    );
    const next = openRemoteSearch(initial, "stashbox", "New");
    expect(readRemoteSearch(next)).toMatchObject({
      q: "New",
      source: "stashbox",
      run: "",
      page: 1,
      instances: [],
    });
  });
  it.each([
    "",
    "search.remote.q=keyword",
    "search.remote.source=invalid&search.remote.q=keyword",
    "search.remote.source=stashbox",
  ])("ignores incomplete locations: %s", (value) => {
    expect(readRemoteSearch(new URLSearchParams(value))).toBeNull();
  });
});
