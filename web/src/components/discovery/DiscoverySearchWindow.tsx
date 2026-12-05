import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faRotateRight,
  faStop,
  faToggleOn,
  faToggleOff,
} from "@fortawesome/free-solid-svg-icons";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { LoadingIndicator } from "../common/LoadingIndicator";
import { LoadingContent } from "../common/LoadingContent";
import { Drawer } from "../layout/Drawer";
import { DiscoveryDrawer } from "../drawers/DiscoveryDrawer";
import { SortAndPagination } from "../drawers/SortAndPagination";
import { ResourceRuleGroupPicker } from "./ResourceRuleGroupPicker";
import { SelectionTargetPicker } from "./SelectionTargetPicker";
import { TorrentSearchSources } from "./TorrentSearchSources";
import { TorrentSearchResults } from "./TorrentSearchResults";
import { FilmTaskConfirmation } from "./FilmTaskConfirmation";
import type { DiscoverySearch } from "./useDiscoverySearch";
import {
  DISCOVERY_PAGE_SIZE,
  DISCOVER_SORT_OPTIONS,
  INDEXER_SORT_OPTIONS,
} from "../../constants";
import { TorrentSearchSort } from "../../graphql/generated/graphql";
import { describeQueryError } from "../../services/queryError";
import "../../styles/film-confirmation.scss";
import "../../styles/discovery-toolbar.scss";
import "../../styles/torrent-search.scss";

