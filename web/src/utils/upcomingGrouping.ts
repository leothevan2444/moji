import type { UpcomingReleasesQuery } from "../graphql/generated/graphql";
import { safeHttpUrl } from ".";

export type UpcomingRelease = UpcomingReleasesQuery["upcomingReleases"]["items"][number];

export function safeUpcomingSource(raw: string): string | null {
  return safeHttpUrl(raw);
}

export function upcomingDays(
  date: string,
  timezone: string,
  now = new Date(),
  serverToday?: string,
): number | null {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: serverToday ? "UTC" : timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value;
  const today = serverToday
    ? Date.parse(`${serverToday}T00:00:00Z`)
    : Date.UTC(
        Number(part("year")),
        Number(part("month")) - 1,
        Number(part("day")),
      );
  const parsed = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(parsed)
    ? Math.round((parsed - today) / 86400000)
    : null;
}

export type UpcomingTimeBucket = "dueOrWeek" | "month" | "later";

export interface UpcomingCountdown {
  readonly diffDays: number | null;
  readonly bucket: UpcomingTimeBucket;
  readonly urgent: boolean;
}

export function classifyUpcomingDate(
  date: string,
  timezone: string,
  serverToday?: string,
  now?: Date,
): UpcomingCountdown {
  const diffDays = upcomingDays(date, timezone, now, serverToday);
  if (diffDays === null || diffDays <= 7) {
    return {
      diffDays,
      bucket: "dueOrWeek",
      urgent: diffDays !== null && diffDays <= 2,
    };
  }
  if (diffDays <= 30) {
    return { diffDays, bucket: "month", urgent: false };
  }
  return { diffDays, bucket: "later", urgent: false };
}

export function groupUpcomingItems<T extends { readonly date: string }>(
  items: readonly T[],
  timezone: string,
  serverToday?: string,
  now?: Date,
): ReadonlyArray<{
  readonly bucket: UpcomingTimeBucket;
  readonly entries: ReadonlyArray<{ readonly item: T; readonly countdown: UpcomingCountdown }>;
}> {
  const buckets: Record<
    UpcomingTimeBucket,
    Array<{ readonly item: T; readonly countdown: UpcomingCountdown }>
  > = {
    dueOrWeek: [],
    month: [],
    later: [],
  };

  for (const item of items) {
    const countdown = classifyUpcomingDate(item.date, timezone, serverToday, now);
    buckets[countdown.bucket].push({ item, countdown });
  }

  const order: readonly UpcomingTimeBucket[] = ["dueOrWeek", "month", "later"];
  return order
    .filter((bucket) => buckets[bucket].length > 0)
    .map((bucket) => ({ bucket, entries: buckets[bucket] }));
}

export function isCodeVr(code?: string | null): boolean {
  return Boolean(code && code.toUpperCase().includes("VR"));
}
