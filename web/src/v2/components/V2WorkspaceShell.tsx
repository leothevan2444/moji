import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

export interface V2WorkspaceShellProps {
  /** Left side of the header strip: status/view filter tabs or heading. */
  readonly headerLeft?: ReactNode;
  /** Right side of the header strip: view-mode toggle, refresh, or quick actions. */
  readonly headerRight?: ReactNode;
  /** Filter / search / sort toolbar rows directly below the header. */
  readonly toolbar?: ReactNode;
  /** Optional inline alert message shown when the workspace query fails. */
  readonly error?: string | null;
  /** Optional retry callback rendered inside the error banner. */
  readonly onRetry?: () => void;
  /** Main content area (list table, grid, calendar, etc.). */
  readonly children: ReactNode;
  /** Optional pagination bar rendered below the main content. */
  readonly pagination?: ReactNode;
  /** Optional contextual batch action bar rendered at the bottom. */
  readonly batchBar?: ReactNode;
  /** Optional className for layout variations. */
  readonly className?: string;
}

/**
 * Shared 3-part workspace layout shell for structurally identical v2 catalog/list
 * workspaces (Release Reviews, Tasks, Performers & Subscriptions, Upcoming):
 * 1. Header strip (tabs/title + layout switch/global actions)
 * 2. Unified filter & sort toolbar
 * 3. Business content + standardized error banner, pagination, and batch action bar
 */
export function V2WorkspaceShell({
  headerLeft,
  headerRight,
  toolbar,
  error,
  onRetry,
  children,
  pagination,
  batchBar,
  className,
}: Readonly<V2WorkspaceShellProps>) {
  const { t } = useTranslation();

  return (
    <div className={className ? `v2-workspace-shell ${className}` : "v2-workspace-shell"}>
      {headerLeft || headerRight || toolbar ? (
        <section className="v2-panel v2-workspace-shell__controls">
          {headerLeft || headerRight ? (
            <div className="v2-workspace-shell__header">
              <div className="v2-workspace-shell__header-left">{headerLeft}</div>
              {headerRight ? (
                <div className="v2-workspace-shell__header-right">{headerRight}</div>
              ) : null}
            </div>
          ) : null}
          {toolbar ? <div className="v2-workspace-shell__toolbar">{toolbar}</div> : null}
        </section>
      ) : null}

      {error ? (
        <div className="v2-panel v2-workspace-shell__error" role="alert">
          <span>{error}</span>
          {onRetry ? (
            <button type="button" className="v2-btn v2-btn--sm" onClick={onRetry}>
              {t("common.retry")}
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="v2-workspace-shell__body">{children}</div>

      {pagination}
      {batchBar}
    </div>
  );
}
