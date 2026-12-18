import { describe, expect, it } from "vitest";
import { parseDiscoverSearchParams, parsePerformerSearchParams, parseTaskSearchParams, serializeDiscoverSearchParams, serializePerformerSearchParams, serializeTaskSearchParams } from "./searchParams";

describe("task search params", () => {
  it("uses stable defaults and omits them when serializing", () => {
    const state = parseTaskSearchParams(new URLSearchParams("status=unknown&sort=unknown"));
    expect(state).toEqual({ q: "", status: "all", sort: "createdAt", direction:"desc", page:1, pageSize:24 });
    expect(serializeTaskSearchParams(state).toString()).toBe("");
  });

  it("maps the former pending-scan view to in-progress tasks", () => {
    expect(parseTaskSearchParams(new URLSearchParams("status=pending-scan")).status).toBe("running");
    const state = parseTaskSearchParams(new URLSearchParams("status=waiting"));
    expect(state.status).toBe("waiting");
    expect(serializeTaskSearchParams(state).get("status")).toBe("waiting");
  });

  it("supports every shared page size on task and performer routes", () => {
    for (const pageSize of [12, 24, 48, 96]) {
      const query = new URLSearchParams({pageSize: String(pageSize), scenePageSize: String(pageSize)});
      expect(parseTaskSearchParams(query).pageSize).toBe(pageSize);
      expect(parsePerformerSearchParams(query).pageSize).toBe(pageSize);
      expect(parsePerformerSearchParams(query).scenePageSize).toBe(pageSize);
    }
  });

  it("round trips public URL values", () => {
    const state = parseTaskSearchParams(new URLSearchParams("q=abc&status=failed&sort=release_date&direction=asc"));
    expect(serializeTaskSearchParams(state).toString()).toBe("q=abc&status=failed&sort=release_date&direction=asc");
    const stalled = parseTaskSearchParams(new URLSearchParams("sort=stalled_duration"));
    expect(stalled.sort).toBe("stalledDuration");
    expect(serializeTaskSearchParams(stalled).toString()).toBe("sort=stalled_duration");
    const dead = parseTaskSearchParams(new URLSearchParams("sort=dead_score"));
    expect(dead.sort).toBe("deadScore");
    expect(serializeTaskSearchParams(dead).toString()).toBe("sort=dead_score");
  });
});

describe("performer search params", () => {
  it("normalizes invalid pages and page sizes", () => {
    const state = parsePerformerSearchParams(new URLSearchParams("page=-2&pageSize=13&source=nope"));
    expect(state.page).toBe(1);
    expect(state.pageSize).toBe(24);
    expect(state.source).toBe("all");
    expect(state.filter).toBe("all");
    expect(state.sort).toBe("name");
  });

  it("defaults invalid cast choices to all and omits the default from URLs", () => {
    const state = parsePerformerSearchParams(new URLSearchParams("cast=invalid"));
    expect(state.cast).toBe("all");
    expect(serializePerformerSearchParams(state).has("cast")).toBe(false);
    expect(parsePerformerSearchParams(new URLSearchParams("cast=group")).cast).toBe("group");
  });

  it("round trips shareable list and scene state", () => {
    const state = parsePerformerSearchParams(new URLSearchParams("q=a&filter=review&sort=activity&page=2&sceneQ=b&source=stashbox&library=not-in-library&cast=solo&scenePage=3"));
    expect(parsePerformerSearchParams(serializePerformerSearchParams(state))).toEqual(state);
  });
});

describe("discover search params", () => {
  it("maps saved Jackett links and validates source-specific sorting", () => {
    const state = parseDiscoverSearchParams(new URLSearchParams("source=jackett&sort=title-asc&trackers=b,a,b&inspect=1"));
    expect(state.sort).toBe("relevance");
    expect(state.instances).toEqual(["jackett/a", "jackett/b"]);
    expect(serializeDiscoverSearchParams(state).has("inspect")).toBe(false);
    expect(serializeDiscoverSearchParams(state).has("preview")).toBe(false);
  });

  it("round trips canonical discovery state", () => {
    const state = parseDiscoverSearchParams(new URLSearchParams("q=abc&source=jackett&sort=seeders-desc&page=2&trackers=b,a&inspect=1&preview=job1"));
    expect(parseDiscoverSearchParams(serializeDiscoverSearchParams(state))).toEqual(state);
  });
});
