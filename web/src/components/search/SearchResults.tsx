import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowUpRightFromSquare,
  faChevronLeft,
  faChevronRight,
} from "@fortawesome/free-solid-svg-icons";
import {
  LocalSearchSource,
  type LocalSearchQuery,
} from "../../graphql/generated/graphql";
import { describeQueryError } from "../../services/queryError";
import { qbittorrentStateLabel } from "../../utils/qbittorrentState";
import { taskPrimaryState } from "../../utils/taskUtils";
import { LoadingIndicator } from "../common/LoadingIndicator";
import { SceneArtwork } from "../common/SceneArtwork";
import { SEARCH_PAGE_HEIGHT } from "./searchLayout";
import { useSearchResults, type SearchGroup } from "./useSearchResults";

type SearchItem = NonNullable<LocalSearchQuery["localSearch"]>["items"][number];

// Both surfaces use the same queries, rendering and result destinations.
export function SearchResults(props: {
  query: string;
  compact?: boolean;
  waiting?: boolean;
  footerActions?: ReactNode;
}) {
  return (
    <SearchResultsView
      key={`${props.query}:${Boolean(props.compact)}`}
      {...props}
    />
  );
}

function SearchResultsView({
  query,
  compact = false,
  waiting = false,
  footerActions,
}: {
  query: string;
  compact?: boolean;
  waiting?: boolean;
  footerActions?: ReactNode;
}) {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const { groups, loading, incomplete, pages } = useSearchResults({
    query,
    page,
    compact,
    waiting,
  });
  useEffect(() => {
    if (!loading && !incomplete && page > pages) setPage(pages);
  }, [loading, incomplete, page, pages]);
  return (
    <>
      <div
        className={`search-results${compact ? " search-results--compact" : ""}`}
      >
        {groups.map((group) => (
          <SearchSection key={group.source} group={group} compact={compact} />
        ))}
      </div>
      {!compact && (pages > 1 || page > 1 || footerActions) ? (
        <div className="search-results__footer">
          {pages > 1 || page > 1 ? (
            <nav
              className="search-results__pages"
              aria-label={t("aggregateSearch.pagination")}
              aria-busy={loading}
            >
              <button
                type="button"
                className="ghost-button"
                disabled={loading || page === 1}
                aria-label={t("pagination.previous")}
                title={t("pagination.previous")}
                onClick={() => setPage(page - 1)}
              >
                <FontAwesomeIcon icon={faChevronLeft} aria-hidden="true" />
              </button>
              <span aria-live="polite">
                {t(
                  incomplete
                    ? "aggregateSearch.partialPages"
                    : "aggregateSearch.pages",
                  { page, pages },
                )}
              </span>
              <button
                type="button"
                className="ghost-button"
                disabled={loading || page >= pages}
                aria-label={t("pagination.next")}
                title={t("pagination.next")}
                onClick={() => setPage(page + 1)}
              >
                <FontAwesomeIcon icon={faChevronRight} aria-hidden="true" />
              </button>
            </nav>
          ) : null}
          {footerActions}
        </div>
      ) : null}
    </>
  );
}

function SearchSection({
  group,
  compact,
}: {
  group: SearchGroup;
  compact: boolean;
}) {
  const { t } = useTranslation();
  const { source, loading, result, error, items, finished, pageSize, refresh } =
    group;
  const title = t(`aggregateSearch.sources.${source}`);
  return (
    <section
      className="search-results__section"
      aria-label={title}
      aria-busy={loading}
    >
      <header>
        <h3>
          <span title={title}>{title}</span>
        </h3>
        <span>{result?.total ?? "—"}</span>
      </header>
      <div
        className="search-results__body"
        style={compact ? undefined : { height: SEARCH_PAGE_HEIGHT }}
      >
        {loading ? (
          <LoadingIndicator variant="section" label={t("common.loading")} />
        ) : error ? (
          <div className="search-results__error" role="alert">
            <span>{describeQueryError(error)}</span>
            <button type="button" className="ghost-button" onClick={refresh}>
              {t("common.retry")}
            </button>
          </div>
        ) : result ? (
          <>
            {items.length ? (
              <ul
                style={
                  compact
                    ? undefined
                    : {
                        gridTemplateRows: `repeat(${pageSize}, minmax(0, 1fr))`,
                      }
                }
              >
                {items.map((item) => (
                  <li key={item.id}>
                    <SearchResult item={item} source={source} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="home-muted">
                {t(
                  finished
                    ? "aggregateSearch.finished"
                    : "aggregateSearch.empty",
                )}
              </p>
            )}
          </>
        ) : (
          <p role="alert">{t("aggregateSearch.unavailable")}</p>
        )}
      </div>
    </section>
  );
}

function SearchResult({
  item,
  source,
}: {
  item: SearchItem;
  source: LocalSearchSource;
}) {
  const location = useLocation();
  const { t } = useTranslation();
  const detail = item.task ? taskPrimaryState(item.task).label : item.detail;
  const content = (
    <>
      {source === LocalSearchSource.Scenes ||
      source === LocalSearchSource.Performers ? (
        <span
          className={`search-result__image${source === LocalSearchSource.Performers ? " search-result__image--actor" : ""}`}
        >
          <SceneArtwork src={item.image} alt="" />
        </span>
      ) : null}
      <span className="search-result__copy">
        <strong title={item.title}>{item.title}</strong>
        {detail ? <span title={detail}>{detail}</span> : null}
        {item.state ? (
          <span>
            {qbittorrentStateLabel(item.state, t)}
            {item.progress != null
              ? ` · ${Math.round(item.progress * 100)}%`
              : ""}
          </span>
        ) : null}
      </span>
      {item.external ? (
        <FontAwesomeIcon
          icon={faArrowUpRightFromSquare}
          aria-label={t("aggregateSearch.openStash")}
        />
      ) : null}
    </>
  );
  if (item.external)
    return (
      <a
        className="search-result"
        href={item.href}
        target="_blank"
        rel="noopener noreferrer"
      >
        {content}
      </a>
    );
  let href = item.href;
  if (source === LocalSearchSource.Downloads) {
    const params = new URLSearchParams(location.search);
    params.set("torrent", item.id);
    href = `/?${params}`;
  }
  return (
    <Link
      className="search-result"
      to={href}
      state={{
        backgroundLocation: {
          pathname: location.pathname,
          search: location.search,
        },
      }}
    >
      {content}
    </Link>
  );
}
