import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faMagnifyingGlass, faXmark } from "@fortawesome/free-solid-svg-icons";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { serializeDiscoverSearchParams } from "../../app/searchParams";
import { SearchResults } from "../../components/search/SearchResults";
import { useDebounce } from "../../hooks/useDebounce";
import { useModalFocus } from "../../hooks/useModalFocus";
import { useTorrentSearch } from "../../hooks/useTorrentSearch";
import { describeQueryError } from "../../services/queryError";

export interface V2CommandSearchProps {
  readonly open: boolean;
  readonly initialQuery?: string;
  readonly onClose: () => void;
}

function V2CommandSearchDialog({
  initialQuery,
  onClose,
}: Readonly<{
  initialQuery?: string;
  onClose: () => void;
}>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef(true);
  const [query, setQuery] = useState(initialQuery ?? "");
  const [composing, setComposing] = useState(false);

  useModalFocus(dialogRef, onClose, "first");

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (initialQuery !== undefined) {
      setQuery(initialQuery);
    }
  }, [initialQuery]);

  const trimmed = query.trim();
  const debounced = useDebounce(composing ? "" : trimmed, 300);
  const activeQuery = composing ? "" : debounced;
  const waiting = !composing && Boolean(trimmed) && trimmed !== debounced;

  const torrents = useTorrentSearch(null);

  const openStashBox = () => {
    const keywords = query.trim();
    const params = serializeDiscoverSearchParams({
      q: keywords,
      source: "stashbox",
      sort: "relevance",
      page: 1,
      instances: [],
      run: "",
    });
    const suffix = params.toString();
    onClose();
    navigate(suffix ? `/discover?${suffix}` : "/discover");
  };

  const openIndexers = async () => {
    const keywords = query.trim();
    if (!keywords) {
      onClose();
      navigate("/discover?source=indexers");
      return;
    }
    const id = await torrents.start({ keywords });
    if (id && mountedRef.current) {
      const params = serializeDiscoverSearchParams({
        q: keywords,
        source: "indexers",
        sort: "relevance",
        page: 1,
        instances: [],
        run: id,
      });
      onClose();
      navigate(`/discover?${params.toString()}`);
    }
  };

  const remoteActions = (
    <div className="v2-search-remote">
      <div className="v2-search-remote__buttons">
        <button
          type="button"
          className="v2-btn v2-btn--sm"
          disabled={!trimmed}
          onClick={openStashBox}
        >
          {t("aggregateSearch.stashbox")}
        </button>
        <button
          type="button"
          className="v2-btn v2-btn--sm"
          disabled={!trimmed || torrents.starting}
          aria-busy={torrents.starting}
          onClick={() => void openIndexers()}
        >
          {t("aggregateSearch.indexers")}
        </button>
      </div>
      {torrents.error ? (
        <p role="alert" className="v2-search-remote__error">
          {describeQueryError(torrents.error)}
        </p>
      ) : null}
    </div>
  );

  return (
    <div className="v2-overlay" onClick={onClose}>
      <div
        ref={dialogRef}
        className="v2-cmd-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={t("v2.commandSearch.title")}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="v2-cmd-header">
          <FontAwesomeIcon
            icon={faMagnifyingGlass}
            aria-hidden="true"
            style={{ color: "var(--v2-ash)", flexShrink: 0 }}
          />
          <input
            ref={inputRef}
            type="search"
            className="v2-cmd-header__input"
            value={query}
            maxLength={200}
            onCompositionStart={() => setComposing(true)}
            onCompositionEnd={(event) => {
              setComposing(false);
              setQuery(event.currentTarget.value);
            }}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("v2.commandSearch.placeholder")}
            aria-label={t("v2.commandSearch.title")}
          />
          <button
            type="button"
            className="v2-btn v2-btn--ghost v2-btn--sm v2-cmd-header__close"
            aria-label={t("v2.commandSearch.close")}
            title={t("v2.commandSearch.close")}
            onClick={onClose}
          >
            <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
          </button>
        </div>

        <div
          className="v2-cmd-body"
          onClickCapture={(event) => {
            const target = event.target instanceof Element ? event.target.closest("a[data-search-action]") : null;
            if (target instanceof HTMLAnchorElement && target.target !== "_blank") {
              onClose();
            }
          }}
        >
          {!trimmed ? (
            <div className="v2-cmd-empty">
              <p style={{ margin: 0, color: "var(--v2-secondary)", fontSize: 13 }}>
                {t("v2.commandSearch.emptyPrompt")}
              </p>
              <div className="v2-search-remote__buttons">
                <button
                  type="button"
                  className="v2-btn v2-btn--sm"
                  onClick={openStashBox}
                >
                  {t("aggregateSearch.stashbox")}
                </button>
                <button
                  type="button"
                  className="v2-btn v2-btn--sm"
                  onClick={() => void openIndexers()}
                >
                  {t("aggregateSearch.indexers")}
                </button>
              </div>
            </div>
          ) : (
            <div className="v2-search-host">
              <SearchResults
                query={activeQuery}
                waiting={waiting || composing}
                footerActions={remoteActions}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function V2CommandSearch({
  open,
  initialQuery,
  onClose,
}: Readonly<V2CommandSearchProps>) {
  if (!open) return null;
  return <V2CommandSearchDialog initialQuery={initialQuery} onClose={onClose} />;
}
