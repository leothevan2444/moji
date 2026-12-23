import { describe, expect, it } from "vitest";
import {
  buildCalendarMonthGrid,
  parseIsoDate,
  shiftCalendarMonth,
} from "./upcomingCalendar";

describe("upcomingCalendar", () => {
  it("validates ISO calendar dates strictly", () => {
    expect(parseIsoDate("2026-12-23")).toEqual({ year: 2026, month: 12, day: 23 });
    expect(parseIsoDate("2026-02-30")).toBeNull();
    expect(parseIsoDate("")).toBeNull();
    expect(parseIsoDate("TBD")).toBeNull();
  });

  it("shifts months across year boundaries cleanly", () => {
    expect(shiftCalendarMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftCalendarMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
  });

  it("builds a Monday-first month grid with today highlighting and unscheduled bucket", () => {
    const grid = buildCalendarMonthGrid(
      { year: 2026, month: 12 },
      [
        { date: "2026-12-23", id: "today-film" },
        { date: "2026-12-23", id: "today-film-2" },
        { date: "2027-01-02", id: "next-month" },
        { date: "", id: "unknown" },
      ],
      "2026-12-23",
    );

    expect(grid.cells.length % 7).toBe(0);
    expect(grid.monthItemCount).toBe(2);
    expect(grid.unscheduled).toHaveLength(1);

    const dec23 = grid.cells.find((cell) => cell.date === "2026-12-23");
    expect(dec23?.inMonth).toBe(true);
    expect(dec23?.isToday).toBe(true);
    expect(dec23?.items).toHaveLength(2);
  });
});
