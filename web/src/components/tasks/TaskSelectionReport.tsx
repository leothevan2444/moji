import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleCheck, faCircleMinus, faCircleQuestion } from "@fortawesome/free-solid-svg-icons";
import { useMutation } from "urql";
import { SelectTaskReportCandidateDocument } from "../../graphql/generated/graphql";
import { describeQueryError } from "../../services/queryError";
import { useState } from "react";
import { createPortal } from "react-dom";
import { Drawer } from "../layout/Drawer";
import { useTranslation } from "react-i18next";
import { formatBytes, type DashboardTask } from "../../utils";

type Report = NonNullable<DashboardTask["selectionReport"]>;
type Evaluation = Report["evaluations"][number];

function CandidateExplanation({ evaluation, onChoose }: { evaluation: Evaluation; onChoose?: () => void }) {
  const { t } = useTranslation();
  const statusLabel = t(`resourceSelection.statuses.${evaluation.status}`);
  const state = evaluation.status === "ACCEPTABLE" ? "accepted" : evaluation.status === "REJECTED" ? "rejected" : "unknown";
  const statusIcon = state === "accepted" ? faCircleCheck : state === "rejected" ? faCircleMinus : faCircleQuestion;
  const reasonText = (reason: string) => {
    if (reason === "TIER_MATCHED" && evaluation.tierName) return t("resourceSelection.tierReason", { name: evaluation.tierName });
    if (reason === "FALLBACK_ALLOWED") return t("resourceSelection.fallbackReason");
    if (reason === "EXCLUDED_RULE_MATCHED") return t("resourceSelection.excludedReason", { rules: evaluation.excludedRules.join(", ") || t("resourceSelection.exclusionUnrecorded") });
    return t(`resourceSelection.reasons.${reason}`, { defaultValue: reason });
  };
  return <article className={`task-selection-report__candidate${evaluation.selected ? " is-selected" : ""}`} aria-label={evaluation.selected ? `${evaluation.title} · ${t("resourceSelection.selectedWatermark")}` : evaluation.title}>
    {evaluation.selected ? <span className="task-selection-report__watermark" aria-hidden="true">{t("resourceSelection.selectedWatermark")}</span> : null}
    <div className="task-selection-report__candidate-head">
      <span className={`task-selection-report__status-icon is-${state}`} role="img" aria-label={statusLabel} title={statusLabel}>
        <FontAwesomeIcon icon={statusIcon} aria-hidden="true" />
      </span>
      <h5 className="task-selection-report__candidate-title">{evaluation.title || t("resourceSelection.unnamedResource")}</h5>
      {evaluation.recommended && !evaluation.selected && <span className="task-selection-report__recommended">{t("reportChoice.recommended")}</span>}
      {onChoose && !evaluation.selected && <button type="button" className="ghost-button task-selection-report__choose" onClick={onChoose}
        disabled={!!evaluation.unavailableReason || !evaluation.candidateId}
        title={evaluation.unavailableReason ? t(evaluation.unavailableReason === "IDENTITY" ? "reportChoice.identity" : "reportChoice.missing") : evaluation.title}>{t("reportChoice.choose")}</button>}
      {state === "unknown" ? <span className="task-selection-report__status-text">{statusLabel}</span> : null}
    </div>
    {onChoose && evaluation.unavailableReason && <small className="home-muted">{t(evaluation.unavailableReason === "IDENTITY" ? "reportChoice.identity" : "reportChoice.missing")}</small>}
    <div className="task-selection-report__candidate-meta">
      <dl className="task-selection-report__context">
        <div><dt>{t("resourceSelection.candidateSize")}</dt><dd>{evaluation.size == null ? t("resourceSelection.truth.UNKNOWN") : formatBytes(evaluation.size)}</dd></div>
        <div><dt>{t("resourceSelection.scopes.SEEDERS")}</dt><dd>{evaluation.seeders == null ? t("resourceSelection.truth.UNKNOWN") : evaluation.seeders}</dd></div>
      </dl>
      {evaluation.reasons.length ? <ul className="task-selection-report__reasons">{evaluation.reasons.map((reason, index) => <li key={index}>{reasonText(reason)}</li>)}</ul> : null}
    </div>
  </article>;
}

