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

function readOverlayBreakpoint(): { overlay: boolean; fullScreen: boolean } {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return { overlay: false, fullScreen: false };
  }
  return {
    overlay: window.matchMedia("(max-width: 1279px)").matches,
    fullScreen: window.matchMedia("(max-width: 1023px)").matches,
  };
}

/**
 * Unified Master-Detail shell for Tasks, Reviews, Upcoming, Torrents,
 * Performers check history, and Discover film confirmation:
 * - >= 1280px: docked side-by-side split
 * - 1024px..1279px: edge slide-over inspector so master table keeps full width
 * - < 1024px: full-screen slide-over detail with back button, Escape close,
 *   and focus/scroll preservation back to the master list
 */
export function V2MasterDetail({
  inspector,
  inspectorOpen,
  onCloseInspector,
  backLabel,
  children,
}: Readonly<V2MasterDetailProps>) {
  const { t } = useTranslation();
  const [bp, setBp] = useState(readOverlayBreakpoint);
  const triggerRef = useRef<HTMLElement | null>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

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

  const showOverlay = inspectorOpen && Boolean(inspector) && bp.overlay;

  useEffect(() => {
    if (!showOverlay) return;
    const active = document.activeElement;
    triggerRef.current = active instanceof HTMLElement ? active : null;
    sheetRef.current?.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && onCloseInspector) {
        event.preventDefault();
        onCloseInspector();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    const prevOverflow = bp.fullScreen ? document.body.style.overflow : "";
    if (bp.fullScreen) {
      document.body.style.overflow = "hidden";
    }

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (bp.fullScreen) {
        document.body.style.overflow = prevOverflow;
      }
      if (triggerRef.current?.isConnected) {
        triggerRef.current.focus({ preventScroll: true });
      }
      triggerRef.current = null;
    };
  }, [showOverlay, bp.fullScreen, onCloseInspector]);

  return (
    <div className="v2-master-detail">
      <div className="v2-master-column">{children}</div>

      {inspectorOpen && inspector ? (
        showOverlay ? (
          <div
            className={`v2-inspector-overlay${bp.fullScreen ? " v2-inspector-overlay--full" : ""}`}
            onClick={onCloseInspector}
          >
            <div
              ref={sheetRef}
              className="v2-inspector-sheet"
              role="dialog"
              aria-modal={bp.fullScreen ? "true" : undefined}
              tabIndex={-1}
              onClick={(event) => event.stopPropagation()}
            >
              {bp.fullScreen && onCloseInspector ? (
                <div className="v2-inspector-sheet__backbar">
                  <button
                    type="button"
                    className="v2-btn v2-btn--ghost v2-btn--sm"
                    onClick={onCloseInspector}
                  >
                    <FontAwesomeIcon icon={faArrowLeft} aria-hidden="true" />
                    <span>{backLabel ?? t("performerUi.back")}</span>
                  </button>
                </div>
              ) : null}
              {inspector}
            </div>
          </div>
        ) : (
          inspector
        )
      ) : null}
    </div>
  );
}
