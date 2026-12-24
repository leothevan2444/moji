import { useTranslation } from "react-i18next";
import {
  canReviewAction,
  canSelectReview,
  type ReviewFilm,
} from "../../components/reviews/reviewActions";
import { ReleaseReviewAction, ReleaseReviewStatus } from "../../graphql/generated/graphql";
import { normalizeActorLinks } from "../utils/actorDisplay";
import { V2MediaListRow } from "./V2MediaPrimitives";
import { V2StatusBadge, type V2BadgeTone } from "./V2StatusBadge";

export function reviewStatusTone(item: ReviewFilm): V2BadgeTone {
  if (item.error) return "danger";
  if (item.status === ReleaseReviewStatus.Approved) return "success";
  if (item.status === ReleaseReviewStatus.Rejected) return "neutral";
  if (item.status === ReleaseReviewStatus.Resolved) return "info";
  return "warning";
}

export interface V2ReviewListTableProps {
  readonly items: readonly ReviewFilm[];
  readonly activeKey?: string | null;
  readonly selectable?: boolean;
  readonly selectedKeys?: ReadonlySet<string> | ReadonlyMap<string, ReviewFilm>;
  readonly batchBusy?: boolean;
  readonly pendingKeys?: ReadonlySet<string>;
  readonly onToggleSelect?: (item: ReviewFilm) => void;
  readonly onOpenFilm: (item: ReviewFilm) => void;
  readonly onRunAction: (item: ReviewFilm, action: ReleaseReviewAction) => void;
  readonly onOpenTask: (taskId: string) => void;
}

/**
 * Single shared release-review list table used identically by both Reviews and Console
 * (with `selectable={false}` on Console to omit only the leading checkbox column).
 */
export function V2ReviewListTable({
  items,
  activeKey = null,
  selectable = false,
  selectedKeys,
  batchBusy = false,
  pendingKeys,
  onToggleSelect,
  onOpenFilm,
  onRunAction,
  onOpenTask,
}: Readonly<V2ReviewListTableProps>) {
  const { t, i18n } = useTranslation();

  return (
    <div className="v2-table-wrap">
      <table className="v2-table v2-table--responsive v2-table--media">
        <thead>
          <tr>
            {selectable ? <th style={{ width: 34 }} /> : null}
            <th>{t("v2.tasks.colFilm")}</th>
            <th>{t("releaseReview.reasonFilter")}</th>
            <th>{t("releaseReview.metadata.releaseDate")}</th>
            <th>{t("v2.tasks.colAction")}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const rowBusy = batchBusy || Boolean(pendingKeys?.has(item.key));
            const rowSelectable = canSelectReview(item);
            const isChecked = selectable && Boolean(selectedKeys?.has(item.key));
            const isActive = activeKey === item.key;
            const reasonKey = item.reasonCode ? `releaseReview.reasons.${item.reasonCode}` : "";
            const reasonLabel =
              reasonKey && i18n.exists(reasonKey)
                ? t(reasonKey)
                : t("releaseReview.reasons.unknown");
            const actors = normalizeActorLinks(
              item.performerLinks,
              item.performerNames,
              item.performers,
            );
            const statusBadge = (
              <V2StatusBadge
                label={
                  item.error
                    ? t("releaseReview.views.RETRY")
                    : t(`releaseReview.states.${item.status}`)
                }
                tone={reviewStatusTone(item)}
              />
            );
            return (
              <V2MediaListRow
                key={item.key}
                active={isActive || isChecked}
                checked={isChecked}
                checkboxDisabled={rowBusy || !rowSelectable}
                checkboxLabel={t("releaseReview.select", { code: item.code || item.title })}
                onToggleCheck={selectable && onToggleSelect ? () => onToggleSelect(item) : undefined}
                onOpen={() => onOpenFilm(item)}
                coverSrc={item.imageUrl}
                code={item.code || "—"}
                headerBadges={statusBadge}
                title={item.title && item.title !== item.code ? item.title : null}
                actors={actors}
                emptyActorsText={t("releaseReview.metadata.unknownPerformers")}
                extraCells={
                  <>
                    <td className="v2-media-row__meta-cell" style={{ whiteSpace: "nowrap" }}>
                      <span style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
                        {reasonLabel}
                      </span>
                    </td>
                    <td
                      className="v2-mono v2-media-row__date-cell"
                      style={{ fontSize: 12, color: "var(--v2-secondary)", whiteSpace: "nowrap" }}
                    >
                      {item.date || t("releaseReview.unknownDate")}
                    </td>
                  </>
                }
                actions={
                  <>
                    {canReviewAction(item, ReleaseReviewAction.Download) ? (
                      <button
                        type="button"
                        className="v2-btn v2-btn--primary v2-btn--sm"
                        disabled={rowBusy}
                        title={t(item.error ? "releaseReview.retry" : "releaseReview.download")}
                        onClick={() => onRunAction(item, ReleaseReviewAction.Download)}
                      >
                        {t(item.error ? "releaseReview.retry" : "releaseReview.download")}
                      </button>
                    ) : null}
                    {canReviewAction(item, ReleaseReviewAction.Reject) ? (
                      <button
                        type="button"
                        className="v2-btn v2-btn--sm"
                        disabled={rowBusy}
                        title={t("releaseReview.reject")}
                        onClick={() => onRunAction(item, ReleaseReviewAction.Reject)}
                      >
                        {t("releaseReview.reject")}
                      </button>
                    ) : null}
                    {canReviewAction(item, ReleaseReviewAction.Reconsider) ? (
                      <button
                        type="button"
                        className="v2-btn v2-btn--sm"
                        disabled={rowBusy}
                        title={t("releaseReview.reconsider")}
                        onClick={() => onRunAction(item, ReleaseReviewAction.Reconsider)}
                      >
                        {t("releaseReview.reconsider")}
                      </button>
                    ) : null}
                    {item.taskId ? (
                      <button
                        type="button"
                        className="v2-btn v2-btn--sm"
                        title={t("releaseReview.openTask")}
                        onClick={() => onOpenTask(item.taskId!)}
                      >
                        {t("releaseReview.openTask")}
                      </button>
                    ) : null}
                  </>
                }
              />
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
