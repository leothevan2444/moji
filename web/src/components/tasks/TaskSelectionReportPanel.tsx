import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCircleCheck,
  faCircleMinus,
  faCircleQuestion,
  faTriangleExclamation,
} from "@fortawesome/free-solid-svg-icons";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "urql";
import { SelectTaskReportCandidateDocument } from "../../graphql/generated/graphql";
import { describeQueryError } from "../../services/queryError";
import { formatBytes } from "../../utils/formatters";
import type { DashboardTask } from "../../utils/taskUtils";
import { StatusBadge } from "../common/StatusBadge";
import { Drawer } from "../layout/Drawer";

type ReportFilter = "all" | "acceptable" | "excluded";
type ReportEvaluation = NonNullable<DashboardTask["selectionReport"]>["evaluations"][number];

interface ReportChoiceState {
  readonly target: ReportEvaluation;
  readonly revision: number;
  readonly reportId: string;
  readonly replacing: boolean;
}

export interface TaskSelectionReportPanelProps {
  readonly task: DashboardTask;
  readonly disabled?: boolean;
  readonly inlineConfirm?: boolean;
  readonly onNotify?: (
    tone: "tone-success" | "tone-danger" | "tone-info",
    message: string,
  ) => void;
  readonly onBusyChange?: (busy: boolean) => void;
  readonly onSelected?: (
    task: Pick<DashboardTask, "id" | "stage" | "stageStatus">,
  ) => void | Promise<void>;
  readonly onAfterAttempt?: () => void;
}

