import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowUpRightFromSquare,
  faChevronDown,
  faGrip,
  faList,
  faRotate,
  faTriangleExclamation,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useOutletContext, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useMutation } from "urql";
import { ToolbarSearch } from "../../components/common/workspace-toolbar/ToolbarSearch";
import { taskHref } from "../../components/tasks/taskLocation";
import {
  canReviewAction,
  canReviewInView,
  canSelectReview,
  type ReviewFilm,
} from "../../components/reviews/reviewActions";
import { PAGE_SIZE_OPTIONS } from "../../constants";
import {
  ProcessReleaseReviewsDocument,
  ReleaseReviewAction,
  ReleaseReviewsDocument,
  ReleaseReviewSort,
  ReleaseReviewStatus,
  ReleaseReviewView,
  SortDirection,
} from "../../graphql/generated/graphql";
import { useAppTimezone } from "../../hooks/useAppTimezone";
import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import { usePerformerSubscriptionEvents } from "../../hooks/usePerformerSubscriptionEvents";
import { useTaskEvents } from "../../hooks/useTaskEvents";
import { describeQueryError } from "../../services/queryError";
import { formatDateTime, safeHttpUrl } from "../../utils";
import { V2MasterDetail } from "../components/V2MasterDetail";
import { V2Pagination } from "../components/V2Pagination";
import { V2SceneThumb } from "../components/V2SceneThumb";
import { V2StatusBadge, type V2BadgeTone } from "../components/V2StatusBadge";
import { mergeActorLinks } from "../utils/actorDisplay";
import { isCodeVr } from "../utils/upcomingGrouping";
import type { V2OutletContext } from "../V2AppLayout";

const REVIEW_REASONS = [
  "solo_behavior_review",
  "group_behavior_review",
  "compilation_behavior_review",
  "vr_behavior_review",
  "metadata_unknown_review",
  "release_date_unknown_review",
  "release_date_out_of_range_review",
] as const;

type ReviewLayout = "list" | "grid";

function reviewStatusTone(item: ReviewFilm): V2BadgeTone {
  if (item.error) return "danger";
  if (item.status === ReleaseReviewStatus.Approved) return "success";
  if (item.status === ReleaseReviewStatus.Rejected) return "neutral";
  if (item.status === ReleaseReviewStatus.Resolved) return "info";
  return "warning";
}

