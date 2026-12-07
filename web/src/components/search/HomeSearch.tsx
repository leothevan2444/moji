import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowRight,
  faMagnifyingGlass,
} from "@fortawesome/free-solid-svg-icons";
import { useDebounce } from "../../hooks/useDebounce";
import { useClickOutside } from "../../hooks/useClickOutside";
import { useGlobalSlashShortcut } from "../../hooks/useGlobalSlashShortcut";
import { useTorrentSearch } from "../../hooks/useTorrentSearch";
import { describeQueryError } from "../../services/queryError";
import { Drawer } from "../layout/Drawer";
import { SearchResults } from "./SearchResults";
import { LoadingIndicator } from "../common/LoadingIndicator";
import {
  closeRemoteSearch,
  openRemoteSearch,
  readRemoteSearch,
} from "./remoteSearchLocation";
import type { DiscoverSearchState } from "../../app/searchParams";
import "../../styles/aggregate-search.scss";

const RemoteSearchWindow = lazy(() =>
  import("./RemoteSearchWindow").then((module) => ({
    default: module.RemoteSearchWindow,
  })),
);

export function HomeSearch({
  interactionOpen = false,
}: {
  interactionOpen?: boolean;
}) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const search = params.get("search")?.trim() ?? "";
  const remote = readRemoteSearch(params);
  const [revision, setRevision] = useState(0);
  const [query, setQuery] = useState(() => search || readDraft());
  const [expanded, setExpanded] = useState(false);
  const debounced = useDebounce(query.trim(), 300);
  const input = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const popup = Boolean(
    expanded && query.trim() && !search && !remote && !interactionOpen,
  );
  const closePopup = useCallback(() => setExpanded(false), []);
  useClickOutside([root], closePopup, popup);
  useGlobalSlashShortcut(input, !search && !remote && !interactionOpen);
  useEffect(() => {
    if (search) {
      setQuery(search);
      setExpanded(false);
    }
  }, [search]);
  const open = (value: string) => {
    if (!value.trim()) return;
    setExpanded(false);
    setRevision((value) => value + 1);
    writeDraft(value);
    setParams(
      (previous) => {
        const next = closeRemoteSearch(previous);
        next.set("search", value.trim());
        return next;
      },
      { preventScrollReset: true },
    );
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    open(query);
  };
  const close = () => {
    setParams(
      (previous) => {
        const next = closeRemoteSearch(previous);
        next.delete("search");
        return next;
      },
      { preventScrollReset: true },
    );
    setExpanded(false);
  };
  const onInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" && event.nativeEvent.isComposing)
      event.preventDefault();
    if (event.key === "ArrowDown" && popup) {
      event.preventDefault();
      root.current
        ?.querySelector<HTMLElement>(
          ".aggregate-search__popup a, .aggregate-search__popup button",
        )
        ?.focus();
    }
  };
  const openRemote = (
    source: DiscoverSearchState["source"],
    keywords: string,
    run = "",
  ) => {
    setParams((previous) => openRemoteSearch(previous, source, keywords, run), {
      preventScrollReset: true,
    });
  };
  return (
    <div
      className={`aggregate-search${popup ? " aggregate-search--expanded" : ""}`}
      ref={root}
      onKeyDown={(event) => {
        if (event.key === "Escape" && popup) {
          event.preventDefault();
          event.stopPropagation();
          input.current?.focus();
          setExpanded(false);
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setExpanded(false);
      }}
    >
      {popup ? (
        <div
          className="aggregate-search__backdrop"
          aria-hidden="true"
          onMouseDown={(event) => event.preventDefault()}
          onClick={closePopup}
        />
      ) : null}
      <form
        className="home-search"
        onSubmit={submit}
        role="search"
        aria-label={t("aggregateSearch.label")}
      >
        <div className="home-search__query">
          <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden="true" />
          <input
            ref={input}
            value={query}
            maxLength={200}
            onFocus={() => setExpanded(true)}
            onChange={(event) => {
              setQuery(event.target.value);
              setExpanded(true);
              writeDraft(event.target.value);
            }}
            onKeyDown={onInputKeyDown}
            aria-expanded={popup}
            aria-controls={popup ? "home-search-results" : undefined}
            aria-label={t("aggregateSearch.label")}
            placeholder={t("aggregateSearch.placeholder")}
          />
        </div>
        <button type="submit" disabled={!query.trim()}>
          {t("workbench.search")}
          <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
        </button>
      </form>
      {popup ? (
        <div
          className="aggregate-search__popup"
          id="home-search-results"
          role="region"
          aria-label={t("aggregateSearch.liveResults")}
          onKeyDown={(event) => {
            if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key))
              return;
            const items = [
              ...event.currentTarget.querySelectorAll<HTMLElement>(
                "[data-search-action], .aggregate-search__all",
              ),
            ];
            const index = items.indexOf(document.activeElement as HTMLElement);
            const next =
              event.key === "Home"
                ? 0
                : event.key === "End"
                  ? items.length - 1
                  : event.key === "ArrowDown"
                    ? (index + 1) % items.length
                    : (index - 1 + items.length) % items.length;
            if (items[next]) {
              event.preventDefault();
              items[next].focus();
            }
          }}
        >
          <SearchResults
            query={debounced}
            compact
            waiting={query.trim() !== debounced}
          />
          <button
            className="ghost-button aggregate-search__all"
            type="button"
            onClick={() => open(query)}
          >
            {t("aggregateSearch.allResults")}
            <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
          </button>
        </div>
      ) : null}
      {search
        ? createPortal(
            <Drawer
              visibleDrawer="search"
              closing={false}
              title={t("aggregateSearch.title", { query: search })}
              className="drawer--aggregate-search"
              headerContent={
                <form
                  className="aggregate-search__heading"
                  role="search"
                  aria-label={t("aggregateSearch.windowSearch")}
                  onSubmit={submit}
                >
                  <input
                    aria-label={t("aggregateSearch.editQuery")}
                    value={query}
                    maxLength={200}
                    placeholder={t("aggregateSearch.placeholder")}
                    onKeyDown={onInputKeyDown}
                    onBlur={(event) => {
                      // Explicit actions own submission/navigation. In particular,
                      // don't replace their DOM between pointer down and click.
                      const target = event.relatedTarget;
                      if (
                        remote ||
                        (target instanceof Element &&
                          target.closest(
                            ".aggregate-search__remote, .drawer__head > button",
                          ))
                      )
                        return;
                      if (query.trim() && query.trim() !== search) open(query);
                    }}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      writeDraft(event.target.value);
                    }}
                  />
                  <button
                    type="submit"
                    className="icon-button"
                    aria-label={t("workbench.search")}
                    title={t("workbench.search")}
                    disabled={!query.trim()}
                    onMouseDown={(event) => event.preventDefault()}
                  >
                    <FontAwesomeIcon
                      icon={faMagnifyingGlass}
                      aria-hidden="true"
                    />
                  </button>
                </form>
              }
              onClose={close}
            >
              <SearchResults
                key={`local:${search}:${revision}`}
                query={search}
                footerActions={
                  <SearchExtensions
                    key={`remote:${query.trim()}`}
                    query={query}
                    onOpen={openRemote}
                  />
                }
              />
            </Drawer>,
            document.body,
          )
        : null}
      {remote ? (
        <Suspense
          fallback={createPortal(
            <Drawer
              visibleDrawer="discovery"
              closing={false}
              title={t(
                remote.source === "stashbox"
                  ? "discoverUi.stashResults"
                  : "torrentSearch.results",
              )}
              onClose={() =>
                setParams(closeRemoteSearch, {
                  replace: true,
                  preventScrollReset: true,
                })
              }
            >
              <LoadingIndicator label={t("common.loading")} />
            </Drawer>,
            document.body,
          )}
        >
          <RemoteSearchWindow state={remote} />
        </Suspense>
      ) : null}
    </div>
  );
}

