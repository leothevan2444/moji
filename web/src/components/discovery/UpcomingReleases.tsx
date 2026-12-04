import { LoadingContent } from "../common/LoadingContent";
import { Drawer } from "../layout/Drawer";
import { Pagination } from "../common/pagination/Pagination";
import { ToolbarRow } from "../common/workspace-toolbar/ToolbarRow";
import { sortDirectionAction } from "../common/workspace-toolbar/sortDirection";
import { faRotate } from "@fortawesome/free-solid-svg-icons";
import "../../styles/workspace-toolbar.scss";
import "../../styles/discovery-browse.scss";
import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useMutation } from "urql";
import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import { useTranslation } from "react-i18next";
import {
  UpcomingReleasesDocument,
  RefreshUpcomingReleaseDocument,
  UpcomingReleaseSort,
  SortDirection,
} from "../../graphql/generated/graphql";
import { usePerformerSubscriptionEvents } from "../../hooks/usePerformerSubscriptionEvents";
import {
  UpcomingReleaseCard,
  type UpcomingRelease,
} from "./UpcomingReleaseCard";
import { UpcomingReleaseDetail } from "./UpcomingReleaseDetail";
import { describeQueryError } from "../../services/queryError";
import "../../styles/upcoming.scss";

type Release = UpcomingRelease;
export function safeUpcomingSource(raw: string) {
  try {
    const url = new URL(raw);
    return ["https:", "http:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}
export function upcomingDays(
  date: string,
  timezone: string,
  now = new Date(),
  serverToday?: string,
) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: serverToday ? "UTC" : timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value;
  const today = serverToday
    ? Date.parse(`${serverToday}T00:00:00Z`)
    : Date.UTC(
        Number(part("year")),
        Number(part("month")) - 1,
        Number(part("day")),
      );
  const parsed = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(parsed)
    ? Math.round((parsed - today) / 86400000)
    : null;
}
export function UpcomingReleases({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const pageSize = [12, 24, 48, 96].includes(
    Number(params.get("upcomingPageSize")),
  )
    ? Number(params.get("upcomingPageSize"))
    : 24;
  const sort = params.get("upcomingSort") === "title" ? "title" : "date";
  const direction = params.get("upcomingDirection") === "desc" ? "desc" : "asc";
  const onToolbarHeight = useCallback(() => {}, []);
  const page = Math.max(1, Number(params.get("upcomingPage")) || 1);
  const search = params.get("upcomingSearch") ?? "";
  const performerId = params.get("upcomingPerformer") ?? "";
  const daysValue = Number(params.get("upcomingDays"));
  const days = [7, 30].includes(daysValue) ? daysValue : undefined;
  const [result, execute] = useQuery({
    query: UpcomingReleasesDocument,
    variables: {
      input: {
        page,
        pageSize,
        search,
        performerId: performerId || undefined,
        days,
        sort:
          sort === "title"
            ? UpcomingReleaseSort.Title
            : UpcomingReleaseSort.Date,
        direction:
          direction === "desc" ? SortDirection.Desc : SortDirection.Asc,
      },
    },
    requestPolicy: "cache-and-network",
  });
  const refresh = () => execute({ requestPolicy: "network-only" });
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
  }, [event, refreshSilently]); // Domain events invalidate only this mounted page.
  useEffect(() => {
    const visible = () => {
      if (document.visibilityState === "visible") refreshSilently();
    };
    window.addEventListener("focus", visible);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener("focus", visible);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [refreshSilently]);
  const [mutation, update] = useMutation(RefreshUpcomingReleaseDocument);
  const [selected, setSelected] = useState<Release | null>(null);
  const [feedback, setFeedback] = useState<{
    key: string;
    text: string;
  } | null>(null);
  const data = result.fetching ? undefined : result.data?.upcomingReleases;
  useEffect(() => {
    if (result.fetching) return;
    setSelected((current) =>
      current
        ? (result.data?.upcomingReleases.items.find(
            (item) => item.key === current.key,
          ) ?? current)
        : null,
    );
  }, [result.data, result.fetching]);
  const patch = (key: string, value: string) =>
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value) next.set(key, value);
      else next.delete(key);
      if (key !== "upcomingPage") next.delete("upcomingPage");
      return next;
    });
  const status = (item: Release) => {
    if (item.state === "HANDED_OFF") return t("upcoming.handedOff");
    const count = upcomingDays(
      item.date,
      data?.timezone ?? "UTC",
      undefined,
      data?.today,
    );
    if (
      item.errorCode ||
      item.state === "UNCONFIRMED" ||
      count === null ||
      count <= 0
    )
      return t("upcoming.unconfirmed");
    return null;
  };
  const check = async () => {
    if (!selected) return;
    setFeedback(null);
    const key = selected.key;
    const response = await update({ key });
    if (response.error)
      setFeedback({ key, text: describeQueryError(response.error) });
    else if (response.data) {
      const release = response.data.refreshUpcomingRelease;
      setSelected((current) =>
        current?.key === release.key ? release : current,
      );
      setFeedback({ key, text: t("upcoming.updated") });
      refresh();
    }
  };
  const pagination = (position: "top" | "bottom") => (
    <Pagination
      label={t("upcoming.title")}
      position={position}
      page={data?.page ?? page}
      pageSize={pageSize}
      totalCount={data?.totalCount ?? null}
      totalPages={data?.totalPages ?? null}
      loading={result.fetching}
      onPageChange={(value) => patch("upcomingPage", String(value))}
      onPageSizeChange={(value) => patch("upcomingPageSize", String(value))}
    />
  );
  return (
    <>
      <Drawer
        visibleDrawer="upcoming"
        closing={false}
        title={t("upcoming.title")}
        onClose={onClose}
      >
        <div className="upcoming-browser">
          <div className="workspace-toolbar upcoming-browser__toolbar is-single-row">
            <ToolbarRow
              active
              singleRow
              onHeight={onToolbarHeight}
              search={{
                label: t("upcoming.search"),
                value: search,
                onChange: (value) => patch("upcomingSearch", value),
              }}
              filters={[
                {
                  id: "performer",
                  label: t("upcoming.performer"),
                  value: performerId,
                  onChange: (value) => patch("upcomingPerformer", value),
                  options: [
                    { value: "", label: t("upcoming.allPerformers") },
                    ...(result.data?.upcomingReleases.performers ?? []).map(
                      (actor) => ({ value: actor.id, label: actor.name }),
                    ),
                  ],
                },
                {
                  id: "range",
                  label: t("upcoming.range"),
                  value: days ? String(days) : "",
                  onChange: (value) => patch("upcomingDays", value),
                  options: [
                    { value: "", label: t("upcoming.allDates") },
                    { value: "7", label: t("upcoming.week") },
                    { value: "30", label: t("upcoming.month") },
                  ],
                },
                {
                  id: "sort",
                  label: t("discoverUi.toolbar.sort"),
                  value: sort,
                  onChange: (value) => patch("upcomingSort", value),
                  accessory: sortDirectionAction(
                    t,
                    t(
                      sort === "title"
                        ? "upcoming.sortTitle"
                        : "upcoming.sortDate",
                    ),
                    direction,
                    (value) => patch("upcomingDirection", value),
                  ),
                  options: [
                    { value: "date", label: t("upcoming.sortDate") },
                    { value: "title", label: t("upcoming.sortTitle") },
                  ],
                },
              ]}
              actions={[
                {
                  id: "refresh",
                  label: t("common.refresh"),
                  icon: faRotate,
                  onClick: refresh,
                  busy: result.fetching,
                  disabled: result.fetching,
                },
              ]}
            />
          </div>
          {pagination("top")}
          {result.error ? (
            <div className="empty-card" role="alert">
              <p>{t("upcoming.loadFailed")}</p>
              <button type="button" onClick={refresh}>
                {t("common.retry")}
              </button>
            </div>
          ) : null}
          <LoadingContent loading={result.fetching}>
            <div className="card-grid upcoming-grid">
              {data?.items.map((item) => (
                <UpcomingReleaseCard
                  key={item.key}
                  release={item}
                  status={status(item)}
                  onOpen={() => {
                    setSelected(item);
                    setFeedback(null);
                  }}
                />
              ))}
            </div>
            {data?.items.length === 0 ? (
              <div className="empty-card">
                <p>
                  {t(
                    data.subscribedCount === 0
                      ? "upcoming.noSubscriptions"
                      : search || performerId || days
                        ? "upcoming.noMatch"
                        : "upcoming.empty",
                  )}
                </p>
                {data.subscribedCount === 0 ? (
                  <Link to="/performers">{t("upcoming.performers")}</Link>
                ) : null}
              </div>
            ) : null}
          </LoadingContent>
          {pagination("bottom")}
        </div>
      </Drawer>
      {selected ? (
        <UpcomingReleaseDetail
          release={selected}
          status={status(selected)}
          sourceUrl={safeUpcomingSource(selected.sourceUrl)}
          refreshing={mutation.fetching}
          feedback={feedback?.key === selected.key ? feedback.text : ""}
          onRefresh={() => void check()}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </>
  );
}
