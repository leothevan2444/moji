import { useId, useRef, type ReactNode } from "react";
import "../../styles/drawer.scss";
import { useModalFocus } from "../../hooks/useModalFocus";
import type { DrawerKey } from "../../types";
import { useTranslation } from "react-i18next";

interface DrawerProps {
  visibleDrawer: Exclude<DrawerKey, null>;
  closing: boolean;
  title: string;
  titleContent?: ReactNode;
  headerContent?: ReactNode;
  initialFocus?: "first" | "panel";
  titleIcon?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  closeDisabled?: boolean;
  variant?: "media";
  className?: string;
}

export function Drawer({
  visibleDrawer,
  closing,
  title,
  titleContent,
  headerContent,
  titleIcon,
  initialFocus = "first",
  onClose,
  children,
  footer,
  closeDisabled = false,
  variant: variantOverride,
  className = "",
}: DrawerProps) {
  const { t } = useTranslation();
  const panelRef = useRef<HTMLElement>(null);
  const titleId = useId();
  useModalFocus(panelRef, onClose, initialFocus);
  const isTaskDrawer =
    visibleDrawer === "task" ||
    visibleDrawer === "task-resolution" ||
    visibleDrawer === "task-queue" ||
    visibleDrawer === "review-queue";
  const variant =
    variantOverride ??
    (isTaskDrawer ? "task" : visibleDrawer === "confirm" ? "confirm" : "modal");
  return (
    <div
      className={`drawer-scrim ${isTaskDrawer ? "drawer-scrim--task" : "drawer-scrim--modal"} ${closing ? "is-closing" : ""}`}
      onClick={onClose}
    >
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleContent || headerContent ? undefined : titleId}
        aria-label={titleContent || headerContent ? title : undefined}
        tabIndex={-1}
        className={`drawer drawer--${variant} ${className} ${footer ? "drawer--has-footer" : ""} ${closing ? "is-closing" : ""}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="drawer__head">
          <div>
            {headerContent ?? (
              <h2 id={titleId}>
                {titleIcon ? (
                  <span className="drawer__title-icon" aria-hidden="true">
                    {titleIcon}
                  </span>
                ) : null}
                {titleContent ?? title}
              </h2>
            )}
          </div>
          <button
            type="button"
            className="ghost-button"
            disabled={closeDisabled}
            onClick={onClose}
          >
            {t("common.close")}
          </button>
        </div>

        <div className="drawer__viewport">
          <div className="drawer-body">{children}</div>
        </div>
        {footer ? <div className="drawer__footer">{footer}</div> : null}
      </aside>
    </div>
  );
}
