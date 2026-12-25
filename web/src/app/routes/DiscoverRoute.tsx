import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowUpRightFromSquare,
  faLink,
  faMagnifyingGlass,
  faPlus,
  faRotateRight,
  faSpinner,
  faStop,
  faToggleOff,
  faToggleOn,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useOutletContext, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useClient } from "urql";
import { taskHref } from "../../components/tasks/taskLocation";
import {
  parseDiscoverSearchParams,
  serializeDiscoverSearchParams,
} from "../searchParams";
import { ResourceRuleGroupPicker } from "../../components/discovery/ResourceRuleGroupPicker";
import { SelectionTargetPicker } from "../../components/discovery/SelectionTargetPicker";
import { useDiscoverySearch } from "../../components/discovery/useDiscoverySearch";
import { PreparedTorrentDownloadActions } from "../../components/tasks/PreparedTorrentDownloadActions";
import { ResourceEvaluationDetails } from "../../components/tasks/ResourceEvaluationDetails";
import {
  DISCOVER_SORT_OPTIONS,
  DISCOVERY_PAGE_SIZE,
  INDEXER_SORT_OPTIONS,
} from "../../constants";
import { useFragment as readFragment } from "../../graphql/generated/fragment-masking";
import {
  ConfirmedTaskFilmDocument,
  CreateFilmTaskDocument,
  TaskFilmFieldsFragmentDoc,
  TaskFilmSourcesDocument,
} from "../../graphql/generated/graphql";
import { useFreshQuery } from "../../hooks/useFreshQuery";
import { useTrendingScenes } from "../../hooks/useTrendingScenes";
import { describeQueryError } from "../../services/queryError";
import { formatBytes, formatDurationSeconds, formatPublishDate, safeHttpUrl } from "../../utils";
import { FilmConfirmInspector } from "../../components/discovery/FilmConfirmInspector";
import { LoadingBar, LoadingState } from "../../components/common/LoadingState";
import { useInspectorBreakpoint, InspectorOverlay } from "../../components/layout/MasterDetail";
import { WorkspacePagination } from "../../components/common/WorkspacePagination";
import { StatusBadge, type BadgeTone } from "../../components/common/StatusBadge";
import { isCodeVr } from "../../utils/upcomingGrouping";
import type { AppOutletContext } from "../AppLayout";

function stashBoxSourceLabel(name?: string | null, endpoint?: string | null): string {
  const trimmedName = name?.trim();
  if (trimmedName) return trimmedName;
  const trimmedEndpoint = endpoint?.trim();
  if (!trimmedEndpoint) return "";
  try {
    return new URL(trimmedEndpoint).host || trimmedEndpoint;
  } catch {
    return trimmedEndpoint;
  }
}

function siteStateTone(state: string): BadgeTone {
  if (state === "COMPLETED") return "success";
  if (state === "RUNNING" || state === "QUEUED") return "accent";
  if (state === "FAILED" || state === "INTERRUPTED") return "danger";
  return "neutral";
}

