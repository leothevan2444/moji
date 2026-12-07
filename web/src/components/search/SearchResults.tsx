import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faChevronLeft,
  faChevronRight,
} from "@fortawesome/free-solid-svg-icons";
import { LoadingIndicator } from "../common/LoadingIndicator";
import { describeQueryError } from "../../services/queryError";
import { SearchResult } from "./SearchResult";
import { useSearchResults, type SearchGroup } from "./useSearchResults";

type Props = {
  query: string;
  compact?: boolean;
  waiting?: boolean;
  footerActions?: ReactNode;
};
export function SearchResults(props: Props) {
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
}: Props) {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const { groups, loading, hasNext, totalPages } = useSearchResults(
    query,
    compact,
    waiting,
    page,
  );
  return (
    <div
      className={`search-workspace${compact ? " search-workspace--compact" : ""}`}
    >
      <div className="search-results">
        {groups.map((group) => (
          <SearchSection key={group.category} group={group} />
        ))}
      </div>
      {!compact ? (
        <div className="search-results__footer">
          <nav
            className="search-results__pages"
            aria-label={t("aggregateSearch.pagination")}
            aria-busy={loading}
          >
            <button
              type="button"
              className="ghost-button"
              disabled={page === 1}
              aria-label={t("pagination.previous")}
              title={t("pagination.previous")}
              onClick={() => setPage((value) => value - 1)}
            >
              <FontAwesomeIcon icon={faChevronLeft} aria-hidden="true" />
            </button>
            <span aria-live="polite">
              {t(
                totalPages === null
                  ? "aggregateSearch.currentPage"
                  : "aggregateSearch.pages",
                { page, pages: totalPages },
              )}
            </span>
            <button
              type="button"
              className="ghost-button"
              disabled={loading || !hasNext}
              aria-label={t("pagination.next")}
              title={t("pagination.next")}
              onClick={() => setPage((value) => value + 1)}
            >
              <FontAwesomeIcon icon={faChevronRight} aria-hidden="true" />
            </button>
          </nav>
          {footerActions}
        </div>
      ) : null}
    </div>
  );
}
function SearchSection({ group }: { group: SearchGroup }) {
  const { t } = useTranslation();
  return (
    <section
      className="search-results__section"
      aria-label={t(`aggregateSearch.categories.${group.category}`)}
      aria-busy={group.loading}
    >
      <header>
        <h3>{t(`aggregateSearch.categories.${group.category}`)}</h3>
      </header>
      <div className="search-results__body">
        {group.sources.map((source) =>
          source.error ? (
            <div
              key={source.source}
              className="search-results__error"
              role="alert"
            >
              <span>
                {t(`aggregateSearch.sources.${source.source}`)}：
                {describeQueryError(source.error)}
              </span>
              <button
                type="button"
                className="ghost-button"
                onClick={source.refresh}
              >
                {t("common.retry")}
              </button>
            </div>
          ) : null,
        )}
        {group.rows.length ? (
          <ul>
            {group.rows.map((item) => (
              <li key={group.keyFor(item)}>
                <SearchResult item={item} category={group.category} />
              </li>
            ))}
          </ul>
        ) : !group.loading && !group.sources.some((source) => source.error) ? (
          <p className="home-muted">
            {t(
              group.finished
                ? "aggregateSearch.finished"
                : "aggregateSearch.empty",
            )}
          </p>
        ) : null}
        {group.loading ? (
          <LoadingIndicator variant="section" label={t("common.loading")} />
        ) : null}
      </div>
    </section>
  );
}