export function DiscoverySearchWindow({
  search,
  onClose,
}: {
  search: DiscoverySearch;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const {
    state,
    update,
    confirmResource,
    setConfirmResource,
    query,
    mode,
    stashSort,
    torrentSort,
    ruleGroup,
    setRuleGroup,
    selectionTarget,
    setSelectionTarget,
    discovered,
    runID,
    torrents,
    preview,
    snapshot,
    running,
    activePreview,
    resultsLoading,
    candidates,
    total,
    pages,
    page,
    keywords,
    beginSearch,
    applyPreview,
    move,
    queueCandidate,
    chooseScene,
  } = search;
  return createPortal(
    <>
      {state.q || state.run ? (
        <Drawer
          visibleDrawer="discovery"
          className="discovery-workspace"
          titleContent={
            <span className="discovery-results-heading">
              <span>
                {t(
                  mode === "stashbox"
                    ? "discoverUi.stashResults"
                    : "torrentSearch.results",
                )}
              </span>
              <small title={mode === "stashbox" ? query : keywords}>
                {mode === "stashbox" ? query : keywords}
              </small>
            </span>
          }
          closing={false}
          title={t(
            mode === "stashbox"
              ? "discoverUi.stashResults"
              : "torrentSearch.results",
          )}
          onClose={onClose}
        >
          <div className="drawer-stack">
            <article className="discovery-workspace__body">
              {mode === "indexers" ? (
                <>
                  <div
                    className="discovery-search-controls"
                    role="group"
                    aria-label={t("discoveryWorkspace.searchControls")}
                  >
                    <TorrentSearchSources
                      snapshot={torrents.progressSnapshot}
                      selected={state.instances}
                      disabled={torrents.starting || preview.busy}
                      onChange={(instances) => {
                        if (activePreview)
                          void applyPreview(1, torrentSort, instances);
                        else update({ instances, page: 1 });
                      }}
                    />
                    <div className="torrent-search__actions">
                      {snapshot ? (
                        <span
                          role="status"
                          className="discovery-search-controls__status"
                        >
                          {t(`torrentSearch.states.${snapshot.state}`)}
                        </span>
                      ) : torrents.fetching ? (
                        <LoadingIndicator
                          label={t("torrentSearch.loading")}
                          inline
                        />
                      ) : (
                        <span>{t("torrentSearch.ready")}</span>
                      )}
                      {running ? (
                        <button
                          type="button"
                          className="ghost-button"
                          disabled={
                            !!snapshot?.cancelRequested || torrents.cancelling
                          }
                          onClick={() => void torrents.cancel()}
                        >
                          <FontAwesomeIcon icon={faStop} />
                          {t(
                            snapshot?.cancelRequested
                              ? "torrentSearch.cancelling"
                              : "torrentSearch.cancel",
                          )}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        disabled={torrents.starting || !keywords.trim()}
                        onClick={() => void beginSearch(keywords, true)}
                      >
                        <FontAwesomeIcon icon={faRotateRight} />
                        {t(
                          state.run
                            ? "torrentSearch.searchAgain"
                            : "torrentSearch.search",
                        )}
                      </button>
                      {state.run ? (
                        <button
                          type="button"
                          className="ghost-button"
                          onClick={() => {
                            torrents.refresh();
                          }}
                        >
                          {t("torrentSearch.refresh")}
                        </button>
                      ) : null}
                    </div>
                    <div
                      className="discovery-rule-preview"
                      role="group"
                      aria-label={t("discoveryWorkspace.rulePreview")}
                    >
                      <div className="discovery-toolbar__preview">
                        <ResourceRuleGroupPicker
                          compact
                          value={ruleGroup}
                          disabled={preview.busy}
                          onChange={(ruleGroup) => {
                            setRuleGroup(ruleGroup);
                            preview.clear();
                            update({ ruleGroup });
                          }}
                        />
                        <SelectionTargetPicker
                          keywords={keywords}
                          value={selectionTarget}
                          onChange={(value) => {
                            setSelectionTarget(value);
                            preview.clear();
                          }}
                        />
                        <button
                          type="button"
                          className={`ghost-button discovery-preview-toggle${activePreview ? " is-active" : ""}${preview.busy ? " data-loading" : ""}`}
                          aria-pressed={Boolean(activePreview)}
                          title={t(
                            !selectionTarget
                              ? "discoveryWorkspace.chooseFilmFirst"
                              : activePreview
                                ? "discoveryWorkspace.disablePreview"
                                : "discoveryWorkspace.enablePreview",
                          )}
                          disabled={
                            preview.busy ||
                            (!activePreview &&
                              (!selectionTarget ||
                                !runID ||
                                !snapshot ||
                                running ||
                                snapshot.total === 0))
                          }
                          onClick={() => {
                            if (activePreview) {
                              preview.clear();
                              update({ page: 1 });
                            } else void applyPreview(1);
                          }}
                        >
                          <FontAwesomeIcon
                            icon={activePreview ? faToggleOn : faToggleOff}
                          />
                          {t("discoveryWorkspace.previewToggle")}
                        </button>
                        {activePreview?.partial ? (
                          <span>{t("resourceSelection.partial")}</span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  {torrents.error || preview.error ? (
                    <p className="inline-error">
                      {describeQueryError(torrents.error ?? preview.error)}
                    </p>
                  ) : null}
                  {snapshot?.errorCode &&
                  snapshot.errorCode !== "INDEXER_SEARCH_INCOMPLETE" ? (
                    <p className="inline-error">
                      {t(`indexerErrors.${snapshot.errorCode}`, {
                        defaultValue: t(
                          "indexerErrors.INDEXER_SEARCH_INCOMPLETE",
                        ),
                      })}
                    </p>
                  ) : null}
                  {snapshot?.truncated ? (
                    <p>{t("torrentSearch.truncated")}</p>
                  ) : null}
                </>
              ) : null}
              <SortAndPagination
                loading={
                  mode === "stashbox"
                    ? discovered.fetching || query !== state.q
                    : resultsLoading
                }
                sortValue={mode === "stashbox" ? stashSort : torrentSort}
                sortOptions={
                  mode === "stashbox"
                    ? DISCOVER_SORT_OPTIONS
                    : INDEXER_SORT_OPTIONS
                }
                onSortChange={(value) => {
                  if (!preview.busy)
                    void move(
                      1,
                      String(value).toLowerCase().replaceAll("_", "-"),
                    );
                }}
                page={page}
                totalPages={pages}
                total={total}
                onPrevPage={() => {
                  if (!preview.busy) void move(Math.max(1, page - 1));
                }}
                onNextPage={() => {
                  if (!preview.busy) void move(Math.min(pages, page + 1));
                }}
              />
              {mode === "stashbox" ? (
                <DiscoveryDrawer
                  query={query}
                  searching={discovered.fetching || query !== state.q}
                  error={discovered.error ?? null}
                  discoverItems={discovered.results.slice(
                    (page - 1) * DISCOVERY_PAGE_SIZE,
                    page * DISCOVERY_PAGE_SIZE,
                  )}
                  hasAnyResults={discovered.results.length > 0}
                  usedStashBoxName={discovered.result?.usedStashBox?.name}
                  onChooseFilm={chooseScene}
                  onTryIndexers={() => void beginSearch(state.q)}
                />
              ) : (
                <>
                  {snapshot && !running && total === 0 ? (
                    <p>
                      {t(
                        activePreview
                          ? "torrentSearch.noMatching"
                          : "discoverUi.result.noResults",
                      )}
                    </p>
                  ) : null}
                  <LoadingContent loading={resultsLoading}>
                    <TorrentSearchResults
                      key={runID}
                      searchId={runID ?? ""}
                      candidates={candidates}
                      evaluations={activePreview?.evaluations}
                      pending={torrents.queueing}
                      onQueue={queueCandidate}
                    />
                  </LoadingContent>
                </>
              )}
            </article>
          </div>
        </Drawer>
      ) : null}
      {confirmResource ? (
        <FilmTaskConfirmation
          key={`${confirmResource.searchId ?? "manual"}/${confirmResource.candidateId ?? ""}`}
          resource={confirmResource}
          onClose={() => setConfirmResource(null)}
          onCreated={(id) => {
            setConfirmResource(null);
            navigate(`/tasks/${encodeURIComponent(id)}`, {
              state: { backgroundLocation: location },
            });
          }}
        />
      ) : null}
    </>,
    document.body,
  );
}
