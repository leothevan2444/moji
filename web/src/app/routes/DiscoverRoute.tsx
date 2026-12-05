import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faRotateRight,
  faStop,
  faToggleOn,
  faToggleOff,
} from "@fortawesome/free-solid-svg-icons";
import { TrendingScenes } from "../../components/discovery/TrendingScenes";
import { LoadingIndicator } from "../../components/common/LoadingIndicator";
import { LoadingContent } from "../../components/common/LoadingContent";
import { ResourceRuleGroupPicker } from "../../components/discovery/ResourceRuleGroupPicker";
import { SelectionTargetPicker } from "../../components/discovery/SelectionTargetPicker";
import type { TaskFilmFieldsFragment } from "../../graphql/generated/graphql";
import { useAppTimezone } from "../../hooks/useAppTimezone";
import {
  FilmTaskConfirmation,
  type ResourceChoice,
} from "../../components/discovery/FilmTaskConfirmation";
import "../../styles/film-confirmation.scss";
import {
  useDeferredValue,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { DiscoveryPage } from "../../pages/DiscoveryPage";
import { Drawer } from "../../components/layout/Drawer";
import { DiscoveryDrawer } from "../../components/drawers/DiscoveryDrawer";
import { SortAndPagination } from "../../components/drawers/SortAndPagination";
import { TorrentSearchSources } from "../../components/discovery/TorrentSearchSources";
import { TorrentSearchResults } from "../../components/discovery/TorrentSearchResults";
import { useDiscoverScenes } from "../../hooks/useDiscoverScenes";
import { useTorrentSearch } from "../../hooks/useTorrentSearch";
import { useTorrentSelectionPreview } from "../../hooks/useTorrentSelectionPreview";
import { useSearchHistory } from "../../hooks/useSearchHistory";
import {
  parseDiscoverSearchParams,
  serializeDiscoverSearchParams,
} from "../searchParams";
import {
  DISCOVERY_PAGE_SIZE,
  DISCOVER_SORT_OPTIONS,
  INDEXER_SORT_OPTIONS,
} from "../../constants";
import {
  DiscoverSortBy,
  TorrentSearchSort,
  TorrentSearchState,
  type DiscoverScenesDocumentQuery,
} from "../../graphql/generated/graphql";
import { describeQueryError } from "../../services/queryError";
import "../../styles/discovery-toolbar.scss";
import "../../styles/torrent-search.scss";
import { useTranslation } from "react-i18next";

export function Component() {
  useAppTimezone();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const state = parseDiscoverSearchParams(params);
  const latestSearch = useRef({ search: location.search, state });
  if (latestSearch.current.search !== location.search)
    latestSearch.current = { search: location.search, state };
  const [draft, setDraft] = useState(state.q);
  const [focused, setFocused] = useState(false);
  const [historyVisible, setHistoryVisible] = useState(false);
  const [confirmResource, setConfirmResource] = useState<ResourceChoice | null>(
    null,
  );
  const history = useSearchHistory();
  useEffect(() => setDraft(state.q), [state.q]);
  const query = useDeferredValue(state.q);
  const mode = state.source;
  const stashSort = state.sort
    .toUpperCase()
    .replaceAll("-", "_") as DiscoverSortBy;
  const torrentSort = state.sort
    .toUpperCase()
    .replaceAll("-", "_") as TorrentSearchSort;
  const [ruleGroup, setRuleGroup] = useState(state.ruleGroup);
  useEffect(() => setRuleGroup(state.ruleGroup), [state.ruleGroup]);
  const [selectionTarget, setSelectionTarget] =
    useState<TaskFilmFieldsFragment | null>(null);
  const update = (patch: Partial<typeof state>, replace = true) => {
    const nextState = { ...latestSearch.current.state, ...patch };
    latestSearch.current.state = nextState;
    const next = serializeDiscoverSearchParams(nextState);
    if (replace) setParams(next, { replace: true });
    else navigate(`/discover${next.size ? `?${next}` : ""}`);
  };
  const discovered = useDiscoverScenes(query, {
    enabled: mode === "stashbox",
    sortBy: stashSort,
  });
  const runID = mode === "indexers" && state.run ? state.run : null;
  const torrents = useTorrentSearch(
    runID,
    (state.page - 1) * DISCOVERY_PAGE_SIZE,
    DISCOVERY_PAGE_SIZE,
    torrentSort,
    "",
    "",
    state.instances,
  );
  const preview = useTorrentSelectionPreview();
  useEffect(() => {
    preview.clear();
  }, [runID]);
  const snapshot = torrents.snapshot;
  const running =
    snapshot?.state === TorrentSearchState.Queued ||
    snapshot?.state === TorrentSearchState.Running;
  const [previewSites, setPreviewSites] = useState("");
  const activePreview =
    preview.value?.searchId === runID &&
    preview.value.searchRevision === snapshot?.revision &&
    preview.value.offset === (state.page - 1) * DISCOVERY_PAGE_SIZE &&
    previewSites === [...state.instances].sort().join("\0")
      ? preview.value
      : null;
  const resultsLoading = torrents.fetching || torrents.starting || preview.busy;
  const candidates = resultsLoading
    ? []
    : (activePreview?.candidates ?? snapshot?.candidates ?? []);
  const total =
    mode === "stashbox"
      ? discovered.results.length
      : (activePreview?.total ?? snapshot?.total ?? 0);
  const pages = Math.max(1, Math.ceil(total / DISCOVERY_PAGE_SIZE));
  const page = state.page;
  const keywords = snapshot?.keywords ?? state.q;
  useEffect(() => {
    if (
      mode === "indexers" &&
      snapshot &&
      !running &&
      !torrents.fetching &&
      !activePreview &&
      state.page > pages
    )
      update({ page: pages });
  }, [
    mode,
    snapshot?.id,
    snapshot?.revision,
    running,
    torrents.fetching,
    state.page,
    pages,
    !!activePreview,
  ]);

  const beginSearch = async (q: string, refresh = false) => {
    if (!q.trim()) return;
    history.push(q.trim());
    setHistoryVisible(false);
    const id = await torrents.start({
      keywords: q.trim(),
      refresh,
    });
    if (id)
      update({ q: q.trim(), source: "indexers", run: id, page: 1 }, false);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const q = draft.trim();
    if (!q) return;
    if (mode === "indexers") void beginSearch(q);
    else {
      history.push(q);
      setHistoryVisible(false);
      update({ q, page: 1 }, false);
    }
  };
  const applyPreview = async (
    targetPage = state.page,
    sort = torrentSort,
    instances = state.instances,
  ) => {
    if (!runID || running) return false;
    if (!selectionTarget) return false;
    const result = await preview.preview({
      searchId: runID,
      groupID: ruleGroup,
      instanceIds: instances,
      endpoint: selectionTarget.endpoint,
      sceneId: selectionTarget.sceneId,
      confirmationDigest: selectionTarget.confirmationDigest,
      offset: (targetPage - 1) * DISCOVERY_PAGE_SIZE,
      limit: DISCOVERY_PAGE_SIZE,
      sortBy: sort,
    });
    if (result) {
      setPreviewSites([...instances].sort().join("\0"));
      update({
        ruleGroup,
        instances,
        page: targetPage,
        sort: String(sort).toLowerCase().replaceAll("_", "-"),
      });
    }
    return !!result;
  };
  const move = async (targetPage: number, sort = state.sort) => {
    if (
      activePreview &&
      !(await applyPreview(
        targetPage,
        sort.toUpperCase().replaceAll("-", "_") as TorrentSearchSort,
      ))
    )
      return;
    update({ page: targetPage, sort });
  };
  const queueCandidate = async (id: string, _code: string) => {
    setConfirmResource({
      searchId: runID ?? undefined,
      candidateId: id,
      title: candidates.find((c) => c.id === id)?.title,
      sourceName: candidates.find((c) => c.id === id)?.instanceName,
    });
    return true;
  };
  const chooseScene = (
    item: DiscoverScenesDocumentQuery["discoverScenes"]["items"][number],
  ) => {
    setConfirmResource({
      endpoint: item.stashBoxEndpoint,
      sceneId: item.sceneId,
    });
  };
  return (
    <>
      <DiscoveryPage
        query={draft}
        searching={
          mode === "stashbox" ? discovered.fetching : torrents.starting
        }
        inputFocused={focused}
        mode={mode}
        history={history.history}
        historyVisible={historyVisible}
        onQueryChange={(value) => {
          setDraft(value);
          setHistoryVisible(!value.trim() && focused);
        }}
        onInputFocus={() => {
          setFocused(true);
          setHistoryVisible(!draft.trim());
        }}
        onInputBlur={() => {
          setFocused(false);
          setHistoryVisible(false);
        }}
        onSubmit={submit}
        onModeChange={(source) =>
          update({ source, run: "", sort: "relevance", page: 1 })
        }
        onPickHistory={(q) => {
          setDraft(q);
          setHistoryVisible(false);
          if (mode === "indexers") void beginSearch(q);
          else {
            history.push(q);
            update({ q, page: 1 }, false);
          }
        }}
        onRemoveHistory={history.remove}
        onClearHistory={history.clear}
        onDismissHistory={() => setHistoryVisible(false)}
        onCreateTask={() => setConfirmResource({ resourceOnly: true })}
      >
        <TrendingScenes
          onDownload={(scene) =>
            setConfirmResource({
              endpoint: scene.stashBoxEndpoint,
              sceneId: scene.sceneId,
            })
          }
        />
      </DiscoveryPage>
      {mode === "indexers" && torrents.error && !state.q && !state.run ? (
        <p className="inline-error">{describeQueryError(torrents.error)}</p>
      ) : null}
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
          onClose={() => update({ q: "", run: "", page: 1 })}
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
    </>
  );
}
