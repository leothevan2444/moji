import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowUpRightFromSquare } from "@fortawesome/free-solid-svg-icons";
import { useTranslation } from "react-i18next";
import { CardSelectionControl } from "../common/CardSelectionControl";
import { workspaceToolbarIcons as icons } from "../common/workspace-toolbar/icons";
import { SceneArtwork } from "../common/SceneArtwork";
import {
  ReleaseReviewAction,
  ReleaseReviewStatus,
} from "../../graphql/generated/graphql";
import {
  canReviewAction,
  canSelectReview,
  type ReviewFilm,
} from "./reviewActions";

export function ReviewActions({
  item,
  busy,
  onAction,
}: {
  item: ReviewFilm;
  busy: boolean;
  onAction: (action: ReleaseReviewAction) => void;
}) {
  const { t } = useTranslation();
  const actions = [
    {
      action: ReleaseReviewAction.Download,
      label: t(item.error ? "releaseReview.retry" : "releaseReview.download"),
      icon: item.error ? icons.retry : icons.createDownload,
    },
    {
      action: ReleaseReviewAction.Reject,
      label: t("releaseReview.reject"),
      icon: icons.exitSelection,
    },
    {
      action: ReleaseReviewAction.Reconsider,
      label: t("releaseReview.reconsider"),
      icon: icons.reconsider,
    },
  ];
  return (
    <>
      {actions
        .filter(({ action }) => canReviewAction(item, action))
        .map(({ action, label, icon }) => (
          <button
            key={action}
            type="button"
            className={`release-review__decision release-review__decision--${action.toLowerCase()}${action === ReleaseReviewAction.Download ? "" : " ghost-button"}`}
            disabled={busy}
            aria-label={label}
            title={label}
            onClick={(event) => {
              event.stopPropagation();
              onAction(action);
            }}
          >
            <FontAwesomeIcon
              className="release-review__decision-icon"
              icon={icon}
              aria-hidden="true"
            />
            <span className="release-review__decision-label">{label}</span>
          </button>
        ))}
    </>
  );
}

export function ReviewFilmCard({
  item,
  selecting,
  checked,
  busy,
  onToggle,
  onOpen,
  onAction,
  onOpenTask,
}: {
  item: ReviewFilm;
  selecting: boolean;
  checked: boolean;
  busy: boolean;
  onToggle: () => void;
  onOpen: () => void;
  onAction: (action: ReleaseReviewAction) => void;
  onOpenTask: () => void;
}) {
  const { t } = useTranslation();
  const selectable = canSelectReview(item);
  const actors =
    item.performerNames.join("、") ||
    item.performers.map((actor) => actor.name).join("、");
  return (
    <article
      className={`release-review__item selection-card${selecting ? " is-selection-mode" : ""}${checked ? " is-selected" : ""}${!selectable ? " is-unselectable" : ""}${busy ? " is-pending" : ""}`}
      aria-busy={busy || undefined}
      onClick={() => {
        if (selecting && selectable && !busy) onToggle();
      }}
    >
      <div className="release-review__cover">
        {selecting ? (
          <CardSelectionControl
            checked={checked}
            disabled={busy || !selectable}
            label={t("releaseReview.select", { code: item.code || item.title })}
            inputClassName="release-review__selector"
            onChange={onToggle}
          />
        ) : null}
        <button
          type="button"
          className="release-review__artwork"
          disabled={selecting}
          onClick={onOpen}
          aria-label={t("releaseReview.detail")}
        >
          <SceneArtwork src={item.imageUrl} alt="" />
        </button>
      </div>
      <div className="release-review__heading">
        <h3>
          <button
            type="button"
            disabled={selecting}
            onClick={onOpen}
            title={item.code || item.title}
          >
            {item.code || item.title}
          </button>
        </h3>
        {item.vr || item.status !== ReleaseReviewStatus.Pending ? (
          <span className="release-review__badges">
            {item.vr ? (
              <span className="tag" title="VR">
                VR
              </span>
            ) : null}
            {item.status !== ReleaseReviewStatus.Pending ? (
              <span
                className={`tag review-state--${item.status.toLowerCase()}`}
                title={t(`releaseReview.states.${item.status}`)}
              >
                {t(`releaseReview.states.${item.status}`)}
              </span>
            ) : null}
          </span>
        ) : null}
      </div>
      <div className="release-review__info">
        <p className="release-review__title" title={item.title}>
          {item.title}
        </p>
        <p className="release-review__reason">
          {t("releaseReview.reason", {
            reason: t(`releaseReview.reasons.${item.reasonCode}`, {
              defaultValue: t("releaseReview.reasons.unknown"),
            }),
          })}
        </p>
        <p className="release-review__meta">
          <span className="release-review__actors" title={actors}>
            {actors}
          </span>
          <span className="release-review__date">
            {item.date || t("releaseReview.unknownDate")}
          </span>
        </p>
        {item.error ? (
          <p className="inline-error" role="status">
            {t("releaseReview.resultsByCode.TASK_CREATION_FAILED")}
          </p>
        ) : null}
      </div>
      {!selecting ? (
        <div className="release-review__actions">
          <ReviewActions item={item} busy={busy} onAction={onAction} />
          {item.taskId ? (
            <button
              type="button"
              className="ghost-button release-review__decision"
              onClick={onOpenTask}
              aria-label={t("releaseReview.openTask")}
              title={t("releaseReview.openTask")}
            >
              <FontAwesomeIcon
                className="release-review__decision-icon"
                icon={faArrowUpRightFromSquare}
                aria-hidden="true"
              />
              <span className="release-review__decision-label">
                {t("releaseReview.openTask")}
              </span>
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
