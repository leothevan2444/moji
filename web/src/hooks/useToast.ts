import { useCallback, useEffect, useRef, useState } from "react";
import type { ToastItem, ToastTone } from "../types";
import { TOAST_LIFETIME_MS, TOAST_EXIT_MS } from "../constants";
import { useTranslation } from "react-i18next";

// 模块级单调计数器：避免连续 1ms 内 pushToast 时 Date.now() 相同，
// 同时去掉 Math.random 引入的潜在重复。
let nextToastId = 0;

const MAX_VISIBLE_TOASTS = 5;

interface ToastTimerEntry {
  exit: number;
  remove: number;
  startedAt: number;
  remainingMs: number;
  paused: boolean;
}

export function useToast() {
  const { t } = useTranslation();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastTimersRef = useRef(new Map<number, ToastTimerEntry>());

  const clearEntryTimers = (entry: ToastTimerEntry | undefined) => {
    if (!entry) return;
    if (entry.exit) window.clearTimeout(entry.exit);
    if (entry.remove) window.clearTimeout(entry.remove);
  };

  // Clean up all timers on unmount
  useEffect(() => {
    return () => {
      for (const entry of toastTimersRef.current.values()) {
        clearEntryTimers(entry);
      }
      toastTimersRef.current.clear();
    };
  }, []);

  const scheduleRemoval = useCallback((id: number, durationMs: number) => {
    const safeDuration = Math.max(TOAST_EXIT_MS + 100, durationMs);
    const exit = window.setTimeout(() => {
      setToasts((current) =>
        current.map((item) => (item.id === id ? { ...item, phase: "leaving" } : item)),
      );
    }, Math.max(0, safeDuration - TOAST_EXIT_MS));
    const remove = window.setTimeout(() => {
      setToasts((current) => current.filter((item) => item.id !== id));
      toastTimersRef.current.delete(id);
    }, safeDuration);
    toastTimersRef.current.set(id, {
      exit,
      remove,
      startedAt: Date.now(),
      remainingMs: safeDuration,
      paused: false,
    });
  }, []);

  const pushToast = useCallback(
    (tone: ToastTone, message: string, lifetimeMs: number = TOAST_LIFETIME_MS) => {
      const id = ++nextToastId;
      setToasts((current) => {
        const next: ToastItem[] = [
          ...current,
          { id, tone, message, phase: "entering", lifetimeMs },
        ];
        if (next.length > MAX_VISIBLE_TOASTS) {
          const evicted = next.slice(0, next.length - MAX_VISIBLE_TOASTS);
          for (const item of evicted) {
            clearEntryTimers(toastTimersRef.current.get(item.id));
            toastTimersRef.current.delete(item.id);
          }
          return next.slice(next.length - MAX_VISIBLE_TOASTS);
        }
        return next;
      });
      scheduleRemoval(id, lifetimeMs);
    },
    [scheduleRemoval],
  );

  const pauseToast = useCallback((id: number) => {
    const entry = toastTimersRef.current.get(id);
    if (!entry || entry.paused) return;
    clearEntryTimers(entry);
    const elapsed = Date.now() - entry.startedAt;
    entry.remainingMs = Math.max(400, entry.remainingMs - elapsed);
    entry.exit = 0;
    entry.remove = 0;
    entry.paused = true;
  }, []);

  const resumeToast = useCallback(
    (id: number) => {
      const entry = toastTimersRef.current.get(id);
      if (!entry || !entry.paused) return;
      scheduleRemoval(id, entry.remainingMs);
    },
    [scheduleRemoval],
  );

  const dismissToast = useCallback((id: number) => {
    const existing = toastTimersRef.current.get(id);
    clearEntryTimers(existing);
    toastTimersRef.current.delete(id);
    setToasts((current) =>
      current.map((item) => (item.id === id ? { ...item, phase: "leaving" } : item)),
    );
    const remove = window.setTimeout(() => {
      setToasts((current) => current.filter((item) => item.id !== id));
      toastTimersRef.current.delete(id);
    }, TOAST_EXIT_MS);
    toastTimersRef.current.set(id, {
      exit: 0,
      remove,
      startedAt: Date.now(),
      remainingMs: TOAST_EXIT_MS,
      paused: false,
    });
  }, []);

  const copyText = useCallback(
    async (value: string, successMessage: string) => {
      try {
        await navigator.clipboard.writeText(value);
        pushToast("tone-success", successMessage);
      } catch {
        pushToast("tone-danger", t("toast.copyFailed"));
      }
    },
    [pushToast, t],
  );

  return { toasts, pushToast, dismissToast, pauseToast, resumeToast, copyText };
}
