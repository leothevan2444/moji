import { taskHref } from "../../components/tasks/taskLocation";
import { lazy, Suspense, useDeferredValue, useEffect, useState } from "react";
import { useLocation, useNavigate, useOutletContext, useParams, useSearchParams } from "react-router";

import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import { Drawer } from "../../components/layout/Drawer";
import { PerformersPage } from "../../pages/PerformersPage";
import { usePerformersWorkspace } from "../../hooks/usePerformersWorkspace";
import { parsePerformerSearchParams, serializePerformerSearchParams } from "../searchParams";
import { PerformerListFilter, PerformerListSort, SortDirection, LibraryFilter, PerformerBatchFieldsFragmentDoc, PerformersConfigDocumentDocument, ReleaseReviewSummaryDocument, SceneCastFilter, SceneSourceFilter } from "../../graphql/generated/graphql";
import { useFragment as readFragment } from "../../graphql/generated/fragment-masking";
import { describeQueryError } from "../../services/queryError";
import type { AppOutletContext } from "../AppLayout";
import { useTranslation } from "react-i18next";
import { mergePerformerSelection } from "../../utils";
import type { PerformerBatchConfirmAction } from "../../components/drawers/PerformerBatchConfirmDrawer";
import type { PerformerBatchResultView } from "../../components/drawers/PerformerBatchResultDrawer";
import { buildPerformerSceneQueueInput, usePerformerSceneSelection } from "./performerSceneSelection";
import { describePerformerSceneQueueResult } from "../../services/performerSceneQueueResult";

const PerformerBatchConfirmDrawer = lazy(() => import("../../components/drawers/PerformerBatchConfirmDrawer").then((module) => ({ default: module.PerformerBatchConfirmDrawer })));
const PerformerBatchResultDrawer = lazy(() => import("../../components/drawers/PerformerBatchResultDrawer").then((module) => ({ default: module.PerformerBatchResultDrawer })));

