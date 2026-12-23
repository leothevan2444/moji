import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowUpRightFromSquare,
  faCalendarDays,
  faGrip,
  faRotate,
  faRotateRight,
  faXmark,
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
import { V2MasterDetail } from "../components/V2MasterDetail";
import { V2Pagination } from "../components/V2Pagination";
import { V2StatusBadge } from "../components/V2StatusBadge";
import { V2UpcomingCalendar } from "../components/V2UpcomingCalendar";
import { mergeActorLinks } from "../utils/actorDisplay";
import {
  classifyUpcomingDate,
  groupUpcomingItems,
  isCodeVr,
  type UpcomingCountdown,
} from "../utils/upcomingGrouping";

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
  const viewMode: "grid" | "calendar" = params.get("view") === "calendar" ? "calendar" : "grid";
  const search = params.get("q") ?? "";
  const performerId = params.get("performer") ?? "";
  const daysRaw = Number(params.get("days"));
  const days = [7, 30].includes(daysRaw) ? daysRaw : undefined;
  const sort = params.get("sort") === "title" ? "title" : "date";
  const direction = params.get("direction") === "desc" ? "desc" : "asc";

  const [selected, setSelected] = useState<UpcomingRelease | null>(null);
  const [feedback, setFeedback] = useState<{ key: string; text: string } | null>(null);

  const [result, execute] = useQuery({
    query: UpcomingReleasesDocument,
    variables: {
      input: {
        page: viewMode === "calendar" ? 1 : page,
        pageSize: viewMode === "calendar" ? 100 : pageSize,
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
    setSelected(null);
    setFeedback(null);
  }, [page, pageSize, search, performerId, days, sort, direction]);

  useEffect(() => {
    if (result.fetching || !data) return;
    setSelected((current) =>
      current ? (data.items.find((item) => item.key === current.key) ?? null) : null,
    );
  }, [data, result.fetching]);

  const patch = (key: string, value: string) => {
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (value) next.set(key, value);
        else next.delete(key);
        if (key !== "page" && key !== "view") next.delete("page");
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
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
      setSelected((current) => (current?.key === updated.key ? updated : current));
      setFeedback({ key, text: t("upcoming.updated") });
      refresh();
    }
  };

  const selectedSourceUrl = selected ? safeUpcomingSource(selected.sourceUrl) : null;
  const selectedStatus = selected ? statusFor(selected) : null;

  return (
    <V2MasterDetail
      inspectorOpen={Boolean(selected)}
      onCloseInspector={() => setSelected(null)}
      inspector={
        selected ? (
          <aside className="v2-inspector" aria-label={selected.code || t("upcoming.title")}>
            <div className="v2-inspector__header">
              <div style={{ minWidth: 0 }}>
                <div className="v2-mono" style={{ fontSize: 14, fontWeight: 600 }}>
                  {selected.code || t("upcoming.unknownCode")}
                </div>
                <div className="v2-mono" style={{ fontSize: 11, color: "var(--v2-secondary)" }}>
                  {t("upcoming.expected", { date: selected.date })}
                </div>
              </div>
              <button
                type="button"
                className="v2-btn v2-btn--ghost v2-btn--sm"
                aria-label={t("v2.tasks.closeInspector")}
                onClick={() => setSelected(null)}
              >
                <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
              </button>
            </div>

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

              <div>
                <h3 style={{ margin: "0 0 8px", fontSize: 15, fontWeight: 600, lineHeight: 1.4 }}>
                  {selected.title}
                </h3>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <V2StatusBadge
                    label={formatCountdownPill(
                      classifyUpcomingDate(selected.date, timezone, serverToday),
                      t,
                    )}
                    tone="accent"
                    mono
                  />
                  {selectedStatus ? (
                    <V2StatusBadge label={selectedStatus.label} tone={selectedStatus.tone} />
                  ) : null}
                </div>
              </div>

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
                  <dd style={{ display: "flex", gap: "4px 10px", flexWrap: "wrap" }}>
                    {(() => {
                      const actors = mergeActorLinks(selected.performerNames, selected.performers);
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

              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", paddingTop: 10, borderTop: "1px solid var(--v2-rule)" }}>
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
        <section className="v2-panel">
          <div className="v2-panel__header">
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{t("upcoming.title")}</h2>
              {data ? (
                <V2StatusBadge
                  label={t("pagination.items", { total: data.totalCount })}
                  mono
                />
              ) : null}
              {data?.timezone ? (
                <span className="v2-mono" style={{ fontSize: 11, color: "var(--v2-ash)" }}>
                  {data.timezone}
                </span>
              ) : null}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div className="v2-segmented" role="group" aria-label={t("v2.upcoming.viewToggle")}>
                <button
                  type="button"
                  className={`v2-segmented__btn${viewMode === "grid" ? " is-active" : ""}`}
                  aria-pressed={viewMode === "grid"}
                  onClick={() => patch("view", "")}
                >
                  <FontAwesomeIcon icon={faGrip} aria-hidden="true" />
                  <span>{t("v2.upcoming.viewGrid")}</span>
                </button>
                <button
                  type="button"
                  className={`v2-segmented__btn${viewMode === "calendar" ? " is-active" : ""}`}
                  aria-pressed={viewMode === "calendar"}
                  onClick={() => patch("view", "calendar")}
                >
                  <FontAwesomeIcon icon={faCalendarDays} aria-hidden="true" />
                  <span>{t("v2.upcoming.viewCalendar")}</span>
                </button>
              </div>
              <button
                type="button"
                className="v2-btn v2-btn--sm"
                disabled={result.fetching}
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
              background: "var(--v2-canvas)",
            }}
          >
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
            <select
              className="v2-select"
              aria-label={t("discoverUi.toolbar.sort")}
              value={sort}
              onChange={(event) => patch("sort", event.target.value)}
            >
              <option value="date">{t("upcoming.sortDate")}</option>
              <option value="title">{t("upcoming.sortTitle")}</option>
            </select>
            <button
              type="button"
              className="v2-btn v2-btn--sm"
              onClick={() => patch("direction", direction === "asc" ? "desc" : "asc")}
            >
              {direction === "asc" ? t("sortControls.asc") : t("sortControls.desc")}
            </button>
          </div>
        </section>

        {result.error ? (
          <div
            className="v2-panel"
            role="alert"
            style={{
              padding: "12px 16px",
              borderColor: "var(--v2-danger-border)",
              background: "var(--v2-danger-wash)",
              color: "var(--v2-danger)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <span>{describeQueryError(result.error)}</span>
            <button type="button" className="v2-btn v2-btn--sm" onClick={refresh}>
              {t("common.retry")}
            </button>
          </div>
        ) : null}

        {result.fetching && !data ? (
          <div className="v2-panel" style={{ padding: 24, color: "var(--v2-secondary)" }}>
            {t("common.loading")}
          </div>
        ) : !result.error && data && data.items.length === 0 ? (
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
          <V2UpcomingCalendar
            items={data?.items ?? []}
            selectedKey={selected?.key ?? null}
            serverToday={serverToday}
            onSelect={(item) => {
              setSelected(item);
              setFeedback(null);
            }}
          />
        ) : (
          grouped.map((group) => (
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
                  const isActive = selected?.key === item.key;
                  const vr = isCodeVr(item.code);
                  const actors = mergeActorLinks(item.performerNames, item.performers);
                  const actorTooltip = actors.map((actor) => actor.name).join("、");
                  return (
                    <article
                      key={item.key}
                      className={`v2-media-card v2-media-card--upcoming${isActive ? " is-active" : ""}`}
                    >
                      <button
                        type="button"
                        style={{
                          padding: 0,
                          border: "none",
                          background: "transparent",
                          textAlign: "left",
                          cursor: "pointer",
                          display: "flex",
                          flexDirection: "column",
                          flex: 1,
                        }}
                        aria-label={t("upcoming.open", {
                          name: item.code || t("upcoming.unknownCode"),
                        })}
                        onClick={() => {
                          setSelected(item);
                          setFeedback(null);
                        }}
                      >
                        <div className="v2-media-card__cover">
                          {item.imageUrl ? (
                            <img
                              className="v2-media-card__img"
                              src={item.imageUrl}
                              alt={item.code || item.title}
                              loading="lazy"
                              data-nsfw="true"
                            />
                          ) : (
                            <span className="v2-mono" style={{ color: "var(--v2-ash)" }}>
                              —
                            </span>
                          )}
                          <div className="v2-media-card__overlay-tl">
                            <span
                              className={`v2-media-card__pill${
                                countdown.urgent ? " v2-media-card__pill--urgent" : ""
                              }`}
                            >
                              {formatCountdownPill(countdown, t)}
                            </span>
                          </div>
                          {vr ? (
                            <div className="v2-media-card__overlay-br">
                              <span className="v2-media-card__pill v2-media-card__pill--vr">
                                VR
                              </span>
                            </div>
                          ) : null}
                        </div>

                        <div className="v2-media-card__body">
                          <div className="v2-media-card__code-row">
                            <span className="v2-mono" style={{ fontWeight: 600 }}>
                              {item.code || t("upcoming.unknownCode")}
                            </span>
                            <time
                              className="v2-mono"
                              style={{ fontSize: 11, color: "var(--v2-secondary)" }}
                              dateTime={item.date || undefined}
                            >
                              {item.date}
                            </time>
                          </div>
                          <p className="v2-media-card__title" title={item.title}>
                            {item.title}
                          </p>
                        </div>
                      </button>

                      <div className="v2-media-card__footer v2-media-card__footer--upcoming">
                        <div className="v2-actor-line" title={actorTooltip || undefined}>
                          {actors.length > 0 ? (
                            actors.map((actor, index) => (
                              <span key={actor.id ? `stash:${actor.id}` : `name:${actor.name}`}>
                                {index > 0 ? "、" : null}
                                {actor.id ? (
                                  <Link
                                    to={`/performers/${encodeURIComponent(actor.id)}`}
                                    className="v2-actor-link"
                                  >
                                    {actor.name}
                                  </Link>
                                ) : (
                                  <span className="v2-actor-text">{actor.name}</span>
                                )}
                              </span>
                            ))
                          ) : (
                            <span className="v2-actor-text">—</span>
                          )}
                        </div>
                        {badge ? <V2StatusBadge label={badge.label} tone={badge.tone} /> : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))
        )}

        {viewMode === "grid" ? (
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
        ) : null}
    </V2MasterDetail>
  );
}
