import { useState } from "react";
import { Link, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowRight,
  faCircleCheck,
  faDownload,
  faCirclePlay,
  faPlus,
  faClock,
  faClipboardCheck,
} from "@fortawesome/free-solid-svg-icons";
import { reviewHref } from "../reviews/reviewLocation";
import "../../styles/discovered-scene-action.scss";

type Scene = {
  key: string;
  code?: string | null;
  taskId?: string | null;
  inLibrary?: boolean | null;
  stashSceneUrl?: string | null;
  upcomingState?: string | null;
  reviewStatus?: string | null;
};
export function DiscoveredSceneAction({
  scene,
  onDownload,
  compact = true,
}: {
  scene: Scene;
  onDownload: () => void;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const location = useLocation();
  const [expanded, setExpanded] = useState(false);
  const upcomingLabel = t(
    scene.upcomingState === "UNCONFIRMED"
      ? "upcoming.unconfirmed"
      : scene.upcomingState === "HANDOFF_PENDING"
        ? "performerUi.releaseProcessing"
        : "performerUi.upcoming",
  );
  if (!compact) {
    if (scene.inLibrary)
      return (
        <div className="discovery-film__library">
          <span className="status-chip performer-scene-card__business-state tone-success">
            <FontAwesomeIcon icon={faCircleCheck} />
            {t("performerUi.inLibrary")}
          </span>
          {scene.stashSceneUrl ? (
            <a
              className="icon-button"
              href={scene.stashSceneUrl}
              target="_blank"
              rel="noopener noreferrer"
              title={t("workbench.openStash")}
              aria-label={t("workbench.openStash")}
            >
              <FontAwesomeIcon icon={faCirclePlay} />
            </a>
          ) : null}
        </div>
      );
    if (scene.taskId)
      return (
        <Link
          className="status-chip performer-scene-card__business-state tone-info"
          to={`/tasks/${encodeURIComponent(scene.taskId)}`}
          state={{ backgroundLocation: location }}
        >
          <FontAwesomeIcon icon={faArrowRight} />
          {t("trending.viewTask")}
        </Link>
      );
    if (scene.upcomingState)
      return (
        <span
          className={`status-chip performer-scene-card__business-state ${scene.upcomingState === "UNCONFIRMED" ? "tone-warn" : "tone-info"}`}
        >
          <FontAwesomeIcon icon={faClock} />
          {upcomingLabel}
        </span>
      );
    if (scene.reviewStatus && scene.reviewStatus !== "RESOLVED")
      return (
        <Link
          className="status-chip performer-scene-card__business-state tone-warn"
          to={reviewHref(location, {
            film: scene.key.replace("stashbox-search:", "stashbox:"),
          })}
        >
          <FontAwesomeIcon icon={faClipboardCheck} />
          {t(`releaseReview.states.${scene.reviewStatus}`)}
        </Link>
      );
    return (
      <button
        type="button"
        className="status-chip performer-scene-card__business-state performer-scene-card__create-task tone-warn"
        disabled={!scene.code}
        onClick={onDownload}
      >
        <FontAwesomeIcon icon={faPlus} />
        {t("performerUi.createTask")}
      </button>
    );
  }
  if (scene.inLibrary)
    return (
      <div
        className={`scene-library-action${expanded ? " is-expanded" : ""}`}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") setExpanded(true);
        }}
        onPointerLeave={(event) => {
          if (!event.currentTarget.contains(document.activeElement))
            setExpanded(false);
        }}
        onFocusCapture={() => setExpanded(true)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget))
            setExpanded(false);
        }}
      >
        {scene.stashSceneUrl ? (
          <button
            type="button"
            className="trending-card__state scene-library-action__toggle"
            aria-label={t("performerUi.inLibrary")}
            title={t("performerUi.sceneInLibrary")}
            aria-expanded={expanded}
            onClick={() => setExpanded(true)}
          >
            <FontAwesomeIcon icon={faCircleCheck} />
          </button>
        ) : (
          <span
            className="trending-card__state"
            role="img"
            aria-label={t("performerUi.inLibrary")}
            title={t("performerUi.sceneInLibrary")}
          >
            <FontAwesomeIcon icon={faCircleCheck} />
          </span>
        )}
        {scene.stashSceneUrl ? (
          <a
            className="trending-card__action scene-library-action__play"
            href={scene.stashSceneUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t("workbench.openStash")}
            title={t("workbench.openStash")}
          >
            <FontAwesomeIcon icon={faCirclePlay} />
          </a>
        ) : null}
      </div>
    );
  if (scene.taskId)
    return (
      <Link
        className="trending-card__action"
        to={`/tasks/${encodeURIComponent(scene.taskId)}`}
        state={{ backgroundLocation: location }}
        aria-label={t("trending.viewTask")}
        title={t("trending.viewTask")}
      >
        <FontAwesomeIcon icon={faArrowRight} />
      </Link>
    );
  if (scene.upcomingState)
    return (
      <span
        className="trending-card__state"
        role="img"
        aria-label={t(
          scene.upcomingState === "UNCONFIRMED"
            ? "upcoming.unconfirmed"
            : scene.upcomingState === "HANDOFF_PENDING"
              ? "performerUi.releaseProcessing"
              : "performerUi.upcoming",
        )}
        title={t(
          scene.upcomingState === "UNCONFIRMED"
            ? "upcoming.unconfirmed"
            : scene.upcomingState === "HANDOFF_PENDING"
              ? "performerUi.releaseProcessing"
              : "performerUi.upcoming",
        )}
      >
        <FontAwesomeIcon icon={faClock} />
      </span>
    );
  if (scene.reviewStatus && scene.reviewStatus !== "RESOLVED")
    return (
      <Link
        className="trending-card__action"
        title={t(`releaseReview.states.${scene.reviewStatus}`)}
        aria-label={t(`releaseReview.states.${scene.reviewStatus}`)}
        to={reviewHref(location, {
          film: scene.key.replace("stashbox-search:", "stashbox:"),
        })}
      >
        <FontAwesomeIcon icon={faClipboardCheck} />
      </Link>
    );
  return (
    <button
      type="button"
      className="trending-card__action"
      disabled={!scene.code}
      aria-label={t("trending.download")}
      title={t("trending.download")}
      onClick={onDownload}
    >
      <FontAwesomeIcon icon={faDownload} />
    </button>
  );
}