function SceneActionControl({
  scene,
  creating = false,
  createdTaskId,
  onDownload,
}: {
  scene: {
    key: string;
    code?: string | null;
    taskId?: string | null;
    inLibrary?: boolean | null;
    stashSceneUrl?: string | null;
    upcomingState?: string | null;
    reviewStatus?: string | null;
  };
  creating?: boolean;
  createdTaskId?: string | null;
  onDownload: () => void;
}) {
  const { t } = useTranslation();
  const location = useLocation();
  const effectiveTaskId = createdTaskId || scene.taskId;
  if (scene.inLibrary) {
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <StatusBadge label={t("performerUi.inLibrary")} tone="success" />
        {scene.stashSceneUrl ? (
          <a
            className="v2-btn v2-btn--ghost v2-btn--sm"
            href={scene.stashSceneUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t("workbench.openStash")}
          >
            <FontAwesomeIcon icon={faArrowUpRightFromSquare} aria-hidden="true" />
          </a>
        ) : null}
      </div>
    );
  }
  if (effectiveTaskId) {
    return (
      <Link className="v2-btn v2-btn--sm" to={taskHref(location, effectiveTaskId)} preventScrollReset>
        {t("trending.viewTask")}
      </Link>
    );
  }
  if (scene.upcomingState) {
    return (
      <StatusBadge
        label={t(
          scene.upcomingState === "UNCONFIRMED"
            ? "upcoming.unconfirmed"
            : scene.upcomingState === "HANDOFF_PENDING"
              ? "performerUi.releaseProcessing"
              : "performerUi.upcoming",
        )}
        tone={scene.upcomingState === "UNCONFIRMED" ? "warning" : "info"}
      />
    );
  }
  if (scene.reviewStatus && scene.reviewStatus !== "RESOLVED") {
    return (
      <Link
        className="v2-btn v2-btn--sm"
        to={`/reviews?film=${encodeURIComponent(scene.key.replace("stashbox-search:", "stashbox:"))}`}
      >
        {t(`releaseReview.states.${scene.reviewStatus}`)}
      </Link>
    );
  }
  return (
    <button
      type="button"
      className="v2-btn v2-btn--primary v2-btn--sm"
      disabled={!scene.code || creating}
      aria-busy={creating}
      onClick={onDownload}
    >
      <FontAwesomeIcon icon={creating ? faSpinner : faPlus} spin={creating} aria-hidden="true" />
      <span>{t(creating ? "performerUi.creating" : "performerUi.createTask")}</span>
    </button>
  );
}

interface DirectCreateTarget {
  readonly key: string;
  readonly endpoint: string;
  readonly sceneId: string;
  readonly label: string;
}

