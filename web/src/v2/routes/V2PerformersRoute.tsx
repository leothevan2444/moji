import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBell,
  faBinoculars,
  faClipboardQuestion,
  faClockRotateLeft,
  faHeart,
  faRotate,
} from "@fortawesome/free-solid-svg-icons";
import { lazy, Suspense, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useOutletContext, useParams, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import {
  buildPerformerSceneQueueInput,
  usePerformerSceneSelection,
} from "../../app/routes/performerSceneSelection";
import { parsePerformerSearchParams, serializePerformerSearchParams } from "../../app/searchParams";
import { ToolbarSearch } from "../../components/common/workspace-toolbar/ToolbarSearch";
import type { PerformerBatchResultView } from "../../components/drawers/PerformerBatchResultDrawer";
import { Drawer } from "../../components/layout/Drawer";
import { taskHref } from "../../components/tasks/taskLocation";
import { activityRankForDisplay } from "../../components/performers/performerActivityStatus";
import { useFragment as readFragment } from "../../graphql/generated/fragment-masking";
import {
  LibraryFilter,
  PerformerBatchFieldsFragmentDoc,
  PerformerListFilter,
  PerformerListSort,
  PerformersConfigDocumentDocument,
  ReleaseReviewSummaryDocument,
  SceneCastFilter,
  SceneSourceFilter,
  SortDirection,
} from "../../graphql/generated/graphql";
import { useAppTimezone } from "../../hooks/useAppTimezone";
import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import { usePerformersWorkspace } from "../../hooks/usePerformersWorkspace";
import { performerCheckRun } from "../../hooks/useSubscriptionChecks";
import { describePerformerSceneQueueResult } from "../../services/performerSceneQueueResult";
import { describeQueryError } from "../../services/queryError";
import {
  formatRelative,
  mergePerformerSelection,
  performerBatchEligibility,
  performerInitials,
  performerThumbnailURL,
} from "../../utils";
import { V2CheckHistoryInspector } from "../components/V2CheckHistoryInspector";
import { V2MasterDetail } from "../components/V2MasterDetail";
import { V2Pagination } from "../components/V2Pagination";
import { V2PerformerDetailView } from "../components/V2PerformerDetailView";
import { V2StatusBadge } from "../components/V2StatusBadge";
import type { V2OutletContext } from "../V2AppLayout";

const PerformerBatchResultDrawer = lazy(() =>
  import("../../components/drawers/PerformerBatchResultDrawer").then((m) => ({
    default: m.PerformerBatchResultDrawer,
  })),
);

const FILTER_TABS = [
  { id: "all", key: "performerWorkspace.filters.all" },
  { id: "subscribed", key: "performerWorkspace.filters.subscribed" },
  { id: "favorite", key: "performerWorkspace.filters.favorite" },
  { id: "review", key: "performerWorkspace.filters.review" },
  { id: "error", key: "performerWorkspace.filters.error" },
] as const;

export function Component() {
  useAppTimezone();
  const { t } = useTranslation();
  const { performerId } = useParams();
  const location = useLocation();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { pushToast } = useOutletContext<V2OutletContext>();

  const state = parsePerformerSearchParams(params);
  const deferredSearch = useDeferredValue(state.q);
  const deferredSceneSearch = useDeferredValue(state.sceneQ);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchResult, setBatchResult] = useState<PerformerBatchResultView | null>(null);
  const [pendingSubscription, setPendingSubscription] = useState<string | null>(null);
  const [pendingSceneKeys, setPendingSceneKeys] = useState<string[]>([]);
  const [reloadingList, setReloadingList] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [activeCheckRunId, setActiveCheckRunId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedIds([]);
  }, [performerId]);

  const filterScopeKey = `${state.filter}|${state.q}`;
  const prevFilterScope = useRef(filterScopeKey);
  useEffect(() => {
    if (prevFilterScope.current !== filterScopeKey) {
      prevFilterScope.current = filterScopeKey;
      setSelectedIds([]);
    }
  }, [filterScopeKey]);

  const source =
    state.source === "stash"
      ? SceneSourceFilter.Stash
      : state.source === "stashbox"
        ? SceneSourceFilter.Stashbox
        : SceneSourceFilter.All;
  const cast =
    state.cast === "solo"
      ? SceneCastFilter.Solo
      : state.cast === "group"
        ? SceneCastFilter.Group
        : SceneCastFilter.All;
  const library =
    state.library === "in-library"
      ? LibraryFilter.InLibrary
      : state.library === "not-in-library"
        ? LibraryFilter.NotInLibrary
        : LibraryFilter.All;

  const [{ data: config }] = useQuery({
    query: PerformersConfigDocumentDocument,
    requestPolicy: "cache-first",
  });
  const [{ data: reviewSummary }, refreshReviewSummary] = useQuery({
    query: ReleaseReviewSummaryDocument,
    requestPolicy: performerId ? "cache-first" : "cache-and-network",
  });

  const listOptions = useMemo(
    () => ({
      filter: state.filter.toUpperCase() as PerformerListFilter,
      sort: state.sort.toUpperCase() as PerformerListSort,
      direction: state.direction === "asc" ? SortDirection.Asc : SortDirection.Desc,
    }),
    [state.filter, state.sort, state.direction],
  );

  const workspace = usePerformersWorkspace({
    checkPerformerIds: selectedIds,
    options: listOptions,
    enabled: true,
    preferCachedList: Boolean(performerId),
    search: deferredSearch || null,
    page: state.page,
    pageSize: state.pageSize,
    performerId: performerId ?? null,
    performerSceneSearch: deferredSceneSearch || null,
    performerSceneSource: source,
    performerSceneCast: cast,
    performerSceneLibrary: library,
    performerScenePage: state.scenePage,
    performerScenePageSize: state.scenePageSize,
  });

  const sceneSelection = usePerformerSceneSelection(performerId ?? null, workspace.performerScenes);

  const subscribedById = useMemo(
    () => new Map(workspace.subscribedPerformers.map((entry) => [entry.performer.id, entry])),
    [workspace.subscribedPerformers],
  );
  const activityById = useMemo(
    () => new Map(workspace.performerActivities.map((entry) => [entry.id, entry])),
    [workspace.performerActivities],
  );
  const reviewCounts = useMemo(
    () =>
      Object.fromEntries(
        (reviewSummary?.releaseReviews?.performers ?? []).map((actor) => [
          actor.id,
          actor.pendingCount,
        ]),
      ),
    [reviewSummary?.releaseReviews?.performers],
  );

  const stashBaseURL = config?.settings.stash.url ?? null;

  const update = (patch: Partial<typeof state>) => {
    const next = serializePerformerSearchParams({ ...state, ...patch });
    const base = performerId ? `/performers/${encodeURIComponent(performerId)}` : "/performers";
    navigate(`${base}${next.size ? `?${next}` : ""}`, { replace: true });
  };

  const handleReload = async () => {
    setReloadingList(true);
    try {
      const results = await workspace.reloadSubscription();
      refreshReviewSummary({ requestPolicy: "network-only" });
      const failure = results.find((res) => res.error)?.error;
      if (failure) pushToast("tone-danger", describeQueryError(failure));
      else pushToast("tone-success", t("performerRoute.reloaded"));
    } finally {
      setReloadingList(false);
    }
  };

  const toggleSubscribe = async (performer: { id: string; name: string; subscribed: boolean }) => {
    setPendingSubscription(performer.id);
    try {
      const result = performer.subscribed
        ? await workspace.unsubscribePerformer({ stashPerformerID: performer.id })
        : await workspace.subscribePerformer({ stashPerformerID: performer.id });
      if (result.error) {
        pushToast("tone-danger", describeQueryError(result.error));
      } else {
        pushToast(
          "tone-success",
          t(performer.subscribed ? "performerRoute.unsubscribed" : "performerRoute.subscribed", {
            name: performer.name,
          }),
        );
      }
    } finally {
      setPendingSubscription(null);
    }
  };

  const startCheck = async (ids?: string[]) => {
    const result = await workspace.startCheck(ids);
    if (result.error) {
      pushToast("tone-danger", describeQueryError(result.error));
    } else if (result.run) {
      pushToast("tone-info", t("subscriptionChecks.started"));
      setInspectorOpen(true);
      setActiveCheckRunId(result.run.id);
    }
  };

  const toggleSelection = (id: string) => {
    setSelectedIds((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      if (current.length >= 100) {
        pushToast("tone-info", t("performerBatch.limit", { count: 100 }));
        return current;
      }
      return [...current, id];
    });
  };

  const selectVisible = () => {
    const visible = workspace.stashPerformers.map((p) => p.id);
    const merged = [...new Set([...selectedIds, ...visible])];
    if (merged.length > 100) pushToast("tone-info", t("performerBatch.limit", { count: 100 }));
    setSelectedIds((current) => mergePerformerSelection(current, visible));
  };

  const presentBatchResult = (payload: PerformerBatchResultView | undefined) => {
    if (!payload) return;
    if (payload.summary.failedCount || payload.summary.skippedCount) {
      setBatchResult(payload);
    } else {
      pushToast("tone-success", t("performerBatch.complete", { count: payload.summary.succeededCount }));
    }
  };

  const runBatchSubscribe = async (ids: string[]) => {
    if (!ids.length) return;
    const result = await workspace.subscribePerformers({ ids });
    if (result.error) {
      pushToast("tone-danger", describeQueryError(result.error));
      return;
    }
    const payload = result.data?.subscribePerformers
      ? readFragment(PerformerBatchFieldsFragmentDoc, result.data.subscribePerformers)
      : undefined;
    if (payload) {
      const succeeded = new Set(
        payload.results.filter((r) => r.status === "SUCCEEDED").map((r) => r.performerId),
      );
      setSelectedIds((current) => current.filter((id) => !succeeded.has(id)));
      presentBatchResult(payload);
    }
    await workspace.reloadStashPerformers();
  };

  const runBatchUnsubscribe = async (ids: string[]) => {
    if (!ids.length) return;
    const result = await workspace.unsubscribePerformers({ ids });
    if (result.error) {
      pushToast("tone-danger", describeQueryError(result.error));
      return;
    }
    const payload = result.data?.unsubscribePerformers
      ? readFragment(PerformerBatchFieldsFragmentDoc, result.data.unsubscribePerformers)
      : undefined;
    if (payload) {
      const removed = new Set(
        payload.results.filter((r) => r.status === "SUCCEEDED").map((r) => r.performerId),
      );
      setSelectedIds((current) => current.filter((id) => !removed.has(id)));
      presentBatchResult(payload);
    }
    await workspace.reloadStashPerformers();
  };

  const queueSelectedScenes = async () => {
    if (!performerId || !sceneSelection.selected.size) return;
    const result = await workspace.queuePerformerScenes({
      input: buildPerformerSceneQueueInput(performerId, sceneSelection.selected),
    });
    if (result.error) {
      pushToast("tone-danger", describeQueryError(result.error));
      return;
    }
    const payload = result.data?.queuePerformerScenes;
    if (!payload) {
      pushToast("tone-danger", t("performerRoute.batchNoResult"));
      return;
    }
    const { summary, results } = payload;
    pushToast(
      summary.queuedCount
        ? summary.failedCount
          ? "tone-info"
          : "tone-success"
        : summary.failedCount
          ? "tone-danger"
          : "tone-info",
      t("performerRoute.batchSummary", {
        queued: summary.queuedCount,
        skipped: summary.skippedCount,
        failed: summary.failedCount,
      }),
    );
    sceneSelection.applyResults(results);
  };

  const queueSingleScene = async (scene: (typeof workspace.performerScenes)[number]) => {
    if (
      !performerId ||
      scene.inLibrary ||
      scene.mojiTask ||
      scene.upcomingState ||
      pendingSceneKeys.includes(scene.key)
    ) {
      return;
    }
    setPendingSceneKeys((current) => [...current, scene.key]);
    try {
      const result = await workspace.queueSinglePerformerScene({
        input: { performerId, sceneKeys: [scene.key] },
      });
      if (result.error) {
        pushToast("tone-danger", describeQueryError(result.error));
        return;
      }
      const item = result.data?.queuePerformerScenes.results[0];
      if (!item) {
        pushToast("tone-danger", t("performerRoute.createNoResult"));
      } else {
        pushToast(
          item.status === "QUEUED"
            ? "tone-success"
            : item.status === "SKIPPED"
              ? "tone-info"
              : "tone-danger",
          item.status === "QUEUED"
            ? t("performerRoute.created", {
                scene: item.resolvedCode || scene.code || scene.title || t("performerRoute.scene"),
              })
            : describePerformerSceneQueueResult(item.reasonCode),
        );
        if (item.status === "QUEUED") sceneSelection.applyResults([item]);
      }
    } finally {
      setPendingSceneKeys((current) => current.filter((key) => key !== scene.key));
    }
  };

  if (performerId) {
    const detail = workspace.performerDetail;
    const sub = detail ? (subscribedById.get(detail.performer.id) ?? null) : null;
    return (
      <V2PerformerDetailView
        performerDetail={detail}
        performerSummary={workspace.fetchingPerformerSummary ? null : workspace.performerSummary}
        performerSubscription={sub}
        performerActivity={workspace.performerActivity ?? null}
        performerActivityError={workspace.performerActivityError}
        checkActivity={workspace.checkActivity}
        checksLoading={workspace.checksLoading}
        checksError={workspace.checksError}
        checkStarting={workspace.startingCheck}
        stashBaseURL={stashBaseURL}
        reviewCount={
          detail
            ? (reviewCounts[detail.performer.id] ?? sub?.reviewReleaseCount ?? 0)
            : 0
        }
        pendingSubscription={Boolean(detail && pendingSubscription === detail.performer.id)}
        reloading={reloadingList || workspace.refreshingPerformerCache}
        scenes={workspace.performerScenes}
        scenePage={workspace.performerScenePage}
        scenePageSize={state.scenePageSize}
        scenesLoading={
          workspace.loadingPerformerScenes ||
          workspace.refreshingPerformerCache ||
          deferredSceneSearch !== state.sceneQ
        }
        detailLoading={workspace.loadingPerformerDetail}
        detailError={workspace.performerDetailError ? describeQueryError(workspace.performerDetailError) : null}
        scenesError={workspace.performerScenesError ? describeQueryError(workspace.performerScenesError) : null}
        sceneSearch={state.sceneQ}
        sourceFilter={source}
        castFilter={cast}
        libraryFilter={library}
        selectedSceneKeys={sceneSelection.selectedKeys}
        pendingSceneKeys={pendingSceneKeys}
        queueingScenes={workspace.queueingPerformerScenes}
        onBack={() => {
          const next = serializePerformerSearchParams({
            ...state,
            sceneQ: "",
            source: "all",
            cast: "all",
            library: "all",
            scenePage: 1,
            scenePageSize: 24,
          });
          navigate(`/performers${next.size ? `?${next}` : ""}`);
        }}
        onReload={() => void handleReload()}
        onToggleSubscribe={() => {
          if (detail) void toggleSubscribe(detail.performer);
        }}
        onCheckOne={() => {
          if (detail) void startCheck([detail.performer.id]);
        }}
        onSceneSearchChange={(sceneQ) => update({ sceneQ, scenePage: 1 })}
        onSourceChange={(val) =>
          update({
            source:
              val === SceneSourceFilter.Stash
                ? "stash"
                : val === SceneSourceFilter.Stashbox
                  ? "stashbox"
                  : "all",
            scenePage: 1,
          })
        }
        onCastChange={(val) =>
          update({
            cast:
              val === SceneCastFilter.Solo
                ? "solo"
                : val === SceneCastFilter.Group
                  ? "group"
                  : "all",
            scenePage: 1,
          })
        }
        onLibraryChange={(val) =>
          update({
            library:
              val === LibraryFilter.InLibrary
                ? "in-library"
                : val === LibraryFilter.NotInLibrary
                  ? "not-in-library"
                  : "all",
            scenePage: 1,
          })
        }
        onScenePageChange={(scenePage) => update({ scenePage })}
        onScenePageSizeChange={(scenePageSize) => update({ scenePageSize, scenePage: 1 })}
        onToggleScene={sceneSelection.toggle}
        onSelectCurrentPage={sceneSelection.addVisible}
        onClearSelection={sceneSelection.clear}
        onQueueSelected={() => void queueSelectedScenes()}
        onQueueOne={(scene) => void queueSingleScene(scene)}
        onOpenTask={(taskId) =>
          navigate(taskHref(location, taskId), { preventScrollReset: true })
        }
      />
    );
  }

  const filterCounts = workspace.performerFilterCounts;
  const countMap: Record<string, number | undefined> = {
    all: filterCounts?.total,
    subscribed: filterCounts?.subscribed,
    favorite: filterCounts?.favorite,
    review: filterCounts?.review ?? undefined,
    error: filterCounts?.error,
  };
  const { subscribedIDs, unsubscribedIDs } = performerBatchEligibility(
    selectedIds,
    workspace.subscribedPerformers.map((item) => item.performer.id),
  );
  const batchBusy =
    workspace.subscribingPerformers || workspace.unsubscribingPerformers || workspace.startingCheck;

  return (
    <V2MasterDetail
      inspectorOpen={inspectorOpen}
      onCloseInspector={() => setInspectorOpen(false)}
      inspector={
        inspectorOpen ? (
          <V2CheckHistoryInspector
            activeRunId={activeCheckRunId}
            onSelectRun={setActiveCheckRunId}
            onClose={() => setInspectorOpen(false)}
          />
        ) : null
      }
    >
        <section className="v2-panel">
          <div className="v2-panel__header">
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              {FILTER_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`v2-btn v2-btn--sm${state.filter === tab.id ? " v2-btn--active" : ""}`}
                  onClick={() => update({ filter: tab.id, page: 1 })}
                >
                  <span>{t(tab.key)}</span>
                  <span className="v2-mono">{countMap[tab.id] ?? "—"}</span>
                </button>
              ))}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                className="v2-btn v2-btn--primary v2-btn--sm"
                aria-busy={Boolean(workspace.checkActivity?.allRunId || workspace.startingCheck)}
                disabled={Boolean(
                  workspace.checkActivity?.allRunId ||
                    workspace.startingCheck ||
                    workspace.checksLoading,
                )}
                onClick={() => void startCheck()}
              >
                <FontAwesomeIcon icon={faBinoculars} aria-hidden="true" />
                <span>
                  {workspace.checkActivity?.allRunId
                    ? t("v2.console.checkingAll")
                    : t("v2.console.checkAll")}
                </span>
              </button>
              <button
                type="button"
                className={`v2-btn v2-btn--sm${inspectorOpen ? " v2-btn--active" : ""}`}
                onClick={() => setInspectorOpen((open) => !open)}
              >
                <FontAwesomeIcon icon={faClockRotateLeft} aria-hidden="true" />
                <span>{t("performerActivity.recentRuns")}</span>
                {workspace.checkActivity?.activeCount ? (
                  <span className="v2-mono">({workspace.checkActivity.activeCount})</span>
                ) : null}
              </button>
              <button
                type="button"
                className="v2-btn v2-btn--sm"
                disabled={reloadingList || workspace.loadingStashPerformers}
                onClick={() => void handleReload()}
              >
                <FontAwesomeIcon icon={faRotate} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div
            style={{
              padding: "10px 16px",
              display: "flex",
              alignItems: "center",
              gap: 8,
              flexWrap: "wrap",
              background: "var(--v2-canvas)",
              borderBottom: "1px solid var(--v2-rule)",
            }}
          >
            <ToolbarSearch
              label={t("performerUi.search")}
              value={state.q}
              onChange={(value) => update({ q: value, page: 1 })}
            />
            <select
              className="v2-select"
              aria-label={t("performerWorkspace.sort")}
              value={state.sort}
              onChange={(event) => update({ sort: event.target.value as typeof state.sort, page: 1 })}
            >
              <option value="name">{t("performerWorkspace.sorts.name")}</option>
              <option value="created">{t("performerWorkspace.sorts.created")}</option>
              <option value="scene_count">{t("performerWorkspace.sorts.scene_count")}</option>
              <option value="activity">{t("performerWorkspace.sorts.activity")}</option>
            </select>
            <button
              type="button"
              className="v2-btn v2-btn--sm"
              onClick={() => update({ direction: state.direction === "asc" ? "desc" : "asc", page: 1 })}
            >
              {state.direction === "asc" ? t("sortControls.asc") : t("sortControls.desc")}
            </button>
            <button
              type="button"
              className="v2-btn v2-btn--sm"
              disabled={batchBusy || workspace.stashPerformers.length === 0}
              onClick={selectVisible}
            >
              {t("releaseReview.selectPage")}
            </button>
          </div>

          {workspace.stashPerformersError ? (
            <div role="alert" style={{ padding: 16, color: "var(--v2-danger)" }}>
              {describeQueryError(workspace.stashPerformersError)}
            </div>
          ) : null}

          {workspace.loadingStashPerformers && workspace.stashPerformers.length === 0 ? (
            <div style={{ padding: 24, color: "var(--v2-secondary)" }}>{t("common.loading")}</div>
          ) : !workspace.stashPerformersError && workspace.stashPerformers.length === 0 ? (
            <div style={{ padding: 28, color: "var(--v2-secondary)" }}>
              <div style={{ fontWeight: 600, color: "var(--v2-ink)", marginBottom: 4 }}>
                {t("performerUi.noPerformers")}
              </div>
              <div>{t("performerUi.noPerformersDetail")}</div>
            </div>
          ) : workspace.stashPerformers.length > 0 ? (
            <div style={{ padding: 16 }}>
              <div
                className={`v2-portrait-grid${
                  inspectorOpen ? " v2-portrait-grid--with-inspector" : ""
                }`}
              >
                {workspace.stashPerformers.map((performer) => {
                  const sub = subscribedById.get(performer.id) ?? null;
                  const activity = activityById.get(performer.id);
                  const rank = activityRankForDisplay(activity);
                  const revCount = reviewCounts[performer.id] ?? 0;
                  const checkRun = performerCheckRun(workspace.checkActivity, performer.id);
                  const thumb = performerThumbnailURL(performer.imagePath, stashBaseURL);
                  const isSelected = selectedIds.includes(performer.id);
                  const checkDisabled =
                    pendingSubscription === performer.id ||
                    Boolean(
                      checkRun ||
                        workspace.checkActivity?.allRunId ||
                        workspace.startingCheck ||
                        workspace.checksLoading,
                    );

                  const detailHref = (() => {
                    const next = serializePerformerSearchParams(state);
                    return `/performers/${encodeURIComponent(performer.id)}${next.size ? `?${next}` : ""}`;
                  })();

                  return (
                    <article
                      key={performer.id}
                      className={`v2-media-card${isSelected ? " is-selected" : ""}`}
                    >
                      <div className="v2-media-card__portrait">
                        <Link
                          to={detailHref}
                          style={{
                            width: "100%",
                            height: "100%",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          {thumb ? (
                            <img
                              className="v2-media-card__img"
                              src={thumb}
                              alt={performer.name}
                              loading="lazy"
                              decoding="async"
                              data-nsfw="true"
                            />
                          ) : (
                            <span className="v2-mono" style={{ fontSize: 18, color: "var(--v2-ash)" }}>
                              {performerInitials(performer.name)}
                            </span>
                          )}
                        </Link>
                        <div className="v2-media-card__overlay-tl">
                          <label className="v2-media-card__check">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              disabled={batchBusy}
                              aria-label={t(
                                isSelected ? "performerUi.deselectName" : "performerUi.selectName",
                                { name: performer.name },
                              )}
                              onChange={() => toggleSelection(performer.id)}
                            />
                          </label>
                        </div>
                        <div className="v2-media-card__overlay-tr">
                          {sub?.lastError ? (
                            <V2StatusBadge label={t("performerUi.failed")} tone="danger" />
                          ) : performer.subscribed ? (
                            <V2StatusBadge label={t("performerUi.subscribed")} tone="accent" />
                          ) : null}
                        </div>
                      </div>

                      <div className="v2-media-card__body">
                        <div className="v2-media-card__code-row">
                          <Link
                            to={detailHref}
                            style={{
                              fontWeight: 600,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                            title={performer.name}
                          >
                            {performer.name}
                          </Link>
                          {performer.favorite ? (
                            <FontAwesomeIcon
                              icon={faHeart}
                              style={{ color: "var(--v2-danger)", fontSize: 11, flexShrink: 0 }}
                              aria-label={t("performerUi.favorite")}
                            />
                          ) : null}
                        </div>

                        {performer.aliasList.length > 0 ? (
                          <div className="v2-media-card__meta" title={performer.aliasList.join(" / ")}>
                            {performer.aliasList.join(" / ")}
                          </div>
                        ) : null}

                        <div
                          className="v2-mono"
                          style={{
                            fontSize: 11,
                            color: "var(--v2-secondary)",
                            display: "flex",
                            justifyContent: "space-between",
                            gap: 6,
                          }}
                        >
                          <span>{rank ? `Lv.${rank}/5` : "Lv.—"}</span>
                          <span>{performer.sceneCount} {t("v2.performers.scenesUnit")}</span>
                        </div>
                        {performer.subscribed ? (
                          <div className="v2-mono" style={{ fontSize: 11, color: "var(--v2-ash)" }}>
                            {checkRun
                              ? t(`subscriptionChecks.itemStates.${checkRun.status}`)
                              : sub?.lastCheckedAt
                                ? formatRelative(sub.lastCheckedAt)
                                : t("performerUi.neverChecked")}
                          </div>
                        ) : null}
                      </div>

                      <div className="v2-media-card__footer">
                        <div style={{ display: "flex", gap: 4 }}>
                          <button
                            type="button"
                            className={`v2-btn v2-btn--sm${performer.subscribed ? " v2-btn--active" : ""}`}
                            disabled={pendingSubscription === performer.id}
                            aria-pressed={performer.subscribed}
                            aria-label={t(
                              performer.subscribed
                                ? "performerUi.unsubscribeName"
                                : "performerUi.subscribeName",
                              { name: performer.name },
                            )}
                            onClick={() => void toggleSubscribe(performer)}
                          >
                            <FontAwesomeIcon icon={faBell} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="v2-btn v2-btn--sm"
                            disabled={checkDisabled}
                            aria-busy={Boolean(checkRun || workspace.startingCheck)}
                            aria-label={t("performerUi.checkName", { name: performer.name })}
                            onClick={() => void startCheck([performer.id])}
                          >
                            <FontAwesomeIcon icon={faBinoculars} aria-hidden="true" />
                          </button>
                        </div>
                        {revCount > 0 ? (
                          <Link
                            className="v2-btn v2-btn--sm"
                            to={`/reviews?performer=${encodeURIComponent(performer.id)}`}
                            aria-label={t("releaseReview.actorEntry", { count: revCount })}
                          >
                            <FontAwesomeIcon icon={faClipboardQuestion} aria-hidden="true" />
                            <span className="v2-mono">{revCount}</span>
                          </Link>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ) : null}
        </section>

        <V2Pagination
          label={t("v2.nav.performers")}
          page={workspace.stashPerformerPage?.page ?? state.page}
          pageSize={state.pageSize}
          totalPages={workspace.stashPerformerPage?.totalPages ?? null}
          totalCount={workspace.stashPerformerPage?.totalCount ?? null}
          loading={workspace.loadingStashPerformers}
          onPageChange={(page) => update({ page })}
          onPageSizeChange={(pageSize) => update({ pageSize, page: 1 })}
        />

        {selectedIds.length > 0 ? (
          <div className="v2-batch-bar" role="region" aria-label={t("v2.nav.performers")}>
            <span className="v2-mono" style={{ fontSize: 12, fontWeight: 600 }}>
              {t("v2.tasks.selectedCount", { count: selectedIds.length })}
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              {unsubscribedIDs.length > 0 ? (
                <button
                  type="button"
                  className="v2-btn v2-btn--primary v2-btn--sm"
                  disabled={batchBusy}
                  onClick={() => void runBatchSubscribe(unsubscribedIDs)}
                >
                  <FontAwesomeIcon icon={faBell} aria-hidden="true" />
                  <span>{t("performerUi.addSubscription")} ({unsubscribedIDs.length})</span>
                </button>
              ) : null}
              {subscribedIDs.length > 0 ? (
                <button
                  type="button"
                  className="v2-btn v2-btn--sm"
                  disabled={batchBusy}
                  onClick={() => void runBatchUnsubscribe(subscribedIDs)}
                >
                  <FontAwesomeIcon icon={faBell} aria-hidden="true" />
                  <span>{t("performerUi.removeSubscription")} ({subscribedIDs.length})</span>
                </button>
              ) : null}
              <button
                type="button"
                className="v2-btn v2-btn--sm"
                disabled={batchBusy}
                onClick={() => void startCheck(selectedIds)}
              >
                <FontAwesomeIcon icon={faBinoculars} aria-hidden="true" />
                <span>{t("v2.console.checkAll")} ({selectedIds.length})</span>
              </button>
              <button
                type="button"
                className="v2-btn v2-btn--ghost v2-btn--sm"
                disabled={batchBusy}
                onClick={() => setSelectedIds([])}
              >
                {t("releaseReview.clear")}
              </button>
            </div>
          </div>
        ) : null}
      {batchResult ? (
        <Drawer
          visibleDrawer="performer-batch-result"
          closing={false}
          title={t("performerBatch.resultTitle")}
          onClose={() => setBatchResult(null)}
        >
          <Suspense fallback={null}>
            <div className="v2-settings-host">
              <PerformerBatchResultDrawer payload={batchResult} />
            </div>
          </Suspense>
        </Drawer>
      ) : null}
    </V2MasterDetail>
  );
}
