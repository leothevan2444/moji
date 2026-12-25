import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowLeft, faBinoculars, faRotate, faXmark } from "@fortawesome/free-solid-svg-icons";
import { useCallback, useMemo } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { useFragment as readFragment } from "../../graphql/generated/fragment-masking";
import {
  HomeSubscriptionChecksDocument,
  HomeSubscriptionCheckRunFieldsFragmentDoc,
  SubscriptionCheckDetailDocument,
  SubscriptionCheckFieldsFragmentDoc,
} from "../../graphql/generated/graphql";
import { useAppTimezone } from "../../hooks/useAppTimezone";
import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import { useSubscriptionCheckPolling } from "../../hooks/useSubscriptionCheckPolling";
import { describeQueryError } from "../../services/queryError";
import { formatDateTime } from "../../utils";
import { V2LoadingBar, V2LoadingState } from "./V2LoadingState";
import { V2StatusBadge, type V2BadgeTone } from "./V2StatusBadge";

function checkStatusTone(status: string): V2BadgeTone {
  if (status === "SUCCEEDED" || status === "COMPLETED") return "success";
  if (status === "RUNNING" || status === "QUEUED" || status === "PENDING") return "accent";
  if (status === "FAILED" || status === "INTERRUPTED") return "danger";
  return "neutral";
}

export interface V2CheckHistoryInspectorProps {
  readonly activeRunId: string | null;
  readonly onSelectRun: (runId: string | null) => void;
  readonly onClose: () => void;
}

