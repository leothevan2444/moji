import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowUpRightFromSquare,
  faTriangleExclamation,
} from "@fortawesome/free-solid-svg-icons";
import { useTranslation } from "react-i18next";
import { Drawer } from "../layout/Drawer";
import { SceneArtwork } from "../common/SceneArtwork";
import { ReviewActions } from "./ReviewFilmCard";
import { type ReleaseReviewAction } from "../../graphql/generated/graphql";
import { useAppTimezone } from "../../hooks/useAppTimezone";
import { formatDateTime } from "../../utils";
import type { ReviewFilm } from "./reviewActions";

function safeSource(raw?: string | null) {
  try {
    const url = new URL(raw ?? "");
    return /^https?:$/.test(url.protocol) && !url.username && !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}

export function ReviewFilmDetail({
  film,
  loading,
  error,
  busy,
  onClose,
  onRefresh,
  onAction,
  onOpenTask,
}: {
  film?: ReviewFilm;
  loading: boolean;
  error?: string | null;
  busy: boolean;
  onClose: () => void;
  onRefresh: () => void;
  onAction: (action: ReleaseReviewAction) => void;
  onOpenTask: () => void;
}) {
  useAppTimezone();
  const { t } = useTranslation();
  const source = safeSource(film?.url);
  const actors = film?.performerNames.length
    ? film.performerNames
    : (film?.performers.map((actor) => actor.name) ?? []);
  const failure = film?.error
    ? t(`checkDetails.errors.${film.failureCode}`, {
        defaultValue: t("checkDetails.errors.MANUAL_REVIEW_REQUIRED"),
      })
    : null;
  const footer = film ? (
    <div
      className="review-detail__footer"
      role="group"
      aria-label={t("releaseReview.detailActions")}
    >
      <div className="review-detail__decisions">
        <ReviewActions item={film} busy={busy} onAction={onAction} />
        {film.taskId ? (
          <button type="button" className="primary-button" onClick={onOpenTask}>
            <FontAwesomeIcon
              icon={faArrowUpRightFromSquare}
              aria-hidden="true"
            />
            {t("releaseReview.openTask")}
          </button>
        ) : null}
      </div>
      {source ? (
        <a
          className="profile-action-icon review-detail__source"
          href={source}
          target="_blank"
          rel="noreferrer"
          referrerPolicy="no-referrer"
          title={t("releaseReview.openSource")}
          aria-label={t("releaseReview.openSource")}
        >
          <FontAwesomeIcon icon={faArrowUpRightFromSquare} aria-hidden="true" />
        </a>
      ) : null}
    </div>
  ) : undefined;
  return (
    <Drawer
      visibleDrawer="discovery"
      closing={false}
      className="drawer--review-film"
      title={film?.code || film?.title || t("releaseReview.detail")}
      onClose={onClose}
      footer={footer}
    >
      {error ? (
        <div className="review-detail__load-error" role="alert">
          <p>{error}</p>
          <button
            type="button"
            className="ghost-button"
            disabled={loading}
            onClick={onRefresh}
          >
            {t("common.retry")}
          </button>
        </div>
      ) : null}
      {film ? (
        <article className="review-detail" aria-busy={loading}>
          <h3 className="review-detail__title" title={film.title || film.code}>
            {film.title || film.code}
          </h3>
          <div className="review-detail__poster">
            <SceneArtwork src={film.imageUrl} alt="" loading="eager" />
          </div>
          <div className="review-detail__content">
            <section
              className="review-detail__decision"
              aria-label={t("releaseReview.reasonFilter")}
            >
              <div className="review-detail__state">
                <span>{t("releaseReview.statusLabel")}</span>
                <p>{t(`releaseReview.states.${film.status}`)}</p>
              </div>
              <div className="review-detail__reason">
                <span>{t("releaseReview.reasonFilter")}</span>
                <p>
                  {t(`releaseReview.reasons.${film.reasonCode}`, {
                    defaultValue: t("releaseReview.reasons.unknown"),
                  })}
                </p>
              </div>
            </section>
            <dl className="review-detail__metadata">
              <div>
                <dt>{t("releaseReview.metadata.releaseDate")}</dt>
                <dd>
                  {film.date ? (
                    <time dateTime={film.date}>{film.date}</time>
                  ) : (
                    t("releaseReview.unknownDate")
                  )}
                  {film.vr ? (
                    <span className="review-detail__format">VR</span>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt>{t("releaseReview.metadata.performers")}</dt>
                <dd>
                  {actors.length
                    ? actors.join("、")
                    : t("releaseReview.metadata.unknownPerformers")}
                </dd>
              </div>
            </dl>
            {failure ? (
              <section
                className="review-detail__failure"
                aria-label={t("releaseReview.views.RETRY")}
              >
                <h4>
                  <FontAwesomeIcon
                    icon={faTriangleExclamation}
                    aria-hidden="true"
                  />
                  {t("releaseReview.views.RETRY")}
                </h4>
                <p>{failure}</p>
                <details>
                  <summary>{t("releaseReview.error")}</summary>
                  {film.failureCode ? <code>{film.failureCode}</code> : null}
                  <p>{film.error}</p>
                </details>
              </section>
            ) : null}
            <dl className="review-detail__timestamps">
              <div>
                <dt>{t("releaseReview.sorts.SEEN")}</dt>
                <dd>
                  <time dateTime={film.seenAt}>
                    {formatDateTime(film.seenAt)}
                  </time>
                </dd>
              </div>
              <div>
                <dt>{t("releaseReview.metadata.updatedAt")}</dt>
                <dd>
                  <time dateTime={film.updatedAt}>
                    {formatDateTime(film.updatedAt)}
                  </time>
                </dd>
              </div>
            </dl>
          </div>
        </article>
      ) : loading ? (
        <div
          className="review-detail__loading"
          role="status"
          aria-label={t("common.loading")}
        >
          <div className="skeleton skeleton-card" />
        </div>
      ) : !error ? (
        <p className="review-detail__empty">{t("releaseReview.notFound")}</p>
      ) : null}
    </Drawer>
  );
}
