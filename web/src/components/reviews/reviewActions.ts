import {
  ReleaseReviewAction,
  ReleaseReviewStatus,
  ReleaseReviewView,
  type ReleaseReviewsQuery,
} from "../../graphql/generated/graphql";
export type ReviewFilm = ReleaseReviewsQuery["releaseReviews"]["items"][number];
export type ReviewDecision = Pick<ReviewFilm, "status" | "taskId">;
export function canReviewAction(
  item: ReviewDecision,
  action: ReleaseReviewAction,
) {
  if (item.taskId) return false;
  if (action === ReleaseReviewAction.Reconsider)
    return (
      item.status === ReleaseReviewStatus.Approved ||
      item.status === ReleaseReviewStatus.Rejected ||
      item.status === ReleaseReviewStatus.Resolved
    );
  return (
    item.status === ReleaseReviewStatus.Pending ||
    item.status === ReleaseReviewStatus.Approved
  );
}
export const canSelectReview = (item: ReviewDecision) =>
  Object.values(ReleaseReviewAction).some((action) =>
    canReviewAction(item, action),
  );

export function canReviewInView(
  item: ReviewFilm,
  action: ReleaseReviewAction,
  view: ReleaseReviewView,
) {
  const itemView =
    item.status === ReleaseReviewStatus.Pending
      ? ReleaseReviewView.Pending
      : item.status === ReleaseReviewStatus.Approved && item.error
        ? ReleaseReviewView.Retry
        : ReleaseReviewView.History;
  return (
    itemView === view &&
    (view === ReleaseReviewView.History
      ? action === ReleaseReviewAction.Reconsider
      : action !== ReleaseReviewAction.Reconsider) &&
    canReviewAction(item, action)
  );
}
