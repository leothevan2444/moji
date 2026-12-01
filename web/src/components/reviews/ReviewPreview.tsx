import { LoadingContent } from "../common/LoadingContent";
import { reviewHref } from "./reviewLocation";
import { useCallback, useEffect } from "react";
import { Link, useLocation } from "react-router";

import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import { useTranslation } from "react-i18next";
import {
  ReleaseReviewsDocument,
  ReleaseReviewStatus,
  ReleaseReviewView,
} from "../../graphql/generated/graphql";
import { usePerformerSubscriptionEvents } from "../../hooks/usePerformerSubscriptionEvents";
import { SceneArtwork } from "../common/SceneArtwork";
import { describeQueryError } from "../../services/queryError";
import "../../styles/release-review.scss";
export function ReviewPreview() {
  const { t } = useTranslation(),
    location = useLocation();
  const [{ data, error, fetching }, reload] = useQuery({
    query: ReleaseReviewsDocument,
    variables: {
      input: {
        view: ReleaseReviewView.Pending,
        status: ReleaseReviewStatus.All,
        page: 1,
        pageSize: 4,
      },
    },
    requestPolicy: "cache-and-network",
  });
  const refresh = useCallback(() => reload({ requestPolicy: "network-only", silent: true }), [reload]);
  const { event } = usePerformerSubscriptionEvents({
    enabled: true,
    onRefresh: refresh,
  });
  useEffect(() => {
    if (!event) return;
    const timer = window.setTimeout(refresh, 200);
    return () => window.clearTimeout(timer);
  }, [event, refresh]);
  useEffect(() => {
    const visible = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", visible);
    return () => document.removeEventListener("visibilitychange", visible);
  }, [refresh]);
  const connection = fetching ? undefined : data?.releaseReviews;
  return (
    <section
      className="section-band section-band--preview review-preview"
      aria-label={t("releaseReview.title")}
    >
      <div className="review-preview__header">
        <h2>
          {t("releaseReview.title")}{" "}
          {connection ? (
            <span className="tag">{connection.pendingCount}</span>
          ) : null}
        </h2>
        <Link to={reviewHref(location)}>
          {t("releaseReview.viewAll")}
        </Link>
      </div>
      {error ? (
        <p role="status" className="inline-error">
          {describeQueryError(error)}
        </p>
      ) : null}
      <LoadingContent variant="section" loading={fetching}>
      <div className="review-preview__items" aria-busy={fetching}>
        {connection?.items.map((item) => (
          <Link
            key={item.key}
            className="review-preview__item"
            to={reviewHref(location, {film:item.key})}
          >
            <div className="review-preview__cover">
              <SceneArtwork src={item.imageUrl} alt="" />
            </div>
            <div className="review-preview__copy">
              <strong>{item.code || item.title}</strong>
              <span>
                {t(`releaseReview.reasons.${item.reasonCode}`, {
                  defaultValue: t("releaseReview.reasons.unknown"),
                })}
              </span>
            </div>
          </Link>
        ))}
      </div>
      </LoadingContent>
      {!fetching && !error && !connection?.items.length ? (
        <p className="band-note">{t("releaseReview.previewEmpty")}</p>
      ) : null}
    </section>
  );
}
