import { useEffect, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { effectiveStallSeconds, formatStallDuration } from "../../utils";

let clockSnapshot = Date.now();
let clockTimer: number | undefined;
const clockListeners = new Set<() => void>();

export const getMinuteClockSnapshot = () => clockSnapshot;

export function subscribeMinuteClock(listener: () => void) {
  clockListeners.add(listener);
  if (clockTimer === undefined) {
    clockSnapshot = Date.now();
    clockTimer = window.setInterval(() => {
      clockSnapshot = Date.now();
      clockListeners.forEach(notify => notify());
    }, 60_000);
  }
  return () => {
    clockListeners.delete(listener);
    if (clockListeners.size === 0) {
      window.clearInterval(clockTimer);
      clockTimer = undefined;
    }
  };
}

export function TaskStallDuration({
  stallSeconds,
  stallCounting,
  version,
  className
}: {
  stallSeconds?: number | null;
  stallCounting?: boolean | null;
  version?: string | null;
  className?: string;
}) {
  const { t } = useTranslation();
  const [capturedAtMs, setCapturedAtMs] = useState(() => Date.now());
  useEffect(() => {
    setCapturedAtMs(Date.now());
  }, [stallSeconds, stallCounting, version]);
  const nowMs = useSyncExternalStore(subscribeMinuteClock, getMinuteClockSnapshot, getMinuteClockSnapshot);
  const seconds = effectiveStallSeconds(stallSeconds, stallCounting, capturedAtMs, nowMs);
  const label = formatStallDuration(seconds, t);
  if (!label) return null;
  return <span className={className}>{label}</span>;
}
