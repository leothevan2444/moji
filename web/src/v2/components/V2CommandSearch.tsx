import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { useDebounce } from "../../hooks/useDebounce";
import { useSearchResults } from "../../components/search/useSearchResults";
import { describeQueryError } from "../../services/queryError";
import { V2StatusBadge } from "./V2StatusBadge";

export interface V2CommandSearchProps {
  readonly open: boolean;
  readonly initialQuery?: string;
  readonly onClose: () => void;
}

export function V2CommandSearch({
  open,
  initialQuery,
  onClose,
}: Readonly<V2CommandSearchProps>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [query, setQuery] = useState(initialQuery ?? "");
  const inputRef = useRef<HTMLInputElement>(null);
  const debounced = useDebounce(query.trim(), 300);
  const waiting = open && query.trim() !== debounced;
  const { groups, loading } = useSearchResults(open ? debounced : "", false, waiting, 1);

  useEffect(() => {
    if (open && initialQuery !== undefined) {
      setQuery(initialQuery);
    }
  }, [open, initialQuery]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const openDiscover = () => {
    const q = query.trim();
    onClose();
    navigate(q ? `/discover?q=${encodeURIComponent(q)}` : "/discover");
  };

  return (
    <div
      className="v2-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={t("v2.commandSearch.title")}
      onClick={onClose}
    >
      <div className="v2-cmd-dialog" onClick={(event) => event.stopPropagation()}>
        <div
          style={{
            padding: "10px 14px",
            borderBottom: "1px solid var(--v2-rule)",
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("v2.commandSearch.placeholder")}
            aria-label={t("v2.commandSearch.title")}
            style={{
              flex: 1,
              height: 34,
              border: "none",
              background: "transparent",
              fontSize: 14,
              outline: "none",
            }}
          />
          <button type="button" className="v2-btn v2-btn--sm" onClick={openDiscover}>
            {t("v2.commandSearch.expandDiscover")}
          </button>
          <button
            type="button"
            className="v2-btn v2-btn--ghost v2-btn--sm"
            aria-label={t("v2.commandSearch.close")}
            onClick={onClose}
          >
            ESC
          </button>
        </div>

        {!query.trim() ? (
          <div style={{ padding: 28, color: "var(--v2-secondary)", fontSize: 13 }}>
            {t("v2.commandSearch.emptyPrompt")}
          </div>
        ) : (
          <div className="v2-cmd-grid" aria-busy={loading}>
            {groups.map((group) => (
              <section key={group.category} className="v2-cmd-col">
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    fontSize: 11,
                    fontWeight: 600,
                    color: "var(--v2-secondary)",
                  }}
                >
                  <span>{t(`aggregateSearch.categories.${group.category}`)}</span>
                  <span className="v2-mono">{group.items.length}</span>
                </div>

                {group.sources
                  .filter((source) => Boolean(source.error))
                  .map((source) => (
                    <div
                      key={source.source}
                      role="alert"
                      style={{
                        padding: "6px 8px",
                        borderRadius: 6,
                        background: "var(--v2-warning-wash)",
                        border: "1px solid var(--v2-warning-border)",
                        color: "var(--v2-warning)",
                        fontSize: 11,
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <span>
                        {t(`aggregateSearch.sources.${source.source}`)}：{describeQueryError(source.error)}
                      </span>
                      <button type="button" className="v2-btn v2-btn--sm" onClick={source.refresh}>
                        {t("common.retry")}
                      </button>
                    </div>
                  ))}

                {group.rows.length === 0 && !group.loading && group.sources.every((s) => !s.error) ? (
                  <span style={{ fontSize: 12, color: "var(--v2-ash)" }}>
                    {t("aggregateSearch.empty")}
                  </span>
                ) : null}

                {group.rows.map((item) => {
                  const target =
                    group.category === "performers"
                      ? `/performers/${encodeURIComponent(item.id)}`
                      : item.taskHref
                        ? item.taskHref
                        : item.task?.id
                          ? `/tasks/${encodeURIComponent(item.task.id)}`
                          : "/discover";
                  return (
                    <Link
                      key={group.keyFor(item)}
                      to={target}
                      onClick={onClose}
                      style={{
                        padding: "6px 8px",
                        borderRadius: 6,
                        border: "1px solid var(--v2-rule)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 3,
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                        <span className="v2-mono" style={{ fontWeight: 600, fontSize: 12 }}>
                          {item.code || item.title}
                        </span>
                        {item.task?.stageStatus ? <V2StatusBadge label={item.task.stageStatus} /> : null}
                      </div>
                      {item.code && item.title ? (
                        <span
                          style={{
                            fontSize: 12,
                            color: "var(--v2-secondary)",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {item.title}
                        </span>
                      ) : null}
                    </Link>
                  );
                })}
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
