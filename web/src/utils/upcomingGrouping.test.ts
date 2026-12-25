import { describe, expect, it } from "vitest";
import {
  classifyUpcomingDate,
  groupUpcomingItems,
  isCodeVr,
  safeUpcomingSource,
  upcomingDays,
} from "./upcomingGrouping";

describe("upcomingGrouping", () => {
  it("computes relative days on the business calendar and validates source URLs", () => {
    const now = new Date("2026-10-31T16:00:00Z");
    expect(upcomingDays("2026-11-01", "Asia/Shanghai", now)).toBe(0);
    expect(upcomingDays("2026-11-01", "UTC", now)).toBe(1);
    expect(upcomingDays("2026-11-01", "Local", now, "2026-11-01")).toBe(0);
    expect(upcomingDays("invalid", "UTC", now)).toBe(null);

    expect(safeUpcomingSource("https://example.com/release/1")).toBe("https://example.com/release/1");
    for (const raw of ["javascript:alert(1)", "/release/1", "https://secret@example.com/", ""]) {
      expect(safeUpcomingSource(raw)).toBe(null);
    }
  });
  it("classifies server-today dates into dueOrWeek, month, and later buckets", () => {
    const today = "2026-12-20";
    expect(classifyUpcomingDate("2026-12-19", "Asia/Shanghai", today)).toEqual({
      diffDays: -1,
      bucket: "dueOrWeek",
      urgent: true,
    });
    expect(classifyUpcomingDate("2026-12-20", "Asia/Shanghai", today)).toEqual({
      diffDays: 0,
      bucket: "dueOrWeek",
      urgent: true,
    });
    expect(classifyUpcomingDate("2026-12-22", "Asia/Shanghai", today)).toEqual({
      diffDays: 2,
      bucket: "dueOrWeek",
      urgent: true,
    });
    expect(classifyUpcomingDate("2026-12-27", "Asia/Shanghai", today)).toEqual({
      diffDays: 7,
      bucket: "dueOrWeek",
      urgent: false,
    });
    expect(classifyUpcomingDate("2026-12-28", "Asia/Shanghai", today)).toEqual({
      diffDays: 8,
      bucket: "month",
      urgent: false,
    });
    expect(classifyUpcomingDate("2027-01-19", "Asia/Shanghai", today)).toEqual({
      diffDays: 30,
      bucket: "month",
      urgent: false,
    });
    expect(classifyUpcomingDate("2027-02-01", "Asia/Shanghai", today)).toEqual({
      diffDays: 43,
      bucket: "later",
      urgent: false,
    });
  });

  it("groups items in chronological bucket order and omits empty buckets", () => {
    const items = [
      { key: "a", date: "2026-12-20" },
      { key: "b", date: "2027-02-05" },
      { key: "c", date: "2026-12-25" },
    ];
    const grouped = groupUpcomingItems(items, "UTC", "2026-12-20");
    expect(grouped.map((g) => g.bucket)).toEqual(["dueOrWeek", "later"]);
    expect(grouped[0].entries.map((e) => e.item.key)).toEqual(["a", "c"]);
    expect(grouped[1].entries.map((e) => e.item.key)).toEqual(["b"]);
  });

  it("detects VR strictly from uppercase code containing VR", () => {
    expect(isCodeVr("SAVR-102")).toBe(true);
    expect(isCodeVr("vrkm-998")).toBe(true);
    expect(isCodeVr("SONE-123")).toBe(false);
    expect(isCodeVr(null)).toBe(false);
  });
});
