import { reviewHref } from "../reviews/reviewLocation";
import { CardSelectionControl } from "../common/CardSelectionControl";
import { useAppTimezone } from "../../hooks/useAppTimezone";
import { ActivityLevelIcons } from "./ActivityLevelIcons";
import { activityDisplayStatus, activityRankForDisplay } from "./performerActivityStatus";
import type { PerformerActivityQuery } from "../../graphql/generated/graphql";
import { faBookmark, faClipboardQuestion, faHeart, faPlayCircle, faBinoculars } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useState } from "react";
import { createPortal } from "react-dom";
import { Drawer } from "../layout/Drawer";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router";
import { formatDateTime, formatRelative, performerThumbnailURL, performerInitials, stashPerformerURL } from "../../utils";
import { performerCheckRun } from "../../hooks/useSubscriptionChecks";
import type { PerformersPageProps, StashPerformerEntry, SubscribedPerformerEntry } from "./types";

type CardPage = Pick<PerformersPageProps, "checkActivity" | "checksLoading" | "checksError" | "checkStarting" | "stashBaseURL" | "performerSelectionMode" | "selectedPerformerIds" | "performerBatchPending" | "pendingSubscriptionID" | "onTogglePerformerSelection" | "onOpenPerformer" | "onToggle" | "onRefreshOne" | "stashPerformersError">;