function TrendingSection({
  creatingKeys,
  createdTasks,
  onDownload,
}: {
  creatingKeys: ReadonlySet<string>;
  createdTasks: Readonly<Record<string, string>>;
  onDownload: (target: DirectCreateTarget) => void;
}) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [sources, retrySources] = useFreshQuery({ query: TaskFilmSourcesDocument });
  const options = sources.data?.taskFilmSources ?? [];
  const endpoint =
    options.find((src) => src.endpoint === params.get("trendingSource"))?.endpoint ??
    options[0]?.endpoint;

  return (
    <section className="v2-panel">
      <div className="v2-panel__header">
        <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{t("trending.title")}</h2>
        {options.length > 0 ? (
          <select
            className="v2-select"
            aria-label={t("trending.source")}
            value={endpoint}
            onChange={(event) =>
              setParams(
                (previous) => {
                  const next = new URLSearchParams(previous);
                  next.set("trendingSource", event.target.value);
                  return next;
                },
                { replace: true },
              )
            }
          >
            {options.map((src) => (
              <option key={src.endpoint} value={src.endpoint}>
                {src.name || new URL(src.endpoint).host}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {sources.fetching ? (
        <LoadingState />
      ) : sources.error ? (
        <div role="alert" style={{ padding: 16, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ color: "var(--v2-danger)" }}>{t("trending.failed")}</span>
          <button
            type="button"
            className="v2-btn v2-btn--sm"
            onClick={() => retrySources({ requestPolicy: "network-only" })}
          >
            {t("common.retry")}
          </button>
        </div>
      ) : endpoint ? (
        <TrendingGrid
          key={endpoint}
          endpoint={endpoint}
          creatingKeys={creatingKeys}
          createdTasks={createdTasks}
          onDownload={onDownload}
        />
      ) : (
        <div style={{ padding: 24, color: "var(--v2-secondary)" }}>{t("trending.noSources")}</div>
      )}
    </section>
  );
}

function TrendingGrid({
  endpoint,
  creatingKeys,
  createdTasks,
  onDownload,
}: {
  endpoint: string;
  creatingKeys: ReadonlySet<string>;
  createdTasks: Readonly<Record<string, string>>;
  onDownload: (target: DirectCreateTarget) => void;
}) {
  const { t } = useTranslation();
  const { items, loading, loadingMore, error, moreError, hasMore, retry, loadMore } =
    useTrendingScenes(endpoint, 4);

  if (error) {
    return (
      <div role="alert" style={{ padding: 16, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ color: "var(--v2-danger)" }}>{t("trending.failed")}</span>
        <button type="button" className="v2-btn v2-btn--sm" onClick={retry}>
          {t("common.retry")}
        </button>
      </div>
    );
  }

  if (loading && items.length === 0) {
    return <LoadingState />;
  }

  if (!items.length) {
    return <div style={{ padding: 24, color: "var(--v2-secondary)" }}>{t("trending.empty")}</div>;
  }

  return (
    <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="v2-media-grid">
        {items.map((scene) => {
          const vr = isCodeVr(scene.code);
          return (
            <article key={scene.key} className="v2-media-card">
              <div className="v2-media-card__cover">
                {scene.imageUrl ? (
                  <img
                    className="v2-media-card__img"
                    src={scene.imageUrl}
                    alt={scene.title || scene.code || ""}
                    loading="lazy"
                    data-nsfw="true"
                  />
                ) : (
                  <span className="v2-mono" style={{ color: "var(--v2-ash)" }}>—</span>
                )}
                {vr ? (
                  <div className="v2-media-card__overlay-br">
                    <span className="v2-media-card__pill v2-media-card__pill--vr">VR</span>
                  </div>
                ) : null}
              </div>
              <div className="v2-media-card__body">
                <div className="v2-media-card__code-row">
                  <span className="v2-mono" style={{ fontWeight: 600 }}>
                    {scene.code || "—"}
                  </span>
                  <span className="v2-mono" style={{ fontSize: 11, color: "var(--v2-secondary)" }}>
                    {scene.date || t("performerUi.noDate")}
                  </span>
                </div>
                <p className="v2-media-card__title" title={scene.title}>
                  {scene.title || t("performerUi.noTitle")}
                </p>
                <div className="v2-media-card__meta">
                  {scene.performerNames.join(" / ") || scene.studioName || "—"}
                </div>
              </div>
              <div className="v2-media-card__footer">
                <span className="v2-mono" style={{ fontSize: 11, color: "var(--v2-ash)" }}>
                  {formatDurationSeconds(scene.durationSeconds)}
                </span>
                <SceneActionControl
                  scene={scene}
                  creating={creatingKeys.has(scene.key)}
                  createdTaskId={createdTasks[scene.key]}
                  onDownload={() =>
                    onDownload({
                      key: scene.key,
                      endpoint: scene.stashBoxEndpoint,
                      sceneId: scene.sceneId,
                      label: scene.code || scene.title || scene.sceneId,
                    })
                  }
                />
              </div>
            </article>
          );
        })}
      </div>

      {hasMore ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
          {moreError ? (
            <span role="alert" style={{ fontSize: 12, color: "var(--v2-danger)" }}>
              {t("trending.loadMoreFailed")}
            </span>
          ) : null}
          <button
            type="button"
            className="v2-btn"
            disabled={loadingMore}
            onClick={loadMore}
          >
            {t(moreError ? "common.retry" : "trending.loadMore")}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function Component() {
  const { t, i18n } = useTranslation();
  const client = useClient();
  const location = useLocation();
  const navigate = useNavigate();
  const { pushToast } = useOutletContext<AppOutletContext>();
  const bp = useInspectorBreakpoint();
  const [params, setParams] = useSearchParams();
  const [creatingKeys, setCreatingKeys] = useState<Set<string>>(() => new Set());
  const [createdTasks, setCreatedTasks] = useState<Record<string, string>>({});
  const state = parseDiscoverSearchParams(params);
  const latestSearch = useRef({ search: location.search, state });
  if (latestSearch.current.search !== location.search) {
    latestSearch.current = { search: location.search, state };
  }

  const update = useCallback(
    (patch: Partial<typeof state>, replace = true) => {
      const nextState = { ...latestSearch.current.state, ...patch };
      latestSearch.current.state = nextState;
      setParams(serializeDiscoverSearchParams(nextState), {
        replace,
        preventScrollReset: true,
      });
    },
    [setParams],
  );

  const search = useDiscoverySearch(state, update);
  const {
    mode,
    torrentSort,
    ruleGroup,
    setRuleGroup,
    selectionTarget,
    setSelectionTarget,
    discovered,
    runID,
    torrents,
    preview,
    history,
    confirmResource,
    setConfirmResource,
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
  } = search;

  const directCreateStashBoxTask = useCallback(
    async (target: DirectCreateTarget) => {
      if (creatingKeys.has(target.key)) return;
      setCreatingKeys((prev) => {
        const next = new Set(prev);
        next.add(target.key);
        return next;
      });
      try {
        const confirmRes = await client
          .query(
            ConfirmedTaskFilmDocument,
            { endpoint: target.endpoint, sceneId: target.sceneId },
            { requestPolicy: "network-only" },
          )
          .toPromise();
        if (confirmRes.error) throw confirmRes.error;
        const confirmed = confirmRes.data?.taskFilm
          ? readFragment(TaskFilmFieldsFragmentDoc, confirmRes.data.taskFilm)
          : null;
        if (!confirmed) throw new Error(t("filmCreation.noResults"));

        const createRes = await client
          .mutation(CreateFilmTaskDocument, {
            input: {
              endpoint: confirmed.endpoint,
              sceneId: confirmed.sceneId,
              confirmationDigest: confirmed.confirmationDigest,
              resourceConfirmed: false,
            },
          })
          .toPromise();
        if (createRes.error) throw createRes.error;
        const taskId = createRes.data?.createFilmTask.id;
        if (taskId) {
          setCreatedTasks((prev) => ({ ...prev, [target.key]: taskId }));
          pushToast(
            "tone-success",
            t("performerRoute.created", { scene: confirmed.code || target.label }),
          );
        }
      } catch (error) {
        pushToast("tone-danger", describeQueryError(error));
      } finally {
        setCreatingKeys((prev) => {
          const next = new Set(prev);
          next.delete(target.key);
          return next;
        });
      }
    },
    [client, creatingKeys, pushToast, t],
  );

  const evaluationsByCandidate = useMemo(
    () => new Map(activePreview?.evaluations.map((item) => [item.candidateId, item])),
    [activePreview],
  );

  const [draft, setDraft] = useState(state.q);
  useEffect(() => setDraft(state.q), [state.q]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const q = draft.trim();
    if (!q) return;
    if (mode === "indexers") {
      void beginSearch(q);
    } else {
      history.push(q);
      update({ q, page: 1 }, false);
    }
  };

  const hasActiveSearch = Boolean(state.q || state.run);
  const closeSearchResults = useCallback(() => {
    update({ q: "", run: "", page: 1, instances: [] });
  }, [update]);
  const stashSliceStart = (page - 1) * DISCOVERY_PAGE_SIZE;
  const stashItems = discovered.results.slice(
    stashSliceStart,
    stashSliceStart + DISCOVERY_PAGE_SIZE,
  );
  const sites = torrents.progressSnapshot?.sites ?? snapshot?.sites ?? [];

  const toggleSiteFilter = (instanceId: string) => {
    const next = state.instances.includes(instanceId)
      ? state.instances.filter((id) => id !== instanceId)
      : [...state.instances, instanceId];
    if (activePreview) {
      void applyPreview(1, torrentSort, next);
    } else {
      update({ instances: next, page: 1 });
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <section className="v2-panel">
          <div className="v2-panel__header">
            <div className="v2-segmented" role="group" aria-label={t("v2.discover.searchMode")}>
              <button
                type="button"
                className={`v2-segmented__btn${mode === "stashbox" ? " is-active" : ""}`}
                aria-pressed={mode === "stashbox"}
                onClick={() =>
                  update({ source: "stashbox", q: "", run: "", sort: "relevance", page: 1, instances: [] })
                }
              >
                StashBox
              </button>
              <button
                type="button"
                className={`v2-segmented__btn${mode === "indexers" ? " is-active" : ""}`}
                aria-pressed={mode === "indexers"}
                onClick={() =>
                  update({ source: "indexers", q: "", run: "", sort: "relevance", page: 1, instances: [] })
                }
              >
                {t("torrentSearch.label")}
              </button>
            </div>
            <button
              type="button"
              className="v2-btn v2-btn--sm"
              onClick={() => setConfirmResource({ resourceOnly: true })}
            >
              <FontAwesomeIcon icon={faLink} aria-hidden="true" />
              <span>{t("filmCreation.resourceEntry")}</span>
            </button>
          </div>

          <form
            onSubmit={handleSubmit}
            style={{
              padding: 14,
              display: "flex",
              alignItems: "center",
              gap: 8,
              flexWrap: "wrap",
              background: "var(--v2-canvas)",
            }}
          >
            <input
              type="search"
              className="v2-input"
              style={{ flex: "1 1 260px" }}
              placeholder={
                mode === "stashbox"
                  ? t("filmCreation.startFilm")
                  : t("torrentSearch.search")
              }
              aria-label={t("filmCreation.keywords")}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
            />
            <button
              type="submit"
              className="v2-btn v2-btn--primary"
              disabled={!draft.trim() || (mode === "stashbox" ? discovered.fetching : torrents.starting)}
            >
              <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden="true" />
              <span>{t("filmCreation.search")}</span>
            </button>
            {hasActiveSearch ? (
              <button
                type="button"
                className="v2-btn"
                onClick={() => update({ q: "", run: "", page: 1, instances: [] })}
              >
                <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
                <span>{t("releaseReview.clear")}</span>
              </button>
            ) : null}
          </form>

          {history.history.length > 0 ? (
            <div
              style={{
                padding: "8px 14px 12px",
                display: "flex",
                alignItems: "center",
                gap: 6,
                flexWrap: "wrap",
                borderTop: "1px solid var(--v2-rule)",
              }}
            >
              <span style={{ fontSize: 11, color: "var(--v2-ash)" }}>{t("v2.discover.recent")}:</span>
              {history.history.slice(0, 8).map((term) => (
                <button
                  key={term}
                  type="button"
                  className="v2-btn v2-btn--sm"
                  onClick={() => {
                    setDraft(term);
                    if (mode === "indexers") void beginSearch(term);
                    else update({ q: term, page: 1 }, false);
                  }}
                >
                  {term}
                </button>
              ))}
            </div>
          ) : null}
        </section>

        <TrendingSection
          creatingKeys={creatingKeys}
          createdTasks={createdTasks}
          onDownload={(target) => void directCreateStashBoxTask(target)}
        />

        <InspectorOverlay
          open={hasActiveSearch}
          fullScreen={bp.fullScreen}
          onClose={confirmResource ? undefined : closeSearchResults}
        >
          <section
            className="v2-action-modal v2-discover-results-modal"
            aria-busy={mode === "stashbox" ? discovered.fetching : resultsLoading}
            aria-label={mode === "stashbox" ? t("discoverUi.stashResults") : t("torrentSearch.results")}
          >
            <LoadingBar
              active={
                mode === "stashbox"
                  ? discovered.fetching && stashItems.length > 0
                  : resultsLoading && candidates.length > 0
              }
            />
            <header className="v2-action-modal__head">
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", minWidth: 0 }}>
                <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>
                  {mode === "stashbox" ? t("discoverUi.stashResults") : t("torrentSearch.results")}
                </h2>
                <span className="v2-mono" style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
                  {mode === "stashbox" ? state.q : keywords} ({total})
                </span>
                {mode === "indexers" && snapshot ? (
                  <StatusBadge
                    label={t(`torrentSearch.states.${snapshot.state}`)}
                    tone={running ? "accent" : snapshot.state === "FAILED" ? "danger" : "success"}
                  />
                ) : null}
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <select
                  className="v2-select"
                  aria-label={t("discoverUi.toolbar.sort")}
                  value={state.sort}
                  onChange={(event) => void move(1, event.target.value)}
                >
                  {(mode === "stashbox" ? DISCOVER_SORT_OPTIONS : INDEXER_SORT_OPTIONS).map(
                    (option) => {
                      const paramVal = String(option.value).toLowerCase().replaceAll("_", "-");
                      return (
                        <option key={paramVal} value={paramVal}>
                          {t(option.label, { defaultValue: option.label })}
                        </option>
                      );
                    },
                  )}
                </select>

                {mode === "indexers" && running ? (
                  <button
                    type="button"
                    className="v2-btn v2-btn--sm"
                    disabled={Boolean(snapshot?.cancelRequested || torrents.cancelling)}
                    onClick={() => void torrents.cancel()}
                  >
                    <FontAwesomeIcon icon={faStop} aria-hidden="true" />
                    <span>
                      {t(snapshot?.cancelRequested ? "torrentSearch.cancelling" : "torrentSearch.cancel")}
                    </span>
                  </button>
                ) : null}

                {mode === "indexers" && keywords.trim() ? (
                  <button
                    type="button"
                    className="v2-btn v2-btn--sm"
                    disabled={torrents.starting}
                    onClick={() => void beginSearch(keywords, true)}
                  >
                    <FontAwesomeIcon icon={faRotateRight} aria-hidden="true" />
                    <span>{t("torrentSearch.searchAgain")}</span>
                  </button>
                ) : null}

                <button
                  type="button"
                  className="v2-btn v2-btn--ghost v2-btn--sm v2-btn--icon"
                  aria-label={t("v2.tasks.closeInspector")}
                  title={t("v2.tasks.closeInspector")}
                  onClick={closeSearchResults}
                >
                  <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
                </button>
              </div>
            </header>

            <div className="v2-discover-results-modal__body">
              {mode === "indexers" && (torrents.error || preview.error) ? (
                <div
                  role="alert"
                  style={{
                    margin: "12px 16px 0",
                    padding: "10px 14px",
                    borderRadius: 6,
                    border: "1px solid var(--v2-danger-border)",
                    background: "var(--v2-danger-wash)",
                    color: "var(--v2-danger)",
                    fontSize: 12,
                  }}
                >
                  {describeQueryError(torrents.error ?? preview.error)}
                </div>
              ) : null}

              {mode === "indexers" ? (
                <div
                  className="v2-rule-preview-bar"
                  role="group"
                  aria-label={t("discoveryWorkspace.rulePreview")}
                >
                  <ResourceRuleGroupPicker
                    compact
                    selectClassName="v2-select"
                    value={ruleGroup}
                    disabled={preview.busy}
                    onChange={(nextGroup) => {
                      setRuleGroup(nextGroup);
                      preview.clear();
                      update({ ruleGroup: nextGroup });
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
                    className={`v2-btn v2-btn--sm${activePreview ? " v2-btn--active" : ""}`}
                    aria-pressed={Boolean(activePreview)}
                    aria-busy={preview.busy}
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
                      } else {
                        void applyPreview(1);
                      }
                    }}
                  >
                    <FontAwesomeIcon
                      icon={activePreview ? faToggleOn : faToggleOff}
                      aria-hidden="true"
                    />
                    <span>{t("discoveryWorkspace.previewToggle")}</span>
                  </button>
                  {activePreview?.partial ? (
                    <span style={{ fontSize: 12, color: "var(--v2-warning)" }}>
                      {t("resourceSelection.partial")}
                    </span>
                  ) : null}
                </div>
              ) : null}

              {mode === "indexers" && sites.length > 0 ? (
                <div
                  style={{
                    padding: "10px 16px",
                    display: "flex",
                    gap: 6,
                    flexWrap: "wrap",
                    borderBottom: "1px solid var(--v2-rule)",
                    background: "var(--v2-canvas)",
                  }}
                >
                  {sites.map((site) => {
                    const selected = state.instances.includes(site.instanceId);
                    return (
                      <button
                        key={site.instanceId}
                        type="button"
                        className={`v2-btn v2-btn--sm${selected ? " v2-btn--active" : ""}`}
                        title={
                          site.errorCode
                            ? i18n.exists(`indexerErrors.${site.errorCode}`)
                              ? t(`indexerErrors.${site.errorCode}`)
                              : site.errorCode
                            : undefined
                        }
                        onClick={() => toggleSiteFilter(site.instanceId)}
                      >
                        <span>{site.name}</span>
                        <StatusBadge
                          label={`${site.candidateCount} · ${t(`torrentSearch.siteStates.${site.state}`)}`}
                          tone={siteStateTone(site.state)}
                          mono
                        />
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {mode === "stashbox" ? (
                discovered.error ? (
                  <div role="alert" style={{ padding: 16, color: "var(--v2-danger)" }}>
                    {describeQueryError(discovered.error)}
                  </div>
                ) : discovered.fetching && stashItems.length === 0 ? (
                  <LoadingState />
                ) : stashItems.length === 0 ? (
                  <div style={{ padding: 24, color: "var(--v2-secondary)" }}>
                    {t("filmCreation.noResults")}
                  </div>
                ) : (
                  <div style={{ padding: 16 }}>
                    <div className="v2-media-grid v2-media-grid--modal">
                      {stashItems.map((scene) => {
                        const sourceLabel = stashBoxSourceLabel(
                          scene.stashBoxName,
                          scene.stashBoxEndpoint,
                        );
                        return (
                        <article key={scene.key} className="v2-media-card">
                          <div className="v2-media-card__cover">
                            {scene.imageUrl ? (
                              <img
                                className="v2-media-card__img"
                                src={scene.imageUrl}
                                alt={scene.title || scene.code || ""}
                                loading="lazy"
                                data-nsfw="true"
                              />
                            ) : (
                              <span className="v2-mono" style={{ color: "var(--v2-ash)" }}>—</span>
                            )}
                            {sourceLabel ? (
                              <div className="v2-media-card__overlay-tr">
                                <span
                                  className="v2-media-card__pill v2-media-card__pill--muted"
                                  title={scene.stashBoxEndpoint || sourceLabel}
                                >
                                  {sourceLabel}
                                </span>
                              </div>
                            ) : null}
                            {isCodeVr(scene.code) ? (
                              <div className="v2-media-card__overlay-br">
                                <span className="v2-media-card__pill v2-media-card__pill--vr">VR</span>
                              </div>
                            ) : null}
                          </div>
                          <div className="v2-media-card__body">
                            <div className="v2-media-card__code-row">
                              <span className="v2-mono" style={{ fontWeight: 600 }}>
                                {scene.code || "—"}
                              </span>
                              <span className="v2-mono" style={{ fontSize: 11, color: "var(--v2-secondary)" }}>
                                {scene.date || t("performerUi.noDate")}
                              </span>
                            </div>
                            <p className="v2-media-card__title" title={scene.title}>
                              {scene.title}
                            </p>
                            <div className="v2-media-card__meta">
                              {scene.performerNames.join(" / ") || scene.studioName || "—"}
                            </div>
                          </div>
                          <div className="v2-media-card__footer">
                            <span className="v2-media-card__meta" style={{ fontSize: 11 }}>
                              {scene.studioName || "—"}
                            </span>
                            <SceneActionControl
                              scene={scene}
                              creating={creatingKeys.has(scene.key)}
                              createdTaskId={createdTasks[scene.key]}
                              onDownload={() =>
                                void directCreateStashBoxTask({
                                  key: scene.key,
                                  endpoint: scene.stashBoxEndpoint,
                                  sceneId: scene.sceneId,
                                  label: scene.code || scene.title || scene.sceneId,
                                })
                              }
                            />
                          </div>
                        </article>
                        );
                      })}
                    </div>
                  </div>
                )
              ) : resultsLoading && candidates.length === 0 ? (
                <LoadingState label={t("torrentSearch.loading")} />
              ) : candidates.length === 0 ? (
                <div style={{ padding: 24, color: "var(--v2-secondary)" }}>
                  {t("torrentSearch.noMatching")}
                </div>
              ) : (
                <div className="v2-table-wrap">
                  <table className="v2-table">
                    <thead>
                      <tr>
                        <th>{t("resourceSelection.scopes.TITLE")}</th>
                        <th>{t("candidateFilters.site")}</th>
                        <th>{t("resourceSelection.candidateSize")}</th>
                        <th>{t("resourceSelection.scopes.SEEDERS")}</th>
                        <th style={{ textAlign: "right" }}>{t("v2.tasks.colAction")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {candidates.map((candidate) => {
                        const detailsHref = safeHttpUrl(candidate.detailsUrl);
                        const evaluation = evaluationsByCandidate.get(candidate.id);
                        return (
                          <tr key={candidate.id}>
                            <td>
                              <div style={{ fontWeight: 500, wordBreak: "break-word" }}>
                                {candidate.title}
                              </div>
                              <div
                                className="v2-mono"
                                style={{
                                  fontSize: 11,
                                  color: "var(--v2-secondary)",
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 10,
                                  flexWrap: "wrap",
                                  marginTop: 2,
                                }}
                              >
                                {candidate.publishedAt ? (
                                  <span>{formatPublishDate(candidate.publishedAt)}</span>
                                ) : null}
                                {detailsHref ? (
                                  <a
                                    href={detailsHref}
                                    target="_blank"
                                    rel="noreferrer"
                                    style={{ color: "var(--v2-accent)" }}
                                  >
                                    {t("indexers.details")} ↗
                                  </a>
                                ) : null}
                                {runID ? (
                                  <PreparedTorrentDownloadActions
                                    compact
                                    searchId={runID}
                                    candidateId={candidate.id}
                                    disabled={resultsLoading}
                                  />
                                ) : null}
                              </div>
                              {evaluation ? (
                                <div className="v2-evaluation-wrap">
                                  <ResourceEvaluationDetails evaluation={evaluation} />
                                </div>
                              ) : null}
                            </td>
                            <td>
                              <StatusBadge label={candidate.instanceName} />
                            </td>
                            <td className="v2-mono" style={{ whiteSpace: "nowrap" }}>
                              {candidate.size != null
                                ? formatBytes(Number(candidate.size))
                                : t("torrentSearch.unknownSize")}
                            </td>
                            <td className="v2-mono" style={{ whiteSpace: "nowrap" }}>
                              {candidate.seeders ?? "—"}
                            </td>
                            <td style={{ textAlign: "right" }}>
                              <button
                                type="button"
                                className="v2-btn v2-btn--primary v2-btn--sm"
                                onClick={() => void queueCandidate(candidate.id, "")}
                              >
                                {t("discoverUi.result.create")}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {pages > 1 ? (
              <footer className="v2-discover-results-modal__foot">
                <WorkspacePagination
                  label={t("v2.nav.discover")}
                  page={page}
                  pageSize={DISCOVERY_PAGE_SIZE}
                  totalPages={pages}
                  totalCount={total}
                  loading={resultsLoading}
                  onPageChange={(nextPage) => void move(nextPage)}
                />
              </footer>
            ) : null}
          </section>
        </InspectorOverlay>

        <InspectorOverlay
          open={Boolean(confirmResource)}
          fullScreen={bp.fullScreen}
          onClose={() => setConfirmResource(null)}
        >
          {confirmResource ? (
            <FilmConfirmInspector
              resource={confirmResource}
              onClose={() => setConfirmResource(null)}
              onCreated={(taskId) => {
                setConfirmResource(null);
                pushToast("tone-success", t("filmCreation.create"));
                navigate(taskHref(location, taskId), { preventScrollReset: true });
              }}
            />
          ) : null}
        </InspectorOverlay>
    </div>
  );
}
