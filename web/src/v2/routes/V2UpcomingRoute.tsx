import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowUpRightFromSquare,
  faCalendarDays,
  faGrip,
  faRotate,
  faRotateRight,
} from "@fortawesome/free-solid-svg-icons";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useMutation } from "urql";
import { ToolbarSearch } from "../../components/common/workspace-toolbar/ToolbarSearch";
import type { UpcomingRelease } from "../../components/discovery/UpcomingReleaseCard";
import { safeUpcomingSource, upcomingDays } from "../../components/discovery/UpcomingReleases";
import { PAGE_SIZE_OPTIONS } from "../../constants";
import {
  RefreshUpcomingReleaseDocument,
  SortDirection,
  UpcomingReleasesDocument,
  UpcomingReleaseSort,
} from "../../graphql/generated/graphql";
import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import { usePerformerSubscriptionEvents } from "../../hooks/usePerformerSubscriptionEvents";
import { describeQueryError } from "../../services/queryError";
import { V2ActorList } from "../components/V2ActorList";
import { V2LoadingBar, V2LoadingState } from "../components/V2LoadingState";
import { V2MasterDetail } from "../components/V2MasterDetail";
import {
  V2InspectorHeader,
  V2MediaGridCard,
  V2SortDirectionButton,
} from "../components/V2MediaPrimitives";
import { V2Pagination } from "../components/V2Pagination";
import { V2StatusBadge } from "../components/V2StatusBadge";
import { V2UpcomingCalendar } from "../components/V2UpcomingCalendar";
import { V2WorkspaceShell } from "../components/V2WorkspaceShell";
import { normalizeActorLinks } from "../utils/actorDisplay";
import {
  calendarGridRange,
  defaultCalendarMonth,
  type CalendarMonth,
} from "../utils/upcomingCalendar";
import {
  classifyUpcomingDate,
  groupUpcomingItems,
  isCodeVr,
  type UpcomingCountdown,
} from "../utils/upcomingGrouping";
import { resolveViewMode, writeStoredViewMode } from "../utils/viewPreference";

const UPCOMING_VIEW_KEY = "moji:v2:view:upcoming";
const UPCOMING_VIEWS = ["calendar", "grid"] as const;
type UpcomingViewMode = (typeof UPCOMING_VIEWS)[number];

function formatCountdownPill(
  countdown: UpcomingCountdown,
  t: (key: string, opts?: Record<string, unknown>) => string,
): string {
  if (countdown.diffDays === null) return "—";
  if (countdown.diffDays === 0) return t("v2.upcoming.today");
  if (countdown.diffDays < 0) return t("v2.upcoming.pastDays", { count: Math.abs(countdown.diffDays) });
  return `D+${countdown.diffDays}`;
}