export function PerformerCard({ performer, subscription, reviewCount, page, activity }: { activity?: PerformerActivityQuery["performerActivity"]; performer: StashPerformerEntry; subscription: SubscribedPerformerEntry | null; reviewCount: number; page: CardPage; }) {
  useAppTimezone();
  const location = useLocation();
  const { t } = useTranslation();
  const [showCheckError, setShowCheckError] = useState(false);
  const { stashBaseURL, performerSelectionMode, selectedPerformerIds, performerBatchPending, pendingSubscriptionID, onTogglePerformerSelection, onOpenPerformer, onToggle, onRefreshOne } = page;
  const selected = performerSelectionMode && selectedPerformerIds.includes(performer.id);
  const pending = pendingSubscriptionID === performer.id;
  const checkRun = performerCheckRun(page.checkActivity, performer.id);
  const checkItem = checkRun;
  const checkDisabled = pending || Boolean(checkRun || page.checkActivity?.allRunId || page.checkStarting || page.checksLoading || page.checksError);
  const displayedRank = activityRankForDisplay(activity);
  const ratingStatus = activityDisplayStatus(activity, Boolean(page.stashPerformersError), checkItem?.status);
  const rankLabel = t("performerActivity.rankLabel", {rank:displayedRank});
  const rankDescription = displayedRank ? rankLabel : `${t("performerActivity.cardUnknown")} ${t(`performerActivity.details.${ratingStatus}`)}`;
  const imageURL = performerThumbnailURL(performer.imagePath, stashBaseURL);
  const stashURL = stashPerformerURL(performer.id, stashBaseURL);
  const aliases = performer.aliasList.join(" / ");
  return (
    <>
      <article className={`profile-card selection-card${performerSelectionMode ? " is-selection-mode" : ""}${selected ? " is-selected" : ""}`} onClick={event => {
        if ((event.target as Element).closest("a, button, input, label, details")) return;
        if (performerSelectionMode) { if (!performerBatchPending) onTogglePerformerSelection(performer.id); }
        else onOpenPerformer(performer.id);
      }}>
        {performerSelectionMode ? <CardSelectionControl checked={selected} disabled={performerBatchPending}
          label={t(selected ? "performerUi.deselectName" : "performerUi.selectName", { name: performer.name })}
          inputClassName="performer-card-selector" onChange={() => onTogglePerformerSelection(performer.id)} /> : null}
        <div className="avatar avatar--frame">
          <span className="avatar__fallback" aria-hidden="true">{performerInitials(performer.name)}</span>
          {imageURL ? <img data-nsfw className="avatar__image" src={imageURL} alt="" loading="lazy" decoding="async" onError={event => { event.currentTarget.style.display = "none"; }} /> : null}
        </div>
        <div className="profile-card__body">
          <div className="profile-card__head">
            <div className="performer-card-identity">
              <h3 title={performer.name}>{performerSelectionMode ? performer.name : <Link to={`/performers/${encodeURIComponent(performer.id)}`} onClick={event => {
                if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault(); onOpenPerformer(performer.id);
              }}>{performer.name}</Link>}</h3>
              {aliases ? <p className="performer-card-aliases" title={aliases}>{aliases}</p> : null}
            </div>
            <div className="performer-card-flags">
              <span
                className={`profile-icon profile-icon--favorite${performer.favorite ? " is-active" : ""}`}
                role="img"
                title={t(performer.favorite ? "performerUi.favorite" : "performerUi.notFavorite")}
                aria-label={t(performer.favorite ? "performerUi.favorite" : "performerUi.notFavorite")}
              ><FontAwesomeIcon icon={faHeart} /></span>
              {performerSelectionMode ? (
                <span className={`profile-icon profile-icon--subscribe${performer.subscribed ? " is-active" : ""}`} role="img" title={t(performer.subscribed ? "performerUi.subscribed" : "performerUi.unsubscribed")} aria-label={t(performer.subscribed ? "performerUi.subscribed" : "performerUi.unsubscribed")}><FontAwesomeIcon icon={faBookmark} /></span>
              ) : (
                <button
                  type="button"
                  className={`profile-icon profile-icon--subscribe${performer.subscribed ? " is-active" : ""}`}
                  disabled={pending}
                  aria-pressed={performer.subscribed}
                  aria-label={t(performer.subscribed ? "performerUi.unsubscribeName" : "performerUi.subscribeName", { name: performer.name })}
                  title={t(performer.subscribed ? "performerUi.removeSubscription" : "performerUi.addSubscription")}
                  onClick={() => onToggle(performer)}
                ><FontAwesomeIcon icon={faBookmark} /></button>
              )}
            </div>
            <div className="performer-card-check-row">
              {checkRun ? <Link className="profile-check-meta" to={`/?check=${encodeURIComponent(checkRun.runId)}`} title={t("subscriptionChecks.followRun")} aria-live="polite">{t(`subscriptionChecks.itemStates.${checkItem?.status ?? "PENDING"}`)}</Link> : null}
              {performer.subscribed ? <p className="profile-check-meta" title={formatDateTime(subscription?.lastCheckedAt)}>{subscription?.lastCheckedAt ? t("performerUi.lastChecked", { time: formatRelative(subscription.lastCheckedAt) }) : t("performerUi.neverChecked")}</p> : null}
              {subscription?.lastError ? <button type="button" className="performer-card-error-button" aria-haspopup="dialog" title={t("performerWorkspace.errorDetails")} onClick={() => setShowCheckError(true)}>{t("performerUi.failed")}</button> : null}
            </div>
          </div>
          <div className="profile-card__footer">
            <ActivityLevelIcons rank={displayedRank} label={rankLabel} title={rankDescription} crossedOut={displayedRank === 0} />
            {reviewCount > 0 || !performerSelectionMode ? <div className="profile-actions">
              {reviewCount > 0 ? <Link className="profile-action-icon profile-action-icon--count" aria-label={t("releaseReview.actorEntry", { count: reviewCount })} title={t("releaseReview.actorEntry", { count: reviewCount })} to={reviewHref(location, {performer: performer.id})}><FontAwesomeIcon icon={faClipboardQuestion} /><span aria-hidden="true">{reviewCount}</span></Link> : null}
              {!performerSelectionMode ? <>
                <button type="button" className="profile-action-icon" title={t(checkRun ? "subscriptionChecks.inRun" : page.checkActivity?.allRunId ? "subscriptionChecks.allBusy" : "performerUi.checkUpdatesHelp")} aria-busy={Boolean(checkRun || page.checkStarting)} aria-label={t("performerUi.checkName", { name: performer.name })} disabled={checkDisabled} onClick={() => onRefreshOne(performer)}><FontAwesomeIcon icon={faBinoculars} /></button>
                {stashURL ? <a className="profile-action-icon profile-action-icon--count" href={stashURL} target="_blank" rel="noreferrer" title={t("performerWorkspace.stashLibrary", { name: performer.name, count: performer.sceneCount })} aria-label={t("performerWorkspace.stashLibrary", { name: performer.name, count: performer.sceneCount })}><FontAwesomeIcon icon={faPlayCircle} /><span aria-hidden="true">{performer.sceneCount}</span></a> : null}
              </> : null}
            </div> : null}
          </div>
        </div>
      </article>
      {showCheckError && subscription?.lastError ? createPortal(
        <Drawer visibleDrawer="confirm" closing={false} title={t("performerUi.failed")} onClose={() => setShowCheckError(false)}>
          <h3>{performer.name}</h3>
          <p className="performer-card-error-message">{subscription.lastError}</p>
        </Drawer>, document.body,
      ) : null}
    </>
  );
}