export function TaskSelectionReport({ report, task, onChange }: { report: Report; task: DashboardTask; onChange?: () => void }) {
  const { t } = useTranslation();
  const taskCode = task.code;
  const [choice, setChoice] = useState<{ target: Evaluation; revision: number; reportId: string; replacing: boolean }>();
  const [failure, setFailure] = useState("");
  const [{ fetching }, select] = useMutation(SelectTaskReportCandidateDocument);
  const current = report.evaluations.find(item => item.selected);
  const stale = choice && (choice.revision !== task.revision || choice.reportId !== report.reportId || !report.canSelect);
  const choose = (target: Evaluation) => {
    if (!task.revision || !report.reportId || !report.canSelect) return;
    setFailure("");
    setChoice({ target, revision: task.revision, reportId: report.reportId, replacing: task.stage === "DOWNLOADING" });
  };
  const confirm = async () => {
    if (!choice?.target.candidateId || fetching || stale) return;
    setFailure("");
    try {
      const result = await select({ id: task.id, reportId: choice.reportId, candidateId: choice.target.candidateId, expectedRevision: choice.revision });
      if (result.error) throw result.error;
      if (!result.data?.selectTaskReportCandidate) throw new Error();
      setChoice(undefined);
    } catch (error) {
      setFailure(describeQueryError(error));
    } finally { onChange?.(); }
  };
  const [open, setOpen] = useState(false);
  const title = `${t("resourceSelection.report")} · ${taskCode}`;
  const end = report.end === "PREFERRED" && report.groupName === "" ? "BEST_AVAILABLE" : report.end;
  return <>
    <button type="button" className="ghost-button task-primary-action task-primary-action--secondary task-selection-report-entry" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
      {t("resourceSelection.viewReport")}
    </button>
    {open ? createPortal(<Drawer visibleDrawer="task-selection-report" closing={false} title={title} initialFocus="panel" onClose={() => setOpen(false)} className="task-selection-report-dialog">
    <div className="task-selection-report task-selection-report__body">
      <dl className="task-selection-report__context"><div><dt>{t("resourceSelection.groupLabel")}</dt><dd>{report.groupName == null ? t("resourceSelection.unrecordedGroup") : report.groupName || t("resourceSelection.noGroupUsed")}</dd></div></dl>
      <p className="task-selection-report__result">{t(`resourceSelection.ends.${end}`)}</p>

      {report.partial ? <p className="task-selection-report__notice">{t("resourceSelection.partial")}</p> : null}
      {report.evaluations.length ? <div>
        <h4>{t("resourceSelection.evaluatedResources", { count: report.evaluations.length })}</h4>
        <ol className="task-selection-report__candidates">
          {report.evaluations.map((evaluation, index) => (
            <li key={evaluation.candidateId || index}>
              <CandidateExplanation evaluation={evaluation} onChoose={report.canSelect && report.reportId && task.revision ? () => choose(evaluation) : undefined} />
            </li>
          ))}
        </ol>
      </div> : null}
    </div>
    </Drawer>, document.body) : null}
    {choice && createPortal(<Drawer visibleDrawer="confirm" closing={false} title={t(choice.replacing ? "reportChoice.replace" : "reportChoice.confirm")}
      closeDisabled={fetching} onClose={() => { if (!fetching) setChoice(undefined); }}>
      <div className="confirm-delete task-selection-report">
        {current && <><strong>{t("reportChoice.current")}</strong><CandidateExplanation evaluation={current} /></>}
        <strong>{t("reportChoice.target")}</strong><CandidateExplanation evaluation={choice.target} />
        {choice.target.status !== "ACCEPTABLE" && <p className="tone-warning">{t("reportChoice.override")}</p>}
        {choice.replacing && <p className="tone-danger">{t("reportChoice.warning")}</p>}
        {failure ? <p role="alert">{failure}</p> : stale && !fetching && <p role="alert">{t("reportChoice.changed")}</p>}
        <div className="confirm-delete__actions">
          <button type="button" className="ghost-button" disabled={fetching} onClick={() => setChoice(undefined)}>{t("taskRoute.cancel")}</button>
          <button type="button" className={choice.replacing ? "confirm-delete__confirm" : "primary-button"} disabled={fetching || stale} aria-busy={fetching} onClick={() => void confirm()}>
            {t(fetching ? "reportChoice.pending" : choice.replacing ? "reportChoice.replace" : "reportChoice.confirm")}
          </button>
        </div>
      </div>
    </Drawer>, document.body)}

  </>;
}
