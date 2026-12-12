import { taskHref } from "../tasks/taskLocation";
import { LoadingContent } from "../common/LoadingContent";
import { useReviewSearchParams } from "./reviewLocation";
import { useAppTimezone } from "../../hooks/useAppTimezone";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router";
import { useMutation } from "urql";
import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import { useTranslation } from "react-i18next";
import {
  faClipboardQuestion,
  faRotateRight,
  faClockRotateLeft,
} from "@fortawesome/free-solid-svg-icons";
import { FilterCountHeading } from "../../components/layout/FilterCountHeading";
import { WorkspaceToolbar } from "../../components/common/workspace-toolbar/WorkspaceToolbar";
import { workspaceToolbarIcons as icons } from "../../components/common/workspace-toolbar/icons";
import { sortDirectionAction } from "../../components/common/workspace-toolbar/sortDirection";
import { Pagination } from "../../components/common/pagination/Pagination";
import { Drawer } from "../../components/layout/Drawer";
import { ReviewFilmDetail } from "./ReviewFilmDetail";
import { ReviewFilmCard } from "./ReviewFilmCard";
import {
  canReviewInView,
  canSelectReview,
  type ReviewFilm,
} from "../../components/reviews/reviewActions";
import {
  ProcessReleaseReviewsDocument,
  ReleaseReviewsDocument,
  ReleaseReviewAction,
  ReleaseReviewStatus,
  ReleaseReviewView,
  ReleaseReviewSort,
  SortDirection,
} from "../../graphql/generated/graphql";
import { usePerformerSubscriptionEvents } from "../../hooks/usePerformerSubscriptionEvents";
import { useTaskEvents } from "../../hooks/useTaskEvents";
import { describeQueryError } from "../../services/queryError";
import { PAGE_SIZE_OPTIONS } from "../../constants";
import type { AppOutletContext } from "../../app/AppLayout";
import "../../styles/release-review.scss";

