import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBell,
  faBinoculars,
  faClipboardQuestion,
  faClockRotateLeft,
  faHeart,
  faRotate,
  faTriangleExclamation,
  faUsers,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { lazy, Suspense, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useOutletContext, useParams, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import {
  buildPerformerSceneQueueInput,
  usePerformerSceneSelection,
} from "./performerSceneSelection";
import { parsePerformerSearchParams, serializePerformerSearchParams } from "../searchParams";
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
  formatRelativeCompact,
  mergePerformerSelection,
  performerBatchEligibility,
  performerInitials,
  performerThumbnailURL,
  stashPerformerURL,
} from "../../utils";
import { ActivityLevelIcons } from "../../components/performers/ActivityLevelIcons";
import { LoadingBar, LoadingState } from "../../components/common/LoadingState";
import { SortDirectionButton } from "../../components/common/MediaPrimitives";
import { WorkspacePagination } from "../../components/common/WorkspacePagination";
import { PerformerDetailView } from "../../components/performers/PerformerDetailView";
import { StatusFilterGroup } from "../../components/common/StatusFilterGroup";
import { WorkspaceShell } from "../../components/layout/WorkspaceShell";
import type { AppOutletContext } from "../AppLayout";
import { useShellSummary } from "../ShellSummaryContext";

const PerformerBatchResultDrawer = lazy(() =>
  import("../../components/drawers/PerformerBatchResultDrawer").then((m) => ({
    default: m.PerformerBatchResultDrawer,
  })),
);

type PerformerConfirmState = {
  readonly action: "unsubscribe" | "refresh" | "refreshAll";
  readonly ids: string[];
  readonly unsubscribedCount?: number;
  readonly performerName?: string;
  readonly totalCount?: number;
};

function PerformerConfirmModal({
  confirm,
  pending,
  onConfirm,
  onClose,
}: {
  readonly confirm: PerformerConfirmState | null;
  readonly pending: boolean;
  readonly onConfirm: () => void;
  readonly onClose: () => void;
}) {
  const { t } = useTranslation();

  useEffect(() => {
    if (!confirm) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pending) {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirm, pending, onClose]);

  if (!confirm) return null;

  const isRefresh = confirm.action === "refresh" || confirm.action === "refreshAll";
  const isRefreshAll = confirm.action === "refreshAll";
  const count = isRefreshAll ? (confirm.totalCount ?? 0) : confirm.ids.length;
  const heading = isRefreshAll
    ? count > 0
      ? t("performerBatch.confirm.refresh.title", { count })
      : t("performerUi.checkAll")
    : confirm.action === "refresh" && confirm.performerName
      ? t("performerBatch.confirm.checkName", { name: confirm.performerName })
      : t(`performerBatch.confirm.${confirm.action}.title`, { count });
  const detailText = isRefreshAll
    ? t("performerUi.checkAllHelp")
    : t(`performerBatch.confirm.${confirm.action}.detail`, { count });

  return (
    <div
      className="v2-modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !pending) onClose();
      }}
    >
      <div
        className="v2-confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="v2-performer-confirm-title"
      >
        <div className="v2-confirm-dialog__head">
          <div className="v2-confirm-dialog__title-row">
            <span
              className={`v2-confirm-dialog__icon${isRefresh ? " is-warning" : " is-danger"}`}
              aria-hidden="true"
            >
              <FontAwesomeIcon icon={faTriangleExclamation} />
            </span>
            <h3 id="v2-performer-confirm-title" className="v2-confirm-dialog__title">
              {t(isRefresh ? "performerBatch.confirm.checkTitle" : "performerBatch.confirmTitle")}
            </h3>
          </div>
          <button
            type="button"
            className="v2-btn v2-btn--ghost v2-btn--sm v2-btn--icon"
            disabled={pending}
            aria-label={t("performerBatch.cancel")}
            onClick={onClose}
          >
            <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
          </button>
        </div>

        <div className="v2-confirm-dialog__body">
          <div className="v2-confirm-dialog__heading">{heading}</div>
          <p className="v2-confirm-dialog__desc">{detailText}</p>
          {isRefresh && (confirm.unsubscribedCount ?? 0) > 0 ? (
            <p className="v2-confirm-dialog__note">
              {t("performerBatch.confirm.unsubscribed", { count: confirm.unsubscribedCount })}
            </p>
          ) : null}
        </div>

        <div className="v2-confirm-dialog__foot">
          <button type="button" className="v2-btn" disabled={pending} onClick={onClose}>
            {t("performerBatch.cancel")}
          </button>
          <button
            type="button"
            className={`v2-btn ${isRefresh ? "v2-btn--primary" : "v2-btn--danger"}`}
            disabled={pending}
            onClick={onConfirm}
          >
            {pending
              ? t("performerBatch.processing")
              : t(isRefresh ? "performerBatch.confirm.checkAction" : "performerBatch.confirmAction")}
          </button>
        </div>
      </div>
    </div>
  );
}

