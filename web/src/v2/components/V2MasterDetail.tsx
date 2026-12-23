import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowLeft } from "@fortawesome/free-solid-svg-icons";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

export interface V2MasterDetailProps {
  readonly inspector: ReactNode | null;
  readonly inspectorOpen: boolean;
  readonly onCloseInspector?: () => void;
  readonly backLabel?: string;
  readonly children: ReactNode;
}

export interface V2InspectorOverlayProps {
  readonly open: boolean;
  readonly fullScreen: boolean;
  readonly onClose?: () => void;
  readonly backLabel?: string;
  readonly children: ReactNode;
}

function readOverlayBreakpoint(): { overlay: boolean; fullScreen: boolean } {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return { overlay: false, fullScreen: false };
  }
  return {
    overlay: window.matchMedia("(max-width: 1279px)").matches,
    fullScreen: window.matchMedia("(max-width: 1023px)").matches,
  };
}

export function useV2InspectorBreakpoint() {
  const [bp, setBp] = useState(readOverlayBreakpoint);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mqlOverlay = window.matchMedia("(max-width: 1279px)");
    const mqlFull = window.matchMedia("(max-width: 1023px)");
    const sync = () =>
      setBp({
        overlay: mqlOverlay.matches,
        fullScreen: mqlFull.matches,
      });
    sync();
    mqlOverlay.addEventListener("change", sync);
    mqlFull.addEventListener("change", sync);
    return () => {
      mqlOverlay.removeEventListener("change", sync);
      mqlFull.removeEventListener("change", sync);
    };
  }, []);

  return bp;
}

/**
 * Shared overlay presentation for inspector panels:
 * - fullScreen=false (>= 1024px): centered standalone modal window with enlarged width
 *   strictly below the 1024px narrow threshold so resizing across 1024px never flickers.
 * - fullScreen=true (< 1024px): full-screen detail subpage with sticky back bar.
 */
export function V2InspectorOverlay({
  open,
  fullScreen,
  onClose,
  backLabel,
  children,
}: Readonly<V2InspectorOverlayProps>) {
  const { t } = useTranslation();
  const triggerRef = useRef<HTMLElement | null>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const active = document.activeElement;
    triggerRef.current = active instanceof HTMLElement ? active : null;
    sheetRef.current?.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && onClose) {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
      if (triggerRef.current?.isConnected) {
        triggerRef.current.focus({ preventScroll: true });
      }
      triggerRef.current = null;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={`v2-inspector-overlay ${fullScreen ? "v2-inspector-overlay--full" : "v2-inspector-overlay--modal"}`}
      onClick={onClose}
    >
      <div
        ref={sheetRef}
        className="v2-inspector-sheet"
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        {fullScreen && onClose ? (
          <div className="v2-inspector-sheet__backbar">
            <button
              type="button"
              className="v2-btn v2-btn--ghost v2-btn--sm"
              onClick={onClose}
            >
              <FontAwesomeIcon icon={faArrowLeft} aria-hidden="true" />
              <span>{backLabel ?? t("performerUi.back")}</span>
            </button>
          </div>
        ) : null}
        {children}
      </div>
    </div>
  );
}

/**
 * Unified Master-Detail shell for Tasks, Reviews, Upcoming, Torrents,
 * Performers check history, and Discover film confirmation:
 * - >= 1280px: docked side-by-side split
 * - 1024px..1279px: centered standalone modal window over dimmed backdrop
 * - < 1024px: full-screen detail subpage with back button, Escape close,
 *   and focus/scroll preservation back to the master list
 */
export function V2MasterDetail({
  inspector,
  inspectorOpen,
  onCloseInspector,
  backLabel,
  children,
}: Readonly<V2MasterDetailProps>) {
  const bp = useV2InspectorBreakpoint();
  const showOverlay = inspectorOpen && Boolean(inspector) && bp.overlay;

  return (
    <div className="v2-master-detail">
      <div className="v2-master-column">{children}</div>

      {inspectorOpen && inspector ? (
        showOverlay ? (
          <V2InspectorOverlay
            open
            fullScreen={bp.fullScreen}
            onClose={onCloseInspector}
            backLabel={backLabel}
          >
            {inspector}
          </V2InspectorOverlay>
        ) : (
          inspector
        )
      ) : null}
    </div>
  );
}