function PerformerMultiFilter({
  performers,
  selected,
  onChange,
}: {
  performers: ReadonlyArray<{ id: string; name: string }>;
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const toggle = (id: string) => {
    const next = selected.includes(id)
      ? selected.filter((item) => item !== id)
      : [...selected, id];
    onChange(next);
  };

  const label =
    selected.length === 0
      ? t("releaseReview.allPerformers")
      : selected.length === 1
        ? (performers.find((item) => item.id === selected[0])?.name ??
          t("releaseReview.selectedPerformers", { count: 1 }))
        : t("releaseReview.selectedPerformers", { count: selected.length });

  return (
    <div ref={rootRef} className="v2-multiselect">
      <button
        type="button"
        className={`v2-select v2-multiselect__trigger${selected.length > 0 ? " is-filtered" : ""}`}
        aria-label={t("releaseReview.performer")}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="v2-multiselect__label">{label}</span>
        <FontAwesomeIcon icon={faChevronDown} aria-hidden="true" style={{ fontSize: 10 }} />
      </button>
      {open ? (
        <div
          className="v2-multiselect__panel"
          role="listbox"
          aria-multiselectable="true"
          aria-label={t("releaseReview.performer")}
        >
          {selected.length > 0 ? (
            <div className="v2-multiselect__head">
              <span style={{ fontSize: 11, color: "var(--v2-secondary)" }}>
                {t("releaseReview.selectedPerformers", { count: selected.length })}
              </span>
              <button
                type="button"
                className="v2-btn v2-btn--ghost v2-btn--sm"
                onClick={() => onChange([])}
              >
                {t("releaseReview.clear")}
              </button>
            </div>
          ) : null}
          <div className="v2-multiselect__list">
            {performers.length === 0 ? (
              <div style={{ padding: "8px 10px", fontSize: 12, color: "var(--v2-secondary)" }}>
                {t("releaseReview.allPerformers")}
              </div>
            ) : (
              performers.map((actor) => {
                const checked = selected.includes(actor.id);
                return (
                  <label key={actor.id} className="v2-multiselect__option">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggle(actor.id)}
                    />
                    <span>{actor.name}</span>
                  </label>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function actorNames(item: ReviewFilm): string {
  if (item.performerNames.length) return item.performerNames.join("、");
  return item.performers.map((actor) => actor.name).join("、");
}

export function Component() {
  useAppTimezone();
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const { pushToast } = useOutletContext<V2OutletContext>();
  const [params, setParams] = useSearchParams();
  const openTaskInPlace = (taskId: string) =>
    navigate(taskHref(location, taskId), { preventScrollReset: true });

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
  const page = Math.max(1, Number(params.get("page")) || 1);
  const rawSize = Number(params.get("pageSize"));
  const pageSize = PAGE_SIZE_OPTIONS.includes(rawSize as (typeof PAGE_SIZE_OPTIONS)[number])
    ? rawSize
    : 24;
  const sort = Object.values(ReleaseReviewSort).includes(params.get("sort") as ReleaseReviewSort)
    ? (params.get("sort") as ReleaseReviewSort)
    : ReleaseReviewSort.Seen;
  const direction = params.get("direction") === "ASC" ? SortDirection.Asc : SortDirection.Desc;
  const layout: ReviewLayout = params.get("layout") === "grid" ? "grid" : "list";
  const activeKey = params.get("film") || null;

  const updateParams = useCallback(
    (updates: Record<string, string | string[]>) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (!("page" in updates) && !("film" in updates) && !("layout" in updates)) {
            next.delete("page");
          }
          for (const [key, value] of Object.entries(updates)) {
            next.delete(key);
            for (const entry of Array.isArray(value) ? value : [value]) {
              if (entry) next.append(key, entry);
            }
          }
          return next;
        },
        { replace: true, preventScrollReset: true },
      );
    },
    [setParams],
  );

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
        key: activeKey,
        status: ReleaseReviewStatus.All,
        view: ReleaseReviewView.All,
        page: 1,
        pageSize: 1,
      },
    },
    pause: !activeKey,
    requestPolicy: "network-only",
  });

  const [, processReviews] = useMutation(ProcessReleaseReviewsDocument);
  const pendingKeysRef = useRef(new Set<string>());
  const batchBusyRef = useRef(false);
  const [pendingKeys, setPendingKeys] = useState<Set<string>>(() => new Set());
  const [batchBusy, setBatchBusy] = useState(false);
  const [selected, setSelected] = useState<Map<string, ReviewFilm>>(() => new Map());
  const [dismissed, setDismissed] = useState<
    Map<string, { fromView: ReleaseReviewView; toView: ReleaseReviewView }>
  >(() => new Map());
  const [patched, setPatched] = useState<Map<string, ReviewFilm>>(() => new Map());

  const filterScopeKey = JSON.stringify({
    search: deferredSearch || null,
    performerIds,
    view,
    reason,
  });
  const prevFilterScope = useRef(filterScopeKey);
  useEffect(() => {
    if (prevFilterScope.current !== filterScopeKey) {
      prevFilterScope.current = filterScopeKey;
      setSelected((current) => (current.size ? new Map() : current));
    }
  }, [filterScopeKey]);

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

  const connection = data?.releaseReviews;
  const listLoading = fetching || search !== deferredSearch;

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
    let pendingDelta = 0;
    let failedDelta = 0;
    let historyDelta = 0;
    let currentViewDismissed = 0;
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

  const activeRawFilm =
    detail.data?.releaseReviews.items.find((item) => item.key === activeKey) ??
    rawItems.find((item) => item.key === activeKey);
  const activeFilm = activeRawFilm ? (patched.get(activeRawFilm.key) ?? activeRawFilm) : undefined;

  const read = useCallback(
    (silent: boolean) => {
      reload({ requestPolicy: "network-only", silent });
      if (activeKey) reloadDetail({ requestPolicy: "network-only", silent });
    },
    [reload, reloadDetail, activeKey],
  );

  const refresh = useCallback(() => {
    setDismissed((current) => (current.size ? new Map() : current));
    setPatched((current) => (current.size ? new Map() : current));
    read(false);
  }, [read]);

  const refreshSilently = useCallback(() => read(true), [read]);

  useEffect(() => {
    if (!listLoading && !fetching && connection && page > 1 && items.length === 0) {
      const targetPage = Math.max(1, Math.min(page - 1, connection.totalPages || page - 1));
      updateParams({ page: String(targetPage) });
    }
  }, [listLoading, fetching, connection, page, items.length, updateParams]);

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

  const toggleSelect = (item: ReviewFilm) => {
    if (!canSelectReview(item)) return;
    setSelected((current) => {
      const next = new Map(current);
      if (next.has(item.key)) next.delete(item.key);
      else if (next.size < 100) next.set(item.key, item);
      else pushToast("tone-info", t("releaseReview.limit"));
      return next;
    });
  };

  const selectPage = () => {
    setSelected((current) => {
      const next = new Map(current);
      for (const item of items) {
        if (next.size >= 100) break;
        if (canSelectReview(item)) next.set(item.key, item);
      }
      return next;
    });
  };

  const eligibleKeys = (action: ReleaseReviewAction) =>
    [...selected.values()]
      .filter((item) => canReviewInView(item, action, view))
      .map((item) => item.key);

  const runAction = async (keys: string[], action: ReleaseReviewAction, isBatch = false) => {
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
      [...items, ...(activeFilm ? [activeFilm] : [])].map((entry) => [entry.key, entry]),
    );
    try {
      const response = await processReviews({ input: { keys, action } });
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
            if (snapshot) patchEntries.set(result.key, { ...snapshot, ...result.release });
          }
        }
        if (succeededKeys.size) {
          setDismissed((current) => {
            const next = new Map(current);
            for (const key of succeededKeys) next.set(key, { fromView: requestView, toView });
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
          else if (item.release && next.has(item.key)) {
            next.set(item.key, { ...next.get(item.key)!, ...item.release });
          }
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

  const hasActiveFilters = Boolean(search.trim() || performerIds.length || reason);
  const downloadBatch = eligibleKeys(ReleaseReviewAction.Download);
  const rejectBatch = eligibleKeys(ReleaseReviewAction.Reject);
  const reconsiderBatch = eligibleKeys(ReleaseReviewAction.Reconsider);
  const activeSourceUrl = safeHttpUrl(activeFilm?.url);

  const inspectorNode = activeKey ? (
    <aside className="v2-inspector" aria-label={t("releaseReview.detail")}>
      <div className="v2-inspector__header">
        <div style={{ minWidth: 0 }}>
          <div className="v2-mono" style={{ fontSize: 14, fontWeight: 600 }}>
            {activeFilm?.code || t("releaseReview.detail")}
          </div>
          {activeFilm?.date ? (
            <div className="v2-mono" style={{ fontSize: 11, color: "var(--v2-secondary)" }}>
              {activeFilm.date}
            </div>
          ) : null}
        </div>
        <button
          type="button"
          className="v2-btn v2-btn--ghost v2-btn--sm"
          aria-label={t("v2.tasks.closeInspector")}
          onClick={() => updateParams({ film: "" })}
        >
          <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
        </button>
      </div>

      <div className="v2-inspector__body">
        {detail.error ? (
          <div role="alert" style={{ color: "var(--v2-danger)", fontSize: 12 }}>
            <p style={{ margin: "0 0 8px" }}>{describeQueryError(detail.error)}</p>
            <button
              type="button"
              className="v2-btn v2-btn--sm"
              onClick={() => reloadDetail({ requestPolicy: "network-only" })}
            >
              {t("common.retry")}
            </button>
          </div>
        ) : null}

        {detail.fetching && !activeFilm ? (
          <div style={{ color: "var(--v2-secondary)" }}>{t("common.loading")}</div>
        ) : activeFilm ? (
          <>
            <div className="v2-media-card__cover" style={{ borderRadius: 6, border: "1px solid var(--v2-rule)" }}>
              {activeFilm.imageUrl ? (
                <img
                  className="v2-media-card__img"
                  src={activeFilm.imageUrl}
                  alt={activeFilm.title || activeFilm.code}
                  data-nsfw="true"
                />
              ) : (
                <span className="v2-mono" style={{ color: "var(--v2-ash)" }}>—</span>
              )}
              {isCodeVr(activeFilm.code) ? (
                <div className="v2-media-card__overlay-br">
                  <span className="v2-media-card__pill v2-media-card__pill--vr">VR</span>
                </div>
              ) : null}
            </div>

            <div>
              <h3 style={{ margin: "0 0 8px", fontSize: 15, fontWeight: 600, lineHeight: 1.4 }}>
                {activeFilm.title || activeFilm.code}
              </h3>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <V2StatusBadge
                  label={t(`releaseReview.states.${activeFilm.status}`)}
                  tone={reviewStatusTone(activeFilm)}
                />
                <V2StatusBadge
                  label={t(`releaseReview.reasons.${activeFilm.reasonCode}`, {
                    defaultValue: t("releaseReview.reasons.unknown"),
                  })}
                />
              </div>
            </div>

            <dl className="v2-kv-grid">
              <div className="v2-kv-item">
                <dt>{t("releaseReview.metadata.releaseDate")}</dt>
                <dd className="v2-mono">
                  {activeFilm.date || t("releaseReview.unknownDate")}
                </dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("releaseReview.sorts.SEEN")}</dt>
                <dd className="v2-mono">{formatDateTime(activeFilm.seenAt, "compact")}</dd>
              </div>
              <div className="v2-kv-item" style={{ gridColumn: "1 / -1" }}>
                <dt>{t("releaseReview.metadata.performers")}</dt>
                <dd style={{ display: "flex", gap: "4px 10px", flexWrap: "wrap" }}>
                  {(() => {
                    const actors = mergeActorLinks(activeFilm.performerNames, activeFilm.performers);
                    if (!actors.length) {
                      return <span>{t("releaseReview.metadata.unknownPerformers")}</span>;
                    }
                    return actors.map((actor) =>
                      actor.id ? (
                        <Link
                          key={`stash:${actor.id}`}
                          to={`/performers/${encodeURIComponent(actor.id)}`}
                          style={{ color: "var(--v2-accent)", textDecoration: "underline" }}
                        >
                          {actor.name}
                        </Link>
                      ) : (
                        <span key={`name:${actor.name}`} style={{ color: "var(--v2-ink)" }}>
                          {actor.name}
                        </span>
                      ),
                    );
                  })()}
                </dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("releaseReview.metadata.updatedAt")}</dt>
                <dd className="v2-mono">{formatDateTime(activeFilm.updatedAt, "compact")}</dd>
              </div>
            </dl>

            {activeFilm.error ? (
              <div
                role="alert"
                style={{
                  padding: 12,
                  borderRadius: 6,
                  background: "var(--v2-danger-wash)",
                  border: "1px solid var(--v2-danger-border)",
                  color: "var(--v2-danger)",
                  fontSize: 12,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600, marginBottom: 4 }}>
                  <FontAwesomeIcon icon={faTriangleExclamation} aria-hidden="true" />
                  <span>
                    {t(`checkDetails.errors.${activeFilm.failureCode}`, {
                      defaultValue: t("checkDetails.errors.MANUAL_REVIEW_REQUIRED"),
                    })}
                  </span>
                </div>
                {activeFilm.failureCode ? (
                  <div className="v2-mono" style={{ fontSize: 11, marginBottom: 4 }}>
                    {activeFilm.failureCode}
                  </div>
                ) : null}
                <div style={{ color: "var(--v2-ink)" }}>{activeFilm.error}</div>
              </div>
            ) : null}

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                paddingTop: 10,
                borderTop: "1px solid var(--v2-rule)",
                flexWrap: "wrap",
              }}
            >
              <div style={{ display: "inline-flex", gap: 8, flexWrap: "nowrap" }}>
                {canReviewAction(activeFilm, ReleaseReviewAction.Download) ? (
                  <button
                    type="button"
                    className="v2-btn v2-btn--primary"
                    disabled={batchBusy || pendingKeys.has(activeFilm.key)}
                    onClick={() => void runAction([activeFilm.key], ReleaseReviewAction.Download)}
                  >
                    {t(activeFilm.error ? "releaseReview.retry" : "releaseReview.download")}
                  </button>
                ) : null}
                {canReviewAction(activeFilm, ReleaseReviewAction.Reject) ? (
                  <button
                    type="button"
                    className="v2-btn"
                    disabled={batchBusy || pendingKeys.has(activeFilm.key)}
                    onClick={() => void runAction([activeFilm.key], ReleaseReviewAction.Reject)}
                  >
                    {t("releaseReview.reject")}
                  </button>
                ) : null}
                {canReviewAction(activeFilm, ReleaseReviewAction.Reconsider) ? (
                  <button
                    type="button"
                    className="v2-btn"
                    disabled={batchBusy || pendingKeys.has(activeFilm.key)}
                    onClick={() =>
                      void runAction([activeFilm.key], ReleaseReviewAction.Reconsider)
                    }
                  >
                    {t("releaseReview.reconsider")}
                  </button>
                ) : null}
                {activeFilm.taskId ? (
                  <button
                    type="button"
                    className="v2-btn v2-btn--primary"
                    onClick={() => openTaskInPlace(activeFilm.taskId!)}
                  >
                    {t("releaseReview.openTask")}
                  </button>
                ) : null}
              </div>
              {activeSourceUrl ? (
                <a
                  className="v2-btn v2-btn--ghost v2-btn--sm"
                  href={activeSourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  referrerPolicy="no-referrer"
                >
                  <FontAwesomeIcon icon={faArrowUpRightFromSquare} aria-hidden="true" />
                  <span>{t("releaseReview.openSource")}</span>
                </a>
              ) : null}
            </div>
          </>
        ) : (
          <div style={{ color: "var(--v2-secondary)" }}>{t("releaseReview.notFound")}</div>
        )}
      </div>
    </aside>
  ) : null;

  return (
    <V2MasterDetail
      inspectorOpen={Boolean(activeKey)}
      onCloseInspector={() => updateParams({ film: "" })}
      inspector={inspectorNode}
    >
        <section className="v2-panel">
          <div className="v2-panel__header">
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              {[
                {
                  id: ReleaseReviewView.Pending,
                  label: t("releaseReview.views.PENDING"),
                  count: counts.pendingCount,
                },
                {
                  id: ReleaseReviewView.Retry,
                  label: t("releaseReview.views.RETRY"),
                  count: counts.failedCount,
                },
                {
                  id: ReleaseReviewView.History,
                  label: t("releaseReview.views.HISTORY"),
                  count: counts.historyCount,
                },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`v2-btn v2-btn--sm${view === tab.id ? " v2-btn--active" : ""}`}
                  onClick={() => updateParams({ view: tab.id })}
                >
                  <span>{tab.label}</span>
                  <span className="v2-mono">{tab.count ?? "—"}</span>
                </button>
              ))}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div className="v2-segmented" role="group" aria-label={t("v2.reviews.layoutToggle")}>
                <button
                  type="button"
                  className={`v2-segmented__btn${layout === "list" ? " is-active" : ""}`}
                  aria-pressed={layout === "list"}
                  onClick={() => updateParams({ layout: "list" })}
                >
                  <FontAwesomeIcon icon={faList} aria-hidden="true" />
                  <span>{t("v2.reviews.layoutList")}</span>
                </button>
                <button
                  type="button"
                  className={`v2-segmented__btn${layout === "grid" ? " is-active" : ""}`}
                  aria-pressed={layout === "grid"}
                  onClick={() => updateParams({ layout: "grid" })}
                >
                  <FontAwesomeIcon icon={faGrip} aria-hidden="true" />
                  <span>{t("v2.reviews.layoutGrid")}</span>
                </button>
              </div>
              <button
                type="button"
                className="v2-btn v2-btn--sm"
                disabled={fetching}
                onClick={refresh}
              >
                <FontAwesomeIcon icon={faRotate} aria-hidden="true" />
                <span>{t("common.refresh")}</span>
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
              borderBottom: "1px solid var(--v2-rule)",
              background: "var(--v2-canvas)",
            }}
          >
            <ToolbarSearch
              label={t("releaseReview.search")}
              value={search}
              onChange={(value) => updateParams({ q: value })}
            />
            <PerformerMultiFilter
              performers={connection?.performers ?? []}
              selected={performerIds}
              onChange={(next) => updateParams({ performer: next })}
            />
            <select
              className="v2-select"
              aria-label={t("releaseReview.reasonFilter")}
              value={reason ?? ""}
              onChange={(event) => updateParams({ reason: event.target.value })}
            >
              <option value="">{t("releaseReview.allReasons")}</option>
              {REVIEW_REASONS.map((code) => (
                <option key={code} value={code}>
                  {t(`releaseReview.reasons.${code}`)}
                </option>
              ))}
            </select>
            <select
              className="v2-select"
              aria-label={t("releaseReview.sort")}
              value={sort}
              onChange={(event) => updateParams({ sort: event.target.value })}
            >
              {Object.values(ReleaseReviewSort).map((value) => (
                <option key={value} value={value}>
                  {t(`releaseReview.sorts.${value}`)}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="v2-btn v2-btn--sm"
              onClick={() =>
                updateParams({ direction: direction === SortDirection.Asc ? "DESC" : "ASC" })
              }
            >
              {direction === SortDirection.Asc ? t("sortControls.asc") : t("sortControls.desc")}
            </button>
            <button
              type="button"
              className="v2-btn v2-btn--sm"
              disabled={batchBusy || listLoading || items.length === 0}
              onClick={selectPage}
            >
              {t("releaseReview.selectPage")}
            </button>
          </div>

          {error ? (
            <div
              role="alert"
              style={{
                padding: "12px 16px",
                background: "var(--v2-danger-wash)",
                color: "var(--v2-danger)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <span>{describeQueryError(error)}</span>
              <button type="button" className="v2-btn v2-btn--sm" onClick={refresh}>
                {t("common.retry")}
              </button>
            </div>
          ) : null}

          {listLoading && items.length === 0 ? (
            <div style={{ padding: 24, color: "var(--v2-secondary)" }}>{t("common.loading")}</div>
          ) : !error && items.length === 0 ? (
            <div style={{ padding: 28, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <span style={{ color: "var(--v2-secondary)" }}>{t("releaseReview.empty")}</span>
              {hasActiveFilters ? (
                <button
                  type="button"
                  className="v2-btn v2-btn--sm"
                  onClick={() => updateParams({ q: "", performer: [], reason: "" })}
                >
                  {t("releaseReview.clearFilters")}
                </button>
              ) : null}
            </div>
          ) : layout === "list" ? (
            <div className="v2-table-wrap">
              <table className="v2-table v2-table--responsive">
                <thead>
                  <tr>
                    <th style={{ width: 34 }} />
                    <th>{t("v2.tasks.colFilm")}</th>
                    <th>{t("releaseReview.reasonFilter")}</th>
                    <th>{t("releaseReview.metadata.releaseDate")}</th>
                    <th style={{ textAlign: "right" }}>{t("v2.tasks.colAction")}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => {
                    const rowBusy = batchBusy || pendingKeys.has(item.key);
                    const selectable = canSelectReview(item);
                    const isChecked = selected.has(item.key);
                    const isActive = activeKey === item.key;
                    const reasonLabel = t(`releaseReview.reasons.${item.reasonCode}`, {
                      defaultValue: t("releaseReview.reasons.unknown"),
                    });
                    return (
                      <tr
                        key={item.key}
                        className={isActive || isChecked ? "is-selected" : undefined}
                        style={{ cursor: "pointer" }}
                        onClick={() => updateParams({ film: item.key })}
                      >
                        <td onClick={(event) => event.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isChecked}
                            disabled={rowBusy || !selectable}
                            aria-label={t("releaseReview.select", { code: item.code || item.title })}
                            onChange={() => toggleSelect(item)}
                          />
                        </td>
                        <td>
                          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                            <V2SceneThumb
                              src={item.imageUrl}
                              alt={item.code || item.title}
                              code={item.code}
                              width={72}
                              height={40}
                            />
                            <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                                <button
                                  type="button"
                                  className="v2-row-link v2-mono"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    updateParams({ film: item.key });
                                  }}
                                >
                                  {item.code || "—"}
                                </button>
                              </div>
                              {item.title && item.title !== item.code ? (
                                <div className="v2-clamp-2" style={{ fontWeight: 500 }} title={item.title}>
                                  {item.title}
                                </div>
                              ) : null}
                              <div
                                className="v2-clamp-1"
                                style={{ fontSize: 12, color: "var(--v2-secondary)" }}
                                title={actorNames(item) || undefined}
                              >
                                {actorNames(item) || t("releaseReview.metadata.unknownPerformers")}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-start" }}>
                            <V2StatusBadge
                              label={
                                item.error
                                  ? t("releaseReview.views.RETRY")
                                  : t(`releaseReview.states.${item.status}`)
                              }
                              tone={reviewStatusTone(item)}
                            />
                            <span style={{ fontSize: 12, color: "var(--v2-secondary)" }}>{reasonLabel}</span>
                          </div>
                        </td>
                        <td className="v2-mono" style={{ fontSize: 12, color: "var(--v2-secondary)", whiteSpace: "nowrap" }}>
                          <div>{item.date || t("releaseReview.unknownDate")}</div>
                          <div style={{ fontSize: 11, color: "var(--v2-ash)" }}>
                            {formatDateTime(item.seenAt, "compact")}
                          </div>
                        </td>
                        <td
                          style={{ textAlign: "right", whiteSpace: "nowrap" }}
                          onClick={(event) => event.stopPropagation()}
                        >
                          <div
                            style={{
                              display: "inline-flex",
                              gap: 6,
                              flexWrap: "nowrap",
                              justifyContent: "flex-end",
                              alignItems: "center",
                            }}
                          >
                            {canReviewAction(item, ReleaseReviewAction.Download) ? (
                              <button
                                type="button"
                                className="v2-btn v2-btn--primary v2-btn--sm"
                                disabled={rowBusy}
                                onClick={() => void runAction([item.key], ReleaseReviewAction.Download)}
                              >
                                {t(item.error ? "releaseReview.retry" : "releaseReview.download")}
                              </button>
                            ) : null}
                            {canReviewAction(item, ReleaseReviewAction.Reject) ? (
                              <button
                                type="button"
                                className="v2-btn v2-btn--sm"
                                disabled={rowBusy}
                                onClick={() => void runAction([item.key], ReleaseReviewAction.Reject)}
                              >
                                {t("releaseReview.reject")}
                              </button>
                            ) : null}
                            {canReviewAction(item, ReleaseReviewAction.Reconsider) ? (
                              <button
                                type="button"
                                className="v2-btn v2-btn--sm"
                                disabled={rowBusy}
                                onClick={() => void runAction([item.key], ReleaseReviewAction.Reconsider)}
                              >
                                {t("releaseReview.reconsider")}
                              </button>
                            ) : null}
                            {item.taskId ? (
                              <button
                                type="button"
                                className="v2-btn v2-btn--sm"
                                onClick={() => openTaskInPlace(item.taskId!)}
                              >
                                {t("releaseReview.openTask")}
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ padding: 16 }}>
              <div className={`v2-media-grid${activeKey ? " v2-media-grid--compact" : ""}`}>
                {items.map((item) => {
                  const rowBusy = batchBusy || pendingKeys.has(item.key);
                  const selectable = canSelectReview(item);
                  const isChecked = selected.has(item.key);
                  const isActive = activeKey === item.key;
                  const vr = isCodeVr(item.code);
                  return (
                    <article
                      key={item.key}
                      className={`v2-media-card${isChecked ? " is-selected" : ""}${isActive ? " is-active" : ""}`}
                    >
                      <div
                        className="v2-media-card__cover"
                        style={{ cursor: "pointer" }}
                        onClick={() => updateParams({ film: item.key })}
                      >
                        {item.imageUrl ? (
                          <img
                            className="v2-media-card__img"
                            src={item.imageUrl}
                            alt={item.code || item.title}
                            loading="lazy"
                            data-nsfw="true"
                          />
                        ) : (
                          <span className="v2-mono" style={{ color: "var(--v2-ash)" }}>—</span>
                        )}
                        <div className="v2-media-card__overlay-tl" onClick={(event) => event.stopPropagation()}>
                          <label className="v2-media-card__check">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={rowBusy || !selectable}
                              aria-label={t("releaseReview.select", { code: item.code || item.title })}
                              onChange={() => toggleSelect(item)}
                            />
                          </label>
                        </div>
                        {vr ? (
                          <div className="v2-media-card__overlay-br">
                            <span className="v2-media-card__pill v2-media-card__pill--vr">VR</span>
                          </div>
                        ) : null}
                      </div>
                      <div
                        className="v2-media-card__body"
                        style={{ cursor: "pointer" }}
                        onClick={() => updateParams({ film: item.key })}
                      >
                        <div className="v2-media-card__code-row">
                          <span className="v2-mono" style={{ fontWeight: 600 }}>
                            {item.code || "—"}
                          </span>
                          <span className="v2-mono" style={{ fontSize: 11, color: "var(--v2-secondary)" }}>
                            {item.date || t("releaseReview.unknownDate")}
                          </span>
                        </div>
                        <p className="v2-media-card__title" title={item.title}>
                          {item.title || item.code}
                        </p>
                        <div className="v2-media-card__meta">
                          {actorNames(item) || t("releaseReview.metadata.unknownPerformers")}
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                          <V2StatusBadge
                            label={
                              item.error
                                ? t("releaseReview.views.RETRY")
                                : t(`releaseReview.states.${item.status}`)
                            }
                            tone={reviewStatusTone(item)}
                          />
                        </div>
                      </div>
                      <div className="v2-media-card__footer">
                        <span className="v2-media-card__meta" style={{ fontSize: 11 }}>
                          {t(`releaseReview.reasons.${item.reasonCode}`, {
                            defaultValue: t("releaseReview.reasons.unknown"),
                          })}
                        </span>
                        <div
                          style={{
                            display: "inline-flex",
                            gap: 6,
                            flexWrap: "nowrap",
                            flexShrink: 0,
                          }}
                        >
                          {canReviewAction(item, ReleaseReviewAction.Download) ? (
                            <button
                              type="button"
                              className="v2-btn v2-btn--primary v2-btn--sm"
                              disabled={rowBusy}
                              onClick={() => void runAction([item.key], ReleaseReviewAction.Download)}
                            >
                              {t(item.error ? "releaseReview.retry" : "releaseReview.download")}
                            </button>
                          ) : null}
                          {canReviewAction(item, ReleaseReviewAction.Reject) ? (
                            <button
                              type="button"
                              className="v2-btn v2-btn--sm"
                              disabled={rowBusy}
                              onClick={() => void runAction([item.key], ReleaseReviewAction.Reject)}
                            >
                              {t("releaseReview.reject")}
                            </button>
                          ) : null}
                          {canReviewAction(item, ReleaseReviewAction.Reconsider) ? (
                            <button
                              type="button"
                              className="v2-btn v2-btn--sm"
                              disabled={rowBusy}
                              onClick={() => void runAction([item.key], ReleaseReviewAction.Reconsider)}
                            >
                              {t("releaseReview.reconsider")}
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        <V2Pagination
          label={t("releaseReview.title")}
          page={connection?.page ?? page}
          pageSize={pageSize}
          totalPages={connection?.totalPages ?? null}
          totalCount={counts.totalCount}
          loading={listLoading}
          onPageChange={(next) => updateParams({ page: String(next) })}
          onPageSizeChange={(next) => updateParams({ pageSize: String(next) })}
        />

        {selected.size > 0 ? (
          <div className="v2-batch-bar" role="region" aria-label={t("releaseReview.selectionActions")}>
            <span className="v2-mono" style={{ fontSize: 12, fontWeight: 600 }}>
              {t("releaseReview.selected", { count: selected.size })}
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              {view !== ReleaseReviewView.History ? (
                <>
                  <button
                    type="button"
                    className="v2-btn v2-btn--primary v2-btn--sm"
                    disabled={batchBusy || downloadBatch.length === 0}
                    onClick={() => void runAction(downloadBatch, ReleaseReviewAction.Download, true)}
                  >
                    {t("releaseReview.downloadSelected", { count: downloadBatch.length })}
                  </button>
                  <button
                    type="button"
                    className="v2-btn v2-btn--sm"
                    disabled={batchBusy || rejectBatch.length === 0}
                    onClick={() => void runAction(rejectBatch, ReleaseReviewAction.Reject, true)}
                  >
                    {t("releaseReview.rejectSelected", { count: rejectBatch.length })}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="v2-btn v2-btn--primary v2-btn--sm"
                  disabled={batchBusy || reconsiderBatch.length === 0}
                  onClick={() =>
                    void runAction(reconsiderBatch, ReleaseReviewAction.Reconsider, true)
                  }
                >
                  {t("releaseReview.reconsiderSelected", { count: reconsiderBatch.length })}
                </button>
              )}
              <button
                type="button"
                className="v2-btn v2-btn--ghost v2-btn--sm"
                disabled={batchBusy}
                onClick={() => setSelected(new Map())}
              >
                {t("releaseReview.clear")}
              </button>
            </div>
          </div>
        ) : null}
    </V2MasterDetail>
  );
}