export function Component() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();

  const rawSize = Number(params.get("pageSize"));
  const pageSize = PAGE_SIZE_OPTIONS.includes(rawSize as (typeof PAGE_SIZE_OPTIONS)[number])
    ? rawSize
    : 24;
  const page = Math.max(1, Number(params.get("page")) || 1);
  const viewMode: UpcomingViewMode = resolveViewMode(
    params.get("view"),
    UPCOMING_VIEW_KEY,
    UPCOMING_VIEWS,
    "calendar",
  );
  const search = params.get("q") ?? "";
  const performerId = params.get("performer") ?? "";
  const daysRaw = Number(params.get("days"));
  const days = [7, 30].includes(daysRaw) ? daysRaw : undefined;
  const sort = params.get("sort") === "title" ? "title" : "date";
  const direction = params.get("direction") === "desc" ? "desc" : "asc";
  const selectedKey = params.get("film") || null;

  const [calendarMonth, setCalendarMonth] = useState<CalendarMonth>(() => defaultCalendarMonth());
  const [calendarUserNavigated, setCalendarUserNavigated] = useState(false);
  const [refreshedItem, setRefreshedItem] = useState<UpcomingRelease | null>(null);
  const [feedback, setFeedback] = useState<{ key: string; text: string } | null>(null);

  const monthRange = useMemo(() => calendarGridRange(calendarMonth), [calendarMonth]);

  const [result, execute] = useQuery({
    query: UpcomingReleasesDocument,
    variables: {
      input:
        viewMode === "calendar"
          ? {
              page: 1,
              pageSize: 500,
              search,
              performerId: performerId || undefined,
              days,
              dateFrom: monthRange.dateFrom,
              dateTo: monthRange.dateTo,
              sort: UpcomingReleaseSort.Date,
              direction: SortDirection.Asc,
            }
          : {
              page,
              pageSize,
              search,
              performerId: performerId || undefined,
              days,
              sort: sort === "title" ? UpcomingReleaseSort.Title : UpcomingReleaseSort.Date,
              direction: direction === "desc" ? SortDirection.Desc : SortDirection.Asc,
            },
    },
    requestPolicy: "cache-and-network",
  });

  const [mutation, refreshRelease] = useMutation(RefreshUpcomingReleaseDocument);

  const refresh = useCallback(() => execute({ requestPolicy: "network-only" }), [execute]);
  const refreshSilently = useCallback(
    () => execute({ requestPolicy: "network-only", silent: true }),
    [execute],
  );

  const { event } = usePerformerSubscriptionEvents({
    enabled: true,
    onRefresh: refreshSilently,
  });

  useEffect(() => {
    if (!event) return;
    const timer = window.setTimeout(refreshSilently, 200);
    return () => window.clearTimeout(timer);
  }, [event, refreshSilently]);

  const data = result.data?.upcomingReleases;
  const timezone = data?.timezone ?? "UTC";
  const serverToday = data?.today;

  useEffect(() => {
    if (calendarUserNavigated || !serverToday) return;
    setCalendarMonth(defaultCalendarMonth(serverToday));
  }, [calendarUserNavigated, serverToday]);

  const selected = useMemo<UpcomingRelease | null>(() => {
    if (!selectedKey) return null;
    if (refreshedItem && refreshedItem.key === selectedKey) return refreshedItem;
    return data?.items.find((item) => item.key === selectedKey) ?? null;
  }, [data?.items, refreshedItem, selectedKey]);

  const openFilm = useCallback(
    (item: UpcomingRelease) => {
      setFeedback(null);
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          next.set("film", item.key);
          return next;
        },
        { replace: false, preventScrollReset: true },
      );
    },
    [setParams],
  );

  const closeFilm = useCallback(() => {
    setFeedback(null);
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.delete("film");
        return next;
      },
      { replace: false, preventScrollReset: true },
    );
  }, [setParams]);

  const patch = (key: string, value: string) => {
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (value) next.set(key, value);
        else next.delete(key);
        if (key !== "page" && key !== "view" && key !== "film") {
          next.delete("page");
          next.delete("film");
        }
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  };

  const selectViewMode = (nextView: UpcomingViewMode) => {
    writeStoredViewMode(UPCOMING_VIEW_KEY, nextView);
    patch("view", nextView);
  };

  const statusFor = useCallback(
    (item: UpcomingRelease): { label: string; tone: "success" | "warning" } | null => {
      if (item.state === "HANDED_OFF") {
        return { label: t("upcoming.handedOff"), tone: "success" };
      }
      const count = upcomingDays(item.date, timezone, undefined, serverToday);
      if (item.errorCode || item.state === "UNCONFIRMED" || count === null || count <= 0) {
        return { label: t("upcoming.unconfirmed"), tone: "warning" };
      }
      return null;
    },
    [t, timezone, serverToday],
  );

  const grouped = useMemo(() => {
    const items = data?.items ?? [];
    if (sort === "date" && direction === "asc") {
      return groupUpcomingItems(items, timezone, serverToday);
    }
    return items.length
      ? [
          {
            bucket: null as "dueOrWeek" | "month" | "later" | null,
            entries: items.map((item) => ({
              item,
              countdown: classifyUpcomingDate(item.date, timezone, serverToday),
            })),
          },
        ]
      : [];
  }, [data?.items, sort, direction, timezone, serverToday]);

  const handleManualRefresh = async () => {
    if (!selected) return;
    setFeedback(null);
    const key = selected.key;
    const response = await refreshRelease({ key });
    if (response.error) {
      setFeedback({ key, text: describeQueryError(response.error) });
    } else if (response.data) {
      const updated = response.data.refreshUpcomingRelease;
      setRefreshedItem(updated);
      setFeedback({ key, text: t("upcoming.updated") });
      refresh();
    }
  };

  const selectedSourceUrl = selected ? safeUpcomingSource(selected.sourceUrl) : null;
  const selectedStatus = selected ? statusFor(selected) : null;
  const selectedCountdown = selected
    ? classifyUpcomingDate(selected.date, timezone, serverToday)
    : null;

  return (
    <V2MasterDetail
      inspectorOpen={Boolean(selected)}
      onCloseInspector={closeFilm}
      inspector={
        selected ? (
          <aside className="v2-inspector" aria-label={selected.code || t("upcoming.title")}>
            <V2InspectorHeader
              code={selected.code || t("upcoming.unknownCode")}
              badges={
                <>
                  {selectedCountdown ? (
                    <V2StatusBadge
                      label={formatCountdownPill(selectedCountdown, t)}
                      tone={selectedCountdown.urgent ? "warning" : "accent"}
                      mono
                    />
                  ) : null}
                  {selectedStatus ? (
                    <V2StatusBadge label={selectedStatus.label} tone={selectedStatus.tone} />
                  ) : null}
                </>
              }
              onClose={closeFilm}
            />

            <div className="v2-inspector__body">
              <div className="v2-media-card__cover" style={{ borderRadius: 6, border: "1px solid var(--v2-rule)" }}>
                {selected.imageUrl ? (
                  <img
                    className="v2-media-card__img"
                    src={selected.imageUrl}
                    alt={selected.title || selected.code || ""}
                    data-nsfw="true"
                  />
                ) : (
                  <span className="v2-mono" style={{ color: "var(--v2-ash)" }}>—</span>
                )}
                {isCodeVr(selected.code) ? (
                  <div className="v2-media-card__overlay-br">
                    <span className="v2-media-card__pill v2-media-card__pill--vr">VR</span>
                  </div>
                ) : null}
              </div>

              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600, lineHeight: 1.4 }}>
                {selected.title}
              </h3>

              <dl className="v2-kv-grid">
                <div className="v2-kv-item">
                  <dt>{t("upcoming.sortDate")}</dt>
                  <dd className="v2-mono">{selected.date}</dd>
                </div>
                <div className="v2-kv-item">
                  <dt>{t("systemSettings.timezone")}</dt>
                  <dd className="v2-mono">{timezone}</dd>
                </div>
                <div className="v2-kv-item" style={{ gridColumn: "1 / -1" }}>
                  <dt>{t("upcoming.performer")}</dt>
                  <dd>
                    <V2ActorList
                      actors={normalizeActorLinks(
                        selected.performerLinks,
                        selected.performerNames,
                        selected.performers,
                      )}
                      layout="wrap"
                      accentLinks
                      emptyText={t("releaseReview.metadata.unknownPerformers")}
                    />
                  </dd>
                </div>
              </dl>

              {feedback && feedback.key === selected.key ? (
                <div
                  role="status"
                  style={{
                    padding: "8px 10px",
                    borderRadius: 6,
                    background: "var(--v2-recessed)",
                    border: "1px solid var(--v2-rule)",
                    fontSize: 12,
                  }}
                >
                  {feedback.text}
                </div>
              ) : null}

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  flexWrap: "wrap",
                  paddingTop: 10,
                  borderTop: "1px solid var(--v2-rule)",
                }}
              >
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="v2-btn v2-btn--primary"
                    disabled={mutation.fetching || selected.state === "HANDED_OFF"}
                    onClick={() => void handleManualRefresh()}
                  >
                    <FontAwesomeIcon icon={faRotateRight} aria-hidden="true" />
                    <span>{t(mutation.fetching ? "upcoming.updating" : "upcoming.update")}</span>
                  </button>
                  {selected.state === "HANDED_OFF" && selected.decision === "QUEUED" ? (
                    <Link className="v2-btn" to={`/reviews?film=${encodeURIComponent(selected.key)}`}>
                      {t("upcoming.review")}
                    </Link>
                  ) : null}
                </div>
                {selectedSourceUrl ? (
                  <a
                    className="v2-btn v2-btn--ghost v2-btn--sm"
                    href={selectedSourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    referrerPolicy="no-referrer"
                  >
                    <FontAwesomeIcon icon={faArrowUpRightFromSquare} aria-hidden="true" />
                    <span>{t("upcoming.source")}</span>
                  </a>
                ) : null}
              </div>
            </div>
          </aside>
        ) : null
      }
    >
      <V2WorkspaceShell
        headerLeft={
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{t("upcoming.title")}</h2>
            {data ? (
              <V2StatusBadge label={t("pagination.items", { total: data.totalCount })} mono />
            ) : null}
            {data?.timezone ? (
              <span className="v2-mono" style={{ fontSize: 11, color: "var(--v2-ash)" }}>
                {data.timezone}
              </span>
            ) : null}
          </div>
        }
        headerRight={
          <div className="v2-toolbar-inline">
            <div className="v2-segmented" role="group" aria-label={t("v2.upcoming.viewToggle")}>
              <button
                type="button"
                className={`v2-segmented__btn${viewMode === "calendar" ? " is-active" : ""}`}
                aria-pressed={viewMode === "calendar"}
                title={t("v2.upcoming.viewCalendar")}
                onClick={() => selectViewMode("calendar")}
              >
                <FontAwesomeIcon icon={faCalendarDays} aria-hidden="true" />
                <span>{t("v2.upcoming.viewCalendar")}</span>
              </button>
              <button
                type="button"
                className={`v2-segmented__btn${viewMode === "grid" ? " is-active" : ""}`}
                aria-pressed={viewMode === "grid"}
                title={t("v2.upcoming.viewGrid")}
                onClick={() => selectViewMode("grid")}
              >
                <FontAwesomeIcon icon={faGrip} aria-hidden="true" />
                <span>{t("v2.upcoming.viewGrid")}</span>
              </button>
            </div>
            <button
              type="button"
              className="v2-btn"
              disabled={result.fetching}
              title={t("common.refresh")}
              onClick={refresh}
            >
              <FontAwesomeIcon icon={faRotate} aria-hidden="true" />
              <span>{t("common.refresh")}</span>
            </button>
          </div>
        }
        toolbar={
          <div className="v2-toolbar-row">
            <ToolbarSearch
              label={t("upcoming.search")}
              value={search}
              onChange={(value) => patch("q", value)}
            />
            <select
              className="v2-select"
              aria-label={t("upcoming.performer")}
              value={performerId}
              onChange={(event) => patch("performer", event.target.value)}
            >
              <option value="">{t("upcoming.allPerformers")}</option>
              {(data?.performers ?? []).map((actor) => (
                <option key={actor.id} value={actor.id}>
                  {actor.name}
                </option>
              ))}
            </select>
            <select
              className="v2-select"
              aria-label={t("upcoming.range")}
              value={days ? String(days) : ""}
              onChange={(event) => patch("days", event.target.value)}
            >
              <option value="">{t("upcoming.allDates")}</option>
              <option value="7">{t("upcoming.week")}</option>
              <option value="30">{t("upcoming.month")}</option>
            </select>
            {viewMode === "grid" ? (
              <>
                <select
                  className="v2-select"
                  aria-label={t("discoverUi.toolbar.sort")}
                  value={sort}
                  onChange={(event) => patch("sort", event.target.value)}
                >
                  <option value="date">{t("upcoming.sortDate")}</option>
                  <option value="title">{t("upcoming.sortTitle")}</option>
                </select>
                <V2SortDirectionButton
                  direction={direction}
                  onToggle={() => patch("direction", direction === "asc" ? "desc" : "asc")}
                />
              </>
            ) : null}
          </div>
        }
        error={result.error ? describeQueryError(result.error) : null}
        onRetry={refresh}
        pagination={
          viewMode === "grid" ? (
            <V2Pagination
              label={t("upcoming.title")}
              page={data?.page ?? page}
              pageSize={pageSize}
              totalPages={data?.totalPages ?? null}
              totalCount={data?.totalCount ?? null}
              loading={result.fetching}
              onPageChange={(next) => patch("page", String(next))}
              onPageSizeChange={(next) => patch("pageSize", String(next))}
            />
          ) : null
        }
      >
        {result.fetching && !data ? (
          <div className="v2-panel">
            <V2LoadingState />
          </div>
        ) : !result.error && data && data.items.length === 0 && viewMode === "grid" ? (
          <div
            className="v2-panel"
            style={{
              padding: 28,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <span style={{ color: "var(--v2-secondary)" }}>
              {t(
                data.subscribedCount === 0
                  ? "upcoming.noSubscriptions"
                  : search || performerId || days
                    ? "upcoming.noMatch"
                    : "upcoming.empty",
              )}
            </span>
            {data.subscribedCount === 0 ? (
              <Link className="v2-btn v2-btn--primary v2-btn--sm" to="/performers">
                {t("upcoming.performers")}
              </Link>
            ) : null}
          </div>
        ) : viewMode === "calendar" ? (
          <div style={{ position: "relative" }} aria-busy={result.fetching}>
            <V2LoadingBar active={result.fetching && Boolean(data)} />
            <V2UpcomingCalendar
              items={data?.items ?? []}
              selectedKey={selected?.key ?? null}
              serverToday={serverToday}
              month={calendarMonth}
              onMonthChange={(next) => {
                setCalendarUserNavigated(true);
                setCalendarMonth(next);
              }}
              onSelect={openFilm}
            />
          </div>
        ) : (
          <div style={{ position: "relative" }} aria-busy={result.fetching}>
            <V2LoadingBar active={result.fetching && Boolean(data)} />
            {grouped.map((group) => (
              <section key={group.bucket ?? "all"} className="v2-section-group">
                {group.bucket ? (
                  <div className="v2-section-group-header">
                    <span>{t(`v2.upcoming.buckets.${group.bucket}`)}</span>
                    <span className="v2-mono">{group.entries.length}</span>
                  </div>
                ) : null}
                <div className={`v2-media-grid${selected ? " v2-media-grid--with-inspector" : ""}`}>
                  {group.entries.map(({ item, countdown }) => {
                    const badge = statusFor(item);
                    const actors = normalizeActorLinks(
                      item.performerLinks,
                      item.performerNames,
                      item.performers,
                    );
                    return (
                      <V2MediaGridCard
                        key={item.key}
                        active={selected?.key === item.key}
                        uniformTitle
                        onOpen={() => openFilm(item)}
                        openLabel={t("upcoming.open", {
                          name: item.code || t("upcoming.unknownCode"),
                        })}
                        coverSrc={item.imageUrl}
                        code={item.code || t("upcoming.unknownCode")}
                        releaseDate={item.date}
                        title={item.title}
                        actors={actors}
                        showActorsInBody
                        topLeft={
                          <span
                            className={`v2-media-card__pill${
                              countdown.urgent ? " v2-media-card__pill--urgent" : ""
                            }`}
                          >
                            {formatCountdownPill(countdown, t)}
                          </span>
                        }
                        topRightBadges={
                          badge ? <V2StatusBadge label={badge.label} tone={badge.tone} /> : null
                        }
                      />
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </V2WorkspaceShell>
    </V2MasterDetail>
  );
}
