import { describe, expect, it } from "vitest";
import { parseTaskSearchParams } from "../../app/searchParams";
import type { DashboardTask } from "../../utils/taskUtils";
import { mapV2PathToV1, v2AttentionTasksHref, v2RunningTasksHref, v2TaskRowLabels } from "./v2RouteMap";

describe("v2RouteMap", () => {
  it("maps v2-only routes to valid v1 destinations", () => {
    expect(mapV2PathToV1({ pathname: "/reviews", search: "?view=RETRY&layout=grid" })).toBe(
      "/?review=1&review.view=RETRY",
    );
    expect(mapV2PathToV1({ pathname: "/upcoming", search: "?q=SSIS&days=7" })).toBe(
      "/?upcoming=1&upcomingSearch=SSIS&upcomingDays=7",
    );
    expect(mapV2PathToV1({ pathname: "/ops/stats", search: "?range=90" })).toBe("/stats?range=90");
    expect(mapV2PathToV1({ pathname: "/ops/logs", search: "" })).toBe("/settings/logs");
    expect(mapV2PathToV1({ pathname: "/ops/torrents", search: "" })).toBe("/");
    expect(mapV2PathToV1({ pathname: "/ops/performance", search: "" })).toBe("/");
    expect(mapV2PathToV1({ pathname: "/tasks/triage", search: "" })).toBe(
      "/tasks?status=failed&workbench=1",
    );
    expect(mapV2PathToV1({ pathname: "/tasks/t1/resolve", search: "" })).toBe("/tasks/t1/resolve");
    expect(mapV2PathToV1({ pathname: "/performers/p1", search: "?filter=subscribed" })).toBe(
      "/performers/p1?filter=subscribed",
    );
  });

  it("serializes running and attention task hrefs compatible with parseTaskSearchParams", () => {
    const runningUrl = new URL(v2RunningTasksHref(), "http://moji.invalid");
    expect(parseTaskSearchParams(runningUrl.searchParams).status).toBe("running");

    const attentionUrl = new URL(v2AttentionTasksHref(), "http://moji.invalid");
    expect(parseTaskSearchParams(attentionUrl.searchParams).status).toBe("failed");
  });

  it("avoids duplicate code and subtitle labels on task rows", () => {
    const base = { id: "t1", code: "SSIS-801", torrentName: "" } as DashboardTask;
    expect(v2TaskRowLabels(base)).toEqual({ code: "SSIS-801", subtitle: null });
    expect(
      v2TaskRowLabels({ ...base, torrentName: "ssis-801" } as DashboardTask),
    ).toEqual({ code: "SSIS-801", subtitle: null });
    expect(
      v2TaskRowLabels({ ...base, torrentName: "[FHD] SSIS-801.mp4" } as DashboardTask),
    ).toEqual({ code: "SSIS-801", subtitle: "[FHD] SSIS-801.mp4" });
  });
});