function SearchExtensions({
  query,
  onOpen,
}: {
  query: string;
  onOpen: (
    source: DiscoverSearchState["source"],
    query: string,
    run?: string,
  ) => void;
}) {
  const { t } = useTranslation();
  const keywords = query.trim();
  const torrents = useTorrentSearch(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const searchIndexers = async () => {
    const id = await torrents.start({ keywords });
    if (id && mounted.current) onOpen("indexers", keywords, id);
  };
  return (
    <>
      <div className="aggregate-search__remote">
        <button
          type="button"
          className="ghost-button"
          disabled={!keywords}
          onClick={() => onOpen("stashbox", keywords)}
        >
          <span title={t("aggregateSearch.stashbox")}>
            {t("aggregateSearch.stashbox")}
          </span>
        </button>
        <button
          type="button"
          className={`ghost-button${torrents.starting ? " data-loading" : ""}`}
          aria-busy={torrents.starting}
          disabled={torrents.starting || !keywords}
          onClick={() => void searchIndexers()}
        >
          <span title={t("aggregateSearch.indexers")}>
            {t("aggregateSearch.indexers")}
          </span>
        </button>
      </div>
      {torrents.error ? (
        <p role="alert" className="tone-danger aggregate-search__remote-error">
          {describeQueryError(torrents.error)}
        </p>
      ) : null}
    </>
  );
}

function readDraft() {
  try {
    return sessionStorage.getItem("moji:home-search") ?? "";
  } catch {
    return "";
  }
}
function writeDraft(value: string) {
  try {
    sessionStorage.setItem("moji:home-search", value);
  } catch {
    /* Keep search usable without browser storage. */
  }
}
