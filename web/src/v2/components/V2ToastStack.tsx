import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCircleCheck,
  faCircleExclamation,
  faCircleInfo,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { TOAST_LIFETIME_MS } from "../../constants";
import type { ToastItem } from "../../types";

export interface V2ToastStackProps {
  readonly toasts: readonly ToastItem[];
  readonly onDismiss: (id: number) => void;
  readonly onPause?: (id: number) => void;
  readonly onResume?: (id: number) => void;
}

function toastIcon(tone: ToastItem["tone"]) {
  if (tone === "tone-success") return faCircleCheck;
  if (tone === "tone-danger") return faCircleExclamation;
  return faCircleInfo;
}

export function V2ToastStack({
  toasts,
  onDismiss,
  onPause,
  onResume,
}: Readonly<V2ToastStackProps>) {
  const { t } = useTranslation();
  const [pausedIds, setPausedIds] = useState<Set<number>>(() => new Set());

  if (toasts.length === 0) return null;

  const handlePause = (id: number) => {
    setPausedIds((current) => {
      if (current.has(id)) return current;
      const next = new Set(current);
      next.add(id);
      return next;
    });
    onPause?.(id);
  };

  const handleResume = (id: number) => {
    setPausedIds((current) => {
      if (!current.has(id)) return current;
      const next = new Set(current);
      next.delete(id);
      return next;
    });
    onResume?.(id);
  };

  return (
    <div className="v2-toast-stack" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => {
        const lifetime = toast.lifetimeMs ?? TOAST_LIFETIME_MS;
        const paused = pausedIds.has(toast.id);
        const role = toast.tone === "tone-danger" ? "alert" : "status";
        return (
          <div
            key={toast.id}
            className={`v2-toast ${toast.tone} is-${toast.phase}${paused ? " is-paused" : ""}`}
            role={role}
            style={{ "--v2-toast-duration": `${lifetime}ms` } as CSSProperties}
            onMouseEnter={() => handlePause(toast.id)}
            onMouseLeave={() => handleResume(toast.id)}
            onFocus={() => handlePause(toast.id)}
            onBlur={() => handleResume(toast.id)}
          >
            <span className="v2-toast__icon" aria-hidden="true">
              <FontAwesomeIcon icon={toastIcon(toast.tone)} />
            </span>
            <p className="v2-toast__message">{toast.message}</p>
            <button
              type="button"
              className="v2-toast__close"
              aria-label={t("toast.close")}
              title={t("toast.close")}
              onClick={() => onDismiss(toast.id)}
            >
              <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
            </button>
            <div className="v2-toast__bar" aria-hidden="true" />
          </div>
        );
      })}
    </div>
  );
}