export function V2CheckHistoryInspector({
  activeRunId,
  onSelectRun,
  onClose,
}: Readonly<V2CheckHistoryInspectorProps>) {
  useAppTimezone();
  const { t, i18n } = useTranslation();

  const [{ data, fetching, error }, refreshChecks] = useQuery({
    query: HomeSubscriptionChecksDocument,
    requestPolicy: "network-only",
  });

  const [{ data: detailData, fetching: detailFetching, error: detailError }, refreshDetail] = useQuery({
    query: SubscriptionCheckDetailDocument,
    variables: { id: activeRunId ?? "" },
    pause: !activeRunId,
    requestPolicy: "network-only",
  });

  const checks = useMemo(() => {
    const raw = data?.homeSubscriptionChecks;
    if (!raw) return null;
    return {
      ...raw,
      activeRuns: raw.activeRuns.map((run) =>
        readFragment(HomeSubscriptionCheckRunFieldsFragmentDoc, run),
      ),
      recentRuns: raw.recentRuns.map((run) =>
        readFragment(HomeSubscriptionCheckRunFieldsFragmentDoc, run),
      ),
    };
  }, [data?.homeSubscriptionChecks]);

  const loadedDetail = detailData?.subscriptionCheck
    ? readFragment(SubscriptionCheckFieldsFragmentDoc, detailData.subscriptionCheck)
    : null;
  const runDetail = loadedDetail?.id === activeRunId ? loadedDetail : null;

  const poll = useCallback(() => {
    refreshChecks({ requestPolicy: "network-only", silent: true });
    if (activeRunId) refreshDetail({ requestPolicy: "network-only", silent: true });
  }, [refreshChecks, refreshDetail, activeRunId]);

  useSubscriptionCheckPolling(
    true,
    Boolean(checks?.activeCount || runDetail?.status === "RUNNING"),
    poll,
  );

  const reasonText = (value: string) =>
    i18n.exists(`subscriptionChecks.reasons.${value}`)
      ? t(`subscriptionChecks.reasons.${value}`)
      : value;

  return (
    <aside className="v2-inspector" aria-label={t("performerActivity.recentRuns")}>
      <div className="v2-inspector__header">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <FontAwesomeIcon icon={faBinoculars} style={{ color: "var(--v2-accent)" }} aria-hidden="true" />
          <span style={{ fontWeight: 600 }}>{t("performerActivity.recentRuns")}</span>
          {checks?.activeCount ? (
            <V2StatusBadge label={t("v2.topBar.activeCount", { count: checks.activeCount })} tone="accent" mono />
          ) : null}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <button
            type="button"
            className="v2-btn v2-btn--ghost v2-btn--sm"
            disabled={fetching}
            aria-label={t("common.refresh")}
            onClick={() => {
              refreshChecks({ requestPolicy: "network-only" });
              if (activeRunId) refreshDetail({ requestPolicy: "network-only" });
            }}
          >
            <FontAwesomeIcon icon={faRotate} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="v2-btn v2-btn--ghost v2-btn--sm"
            aria-label={t("v2.tasks.closeInspector")}
            onClick={onClose}
          >
            <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
          </button>
        </div>
      </div>

      <V2LoadingBar active={(fetching && Boolean(checks)) || (detailFetching && Boolean(runDetail))} />
      <div className="v2-inspector__body">
        {error ? (
          <div role="alert" style={{ color: "var(--v2-danger)", fontSize: 12 }}>
            {describeQueryError(error)}
          </div>
        ) : null}

        {activeRunId ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <button
              type="button"
              className="v2-btn v2-btn--sm"
              style={{ alignSelf: "flex-start" }}
              onClick={() => onSelectRun(null)}
            >
              <FontAwesomeIcon icon={faArrowLeft} aria-hidden="true" />
              <span>{t("performerActivity.recentRuns")}</span>
            </button>
            {detailError ? (
              <div role="alert" style={{ color: "var(--v2-danger)", fontSize: 12 }}>
                {describeQueryError(detailError)}
              </div>
            ) : null}
            {detailFetching && !runDetail ? (
              <V2LoadingState compact />
            ) : runDetail ? (
              <>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <span style={{ fontWeight: 600 }}>
                    {t(`subscriptionChecks.triggers.${runDetail.trigger}`)} ·{" "}
                    {t(`subscriptionChecks.scopes.${runDetail.scope}`)}
                  </span>
                  <V2StatusBadge
                    label={t(`subscriptionChecks.states.${runDetail.status}`)}
                    tone={checkStatusTone(runDetail.status)}
                  />
                </div>
                <dl className="v2-kv-grid">
                  <div className="v2-kv-item">
                    <dt>{t("subscriptionChecks.startedAt")}</dt>
                    <dd className="v2-mono">{formatDateTime(runDetail.startedAt, "compact")}</dd>
                  </div>
                  <div className="v2-kv-item">
                    <dt>{t("subscriptionChecks.finished")}</dt>
                    <dd className="v2-mono">
                      {runDetail.finishedAt ? formatDateTime(runDetail.finishedAt, "compact") : "—"}
                    </dd>
                  </div>
                </dl>
                {runDetail.totalCount > 0 ? (
                  <div>
                    <div className="v2-progress">
                      <div
                        className="v2-progress__fill"
                        style={{
                          width: `${Math.min(100, (runDetail.completedCount / runDetail.totalCount) * 100)}%`,
                        }}
                      />
                    </div>
                    <div className="v2-mono" style={{ fontSize: 11, color: "var(--v2-secondary)", marginTop: 4 }}>
                      {t("subscriptionChecks.progress", {
                        completed: runDetail.completedCount,
                        total: runDetail.totalCount,
                      })}
                      {" · "}
                      {t("subscriptionChecks.counts", {
                        succeeded: runDetail.succeededCount,
                        failed: runDetail.failedCount,
                        skipped: runDetail.skippedCount,
                      })}
                    </div>
                  </div>
                ) : null}
                {runDetail.error ? (
                  <div
                    role="alert"
                    style={{
                      padding: 10,
                      borderRadius: 6,
                      background: "var(--v2-danger-wash)",
                      border: "1px solid var(--v2-danger-border)",
                      color: "var(--v2-danger)",
                      fontSize: 12,
                    }}
                  >
                    {reasonText(runDetail.error)}
                  </div>
                ) : null}
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {runDetail.items.map((item) => (
                    <div
                      key={item.performerId}
                      style={{
                        padding: "8px 10px",
                        borderRadius: 6,
                        border: "1px solid var(--v2-rule)",
                        background: "var(--v2-canvas)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 4,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <Link
                          to={`/performers/${encodeURIComponent(item.performerId)}`}
                          style={{ fontWeight: 500, color: "var(--v2-accent)" }}
                        >
                          {item.name || item.performerId}
                        </Link>
                        <V2StatusBadge
                          label={t(`subscriptionChecks.itemStates.${item.status}`)}
                          tone={checkStatusTone(item.status)}
                        />
                      </div>
                      {item.error ? (
                        <div style={{ fontSize: 12, color: item.status === "FAILED" ? "var(--v2-danger)" : "var(--v2-secondary)" }}>
                          {reasonText(item.error)}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              </>
            ) : null}
          </div>
        ) : (
          <>
            {checks?.activeRuns.length ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: "var(--v2-secondary)" }}>
                  {t("v2.performers.activeChecks")}
                </div>
                {checks.activeRuns.map((run) => (
                  <button
                    key={run.id}
                    type="button"
                    style={{
                      textAlign: "left",
                      padding: 10,
                      borderRadius: 6,
                      border: "1px solid var(--v2-accent-border)",
                      background: "var(--v2-accent-wash)",
                      cursor: "pointer",
                      display: "flex",
                      flexDirection: "column",
                      gap: 6,
                    }}
                    onClick={() => onSelectRun(run.id)}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <span style={{ fontWeight: 600 }}>
                        {t(`subscriptionChecks.triggers.${run.trigger}`)} ·{" "}
                        {t(`subscriptionChecks.scopes.${run.scope}`)}
                      </span>
                      <span className="v2-mono" style={{ fontSize: 11 }}>
                        {run.completedCount}/{run.totalCount}
                      </span>
                    </div>
                    {run.totalCount > 0 ? (
                      <div className="v2-progress">
                        <div
                          className="v2-progress__fill"
                          style={{ width: `${Math.min(100, (run.completedCount / run.totalCount) * 100)}%` }}
                        />
                      </div>
                    ) : null}
                  </button>
                ))}
              </div>
            ) : null}

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: "var(--v2-secondary)" }}>
                {t("performerActivity.history")}
              </div>
              {fetching && !checks ? (
                <div style={{ color: "var(--v2-secondary)" }}>{t("common.loading")}</div>
              ) : checks?.recentRuns.length ? (
                checks.recentRuns.map((run) => (
                  <button
                    key={run.id}
                    type="button"
                    style={{
                      textAlign: "left",
                      padding: "10px 12px",
                      borderRadius: 6,
                      border: "1px solid var(--v2-rule)",
                      background: "var(--v2-canvas)",
                      cursor: "pointer",
                      display: "flex",
                      flexDirection: "column",
                      gap: 4,
                    }}
                    onClick={() => onSelectRun(run.id)}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <span style={{ fontWeight: 500 }}>
                        {t(`subscriptionChecks.triggers.${run.trigger}`)} ·{" "}
                        {t(`subscriptionChecks.scopes.${run.scope}`)}
                      </span>
                      <V2StatusBadge
                        label={t(`subscriptionChecks.states.${run.status}`)}
                        tone={checkStatusTone(run.status)}
                      />
                    </div>
                    <div
                      className="v2-mono"
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: 11,
                        color: "var(--v2-secondary)",
                      }}
                    >
                      <span>{formatDateTime(run.startedAt, "compact")}</span>
                      <span>
                        {run.succeededCount} OK · {run.failedCount} ERR
                      </span>
                    </div>
                  </button>
                ))
              ) : (
                <div style={{ color: "var(--v2-ash)", fontSize: 12 }}>—</div>
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
