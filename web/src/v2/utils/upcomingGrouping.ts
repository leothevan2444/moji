import { upcomingDays } from "../../components/discovery/UpcomingReleases";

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