export function Component() {
  const { t } = useTranslation();
  const { performerId } = useParams();
  const [params] = useSearchParams();
  const state = parsePerformerSearchParams(params);
  const deferredSearch = useDeferredValue(state.q);
  const deferredSceneSearch = useDeferredValue(state.sceneQ);
  const navigate = useNavigate();
  const location = useLocation();
  const { pushToast, openHelp } = useOutletContext<AppOutletContext>();
  const [pendingSubscription, setPendingSubscription] = useState<string | null>(null);
  const [pendingKeys, setPendingKeys] = useState<string[]>([]);
  const [sceneSelectionPerformerId, setSceneSelectionPerformerId] = useState<string | null>(null);
  const sceneSelectionMode = Boolean(performerId && sceneSelectionPerformerId === performerId);
  const [performerSelectionMode, setPerformerSelectionMode] = useState(false);
  const [selectedPerformerIds, setSelectedPerformerIds] = useState<string[]>([]);
  const [batchConfirm, setBatchConfirm] = useState<{ action: PerformerBatchConfirmAction; ids: string[]; unsubscribedCount?: number; performerName?: string; } | null>(null);
  const [batchResult, setBatchResult] = useState<PerformerBatchResultView | null>(null);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string | null>(null);
  const [reloadingList, setReloadingList] = useState(false);
  useEffect(() => { setSceneSelectionPerformerId(null); setPerformerSelectionMode(false); setSelectedPerformerIds([]); setBatchConfirm(null); }, [performerId]);
  const source = state.source === "stash" ? SceneSourceFilter.Stash : state.source === "stashbox" ? SceneSourceFilter.Stashbox : SceneSourceFilter.All;
  const cast = state.cast === "solo" ? SceneCastFilter.Solo : state.cast === "group" ? SceneCastFilter.Group : SceneCastFilter.All;
  const library = state.library === "in-library" ? LibraryFilter.InLibrary : state.library === "not-in-library" ? LibraryFilter.NotInLibrary : LibraryFilter.All;
  const [{ data: config }] = useQuery({ query: PerformersConfigDocumentDocument, requestPolicy: "cache-and-network" });
  const [{ data: reviewSummary }, refreshReviewSummary] = useQuery({ query: ReleaseReviewSummaryDocument, requestPolicy: "network-only" });

  const subscription = usePerformersWorkspace({ checkPerformerIds: selectedPerformerIds, options: { filter: state.filter.toUpperCase() as PerformerListFilter, sort: state.sort.toUpperCase() as PerformerListSort, direction:state.direction==="asc"?SortDirection.Asc:SortDirection.Desc }, enabled: true, search: deferredSearch || null, page: state.page, pageSize: state.pageSize, performerId: performerId ?? null, performerSceneSearch: deferredSceneSearch || null, performerSceneSource: source, performerSceneCast: cast, performerSceneLibrary: library, performerScenePage: state.scenePage, performerScenePageSize: state.scenePageSize });
  const sceneSelection = usePerformerSceneSelection(performerId ?? null, subscription.performerScenes);
  const toggleSceneSelectionMode = () => {
    if (subscription.queueingPerformerScenes) return;
    if (sceneSelectionMode) sceneSelection.clear();
    setSceneSelectionPerformerId(sceneSelectionMode ? null : performerId ?? null);
  };
  // Subscription events and review mutations invalidate releaseReviews in graphcache.
  // Avoid using an array fallback as an effect dependency when workspace loading fails.
  const update = (patch: Partial<typeof state>) => {
    const next = serializePerformerSearchParams({ ...state, ...patch });
    const base = performerId ? `/performers/${encodeURIComponent(performerId)}` : "/performers";
    navigate(`${base}${next.size ? `?${next}` : ""}`, { replace: true });
  };
  const reload = async () => {
    setReloadingList(true);
    try {
      const results = await subscription.reloadSubscription();
      refreshReviewSummary({ requestPolicy: "network-only" });
      const failure = results.find((result) => result.error)?.error;
      if (failure) pushToast("tone-danger", describeQueryError(failure));
      else { setLastRefreshedAt(new Date().toISOString()); pushToast("tone-success", t("performerRoute.reloaded")); }
    } finally { setReloadingList(false); }
  };
  const toggle = async (performer: { id: string; name: string; subscribed: boolean; }) => {
    setPendingSubscription(performer.id);
    try { const result = performer.subscribed ? await subscription.unsubscribePerformer({ stashPerformerID: performer.id }) : await subscription.subscribePerformer({ stashPerformerID: performer.id }); if (result.error) pushToast("tone-danger", describeQueryError(result.error)); else { pushToast("tone-success", t(performer.subscribed ? "performerRoute.unsubscribed" : "performerRoute.subscribed", { name: performer.name })); } }
    finally { setPendingSubscription(null); }
  };
  const startCheck = async (ids?: string[]) => {
    const result = await subscription.startCheck(ids);
    if (result.error) pushToast("tone-danger", describeQueryError(result.error));
    else if (result.run) pushToast("tone-info", t("subscriptionChecks.started"));
    return !result.error;
  };
  const refreshOne = (performer: { id: string; name: string; subscribed: boolean; }) => {
    if (!performer.subscribed) {
      setBatchConfirm({ action: "refresh", ids: [performer.id], unsubscribedCount: 1, performerName: performer.name });
      return;
    }
    void startCheck([performer.id]);
  };
  const refreshAll = () => startCheck();
  const showPerformerBatchResult = (payload: PerformerBatchResultView | undefined) => {
    if (!payload) { pushToast("tone-danger", t("performerBatch.noResult")); return; }
    if (payload.summary.failedCount || payload.summary.skippedCount) setBatchResult(payload);
    else pushToast("tone-success", t("performerBatch.complete", { count: payload.summary.succeededCount }));
  };
  const batchPayload = (value: any): PerformerBatchResultView | undefined => value ? readFragment(PerformerBatchFieldsFragmentDoc, value) : undefined;
  const runBatchSubscribe = async (ids: string[]) => {
    const result = await subscription.subscribePerformers({ ids });
    if (result.error) { pushToast("tone-danger", describeQueryError(result.error)); return; }
    showPerformerBatchResult(batchPayload(result.data?.subscribePerformers));
    await subscription.reloadStashPerformers();
  };
  const runBatchUnsubscribe = async (ids: string[]) => {
    const result = await subscription.unsubscribePerformers({ ids });
    if (result.error) { pushToast("tone-danger", describeQueryError(result.error)); return; }
    const payload = batchPayload(result.data?.unsubscribePerformers);
    if (payload) {
      const removed = new Set(payload.results.filter((item) => item.status === "SUCCEEDED").map((item) => item.performerId));
      setSelectedPerformerIds((current) => current.filter((id) => !removed.has(id)));
    }
    showPerformerBatchResult(payload);
    setBatchConfirm(null);
    await subscription.reloadStashPerformers();
  };
  const runBatchRefresh = async (ids: string[]) => {
    if (await startCheck(ids)) setBatchConfirm(null);
  };
  const togglePerformerSelection = (id: string) => setSelectedPerformerIds((current) => current.includes(id) ? current.filter((item) => item !== id) : current.length >= 100 ? (pushToast("tone-info", t("performerBatch.limit", { count: 100 })), current) : [...current, id]);
  const selectVisiblePerformers = (ids: string[]) => {
    const merged = [...new Set([...selectedPerformerIds, ...ids])];
    if (merged.length > 100) pushToast("tone-info", t("performerBatch.limit", { count: 100 }));
    setSelectedPerformerIds((current) => mergePerformerSelection(current, ids));
  };
  const queueSelected = async () => {
    if (!performerId || !sceneSelection.selected.size) return;
    const result = await subscription.queuePerformerScenes({ input: buildPerformerSceneQueueInput(performerId, sceneSelection.selected) });
    if (result.error) { pushToast("tone-danger", describeQueryError(result.error)); return; }
    const payload = result.data?.queuePerformerScenes; if (!payload) { pushToast("tone-danger", t("performerRoute.batchNoResult")); return; }
    const { summary, results } = payload;
    pushToast(summary.queuedCount ? (summary.failedCount ? "tone-info" : "tone-success") : summary.failedCount ? "tone-danger" : "tone-info", t("performerRoute.batchSummary", { queued: summary.queuedCount, skipped: summary.skippedCount, failed: summary.failedCount }));
    sceneSelection.applyResults(results);
  };
  const queueOne = async (scene: (typeof subscription.performerScenes)[number]) => {
    if (!performerId || scene.inLibrary || scene.mojiTask || scene.upcomingState || pendingKeys.includes(scene.key)) return;
    setPendingKeys((current) => [...current, scene.key]);
    try { const result = await subscription.queueSinglePerformerScene({ input: { performerId, sceneKeys: [scene.key] } }); if (result.error) { pushToast("tone-danger", describeQueryError(result.error)); return; } const item = result.data?.queuePerformerScenes.results[0]; if (!item) pushToast("tone-danger", t("performerRoute.createNoResult")); else { pushToast(item.status === "QUEUED" ? "tone-success" : item.status === "SKIPPED" ? "tone-info" : "tone-danger", item.status === "QUEUED" ? t("performerRoute.created", { scene: item.resolvedCode || scene.code || scene.title || t("performerRoute.scene") }) : describePerformerSceneQueueResult(item.reasonCode)); if (item.status === "QUEUED") sceneSelection.applyResults([item]); } }
    finally { setPendingKeys((current) => current.filter((key) => key !== scene.key)); }
  };

  return <><PerformersPage
    performerActivities={subscription.performerActivities}
    onOpenActivityHelp={() => openHelp("performer-activity")}
    performerActivityLoading={subscription.performerActivityLoading} performerActivity={subscription.performerActivity} performerActivityError={subscription.performerActivityError} onRefreshActivity={subscription.refreshActivity}
    checkActivity={subscription.checkActivity} checksLoading={subscription.checksLoading} checksError={subscription.checksError} checkStarting={subscription.startingCheck} onRefreshChecks={subscription.refreshChecks}
    sceneSelectionMode={sceneSelectionMode} onToggleSceneSelectionMode={toggleSceneSelectionMode}
    performerSummary={subscription.performerSummary} fetchingPerformerSummary={subscription.loadingPerformerSummary} performerSummaryError={subscription.performerSummaryError ? new Error(describeQueryError(subscription.performerSummaryError)) : null} onRetrySummary={() => subscription.refreshPerformerSummary({ requestPolicy: "network-only" })} performerFilterCounts={subscription.performerFilterCounts} listFilter={state.filter} listSort={state.sort} listDirection={state.direction} onListDirectionChange={direction=>update({direction,page:1})} onClearListFilters={() => update({ q: "", filter: "all", page: 1 })} onListFilterChange={(filter) => update({ filter, page: 1 })} onListSortChange={(sort) => update({ sort, page: 1 })} onRetryDetail={() => subscription.refreshPerformerDetail({ requestPolicy: "network-only" })} onRetryScenes={() => subscription.refreshPerformerScenes({ requestPolicy: "network-only" })} reviewPendingCount={reviewSummary?.releaseReviews?.pendingCount ?? 0} reviewCounts={Object.fromEntries((reviewSummary?.releaseReviews?.performers ?? []).map(actor => [actor.id, actor.pendingCount]))} stashBaseURL={config?.settings.stash.url ?? null} stashPerformerPage={subscription.stashPerformerPage} stashPerformers={subscription.stashPerformers} subscribedPerformers={subscription.subscribedPerformers}
    fetchingStashPerformers={subscription.loadingStashPerformers || reloadingList || deferredSearch !== state.q} fetchingSubscription={subscription.fetchingSubscription} performerDetail={subscription.performerDetail} performerScenePage={subscription.performerScenePage} performerScenes={subscription.performerScenes}
    fetchingPerformerDetail={subscription.loadingPerformerDetail} fetchingPerformerScenes={subscription.loadingPerformerScenes || subscription.refreshingPerformerCache || deferredSceneSearch !== state.sceneQ} refreshingSubscriptionNow={Boolean(subscription.checkActivity?.allRunId)} refreshingList={reloadingList || subscription.loadingStashPerformers} performerBatchPending={subscription.subscribingPerformers || subscription.unsubscribingPerformers || subscription.startingCheck} queueingPerformerScenes={subscription.queueingPerformerScenes}
    subscriptionSearch={state.q} subscriptionPageSize={state.pageSize} selectedPerformerId={performerId ?? null} performerSceneSearch={state.sceneQ} performerSceneSourceFilter={source} performerSceneCastFilter={cast} performerSceneLibraryFilter={library} performerScenePageSize={state.scenePageSize}
    selectedSceneKeys={sceneSelection.selectedKeys} selectedPerformerIds={selectedPerformerIds} performerSelectionMode={performerSelectionMode} lastRefreshedAt={lastRefreshedAt} pendingSceneKeys={pendingKeys} pendingSubscriptionID={pendingSubscription} subscriptionError={subscription.subscriptionError ?? null} stashPerformersError={subscription.stashPerformersError ?? null} performerDetailError={subscription.performerDetailError ?? null} performerScenesError={subscription.performerScenesError ?? null}
    onSearchChange={(q) => update({ q, page: 1 })} onPageSizeChange={(pageSize) => update({ pageSize, page: 1 })} onReload={() => void reload()} onRefreshAll={() => void refreshAll()} onTogglePerformerSelectionMode={() => { if (performerSelectionMode) setSelectedPerformerIds([]); setPerformerSelectionMode((current) => !current); }} onTogglePerformerSelection={togglePerformerSelection} onSelectVisiblePerformers={selectVisiblePerformers} onClearPerformerSelection={() => setSelectedPerformerIds([])} onBatchSubscribePerformers={(ids) => void runBatchSubscribe(ids)} onBatchUnsubscribePerformers={(ids) => setBatchConfirm({ action: "unsubscribe", ids })} onBatchRefreshPerformers={(ids) => setBatchConfirm({ action: "refresh", ids, unsubscribedCount: ids.filter(id => !subscription.subscribedPerformers.some(item => item.performer.id === id)).length })} onToggle={(p) => void toggle(p)} onRefreshOne={(p) => void refreshOne(p)}
    onPageChange={(page) => update({ page })}
    onOpenPerformer={(id) => { const next = serializePerformerSearchParams(state); navigate(`/performers/${encodeURIComponent(id)}${next.size ? `?${next}` : ""}`, { state: { backgroundLocation: location } }); }}
    onOpenTask={(id) => navigate(taskHref(location, id), { preventScrollReset: true })} onBackToList={() => { const next = serializePerformerSearchParams({ ...state, sceneQ: "", source: "all", cast: "all", library: "all", scenePage: 1, scenePageSize: 24 }); navigate(`/performers${next.size ? `?${next}` : ""}`); }}
    onPerformerSceneSearchChange={(sceneQ) => update({ sceneQ, scenePage: 1 })} onPerformerSceneSourceChange={(value) => update({ source: value === SceneSourceFilter.Stash ? "stash" : value === SceneSourceFilter.Stashbox ? "stashbox" : "all", scenePage: 1 })}
    onPerformerSceneCastChange={value => update({ cast: value === SceneCastFilter.Solo ? "solo" : value === SceneCastFilter.Group ? "group" : "all", scenePage: 1 })}
    onPerformerSceneLibraryChange={(value) => update({ library: value === LibraryFilter.InLibrary ? "in-library" : value === LibraryFilter.NotInLibrary ? "not-in-library" : "all", scenePage: 1 })} onPerformerScenePageSizeChange={(scenePageSize) => update({ scenePageSize, scenePage: 1 })}
    onPerformerScenePageChange={scenePage => update({ scenePage })}
    onToggleSceneSelection={sceneSelection.toggle} onSelectCurrentScenePage={sceneSelection.addVisible} onClearSceneSelection={sceneSelection.clear}
    onQueueSelectedScenes={() => void queueSelected()} onQueueScene={(scene) => void queueOne(scene)} />
    {batchConfirm ? <Drawer visibleDrawer={batchConfirm.action === "refresh" ? "confirm" : "performer-batch-confirm"} closing={false} title={t(batchConfirm.action === "refresh" ? "performerBatch.confirm.checkTitle" : "performerBatch.confirmTitle")} closeDisabled={Boolean(subscription.unsubscribingPerformers || subscription.startingCheck)} onClose={() => { if (!(subscription.unsubscribingPerformers || subscription.startingCheck)) setBatchConfirm(null); }}><Suspense fallback={null}><PerformerBatchConfirmDrawer action={batchConfirm.action} count={batchConfirm.ids.length} unsubscribedCount={batchConfirm.unsubscribedCount} performerName={batchConfirm.performerName} pending={subscription.unsubscribingPerformers || subscription.startingCheck} onConfirm={() => batchConfirm.action === "unsubscribe" ? void runBatchUnsubscribe(batchConfirm.ids) : void runBatchRefresh(batchConfirm.ids)} onCancel={() => setBatchConfirm(null)} /></Suspense></Drawer> : null}
    {batchResult ? <Drawer visibleDrawer="performer-batch-result" closing={false} title={t("performerBatch.resultTitle")} onClose={() => setBatchResult(null)}><Suspense fallback={null}><PerformerBatchResultDrawer payload={batchResult} /></Suspense></Drawer> : null}
  </>;
}
