export interface CalendarMonth {
  readonly year: number;
  readonly month: number; // 1..12
}

export interface CalendarDayCell<T> {
  readonly date: string; // YYYY-MM-DD
  readonly day: number;
  readonly inMonth: boolean;
  readonly isToday: boolean;
  readonly items: readonly T[];
}

export interface CalendarGridResult<T> {
  readonly year: number;
  readonly month: number;
  readonly cells: readonly CalendarDayCell<T>[];
  readonly monthItemCount: number;
  readonly unscheduled: readonly T[];
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseIsoDate(value?: string | null): { year: number; month: number; day: number } | null {
  if (!value) return null;
  const match = ISO_DATE_RE.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() + 1 !== month ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function formatIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function shiftCalendarMonth(current: CalendarMonth, deltaMonths: number): CalendarMonth {
  const probe = new Date(Date.UTC(current.year, current.month - 1 + deltaMonths, 1));
  return {
    year: probe.getUTCFullYear(),
    month: probe.getUTCMonth() + 1,
  };
}

export function defaultCalendarMonth(serverToday?: string | null): CalendarMonth {
  const parsed = parseIsoDate(serverToday);
  if (parsed) return { year: parsed.year, month: parsed.month };
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

export function calendarMonthRange(target: CalendarMonth): {
  readonly dateFrom: string;
  readonly dateTo: string;
} {
  const daysInMonth = new Date(Date.UTC(target.year, target.month, 0)).getUTCDate();
  return {
    dateFrom: formatIsoDate(target.year, target.month, 1),
    dateTo: formatIsoDate(target.year, target.month, daysInMonth),
  };
}

/**
 * Returns the full inclusive date span rendered by the Monday-first calendar grid,
 * including leading days from the previous month and trailing days from the next month.
 */
export function calendarGridRange(target: CalendarMonth): {
  readonly dateFrom: string;
  readonly dateTo: string;
} {
  const firstOfMonth = new Date(Date.UTC(target.year, target.month - 1, 1));
  const leadDays = (firstOfMonth.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(target.year, target.month, 0)).getUTCDate();
  const totalCells = Math.ceil((leadDays + daysInMonth) / 7) * 7;
  const startDate = new Date(Date.UTC(target.year, target.month - 1, 1 - leadDays));
  const endDate = new Date(Date.UTC(target.year, target.month - 1, 1 - leadDays + totalCells - 1));
  return {
    dateFrom: formatIsoDate(
      startDate.getUTCFullYear(),
      startDate.getUTCMonth() + 1,
      startDate.getUTCDate(),
    ),
    dateTo: formatIsoDate(
      endDate.getUTCFullYear(),
      endDate.getUTCMonth() + 1,
      endDate.getUTCDate(),
    ),
  };
}

/**
 * Builds a Monday-first calendar grid (35 or 42 cells) for the given month
 * and groups dated items into day cells while collecting unparseable dates.
 * Items within the same day are deterministically ordered by code then title/key.
 */
export function buildCalendarMonthGrid<
  T extends { readonly date: string; readonly code?: string | null; readonly title?: string | null; readonly key?: string },
>(
  target: CalendarMonth,
  items: readonly T[],
  serverToday?: string | null,
): CalendarGridResult<T> {
  const byDate = new Map<string, T[]>();
  const unscheduled: T[] = [];

  for (const item of items) {
    const parsed = parseIsoDate(item.date);
    if (!parsed) {
      unscheduled.push(item);
      continue;
    }
    const key = formatIsoDate(parsed.year, parsed.month, parsed.day);
    const list = byDate.get(key);
    if (list) list.push(item);
    else byDate.set(key, [item]);
  }

  for (const list of byDate.values()) {
    list.sort((a, b) => {
      const codeA = (a.code ?? "").trim();
      const codeB = (b.code ?? "").trim();
      const cmpCode = codeA.localeCompare(codeB, undefined, { numeric: true, sensitivity: "base" });
      if (cmpCode !== 0) return cmpCode;
      const titleCmp = (a.title ?? "").localeCompare(b.title ?? "", undefined, {
        numeric: true,
        sensitivity: "base",
      });
      if (titleCmp !== 0) return titleCmp;
      return (a.key ?? "").localeCompare(b.key ?? "");
    });
  }

  const todayKey = (() => {
    const parsed = parseIsoDate(serverToday);
    if (parsed) return formatIsoDate(parsed.year, parsed.month, parsed.day);
    const now = new Date();
    return formatIsoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
  })();

  const firstOfMonth = new Date(Date.UTC(target.year, target.month - 1, 1));
  // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
  const leadDays = (firstOfMonth.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(target.year, target.month, 0)).getUTCDate();
  const totalCells = Math.ceil((leadDays + daysInMonth) / 7) * 7;

  const cells: CalendarDayCell<T>[] = [];
  let monthItemCount = 0;

  for (let index = 0; index < totalCells; index += 1) {
    const cellDate = new Date(Date.UTC(target.year, target.month - 1, 1 - leadDays + index));
    const y = cellDate.getUTCFullYear();
    const m = cellDate.getUTCMonth() + 1;
    const d = cellDate.getUTCDate();
    const key = formatIsoDate(y, m, d);
    const inMonth = y === target.year && m === target.month;
    const dayItems = byDate.get(key) ?? [];
    if (inMonth) monthItemCount += dayItems.length;
    cells.push({
      date: key,
      day: d,
      inMonth,
      isToday: key === todayKey,
      items: dayItems,
    });
  }

  return {
    year: target.year,
    month: target.month,
    cells,
    monthItemCount,
    unscheduled,
  };
}
