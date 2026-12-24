import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowUpRightFromSquare,
  faCheck,
  faChevronLeft,
  faDownload,
  faForwardStep,
  faTriangleExclamation,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "urql";
import { LoadingIndicator } from "../../components/common/LoadingIndicator";
import { Drawer } from "../../components/layout/Drawer";
import { canReviewAction, type ReviewFilm } from "../../components/reviews/reviewActions";
import {
  ProcessReleaseReviewsDocument,
  ReleaseReviewAction,
  ReleaseReviewsDocument,
  ReleaseReviewSort,
  ReleaseReviewStatus,
  ReleaseReviewView,
  SortDirection,
} from "../../graphql/generated/graphql";
import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import { describeQueryError } from "../../services/queryError";
import { formatDateTime, safeHttpUrl } from "../../utils";
import { normalizeActorLinks } from "../utils/actorDisplay";
import { isCodeVr } from "../utils/upcomingGrouping";
import { V2ActorList } from "./V2ActorList";
import { V2StatusBadge } from "./V2StatusBadge";

type Notify = (tone: "tone-success" | "tone-danger" | "tone-info", message: string) => void;

export interface V2ReviewQueueModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onNotify: Notify;
  readonly onAnyProcessed?: () => void;
}

/**
 * Global standalone streaming queue for pending release reviews.
 * Openable from any route via `?reviewQueue=1` without leaving the current page.
 */
export function V2ReviewQueueModal({
  open,
  onClose,
  onNotify,
  onAnyProcessed,
}: Readonly<V2ReviewQueueModalProps>) {
  const { t } = useTranslation();
  const [{ data, fetching, error }, refresh] = useQuery({
    query: ReleaseReviewsDocument,
    variables: {
      input: {
        status: ReleaseReviewStatus.All,
        view: ReleaseReviewView.Pending,
        page: 1,
        pageSize: 100,
        sort: ReleaseReviewSort.Seen,
        direction: SortDirection.Desc,
      },
    },
    pause: !open,
    requestPolicy: "network-only",
  });

  if (!open) return null;

  if (!data) {
    return (
      <Drawer
        visibleDrawer="review-queue"
        className="drawer--queue-wide"
        closing={false}
        title={t("v2.queue.reviewTitle")}
        onClose={onClose}
      >
        <div className="v2-settings-host">
          {error ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <p role="alert" style={{ margin: 0, color: "var(--v2-danger)" }}>
                {describeQueryError(error)}
              </p>
              <button
                type="button"
                className="v2-btn v2-btn--sm"
                style={{ alignSelf: "flex-start" }}
                disabled={fetching}
                onClick={() => refresh({ requestPolicy: "network-only" })}
              >
                {t("common.retry")}
              </button>
            </div>
          ) : (
            <LoadingIndicator label={t("common.loading")} />
          )}
        </div>
      </Drawer>
    );
  }

  return (
    <V2ReviewQueueSession
      items={data.releaseReviews.items}
      onClose={onClose}
      onNotify={onNotify}
      onAnyProcessed={onAnyProcessed}
    />
  );
}