const reasons = [
  "solo_behavior_review",
  "group_behavior_review",
  "compilation_behavior_review",
  "vr_behavior_review",
  "metadata_unknown_review",
  "release_date_unknown_review",
  "release_date_out_of_range_review",
];
export function ReleaseReviewWorkbench({
  pushToast,
  onClose,
}: Pick<AppOutletContext, "pushToast"> & { onClose: () => void }) {
  useAppTimezone();
  const { t } = useTranslation();
  const navigate = useNavigate(),
    location = useLocation();
  const [params, setParams] = useReviewSearchParams();
  const search = params.get("q") ?? "";
  const deferredSearch = useDeferredValue(search);
  const view = [
    ReleaseReviewView.Pending,
    ReleaseReviewView.Retry,
    ReleaseReviewView.History,
  ].includes(params.get("view") as ReleaseReviewView)
    ? (params.get("view") as ReleaseReviewView)
    : ReleaseReviewView.Pending;
  const performerIds = params.getAll("performer");
  const reason = params.get("reason") || null;
  const page = Math.max(1, Number(params.get("page")) || 1),
    size = Number(params.get("pageSize"));
  const pageSize = PAGE_SIZE_OPTIONS.includes(
    size as (typeof PAGE_SIZE_OPTIONS)[number],
  )
    ? size
    : 24;
  const sort = Object.values(ReleaseReviewSort).includes(
    params.get("sort") as ReleaseReviewSort,
  )
    ? (params.get("sort") as ReleaseReviewSort)
    : ReleaseReviewSort.Seen;
  const direction =
    params.get("direction") === "ASC" ? SortDirection.Asc : SortDirection.Desc;
  const film = params.get("film");
  const change = (updates: Record<string, string | string[]>) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (!("page" in updates) && !("film" in updates)) next.delete("page");
      for (const [key, value] of Object.entries(updates)) {
        next.delete(key);
        for (const item of Array.isArray(value) ? value : [value])
          if (item) next.append(key, item);
      }
      return next;
    });
  const [{ data, fetching, error }, reload] = useQuery({
    query: ReleaseReviewsDocument,
    variables: {
      input: {
        search: deferredSearch || null,
        performerIds,
        status: ReleaseReviewStatus.All,
        view,
        reason,
        page,
        pageSize,
        sort,
        direction,
      },
    },
    requestPolicy: "cache-and-network",
  });
  const [detail, reloadDetail] = useQuery({
    query: ReleaseReviewsDocument,
    variables: {
      input: {
        key: film,
        status: ReleaseReviewStatus.All,
        view: ReleaseReviewView.All,
        page: 1,
        pageSize: 1,
      },
    },
    pause: !film,
    requestPolicy: "network-only",
  });
  const [mutation, process] = useMutation(ProcessReleaseReviewsDocument);
  const pendingKeysRef = useRef(new Set<string>());
  const batchBusyRef = useRef(false);
  const [pendingKeys, setPendingKeys] = useState<Set<string>>(() => new Set());
  const [batchBusy, setBatchBusy] = useState(false);
  const [selecting, setSelecting] = useState(false),
    [selected, setSelected] = useState(new Map<string, ReviewFilm>());
  const [dismissed, setDismissed] = useState<
    Map<string, { fromView: ReleaseReviewView; toView: ReleaseReviewView }>
  >(() => new Map());
  const [patched, setPatched] = useState<Map<string, ReviewFilm>>(
    () => new Map(),
  );
  const queryScope = JSON.stringify({
    search: deferredSearch || null,
    performerIds,
    view,
    reason,
    page,
    pageSize,
    sort,
    direction,
  });
  const scopeRef = useRef(queryScope);
  scopeRef.current = queryScope;
  useEffect(() => {
    setDismissed((current) => (current.size ? new Map() : current));
    setPatched((current) => (current.size ? new Map() : current));
  }, [queryScope]);
  const listLoading = fetching || search !== deferredSearch;
  const connection = data?.releaseReviews;
  useEffect(() => {
    if (!connection) return;
    const itemMap = new Map(connection.items.map((item) => [item.key, item]));
    setDismissed((current) => {
      if (!current.size) return current;
      let changed = false;
      const next = new Map(current);
      for (const [key, entry] of current) {
        if (entry.fromView === view && !itemMap.has(key)) {
          next.delete(key);
          changed = true;
        }
      }
      return changed ? next : current;
    });
    setPatched((current) => {
      if (!current.size) return current;
      let changed = false;
      const next = new Map(current);
      for (const [key, patch] of current) {
        const fresh = itemMap.get(key);
        if (
          !fresh ||
          (fresh.status === patch.status &&
            fresh.error === patch.error &&
            fresh.taskId === patch.taskId)
        ) {
          next.delete(key);
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [connection, view]);
  const rawItems = connection?.items ?? [];
  const items = useMemo(
    () =>
      rawItems
        .filter((item) => !dismissed.has(item.key))
        .map((item) => patched.get(item.key) ?? item),
    [rawItems, dismissed, patched],
  );
  const counts = useMemo(() => {
    let pendingDelta = 0,
      failedDelta = 0,
      historyDelta = 0,
      currentViewDismissed = 0;
    for (const { fromView, toView } of dismissed.values()) {
      if (fromView === view) currentViewDismissed++;
      if (fromView === ReleaseReviewView.Pending) pendingDelta--;
      else if (fromView === ReleaseReviewView.Retry) failedDelta--;
      else if (fromView === ReleaseReviewView.History) historyDelta--;
      if (toView === ReleaseReviewView.Pending) pendingDelta++;
      else if (toView === ReleaseReviewView.Retry) failedDelta++;
      else if (toView === ReleaseReviewView.History) historyDelta++;
    }
    return {
      pendingCount:
        connection?.pendingCount !== undefined
          ? Math.max(0, connection.pendingCount + pendingDelta)
          : undefined,
      failedCount:
        connection?.failedCount !== undefined
          ? Math.max(0, connection.failedCount + failedDelta)
          : undefined,
      historyCount:
        connection?.historyCount !== undefined
          ? Math.max(0, connection.historyCount + historyDelta)
          : undefined,
      totalCount:
        connection?.totalCount !== undefined
          ? Math.max(0, connection.totalCount - currentViewDismissed)
          : null,
    };
  }, [connection, dismissed, view]);
  const busy = batchBusy;
  const hasActiveFilters = Boolean(search.trim() || performerIds.length || reason);
  const activeRawFilm =
    detail.data?.releaseReviews.items.find((item) => item.key === film) ??
    rawItems.find((item) => item.key === film);
  const activeFilm = activeRawFilm
    ? (patched.get(activeRawFilm.key) ?? activeRawFilm)
    : undefined;
  const read = useCallback((silent: boolean) => {
    reload({ requestPolicy: "network-only", silent });
    if (film) reloadDetail({ requestPolicy: "network-only", silent });
  }, [reload, reloadDetail, film]);
  const refresh = useCallback(() => {
    setDismissed((current) => (current.size ? new Map() : current));
    setPatched((current) => (current.size ? new Map() : current));
    read(false);
  }, [read]);
  const refreshSilently = useCallback(() => read(true), [read]);
  useEffect(() => {
    if (!listLoading && !fetching && connection && page > 1 && items.length === 0) {
      const targetPage = Math.max(1, Math.min(page - 1, connection.totalPages || page - 1));
      change({ page: String(targetPage) });
    }
  }, [listLoading, fetching, connection, page, items.length]);
  const events = usePerformerSubscriptionEvents({
    enabled: true,
    onRefresh: refreshSilently,
  });
  useEffect(() => {
    if (!events.event) return;
    const timer = window.setTimeout(refreshSilently, 200);
    return () => window.clearTimeout(timer);
  }, [events.event, refreshSilently]);
  useTaskEvents({
    onEvent: (event) => {
      if (event.type === "CREATED") refreshSilently();
    },
    onReconnect: refreshSilently,
    onSequenceGap: refreshSilently,
  });
  useEffect(() => {
    const visible = () => {
      if (document.visibilityState === "visible") refreshSilently();
    };
    document.addEventListener("visibilitychange", visible);
    return () => document.removeEventListener("visibilitychange", visible);
  }, [refreshSilently]);
  useEffect(() => {
    if (!connection) return;
    setSelected((current) => {
      let changed = false;
      const next = new Map(current);
      for (const item of connection.items) {
        const previous = current.get(item.key);
        if (
          previous &&
          (previous.status !== item.status ||
            previous.taskId !== item.taskId ||
            previous.error !== item.error)
        ) {
          next.set(item.key, item);
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [connection]);
  const toggle = (item: ReviewFilm) =>
    setSelected((current) => {
      const next = new Map(current);
      if (next.has(item.key)) next.delete(item.key);
      else if (next.size < 100) next.set(item.key, item);
      else pushToast("tone-info", t("releaseReview.limit"));
      return next;
    });
  const selectPage = () =>
    setSelected((current) => {
      const next = new Map(current);
      for (const item of items) {
        if (next.size >= 100) break;
        if (canSelectReview(item)) next.set(item.key, item);
      }
      return next;
    });
  const eligible = (action: ReleaseReviewAction) =>
    [...selected.values()]
      .filter((item) => canReviewInView(item, action, view))
      .map((item) => item.key);
  const run = async (
    keys: string[],
    action: ReleaseReviewAction,
    isBatch = false,
  ) => {
    if (!keys.length) return;
    if (isBatch) {
      if (batchBusyRef.current || pendingKeysRef.current.size > 0) return;
      batchBusyRef.current = true;
      setBatchBusy(true);
    } else if (batchBusyRef.current || keys.some((key) => pendingKeysRef.current.has(key))) {
      return;
    }
    for (const key of keys) pendingKeysRef.current.add(key);
    setPendingKeys(new Set(pendingKeysRef.current));
    const requestScope = scopeRef.current;
    const requestView = view;
    const itemSnapshots = new Map<string, ReviewFilm>(
      [...items, ...(activeFilm ? [activeFilm] : [])].map((entry) => [
        entry.key,
        entry,
      ]),
    );
    try {
      const response = await process({ input: { keys, action } });
      if (response.error) {
        pushToast("tone-danger", describeQueryError(response.error));
        return;
      }
      const payload = response.data?.processReleaseReviews;
      if (!payload) {
        pushToast("tone-danger", t("releaseReview.noResult"));
        return;
      }
      pushToast(
        payload.failedCount
          ? "tone-danger"
          : payload.skippedCount
            ? "tone-info"
            : "tone-success",
        t("releaseReview.resultSummary", {
          succeeded: payload.succeededCount,
          skipped: payload.skippedCount,
          failed: payload.failedCount,
        }),
      );
      if (scopeRef.current === requestScope) {
        const toView =
          requestView === ReleaseReviewView.History
            ? ReleaseReviewView.Pending
            : ReleaseReviewView.History;
        const succeededKeys = new Set<string>();
        const patchEntries = new Map<string, ReviewFilm>();
        for (const result of payload.results) {
          if (result.outcome === "SUCCEEDED") {
            succeededKeys.add(result.key);
          } else if (result.release) {
            const snapshot = itemSnapshots.get(result.key);
            if (snapshot)
              patchEntries.set(result.key, { ...snapshot, ...result.release });
          }
        }
        if (succeededKeys.size) {
          setDismissed((current) => {
            const next = new Map(current);
            for (const key of succeededKeys)
              next.set(key, { fromView: requestView, toView });
            return next;
          });
        }
        if (succeededKeys.size || patchEntries.size) {
          setPatched((current) => {
            const next = new Map(current);
            for (const key of succeededKeys) next.delete(key);
            for (const [key, patch] of patchEntries) next.set(key, patch);
            return next;
          });
        }
      }
      setSelected((current) => {
        const next = new Map(current);
        for (const item of payload.results) {
          if (item.outcome === "SUCCEEDED") next.delete(item.key);
          else if (item.release && next.has(item.key))
            next.set(item.key, { ...next.get(item.key)!, ...item.release });
        }
        return next;
      });
    } finally {
      for (const key of keys) pendingKeysRef.current.delete(key);
      setPendingKeys(new Set(pendingKeysRef.current));
      if (isBatch) {
        batchBusyRef.current = false;
        setBatchBusy(false);
      }
      if (pendingKeysRef.current.size === 0 && !batchBusyRef.current) {
        refreshSilently();
      }
    }
  };
  const openTask = (id: string) => navigate(taskHref(location, id), { preventScrollReset: true });
  const pageControl = (position: "top" | "bottom") => (
    <Pagination
      label={t("releaseReview.title")}
      position={position}
      page={connection?.page ?? page}
      pageSize={pageSize}
      totalPages={connection?.totalPages ?? null}
      totalCount={counts.totalCount}
      loading={listLoading}
      onPageChange={(next) => change({ page: String(next) })}
      onPageSizeChange={(next) => change({ pageSize: String(next) })}
    />
  );
  return (
    <>
      <Drawer
        visibleDrawer="discovery"
        closing={false}
        className="drawer--review-workbench"
        title={t("releaseReview.title")}
        headerContent={
          <FilterCountHeading
            title={t("releaseReview.title")}
            kind="reviews"
            value={
              view === ReleaseReviewView.All ? ReleaseReviewView.History : view
            }
            loading={listLoading}
            onChange={(value) => change({ view: value })}
            items={[
              {
                id: ReleaseReviewView.Pending,
                label: t("releaseReview.views.PENDING"),
                icon: faClipboardQuestion,
                count: counts.pendingCount,
              },
              {
                id: ReleaseReviewView.Retry,
                label: t("releaseReview.views.RETRY"),
                icon: faRotateRight,
                count: counts.failedCount,
              },
              {
                id: ReleaseReviewView.History,
                label: t("releaseReview.views.HISTORY"),
                icon: faClockRotateLeft,
                count: counts.historyCount,
              },
            ]}
          />
        }
        onClose={onClose}
      >
        <section className="release-review">
          <WorkspaceToolbar
            singleRow
            selecting={selecting}
            toggleLabel={t(
              selecting
                ? "releaseReview.exitSelection"
                : "releaseReview.enterSelection",
            )}
            toggleDisabled={busy}
            onToggleSelection={() => setSelecting(!selecting)}
            selectionLabel={t("releaseReview.selectionActions")}
            normal={{
              search: {
                label: t("releaseReview.search"),
                value: search,
                onChange: (value) => change({ q: value }),
              },
              filters: [
                {
                  id: "performer",
                  label: t("releaseReview.performer"),
                  multiple: true,
                  value: performerIds,
                  allLabel: t("releaseReview.allPerformers"),
                  selectedLabel: t("releaseReview.selectedPerformers", {
                    count: performerIds.length,
                  }),
                  onChange: (value) => change({ performer: value }),
                  options: [
                    ...(connection?.performers ?? []).map((a) => ({
                      value: a.id,
                      label: a.name,
                    })),
                  ],
                },
                {
                  id: "reason",
                  label: t("releaseReview.reasonFilter"),
                  value: reason ?? "",
                  onChange: (value) => change({ reason: value }),
                  options: [
                    { value: "", label: t("releaseReview.allReasons") },
                    ...reasons.map((value) => ({
                      value,
                      label: t(`releaseReview.reasons.${value}`),
                    })),
                  ],
                },
                {
                  id: "sort",
                  label: t("releaseReview.sort"),
                  value: sort,
                  onChange: (value) => change({ sort: value }),
                  options: Object.values(ReleaseReviewSort).map((value) => ({
                    value,
                    label: t(`releaseReview.sorts.${value}`),
                  })),
                  accessory: sortDirectionAction(
                    t,
                    t(`releaseReview.sorts.${sort}`),
                    direction === SortDirection.Asc ? "asc" : "desc",
                    (next) => change({ direction: next.toUpperCase() }),
                  ),
                },
              ],
              actions: [
                {
                  id: "refresh",
                  label: t("common.refresh"),
                  icon: icons.refresh,
                  onClick: refresh,
                  disabled: fetching,
                  busy: fetching,
                },
              ],
            }}
            selection={{
              summary: t("releaseReview.selected", { count: selected.size }),
              actions: [
                {
                  id: "select-page",
                  showLabel: true,
                  label: t("releaseReview.selectPage"),
                  icon: icons.selectPage,
                  onClick: selectPage,
                  disabled: busy || fetching,
                },
                {
                  id: "clear",
                  showLabel: true,
                  label: t("releaseReview.clear"),
                  icon: icons.clearSelection,
                  onClick: () => setSelected(new Map()),
                  disabled: busy || !selected.size,
                },
                {
                  id: "download",
                  label: t("releaseReview.downloadSelected", {
                    count: eligible(ReleaseReviewAction.Download).length,
                  }),
                  icon: icons.createDownload,
                  onClick: () =>
                    void run(
                      eligible(ReleaseReviewAction.Download),
                      ReleaseReviewAction.Download,
                      true,
                    ),
                  disabled:
                    busy || !eligible(ReleaseReviewAction.Download).length,
                  primary: true,
                  showLabel: true,
                },
                {
                  id: "reject",
                  showLabel: true,
                  label: t("releaseReview.rejectSelected", {
                    count: eligible(ReleaseReviewAction.Reject).length,
                  }),
                  icon: icons.exitSelection,
                  onClick: () =>
                    void run(
                      eligible(ReleaseReviewAction.Reject),
                      ReleaseReviewAction.Reject,
                      true,
                    ),
                  disabled:
                    busy || !eligible(ReleaseReviewAction.Reject).length,
                },
                {
                  id: "reconsider",
                  showLabel: true,
                  label: t("releaseReview.reconsiderSelected", {
                    count: eligible(ReleaseReviewAction.Reconsider).length,
                  }),
                  icon: icons.reconsider,
                  onClick: () =>
                    void run(
                      eligible(ReleaseReviewAction.Reconsider),
                      ReleaseReviewAction.Reconsider,
                      true,
                    ),
                  disabled:
                    busy || !eligible(ReleaseReviewAction.Reconsider).length,
                },
              ].filter((action) =>
                view === ReleaseReviewView.History
                  ? action.id !== "download" && action.id !== "reject"
                  : action.id !== "reconsider",
              ),
            }}
          />
          {error ? (
            <p role="alert" className="inline-error">
              {describeQueryError(error)}
            </p>
          ) : null}
          {pageControl("top")}
          <LoadingContent loading={listLoading}>
          <div className="release-review__list" aria-busy={fetching}>
            {items.map((item) => (
              <ReviewFilmCard
                key={item.key}
                item={item}
                selecting={selecting}
                checked={selected.has(item.key)}
                busy={busy || pendingKeys.has(item.key)}
                onToggle={() => toggle(item)}
                onOpen={() => change({ film: item.key })}
                onAction={(action) => void run([item.key], action)}
                onOpenTask={() => item.taskId && openTask(item.taskId)}
              />
            ))}
          </div>
          {!fetching && !error && !items.length ? (
            <article className="empty-card">
              <h3>{t("releaseReview.empty")}</h3>
              {hasActiveFilters ? (
                <button
                  type="button"
                  className="ghost-button"
                  onClick={() =>
                    change({
                      q: "",
                      performer: "",
                      reason: "",
                    })
                  }
                >
                  {t("releaseReview.clearFilters")}
                </button>
              ) : null}
            </article>
          ) : null}
          </LoadingContent>
          {pageControl("bottom")}
        </section>
      </Drawer>
      {film ? (
        <ReviewFilmDetail
          film={activeFilm}
          loading={detail.fetching}
          error={detail.error ? describeQueryError(detail.error) : null}
          busy={busy || Boolean(activeFilm && pendingKeys.has(activeFilm.key))}
          onClose={() => change({ film: "" })}
          onRefresh={() => reloadDetail({ requestPolicy: "network-only" })}
          onAction={(action) => {
            if (activeFilm) void run([activeFilm.key], action);
          }}
          onOpenTask={() => {
            if (activeFilm?.taskId) openTask(activeFilm.taskId);
          }}
        />
      ) : null}
    </>
  );
}