const FILTER_TABS = [
  { id: "all", key: "performerWorkspace.filters.all", icon: faUsers },
  { id: "subscribed", key: "performerWorkspace.filters.subscribed", icon: faBell },
  { id: "favorite", key: "performerWorkspace.filters.favorite", icon: faHeart },
  { id: "review", key: "performerWorkspace.filters.review", icon: faClipboardQuestion },
  { id: "error", key: "performerWorkspace.filters.error", icon: faTriangleExclamation },
] as const;

export function Component() {
  useAppTimezone();
  const { t } = useTranslation();
  const { performerId } = useParams();
  const location = useLocation();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { pushToast } = useOutletContext<AppOutletContext>();
  const { openCheckHistory } = useShellSummary();

  const state = parsePerformerSearchParams(params);
  const deferredSearch = useDeferredValue(state.q);
  const deferredSceneSearch = useDeferredValue(state.sceneQ);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchConfirm, setBatchConfirm] = useState<PerformerConfirmState | null>(null);
  const [batchResult, setBatchResult] = useState<PerformerBatchResultView | null>(null);
  const [pendingSubscription, setPendingSubscription] = useState<string | null>(null);
  const [pendingSceneKeys, setPendingSceneKeys] = useState<string[]>([]);
  const [reloadingList, setReloadingList] = useState(false);

  useEffect(() => {
    setSelectedIds([]);
    setBatchConfirm(null);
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
      return false;
    }
    if (result.run) {
      pushToast("tone-info", t("subscriptionChecks.started"));
      openCheckHistory(result.run.id);
    }
    return true;
  };

  const requestCheckOne = (performer: { id: string; name: string; subscribed: boolean }) => {
    if (!performer.subscribed) {
      setBatchConfirm({
        action: "refresh",
        ids: [performer.id],
        unsubscribedCount: 1,
        performerName: performer.name,
      });
      return;
    }
    void startCheck([performer.id]);
  };

  const requestBatchRefresh = (ids: string[]) => {
    if (!ids.length) return;
    const unsubscribedCount = ids.filter((id) => !subscribedById.has(id)).length;
    setBatchConfirm({
      action: "refresh",
      ids,
      unsubscribedCount,
    });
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
    setBatchConfirm(null);
    await workspace.reloadStashPerformers();
  };

  const confirmPendingAction = async () => {
    if (!batchConfirm) return;
    if (batchConfirm.action === "unsubscribe") {
      await runBatchUnsubscribe(batchConfirm.ids);
    } else if (batchConfirm.action === "refreshAll") {
      const ok = await startCheck();
      if (ok) setBatchConfirm(null);
    } else {
      const ok = await startCheck(batchConfirm.ids);
      if (ok) setBatchConfirm(null);
    }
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

  const confirmPending = Boolean(workspace.unsubscribingPerformers || workspace.startingCheck);

  if (performerId) {
    const detail = workspace.performerDetail;
    const fallbackPerformer =
      workspace.stashPerformers.find((entry) => entry.id === performerId) ??
      subscribedById.get(performerId)?.performer ??
      null;
    const activePerformer = detail?.performer ?? fallbackPerformer;
    const sub = activePerformer ? (subscribedById.get(activePerformer.id) ?? null) : null;
    return (
      <>
        <PerformerDetailView
        performerDetail={detail}
        fallbackPerformer={fallbackPerformer}
        performerSummary={workspace.fetchingPerformerSummary ? null : workspace.performerSummary}
        performerSubscription={sub}
        performerActivity={
          workspace.performerActivity ??
          (activePerformer ? (activityById.get(activePerformer.id) ?? null) : null)
        }
        performerActivityError={workspace.performerActivityError}
        checkActivity={workspace.checkActivity}
        checksLoading={workspace.checksLoading}
        checksError={workspace.checksError}
        checkStarting={workspace.startingCheck}
        stashBaseURL={stashBaseURL}
        reviewCount={
          activePerformer
            ? (reviewCounts[activePerformer.id] ?? sub?.reviewReleaseCount ?? 0)
            : 0
        }
        pendingSubscription={Boolean(
          activePerformer && pendingSubscription === activePerformer.id,
        )}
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
          if (activePerformer) void toggleSubscribe(activePerformer);
        }}
        onCheckOne={() => {
          if (activePerformer) requestCheckOne(activePerformer);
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
      <PerformerConfirmModal
        confirm={batchConfirm}
        pending={confirmPending}
        onConfirm={() => void confirmPendingAction()}
        onClose={() => setBatchConfirm(null)}
      />
      </>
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
    <>
      <WorkspaceShell
        headerLeft={
          <StatusFilterGroup
            kind="performers"
            value={state.filter}
            loading={workspace.loadingStashPerformers}
            silentAfterLoad
            onChange={(nextFilter) => update({ filter: nextFilter as typeof state.filter, page: 1 })}
            items={FILTER_TABS.map((tab) => ({
              id: tab.id,
              label: t(tab.key),
              icon: tab.icon,
              count: countMap[tab.id],
            }))}
          />
        }
        headerRight={
          <div className="v2-toolbar-inline">
            <button
              type="button"
              className="v2-btn v2-btn--primary"
              title={t("v2.console.checkAll")}
              aria-busy={Boolean(workspace.checkActivity?.allRunId || workspace.startingCheck)}
              disabled={Boolean(
                workspace.checkActivity?.allRunId ||
                  workspace.startingCheck ||
                  workspace.checksLoading,
              )}
              onClick={() =>
                setBatchConfirm({
                  action: "refreshAll",
                  ids: [],
                  totalCount: filterCounts?.subscribed ?? workspace.subscribedPerformers.length,
                })
              }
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
              className="v2-btn"
              title={t("performerActivity.recentRuns")}
              onClick={() => openCheckHistory(null)}
            >
              <FontAwesomeIcon icon={faClockRotateLeft} aria-hidden="true" />
              <span>{t("performerActivity.recentRuns")}</span>
              {workspace.checkActivity?.activeCount ? (
                <span className="v2-mono">({workspace.checkActivity.activeCount})</span>
              ) : null}
            </button>
            <button
              type="button"
              className="v2-btn v2-btn--icon"
              aria-label={t("common.refresh")}
              title={t("common.refresh")}
              disabled={reloadingList || workspace.loadingStashPerformers}
              onClick={() => void handleReload()}
            >
              <FontAwesomeIcon icon={faRotate} aria-hidden="true" />
            </button>
          </div>
        }
        toolbar={
          <div className="v2-toolbar-row">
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
            <SortDirectionButton
              direction={state.direction}
              onToggle={() =>
                update({ direction: state.direction === "asc" ? "desc" : "asc", page: 1 })
              }
            />
            <button
              type="button"
              className="v2-btn"
              disabled={batchBusy || workspace.stashPerformers.length === 0}
              onClick={selectVisible}
            >
              {t("v2.common.selectPageCount", { count: workspace.stashPerformers.length })}
            </button>
          </div>
        }
        error={workspace.stashPerformersError ? describeQueryError(workspace.stashPerformersError) : null}
        onRetry={() => void handleReload()}
        pagination={
          <WorkspacePagination
            label={t("v2.nav.performers")}
            page={workspace.stashPerformerPage?.page ?? state.page}
            pageSize={state.pageSize}
            totalPages={workspace.stashPerformerPage?.totalPages ?? null}
            totalCount={workspace.stashPerformerPage?.totalCount ?? null}
            loading={workspace.loadingStashPerformers}
            onPageChange={(page) => update({ page })}
            onPageSizeChange={(pageSize) => update({ pageSize, page: 1 })}
          />
        }
        batchBar={
          selectedIds.length > 0 ? (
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
                    onClick={() =>
                      setBatchConfirm({ action: "unsubscribe", ids: subscribedIDs })
                    }
                  >
                    <FontAwesomeIcon icon={faBell} aria-hidden="true" />
                    <span>{t("performerUi.removeSubscription")} ({subscribedIDs.length})</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  className="v2-btn v2-btn--sm"
                  disabled={batchBusy}
                  onClick={() => requestBatchRefresh(selectedIds)}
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
          ) : null
        }
      >
        <section className="v2-panel" aria-busy={workspace.loadingStashPerformers}>
          <LoadingBar
            active={workspace.loadingStashPerformers && workspace.stashPerformers.length > 0}
          />
          {workspace.loadingStashPerformers && workspace.stashPerformers.length === 0 ? (
            <LoadingState />
          ) : !workspace.stashPerformersError && workspace.stashPerformers.length === 0 ? (
            <div style={{ padding: 28, color: "var(--v2-secondary)" }}>
              <div style={{ fontWeight: 600, color: "var(--v2-ink)", marginBottom: 4 }}>
                {t("performerUi.noPerformers")}
              </div>
              <div>{t("performerUi.noPerformersDetail")}</div>
            </div>
          ) : workspace.stashPerformers.length > 0 ? (
            <div style={{ padding: 16 }}>
              <div className="v2-portrait-grid">
                {workspace.stashPerformers.map((performer) => {
                  const sub = subscribedById.get(performer.id) ?? null;
                  const activity = activityById.get(performer.id);
                  const rank = activityRankForDisplay(activity);
                  const revCount = reviewCounts[performer.id] ?? 0;
                  const checkRun = performerCheckRun(workspace.checkActivity, performer.id);
                  const thumb = performerThumbnailURL(performer.imagePath, stashBaseURL);
                  const stashActorUrl = stashPerformerURL(performer.id, stashBaseURL);
                  const isSelected = selectedIds.includes(performer.id);
                  const checkDisabled =
                    pendingSubscription === performer.id ||
                    Boolean(
                      checkRun ||
                        workspace.checkActivity?.allRunId ||
                        workspace.startingCheck ||
                        workspace.checksLoading,
                    );
                  const lastCheckedRel = sub?.lastCheckedAt
                    ? formatRelative(sub.lastCheckedAt)
                    : null;
                  const lastCheckedShort = sub?.lastCheckedAt
                    ? formatRelativeCompact(sub.lastCheckedAt)
                    : null;
                  const checkTooltip = t("v2.performers.checkNowTip", {
                    last: lastCheckedRel ?? t("performerUi.neverChecked"),
                  });
                  const rankTitle = rank
                    ? t("performerActivity.rankLabel", { rank })
                    : t("performerActivity.cardUnknown");
                  const subscribeLabel = t(
                    performer.subscribed
                      ? "performerUi.unsubscribeName"
                      : "performerUi.subscribeName",
                    { name: performer.name },
                  );

                  const detailHref = (() => {
                    const next = serializePerformerSearchParams(state);
                    return `/performers/${encodeURIComponent(performer.id)}${next.size ? `?${next}` : ""}`;
                  })();

                  return (
                    <article
                      key={performer.id}
                      className={`v2-media-card v2-performer-card${isSelected ? " is-selected" : ""}`}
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
                          {sub?.lastError ? (
                            <span
                              className="v2-performer-card__error-dot"
                              title={sub.lastError}
                              aria-label={t("performerUi.failed")}
                            />
                          ) : null}
                        </div>

                        {/* Borderless Subscribe bell button in top-right (gray unsubscribed, yellow subscribed) */}
                        <div className="v2-media-card__overlay-tr">
                          <button
                            type="button"
                            className={`v2-performer-bell-btn${performer.subscribed ? " is-subscribed" : ""}`}
                            disabled={pendingSubscription === performer.id}
                            aria-pressed={performer.subscribed}
                            aria-label={subscribeLabel}
                            title={subscribeLabel}
                            onClick={() => void toggleSubscribe(performer)}
                          >
                            <FontAwesomeIcon icon={faBell} aria-hidden="true" />
                          </button>
                        </div>

                        {/* Pending review badge/button in bottom-right of cover */}
                        {revCount > 0 ? (
                          <div className="v2-media-card__overlay-br">
                            <Link
                              className="v2-performer-review-pill"
                              to={`/reviews?performer=${encodeURIComponent(performer.id)}`}
                              aria-label={t("releaseReview.actorEntry", { count: revCount })}
                              title={t("releaseReview.actorEntry", { count: revCount })}
                            >
                              <FontAwesomeIcon icon={faClipboardQuestion} aria-hidden="true" />
                              <span className="v2-mono">{revCount}</span>
                            </Link>
                          </div>
                        ) : null}
                      </div>

                      <div className="v2-performer-card__body">
                        <div className="v2-performer-card__name-row">
                          <Link
                            to={detailHref}
                            className={`v2-performer-name${performer.favorite ? " is-favorite" : ""}`}
                            title={
                              performer.favorite
                                ? `${performer.name} · ${t("performerUi.favorite")}`
                                : performer.name
                            }
                          >
                            <span className="v2-performer-name__text">{performer.name}</span>
                            {performer.favorite ? (
                              <FontAwesomeIcon
                                icon={faHeart}
                                className="v2-performer-name__heart"
                                aria-label={t("performerUi.favorite")}
                              />
                            ) : null}
                          </Link>

                          <button
                            type="button"
                            className="v2-performer-check-btn"
                            disabled={checkDisabled}
                            aria-busy={Boolean(checkRun || workspace.startingCheck)}
                            aria-label={t("performerUi.checkName", { name: performer.name })}
                            title={checkTooltip}
                            onClick={() => requestCheckOne(performer)}
                          >
                            <FontAwesomeIcon icon={faBinoculars} aria-hidden="true" />
                            {checkRun ? (
                              <span className="v2-mono v2-performer-check-btn__time">
                                {t(`subscriptionChecks.itemStates.${checkRun.status}`)}
                              </span>
                            ) : lastCheckedShort ? (
                              <span className="v2-mono v2-performer-check-btn__time">
                                {lastCheckedShort}
                              </span>
                            ) : null}
                          </button>
                        </div>

                        <div
                          className="v2-performer-card__alias"
                          title={performer.aliasList.length > 0 ? performer.aliasList.join(" / ") : undefined}
                        >
                          {performer.aliasList.length > 0 ? performer.aliasList.join(" / ") : "\u00A0"}
                        </div>

                        <div className="v2-performer-card__meta-row">
                          <div className="v2-activity-flames">
                            <ActivityLevelIcons
                              rank={rank}
                              label={rankTitle}
                              title={rankTitle}
                              crossedOut={rank === 0}
                            />
                          </div>
                          {stashActorUrl ? (
                            <a
                              className="v2-performer-scenes-link v2-mono"
                              href={stashActorUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={t("v2.performers.openInStash", { count: performer.sceneCount })}
                              aria-label={t("v2.performers.openInStash", { count: performer.sceneCount })}
                            >
                              {performer.sceneCount} {t("v2.performers.scenesUnit")}
                            </a>
                          ) : (
                            <span className="v2-performer-scenes-link v2-mono">
                              {performer.sceneCount} {t("v2.performers.scenesUnit")}
                            </span>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ) : null}
        </section>
      </WorkspaceShell>

      <PerformerConfirmModal
        confirm={batchConfirm}
        pending={confirmPending}
        onConfirm={() => void confirmPendingAction()}
        onClose={() => setBatchConfirm(null)}
      />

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
    </>
  );
}