export function TaskSelectionReportPanel({
  task,
  disabled = false,
  inlineConfirm = false,
  onNotify,
  onBusyChange,
  onSelected,
  onAfterAttempt,
}: Readonly<TaskSelectionReportPanelProps>) {
  const { t, i18n } = useTranslation();
  const safeTranslate = (key: string, fallback: string) =>
    i18n.exists(key) ? t(key) : fallback;

  const [reportFilter, setReportFilter] = useState<ReportFilter>("all");
  const [reportChoice, setReportChoice] = useState<ReportChoiceState | null>(null);
  const [{ fetching: selectingCandidate }, selectReportCandidate] = useMutation(
    SelectTaskReportCandidateDocument,
  );

  useEffect(() => {
    setReportFilter("all");
    setReportChoice(null);
  }, [task.id]);

  const report = task.selectionReport ?? null;

  const reportStats = useMemo(() => {
    if (!report) return { total: 0, acceptable: 0, excluded: 0, unknown: 0 };
    let acceptable = 0;
    let excluded = 0;
    let unknown = 0;
    for (const ev of report.evaluations) {
      if (ev.status === "ACCEPTABLE") acceptable++;
      else if (ev.status === "EXCLUDED") excluded++;
      else unknown++;
    }
    return { total: report.evaluations.length, acceptable, excluded, unknown };
  }, [report]);

  const sortedFilteredEvaluations = useMemo(() => {
    if (!report) return [];
    const filtered = report.evaluations.filter((ev) => {
      if (reportFilter === "acceptable") return ev.status === "ACCEPTABLE";
      if (reportFilter === "excluded") return ev.status !== "ACCEPTABLE";
      return true;
    });
    return [...filtered].sort(
      (a, b) => Number(Boolean(b.selected)) - Number(Boolean(a.selected)),
    );
  }, [report, reportFilter]);

  if (!report) return null;

  const reportChoiceStale = Boolean(
    reportChoice &&
      (reportChoice.revision !== task.revision ||
        reportChoice.reportId !== report.reportId ||
        !report.canSelect),
  );

  const openReportChoice = (target: ReportEvaluation) => {
    if (
      disabled ||
      selectingCandidate ||
      !task.revision ||
      !report.reportId ||
      !report.canSelect
    ) {
      return;
    }
    setReportChoice({
      target,
      revision: task.revision,
      reportId: report.reportId,
      replacing: task.stage === "DOWNLOADING",
    });
  };

  const confirmReportChoice = async () => {
    if (
      disabled ||
      !reportChoice?.target.candidateId ||
      selectingCandidate ||
      reportChoiceStale
    ) {
      return;
    }
    onBusyChange?.(true);
    try {
      const result = await selectReportCandidate({
        id: task.id,
        reportId: reportChoice.reportId,
        candidateId: reportChoice.target.candidateId,
        expectedRevision: reportChoice.revision,
      });
      if (result.error) throw result.error;
      const updated = result.data?.selectTaskReportCandidate;
      if (!updated) throw new Error();
      onNotify?.(
        "tone-success",
        t(reportChoice.replacing ? "sourcingManual.replaced" : "sourcingManual.accepted"),
      );
      setReportChoice(null);
      await onSelected?.(updated);
    } catch (error) {
      onNotify?.("tone-danger", describeQueryError(error));
    } finally {
      onBusyChange?.(false);
      onAfterAttempt?.();
    }
  };

  const formatReportReason = (evaluation: ReportEvaluation, reason: string) => {
    if (reason === "TIER_MATCHED" && evaluation.tierName) {
      return t("resourceSelection.tierReason", { name: evaluation.tierName });
    }
    if (reason === "FALLBACK_ALLOWED") {
      return t("resourceSelection.fallbackReason");
    }
    if (reason === "EXCLUDED_RULE_MATCHED") {
      return t("resourceSelection.excludedReason", {
        rules:
          evaluation.excludedRules.join(", ") || t("resourceSelection.exclusionUnrecorded"),
      });
    }
    return safeTranslate(`resourceSelection.reasons.${reason}`, reason);
  };

  const confirmTitle = reportChoice
    ? t(reportChoice.replacing ? "reportChoice.replace" : "reportChoice.confirm")
    : "";

  const confirmationBody = reportChoice ? (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {report.evaluations.find((item) => item.selected) ? (
        <div
          style={{
            padding: 10,
            borderRadius: 6,
            background: "var(--v2-recessed)",
            border: "1px solid var(--v2-rule)",
            display: "flex",
            flexDirection: "column",
            gap: 4,
          }}
        >
          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              color: "var(--v2-secondary)",
            }}
          >
            {t("reportChoice.current")}
          </span>
          <span className="v2-mono" style={{ fontSize: 12, wordBreak: "break-all" }}>
            {report.evaluations.find((item) => item.selected)?.title ||
              t("resourceSelection.unnamedResource")}
          </span>
        </div>
      ) : null}
      <div
        style={{
          padding: 10,
          borderRadius: 6,
          background: "var(--v2-accent-wash)",
          border: "1px solid var(--v2-accent-border)",
          display: "flex",
          flexDirection: "column",
          gap: 4,
        }}
      >
        <span
          style={{
            fontSize: 11,
            fontWeight: 600,
            color: "var(--v2-accent)",
          }}
        >
          {t("reportChoice.target")}
        </span>
        <span
          className="v2-mono"
          style={{ fontSize: 12, fontWeight: 600, wordBreak: "break-all" }}
        >
          {reportChoice.target.title || t("resourceSelection.unnamedResource")}
        </span>
        <span
          className="v2-mono"
          style={{ fontSize: 11, color: "var(--v2-secondary)" }}
        >
          {reportChoice.target.size != null
            ? formatBytes(reportChoice.target.size)
            : "—"}{" "}
          · S {reportChoice.target.seeders ?? "—"}
        </span>
      </div>
      {reportChoice.target.status !== "ACCEPTABLE" ? (
        <p style={{ margin: 0, fontSize: 12, color: "var(--v2-warning)" }}>
          {t("reportChoice.override")}
        </p>
      ) : null}
      {reportChoice.replacing ? (
        <p style={{ margin: 0, fontSize: 12, color: "var(--v2-danger)" }}>
          {t("reportChoice.warning")}
        </p>
      ) : null}
      {reportChoiceStale && !selectingCandidate ? (
        <div
          role="alert"
          style={{
            padding: 8,
            borderRadius: 6,
            background: "var(--v2-warning-wash)",
            border: "1px solid var(--v2-warning-border)",
            color: "var(--v2-warning)",
            fontSize: 12,
          }}
        >
          {t("reportChoice.changed")}
        </div>
      ) : null}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button
          type="button"
          className="v2-btn"
          disabled={disabled || selectingCandidate}
          onClick={() => {
            setReportChoice(null);
          }}
        >
          {t("taskRoute.cancel")}
        </button>
        <button
          type="button"
          className={`v2-btn ${reportChoice.replacing ? "v2-btn--danger" : "v2-btn--primary"}`}
          disabled={disabled || selectingCandidate || reportChoiceStale}
          aria-busy={selectingCandidate}
          onClick={() => void confirmReportChoice()}
        >
          {t(
            selectingCandidate
              ? "reportChoice.pending"
              : reportChoice.replacing
                ? "reportChoice.replace"
                : "reportChoice.confirm",
          )}
        </button>
      </div>
    </div>
  ) : null;

  return (
    <>
      <div className="v2-report-tab">
        {inlineConfirm && reportChoice ? (
          <section className="v2-report-summary" aria-label={confirmTitle}>
            <div className="v2-report-summary__head">
              <span className="v2-report-summary__group">{confirmTitle}</span>
            </div>
            {confirmationBody}
          </section>
        ) : (
          <>
            {/* Top decision summary card */}
            <section className="v2-report-summary">
              <div className="v2-report-summary__head">
                <span className="v2-report-summary__group">
                  {report.groupName == null
                    ? t("resourceSelection.unrecordedGroup")
                    : report.groupName || t("resourceSelection.noGroupUsed")}
                </span>
                <StatusBadge
                  label={safeTranslate(
                    `resourceSelection.ends.${
                      report.end === "PREFERRED" && report.groupName === ""
                        ? "BEST_AVAILABLE"
                        : report.end
                    }`,
                    report.end,
                  )}
                  tone={report.end === "NONE" ? "warning" : "accent"}
                />
              </div>

              <div className="v2-report-summary__counts v2-mono">
                <span>
                  {t("resourceSelection.evaluatedResources", { count: reportStats.total })}
                </span>
                <span className="v2-report-summary__dot">·</span>
                <span style={{ color: "var(--v2-success)" }}>
                  {t("v2.taskDetail.filterAccepted", { count: reportStats.acceptable })}
                </span>
                <span className="v2-report-summary__dot">·</span>
                <span>
                  {t("v2.taskDetail.filterRejected", {
                    count: reportStats.excluded + reportStats.unknown,
                  })}
                </span>
              </div>

              {report.partial ? (
                <div className="v2-report-summary__partial">
                  <FontAwesomeIcon icon={faTriangleExclamation} aria-hidden="true" />
                  <span>{t("resourceSelection.partial")}</span>
                </div>
              ) : null}
            </section>

            {/* Filter pill strip */}
            <div
              className="v2-report-filters"
              role="group"
              aria-label={t("v2.tasks.inspectorReport")}
            >
              {(
                [
                  {
                    id: "all",
                    label: t("v2.taskDetail.filterAll", { count: reportStats.total }),
                  },
                  {
                    id: "acceptable",
                    label: t("v2.taskDetail.filterAccepted", {
                      count: reportStats.acceptable,
                    }),
                  },
                  {
                    id: "excluded",
                    label: t("v2.taskDetail.filterRejected", {
                      count: reportStats.excluded + reportStats.unknown,
                    }),
                  },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  className={`v2-btn v2-btn--sm${reportFilter === pill.id ? " v2-btn--active" : ""}`}
                  aria-pressed={reportFilter === pill.id}
                  onClick={() => setReportFilter(pill.id)}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            {/* Pinned selected + evaluated candidates list */}
            {sortedFilteredEvaluations.length === 0 ? (
              <div className="v2-report-empty">{t("v2.taskDetail.noMatchingCandidates")}</div>
            ) : (
              <ol className="v2-report-list">
                {sortedFilteredEvaluations.map((evaluation, index) => {
                  const canChoose = Boolean(
                    report.canSelect && report.reportId && task.revision && !evaluation.selected,
                  );
                  const unavailableText = evaluation.unavailableReason
                    ? t(
                        evaluation.unavailableReason === "IDENTITY"
                          ? "reportChoice.identity"
                          : "reportChoice.missing",
                      )
                    : null;
                  const statusIcon =
                    evaluation.status === "ACCEPTABLE"
                      ? faCircleCheck
                      : evaluation.status === "EXCLUDED"
                        ? faCircleMinus
                        : faCircleQuestion;
                  const statusColor =
                    evaluation.status === "ACCEPTABLE"
                      ? "var(--v2-success)"
                      : evaluation.status === "EXCLUDED"
                        ? "var(--v2-ash)"
                        : "var(--v2-warning)";

                  return (
                    <li
                      key={evaluation.candidateId || `${evaluation.title}-${index}`}
                      className={`v2-report-card${evaluation.selected ? " is-selected" : ""}`}
                    >
                      <div className="v2-report-card__head">
                        <span className="v2-report-card__icon" style={{ color: statusColor }}>
                          <FontAwesomeIcon icon={statusIcon} aria-hidden="true" />
                        </span>
                        <div className="v2-mono v2-report-card__title">
                          {evaluation.title || t("resourceSelection.unnamedResource")}
                        </div>
                        <div className="v2-report-card__action">
                          {evaluation.selected ? (
                            <StatusBadge
                              label={t("v2.taskDetail.selectedCandidate")}
                              tone="success"
                            />
                          ) : canChoose ? (
                            <button
                              type="button"
                              className="v2-btn v2-btn--sm"
                              disabled={Boolean(
                                disabled ||
                                  selectingCandidate ||
                                  unavailableText ||
                                  !evaluation.candidateId,
                              )}
                              title={unavailableText ?? evaluation.title}
                              onClick={() => openReportChoice(evaluation)}
                            >
                              {t("reportChoice.choose")}
                            </button>
                          ) : null}
                        </div>
                      </div>

                      <div className="v2-report-card__meta v2-mono">
                        <span>
                          {evaluation.size != null
                            ? formatBytes(evaluation.size)
                            : t("resourceSelection.truth.UNKNOWN")}{" "}
                          · S{" "}
                          {evaluation.seeders != null
                            ? evaluation.seeders
                            : t("resourceSelection.truth.UNKNOWN")}
                        </span>
                        <span className="v2-report-card__badges">
                          {evaluation.recommended && !evaluation.selected ? (
                            <StatusBadge
                              label={t("reportChoice.recommended")}
                              tone="accent"
                            />
                          ) : null}
                          <StatusBadge
                            label={
                              evaluation.tierName ||
                              safeTranslate(
                                `resourceSelection.statuses.${evaluation.status}`,
                                evaluation.status,
                              )
                            }
                            tone={evaluation.status === "ACCEPTABLE" ? "info" : "neutral"}
                          />
                        </span>
                      </div>

                      {evaluation.reasons.length > 0 ? (
                        <ul className="v2-report-card__reasons">
                          {evaluation.reasons.map((reason, rIdx) => (
                            <li key={rIdx}>{formatReportReason(evaluation, reason)}</li>
                          ))}
                        </ul>
                      ) : null}

                      {canChoose && unavailableText ? (
                        <small className="v2-report-card__unavailable">{unavailableText}</small>
                      ) : null}
                    </li>
                  );
                })}
              </ol>
            )}
          </>
        )}
      </div>

      {!inlineConfirm && reportChoice ? (
        <Drawer
          visibleDrawer="confirm"
          closing={false}
          title={confirmTitle}
          closeDisabled={disabled || selectingCandidate}
          onClose={() => {
            if (!disabled && !selectingCandidate) {
              setReportChoice(null);
            }
          }}
        >
          {confirmationBody}
        </Drawer>
      ) : null}
    </>
  );
}
