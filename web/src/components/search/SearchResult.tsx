import {
  useRef,
  type ReactNode,
  type MouseEventHandler,
  type PointerEventHandler,
  type FocusEventHandler,
} from "react";
import { Link, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faListCheck,
  faCalendarDays,
  faClipboardQuestion,
  faCirclePlay,
  faCircleInfo,
} from "@fortawesome/free-solid-svg-icons";
import { SceneArtwork } from "../common/SceneArtwork";
import { taskPrimaryState } from "../../utils/taskUtils";
import { qbittorrentStateLabel } from "../../utils/qbittorrentState";
import { reviewHref } from "../reviews/reviewLocation";
import type { SearchCategory, SearchItem } from "./searchResultsModel";

// Every surface uses these destinations and actions; a film result never
// creates a task implicitly or invents a shared lifecycle status.
export function SearchResult({
  item,
  category,
}: {
  item: SearchItem;
  category: SearchCategory;
}) {
  const { t } = useTranslation();
  const location = useLocation();
  const surface = useRef<HTMLDivElement>(null);
  const upcomingParams = new URLSearchParams(location.search);
  upcomingParams.set("upcoming", "1");
  upcomingParams.set("upcomingSearch", item.code || item.title);
  const review = item.reviewKey
    ? reviewHref(location, {
        film: item.reviewKey,
        view:
          item.reviewStatus === "REJECTED"
            ? "HISTORY"
            : item.reviewStatus === "APPROVED"
              ? "RETRY"
              : "PENDING",
      })
    : null;
  const upcoming = `${location.pathname}?${upcomingParams}`;
  const primaryFilmAction = [
    { id: "stash", href: item.stashHref },
    { id: "task", href: item.taskHref },
    { id: "review", href: review },
    { id: "upcoming", href: item.upcomingKey ? upcoming : null },
  ].find(action => action.href);
  const primaryAction = primaryFilmAction?.id;
  const primary = category === "films"
    ? primaryFilmAction?.href
    : category === "work" ? item.taskHref || item.href : item.href;
  const external =
    category === "films" ? Boolean(item.stashHref) : item.external;
  const taskState = item.task ? taskPrimaryState(item.task).label : null;
  const torrentState = item.state
    ? `${qbittorrentStateLabel(item.state, t)}${item.progress != null ? ` · ${Math.round(item.progress * 100)}%` : ""}`
    : null;
  const matchedResource =
    category === "work" && item.taskHref ? item.detail : "";
  const content = (
    <>
      {category === "films" || category === "performers" ? (
        <span
          className={`search-result__image${category === "performers" ? " search-result__image--actor" : ""}`}
        >
          <SceneArtwork src={item.image} alt="" />
        </span>
      ) : null}
      <span className="search-result__copy">
        <strong
          title={
            matchedResource ? `${item.title} · ${matchedResource}` : item.title
          }
        >
          {category === "films" && item.code ? <b>{item.code}　</b> : null}
          {item.title || item.code}
          {matchedResource ? (
            <span className="search-result__matched-resource">
              {" "}
              · {matchedResource}
            </span>
          ) : null}
        </strong>
        {category === "films" ? (
          <span
            title={[...item.performers, item.date].filter(Boolean).join(" · ")}
          >
            {[...item.performers, item.date].filter(Boolean).join(" · ")}
          </span>
        ) : item.detail && !matchedResource ? (
          <span title={item.detail}>{item.detail}</span>
        ) : null}
        <span className="search-result__states" title={[
          item.stashHref ? t("performerUi.inLibrary") : "",
          taskState, torrentState,
          item.associationConflict ? t("downloader.associationConflict") : "",
          !item.stashHref && !item.taskHref && item.reviewStatus ? t(`releaseReview.states.${item.reviewStatus}`) : "",
          !item.stashHref && !item.taskHref && item.upcomingState ? t("upcoming.title") : "",
        ].filter(Boolean).join(" · ")}>
          {item.stashHref ? (
            <span className="tone-success">{t("performerUi.inLibrary")}</span>
          ) : null}
          {taskState ? (
            <span>
              {category === "work"
                ? t("aggregateSearch.taskState", { state: taskState })
                : taskState}
            </span>
          ) : null}
          {torrentState ? (
            <span>
              {category === "work"
                ? t("aggregateSearch.torrentState", { state: torrentState })
                : torrentState}
            </span>
          ) : null}
          {item.associationConflict ? (
            <span className="tone-warn">
              {t("downloader.associationConflict")}
            </span>
          ) : null}
          {!item.stashHref && !item.taskHref && item.reviewStatus ? (
            <span>{t(`releaseReview.states.${item.reviewStatus}`)}</span>
          ) : null}
          {!item.stashHref && !item.taskHref && item.upcomingState ? (
            <span>
              {t(
                item.upcomingState === "UNCONFIRMED"
                  ? "upcoming.unconfirmed"
                  : item.upcomingState === "HANDOFF_PENDING"
                    ? "performerUi.releaseProcessing"
                    : "performerUi.upcoming",
              )}
            </span>
          ) : null}
          {category === "performers" && item.subscribed ? (
            <span>{t("aggregateSearch.subscribed")}</span>
          ) : null}
        </span>
      </span>
    </>
  );
  const torrentURL = (raw: string) => {
    const params = new URLSearchParams(location.search);
    const hash = new URL(raw, "http://moji.invalid").searchParams.get(
      "torrent",
    );
    if (hash) params.set("torrent", hash);
    return `${location.pathname}?${params}`;
  };
  const torrentHref = item.torrentHref ? torrentURL(item.torrentHref) : null;
  const destination =
    category === "work" && !item.taskHref && torrentHref
      ? torrentHref
      : primary;
  const feedback = () => {
    if (
      category !== "films" || !primaryAction ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) return;
    const button = surface.current?.querySelector<HTMLElement>(`[data-result-action="${primaryAction}"]`);
    if (!button) return;
    // Pulse only the independent scale layer. Hover/focus continues to own
    // background, shadow and translation, including while the pulse ends.
    const startScale = getComputedStyle(button).scale;
    button.getAnimations()
      .filter(animation => animation.id === "search-result-pulse")
      .forEach(animation => animation.cancel());
    const pulse = button.animate([
      { scale: startScale === "none" ? "1" : startScale },
      { scale: "1.18", offset: .35 },
      { scale: "1" },
    ], { duration: 420, easing: "ease-out" });
    pulse.id = "search-result-pulse";
  };
  const action = (
    id: string,
    href: string | null | undefined,
    label: string,
    icon: typeof faCircleInfo,
    isExternal = false,
    tooltip?: string,
  ) => {
    const content = <FontAwesomeIcon icon={icon} aria-hidden="true" />;
    return href ? (
      <SearchDestination
        href={href}
        external={isExternal}
        className="icon-button search-result__action"
        label={label}
        tooltip={tooltip}
        actionID={id}
      >
        {content}
      </SearchDestination>
    ) : (
      <button type="button" disabled className="icon-button search-result__action"
        aria-label={label} title={label} data-result-action={id}>
        {content}
      </button>
    );
  };
  return (
    <article className={`search-result search-result--${category}`}>
      <div className="search-result__surface" ref={surface} data-primary-action={category === "films" ? primaryAction : undefined}>
        {destination ? (
          <SearchDestination href={destination} external={external} className="search-result__main"
            tooltip={[item.title, matchedResource, taskState, torrentState, item.associationConflict ? t("downloader.associationConflict") : ""].filter(Boolean).join(" · ")}
            onPointerEnter={event => { if (event.pointerType !== "touch") feedback(); }}
            onFocus={feedback}
            onPointerDown={event => { if (event.button === 0) feedback(); }}
            onClick={feedback}>
            {content}
          </SearchDestination>
        ) : <div className="search-result__main">{content}</div>}
        {category === "work" ? (
          <div className="search-result__torrent-link">
            {action("torrent", torrentHref,
              t("aggregateSearch.viewTorrent"), faCircleInfo, false, item.torrentName || undefined)}
          </div>
        ) : null}
        {category === "films" ? (
          <div className="search-result__actions">
            {action("stash", item.stashHref, t("aggregateSearch.openStash"), faCirclePlay, true)}
            {action("task", item.taskHref, t("trending.viewTask"), faListCheck)}
            {action("torrent", torrentHref, t("aggregateSearch.viewTorrent"), faCircleInfo)}
            {action("review", review, t("releaseReview.title"), faClipboardQuestion)}
            {action("upcoming", item.upcomingKey ? upcoming : null, t("upcoming.title"), faCalendarDays)}
          </div>
        ) : null}
      </div>
    </article>
  );
}
function SearchDestination({
  href,
  external,
  className,
  children,
  label,
  tooltip,
  actionID,
  onPointerDown,
  onPointerEnter,
  onFocus,
  onClick,
}: {
  actionID?: string;
  onPointerDown?: PointerEventHandler<HTMLAnchorElement>;
  onPointerEnter?: PointerEventHandler<HTMLAnchorElement>;
  onFocus?: FocusEventHandler<HTMLAnchorElement>;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
  label?: string;
  tooltip?: string;
  href: string;
  external?: boolean;
  className: string;
  children: ReactNode;
}) {
  const location = useLocation();
  // Home already owns a task drawer. Keep its search window and page mounted
  // instead of navigating to the task workbench beneath the drawer.
  const task =
    !external && location.pathname === "/"
      ? /^\/tasks\/([^/?#]+)$/.exec(href)
      : null;
  let destination = href;
  if (task) {
    const params = new URLSearchParams(location.search);
    params.set("task", decodeURIComponent(task[1]));
    params.delete("check");
    params.delete("resolve");
    params.delete("files");
    destination = `${location.pathname}?${params}`;
  }
  return (
    <Link
      data-search-action
      data-result-action={actionID}
      onPointerDown={onPointerDown}
      onPointerEnter={onPointerEnter}
      onFocus={onFocus}
      onClick={onClick}
      title={tooltip ?? label}
      aria-label={label}
      className={className}
      to={destination}
      preventScrollReset
      target={external ? "_blank" : undefined}
      rel={external ? "noopener noreferrer" : undefined}
      reloadDocument={external}
      state={{
        backgroundLocation: {
          pathname: location.pathname,
          search: location.search,
        },
      }}
    >
      {children}
    </Link>
  );
}
