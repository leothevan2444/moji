import type { TFunction } from "i18next";

export function effectiveStallSeconds(
  stallSeconds: number | null | undefined,
  stallCounting: boolean | null | undefined,
  capturedAtMs: number,
  nowMs: number
): number {
  const base = Math.max(0, Math.floor(stallSeconds ?? 0));
  if (!stallCounting) return base;
  const elapsed = Number.isFinite(capturedAtMs) && Number.isFinite(nowMs) && nowMs > capturedAtMs
    ? Math.floor((nowMs - capturedAtMs) / 1000)
    : 0;
  return base + elapsed;
}

export function formatStallDuration(seconds: number, t: TFunction): string | null {
  if (!Number.isFinite(seconds) || seconds < 60) return null;
  const totalMinutes = Math.floor(seconds / 60);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;

  let duration: string;
  if (days > 0) {
    duration = hours > 0
      ? t("taskExperience.stallDurationDaysHours", { days, hours })
      : t("taskExperience.stallDurationDays", { days });
  } else if (hours > 0) {
    duration = minutes > 0
      ? t("taskExperience.stallDurationHoursMinutes", { hours, minutes })
      : t("taskExperience.stallDurationHours", { hours });
  } else {
    duration = t("taskExperience.stallDurationMinutes", { minutes });
  }
  return t("taskExperience.stalledFor", { duration });
}

export function formatDeadReasons(reasons: readonly string[] | null | undefined, t: TFunction): string {
  if (!reasons?.length) return "";
  return reasons
    .map(reason => {
      const key = `taskExperience.deadReasons.${reason}`;
      const translated = t(key);
      return translated === key ? reason : translated;
    })
    .filter(Boolean)
    .join(" · ");
}