function V2ReviewQueueSession({
  items,
  onClose,
  onNotify,
  onAnyProcessed,
}: {
  readonly items: readonly ReviewFilm[];
  readonly onClose: () => void;
  readonly onNotify: Notify;
  readonly onAnyProcessed?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [session] = useState<ReviewFilm[]>(() => [...items]);
  const [processed, setProcessed] = useState<Set<string>>(() => new Set());
  const [patched, setPatched] = useState<Map<string, ReviewFilm>>(() => new Map());
  const [currentKey, setCurrentKey] = useState<string | undefined>(session[0]?.key);
  const [submitting, setSubmitting] = useState(false);
  const [, processReviews] = useMutation(ProcessReleaseReviewsDocument);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const remaining = useMemo(
    () =>
      session
        .filter((entry) => !processed.has(entry.key))
        .map((entry) => patched.get(entry.key) ?? entry),
    [session, processed, patched],
  );
  const index = Math.max(
    0,
    remaining.findIndex((entry) => entry.key === currentKey),
  );
  const active = remaining[index];

  useEffect(() => {
    const body = headingRef.current?.closest(".drawer__viewport");
    if (body) body.scrollTop = 0;
    headingRef.current?.focus({ preventScroll: true });
  }, [active?.key]);

  const advance = useCallback(
    (removeKey?: string) => {
      if (removeKey) {
        setProcessed((prev) => new Set([...prev, removeKey]));
        const next =
          remaining.slice(index + 1).find((entry) => entry.key !== removeKey) ??
          remaining
            .slice(0, index)
            .reverse()
            .find((entry) => entry.key !== removeKey);
        setCurrentKey(next?.key);
      } else if (remaining.length > 1) {
        const nextIdx = (index + 1) % remaining.length;
        setCurrentKey(remaining[nextIdx].key);
      }
    },
    [index, remaining],
  );

  const submitDecision = useCallback(
    async (action: ReleaseReviewAction) => {
      if (!active || submitting) return;
      if (!canReviewAction(active, action)) return;
      setSubmitting(true);
      try {
        const res = await processReviews({ input: { keys: [active.key], action } });
        if (res.error) {
          onNotify("tone-danger", describeQueryError(res.error));
          return;
        }
        const payload = res.data?.processReleaseReviews;
        if (!payload) {
          onNotify("tone-danger", t("releaseReview.noResult"));
          return;
        }
        onNotify(
          payload.failedCount
            ? "tone-danger"
            : payload.skippedCount
              ? "tone-info"
              : "tone-success",
          t("releaseReview.resultSummary", {
            succeeded: payload.succeededCount,
            skipped: payload.skippedCount,
            failed: payload.failedCount,
          }),
        );
        const first = payload.results.find((entry) => entry.key === active.key);
        if (first?.outcome === "SUCCEEDED") {
          advance(active.key);
          onAnyProcessed?.();
        } else if (first?.release) {
          setPatched((prev) => {
            const next = new Map(prev);
            next.set(active.key, { ...active, ...first.release });
            return next;
          });
          onAnyProcessed?.();
        }
      } finally {
        setSubmitting(false);
      }
    },
    [active, advance, onAnyProcessed, onNotify, processReviews, submitting, t],
  );

  // Keyboard shortcuts: D = approve download, R = reject
  useEffect(() => {
    if (!active || submitting) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "d" && canReviewAction(active, ReleaseReviewAction.Download)) {
        event.preventDefault();
        void submitDecision(ReleaseReviewAction.Download);
      } else if (key === "r" && canReviewAction(active, ReleaseReviewAction.Reject)) {
        event.preventDefault();
        void submitDecision(ReleaseReviewAction.Reject);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, submitDecision, submitting]);

  const progressPct =
    session.length > 0 ? Math.min(100, (processed.size / session.length) * 100) : 0;

  const translateReason = (code?: string | null) => {
    const key = code ? `releaseReview.reasons.${code}` : "";
    return key && i18n.exists(key) ? t(key) : t("releaseReview.reasons.unknown");
  };

  const close = () => {
    if (!submitting) onClose();
  };

  const sourceUrl = safeHttpUrl(active?.url);
  const actors = active
    ? normalizeActorLinks(active.performerLinks, active.performerNames, active.performers)
    : [];

  const footer = (
    <nav className="v2-triage-footer" aria-label={t("taskProcessingQueue.navigation")}>
      {active ? (
        <>
          <div className="v2-triage-footer__nav">
            <button
              type="button"
              className="v2-btn v2-btn--sm"
              disabled={submitting || index === 0}
              title={t("taskProcessingQueue.previous")}
              onClick={() => setCurrentKey(remaining[index - 1].key)}
            >
              <FontAwesomeIcon icon={faChevronLeft} aria-hidden="true" />
              <span>{t("taskProcessingQueue.previous")}</span>
            </button>
            <button
              type="button"
              className="v2-btn v2-btn--ghost v2-btn--sm"
              disabled={submitting || remaining.length <= 1}
              title={t("v2.queue.skip")}
              onClick={() => advance()}
            >
              <FontAwesomeIcon icon={faForwardStep} aria-hidden="true" />
              <span>{t("v2.queue.skip")}</span>
            </button>
            <span className="v2-mono v2-triage-footer__pos" role="status">
              {t("taskProcessingQueue.position", { current: index + 1, count: remaining.length })}
            </span>
          </div>

          <div className="v2-triage-footer__decisions">
            {canReviewAction(active, ReleaseReviewAction.Reject) ? (
              <button
                type="button"
                className="v2-btn"
                disabled={submitting}
                title={t("v2.queue.shortcutReject")}
                onClick={() => void submitDecision(ReleaseReviewAction.Reject)}
              >
                <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
                <span>{t("v2.queue.shortcutReject")}</span>
              </button>
            ) : null}
            {canReviewAction(active, ReleaseReviewAction.Download) ? (
              <button
                type="button"
                className="v2-btn v2-btn--primary"
                disabled={submitting}
                title={t("v2.queue.shortcutApprove")}
                onClick={() => void submitDecision(ReleaseReviewAction.Download)}
              >
                <FontAwesomeIcon icon={faDownload} aria-hidden="true" />
                <span>{t("v2.queue.shortcutApprove")}</span>
              </button>
            ) : null}
          </div>
        </>
      ) : (
        <button type="button" className="v2-btn v2-btn--primary v2-btn--sm" onClick={close}>
          {t("common.close")}
        </button>
      )}
    </nav>
  );

  return (
    <Drawer
      visibleDrawer="review-queue"
      className="drawer--queue-wide"
      closing={false}
      title={t("v2.queue.reviewTitle")}
      onClose={close}
      closeDisabled={submitting}
      footer={footer}
    >
      <div className="v2-settings-host v2-triage-modal">
        <section className="v2-triage-summary" aria-label={t("v2.queue.reviewProgressLabel")}>
          <div className="v2-triage-summary__head">
            <span style={{ fontWeight: 600, fontSize: 13 }}>
              {t("v2.queue.reviewProgressLabel")}
            </span>
            <span className="v2-mono" style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
              {t("taskProcessingQueue.progress", {
                done: processed.size,
                remaining: remaining.length,
              })}
            </span>
          </div>
          {session.length > 0 ? (
            <div
              className="v2-progress v2-progress--thin"
              role="progressbar"
              aria-valuenow={processed.size}
              aria-valuemax={session.length}
            >
              <div className="v2-progress__fill" style={{ width: `${progressPct}%` }} />
            </div>
          ) : null}
          <span style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
            {t("v2.queue.reviewHint")}
          </span>
        </section>

        {active ? (
          <div className="v2-review-queue__grid">
            <div className="v2-review-queue__visual">
              <div className="v2-media-card__cover v2-review-queue__cover">
                {active.imageUrl ? (
                  <img
                    className="v2-media-card__img"
                    src={active.imageUrl}
                    alt={active.title || active.code}
                    data-nsfw="true"
                  />
                ) : (
                  <span className="v2-mono" style={{ color: "var(--v2-ash)" }}>—</span>
                )}
                {isCodeVr(active.code) ? (
                  <div className="v2-media-card__overlay-br">
                    <span className="v2-media-card__pill v2-media-card__pill--vr">VR</span>
                  </div>
                ) : null}
              </div>

              {sourceUrl ? (
                <a
                  className="v2-btn v2-btn--ghost v2-btn--sm"
                  style={{ alignSelf: "flex-start" }}
                  href={sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  referrerPolicy="no-referrer"
                >
                  <FontAwesomeIcon icon={faArrowUpRightFromSquare} aria-hidden="true" />
                  <span>{t("releaseReview.openSource")}</span>
                </a>
              ) : null}
            </div>

            <div className="v2-review-queue__meta">
              <div className="v2-review-queue__code-row">
                <h3 ref={headingRef} tabIndex={-1} className="v2-mono v2-triage-task-title">
                  {active.code || "—"}
                </h3>
                <V2StatusBadge
                  label={
                    active.error
                      ? t("releaseReview.views.RETRY")
                      : t(`releaseReview.states.${active.status}`)
                  }
                  tone={active.error ? "danger" : "warning"}
                />
              </div>

              <div className="v2-review-queue__reason-card">
                <span className="v2-review-queue__reason-label">
                  {t("v2.queue.reasonTitle")}
                </span>
                <strong className="v2-review-queue__reason-value">
                  {translateReason(active.reasonCode)}
                </strong>
              </div>

              <p className="v2-review-queue__title">{active.title || active.code}</p>

              <dl className="v2-kv-grid">
                <div className="v2-kv-item">
                  <dt>{t("releaseReview.metadata.releaseDate")}</dt>
                  <dd className="v2-mono">{active.date || t("releaseReview.unknownDate")}</dd>
                </div>
                <div className="v2-kv-item">
                  <dt>{t("releaseReview.sorts.SEEN")}</dt>
                  <dd className="v2-mono">{formatDateTime(active.seenAt, "compact")}</dd>
                </div>
                <div className="v2-kv-item" style={{ gridColumn: "1 / -1" }}>
                  <dt>{t("v2.queue.performersTitle")}</dt>
                  <dd>
                    <V2ActorList
                      actors={actors}
                      layout="wrap"
                      accentLinks
                      emptyText={t("releaseReview.metadata.unknownPerformers")}
                    />
                  </dd>
                </div>
              </dl>

              {active.error ? (
                <div className="v2-triage-reason v2-triage-reason--danger" role="alert">
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600, fontSize: 12 }}>
                    <FontAwesomeIcon icon={faTriangleExclamation} aria-hidden="true" />
                    <span>{active.failureCode || t("releaseReview.views.RETRY")}</span>
                  </div>
                  <p style={{ margin: 0, fontSize: 12, color: "var(--v2-ink)" }}>{active.error}</p>
                </div>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="v2-triage-empty">
            <span className="v2-triage-empty__icon" aria-hidden="true">
              <FontAwesomeIcon icon={faCheck} />
            </span>
            <h3 ref={headingRef} tabIndex={-1} style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>
              {t(session.length ? "v2.queue.reviewFinished" : "v2.queue.reviewEmpty")}
            </h3>
            <p style={{ margin: 0, fontSize: 12, color: "var(--v2-secondary)" }}>
              {t(session.length ? "v2.queue.reviewFinishedHelp" : "v2.queue.reviewEmptyHelp")}
            </p>
          </div>
        )}
      </div>
    </Drawer>
  );
}
