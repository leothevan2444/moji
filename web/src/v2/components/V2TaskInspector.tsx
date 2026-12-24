import { useEffect, useState } from "react";
import { useOutletContext } from "react-router";
import { useTranslation } from "react-i18next";
import { useMutation } from "urql";
import { SceneArtwork } from "../../components/common/SceneArtwork";
import { Drawer } from "../../components/layout/Drawer";
import { TaskFiles } from "../../components/tasks/TaskFiles";
import type { TaskWindowMode } from "../../components/tasks/taskLocation";
import { SelectTaskReportCandidateDocument } from "../../graphql/generated/graphql";
import { useTaskDetail } from "../../hooks/useTaskDetail";
import { describeQueryError } from "../../services/queryError";
import { formatBytes, formatDateTime } from "../../utils/formatters";
import { taskPresentation, type DashboardTask } from "../../utils/taskUtils";
import { normalizeActorLinks } from "../utils/actorDisplay";
import { isCodeVr } from "../utils/upcomingGrouping";
import { v2TaskStageAndSubstate } from "../utils/v2RouteMap";
import type { V2OutletContext } from "../V2AppLayout";
import { V2ActorList } from "./V2ActorList";
import { V2InspectorHeader } from "./V2MediaPrimitives";
import { V2StatusBadge } from "./V2StatusBadge";
import {
  V2TaskActionButtons,
  V2TaskActionDialog,
  type V2TaskDialogMode,
} from "./V2TaskActions";

export interface V2TaskInspectorProps {
  readonly taskId: string | null;
  readonly initialMode?: TaskWindowMode;
  readonly onClose: () => void;
  readonly onRetry: (id: string) => void;
  readonly retrying: boolean;
  readonly onDeleted?: (id: string) => void;
  readonly onUpdated?: () => void;
  readonly pushToast?: V2OutletContext["pushToast"];
  readonly copyText?: V2OutletContext["copyText"];
}

type InspectorTab = "overview" | "files" | "report";
type ReportEvaluation = NonNullable<DashboardTask["selectionReport"]>["evaluations"][number];

interface ReportChoiceState {
  readonly target: ReportEvaluation;
  readonly revision: number;
  readonly reportId: string;
  readonly replacing: boolean;
}

export function V2TaskInspector({
  taskId,
  initialMode = "details",
  onClose,
  onRetry,
  retrying,
  onDeleted,
  onUpdated,
  pushToast: pushToastProp,
  copyText: copyTextProp,
}: Readonly<V2TaskInspectorProps>) {
  const { t, i18n } = useTranslation();
  const safeTranslate = (key: string, fallback: string) => (i18n.exists(key) ? t(key) : fallback);
  const outlet = useOutletContext<V2OutletContext | null>();
  const pushToast: V2OutletContext["pushToast"] =
    pushToastProp ?? outlet?.pushToast ?? (() => undefined);
  const copyText: V2OutletContext["copyText"] =
    copyTextProp ?? outlet?.copyText ?? (async () => undefined);

  const [tab, setTab] = useState<InspectorTab>(initialMode === "files" ? "files" : "overview");
  const [dialogMode, setDialogMode] = useState<V2TaskDialogMode | null>(
    initialMode === "resolve" ? "resolve" : initialMode === "upload" ? "upload" : null,
  );
  const [editingFiles, setEditingFiles] = useState(false);
  const [reportChoice, setReportChoice] = useState<ReportChoiceState | null>(null);
  const [reportChoiceError, setReportChoiceError] = useState("");
  const [{ fetching: selectingCandidate }, selectReportCandidate] = useMutation(
    SelectTaskReportCandidateDocument,
  );

  useEffect(() => {
    setTab(initialMode === "files" ? "files" : "overview");
    setDialogMode(
      initialMode === "resolve" ? "resolve" : initialMode === "upload" ? "upload" : null,
    );
    setEditingFiles(false);
    setReportChoice(null);
    setReportChoiceError("");
  }, [taskId, initialMode]);

  const [read, refresh] = useTaskDetail(taskId);

  const reload = () => {
    refresh({ requestPolicy: "network-only", silent: true });
    onUpdated?.();
  };

  if (!taskId) {
    return (
      <aside className="v2-inspector" aria-label={t("taskRoute.details")}>
        <div className="v2-inspector__body" style={{ color: "var(--v2-secondary)" }}>
          {t("v2.tasks.inspectorEmpty")}
        </div>
      </aside>
    );
  }

  const task = read.data?.task as DashboardTask | null | undefined;
  const presentation = task ? taskPresentation(task) : null;
  const stageBadges = task ? v2TaskStageAndSubstate(task, t) : null;
  const hasReport = Boolean(task?.selectionReport);
  const activeTab: InspectorTab = tab === "report" && !hasReport ? "overview" : tab;
  const busy = retrying || editingFiles || selectingCandidate;

  const report = task?.selectionReport ?? null;
  const reportChoiceStale = Boolean(
    reportChoice &&
      (!task ||
        !report ||
        reportChoice.revision !== task.revision ||
        reportChoice.reportId !== report.reportId ||
        !report.canSelect),
  );

  const openReportChoice = (target: ReportEvaluation) => {
    if (!task || !report || !task.revision || !report.reportId || !report.canSelect) return;
    setReportChoiceError("");
    setReportChoice({
      target,
      revision: task.revision,
      reportId: report.reportId,
      replacing: task.stage === "DOWNLOADING",
    });
  };

  const confirmReportChoice = async () => {
    if (!task || !reportChoice?.target.candidateId || selectingCandidate || reportChoiceStale) {
      return;
    }
    setReportChoiceError("");
    try {
      const result = await selectReportCandidate({
        id: task.id,
        reportId: reportChoice.reportId,
        candidateId: reportChoice.target.candidateId,
        expectedRevision: reportChoice.revision,
      });
      if (result.error) throw result.error;
      if (!result.data?.selectTaskReportCandidate) throw new Error();
      setReportChoice(null);
    } catch (error) {
      setReportChoiceError(describeQueryError(error));
    } finally {
      reload();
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
        rules: evaluation.excludedRules.join(", ") || t("resourceSelection.exclusionUnrecorded"),
      });
    }
    return safeTranslate(`resourceSelection.reasons.${reason}`, reason);
  };

  return (
    <>
      <aside className="v2-inspector" aria-label={t("taskRoute.details")}>
        <V2InspectorHeader
          code={task?.code || taskId}
          vr={task ? isCodeVr(task.code) : false}
          badges={
            stageBadges ? (
              <>
                <V2StatusBadge label={stageBadges.stageLabel} tone={stageBadges.stageTone} />
                {stageBadges.substateLabel ? (
                  <V2StatusBadge label={stageBadges.substateLabel} tone="neutral" />
                ) : null}
              </>
            ) : null
          }
          closeDisabled={busy}
          onClose={onClose}
        />

        <div className="v2-inspector__scroll">
          {read.error ? (
            <div className="v2-inspector__body">
              <div
                role="alert"
                style={{
                  padding: 10,
                  borderRadius: 6,
                  background: "var(--v2-danger-wash)",
                  border: "1px solid var(--v2-danger-border)",
                  color: "var(--v2-danger)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <span>{describeQueryError(read.error)}</span>
                <button
                  type="button"
                  className="v2-btn v2-btn--sm"
                  onClick={() => refresh({ requestPolicy: "network-only" })}
                >
                  {t("common.retry")}
                </button>
              </div>
            </div>
          ) : null}

          {read.fetching && !task ? (
            <div className="v2-inspector__body" style={{ color: "var(--v2-secondary)" }}>
              {t("taskRoute.loading")}
            </div>
          ) : null}

          {!read.fetching && !task && !read.error ? (
            <div className="v2-inspector__body" style={{ color: "var(--v2-secondary)" }}>
              {t("taskRoute.notFound")}
            </div>
          ) : null}

          {task && presentation ? (
            <>
              <div className="v2-inspector__summary">
                {task.film?.imageUrl ? (
                  <div className="v2-inspector__cover">
                    <SceneArtwork
                      className="v2-inspector__cover-img"
                      src={task.film.imageUrl}
                      alt={task.code}
                      loading="eager"
                    />
                    {isCodeVr(task.code) ? (
                      <div className="v2-media-card__overlay-br">
                        <span className="v2-media-card__pill v2-media-card__pill--vr">VR</span>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <div className="v2-inspector__meta">
                  <div className="v2-inspector__title">
                    {task.film?.title || task.torrentName || task.code}
                  </div>
                  {task.performerLinks?.length || task.film?.performers?.length ? (
                    <div className="v2-inspector__actors">
                      <V2ActorList
                        actors={normalizeActorLinks(
                          task.performerLinks,
                          task.film?.performers,
                          undefined,
                        )}
                        layout="wrap"
                      />
                    </div>
                  ) : null}
                  <div className="v2-mono v2-inspector__date">
                    {[task.film?.studio, task.film?.date || task.releaseDate]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </div>
                </div>

                <div className="v2-inspector__actions">
                  <V2TaskActionButtons
                    task={task}
                    compact
                    disabled={busy}
                    retrying={retrying}
                    onRetry={onRetry}
                    onOpenDialog={(_target, mode) => setDialogMode(mode)}
                  />
                </div>
              </div>

              <div className="v2-inspector__tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "overview"}
                  className={`v2-inspector__tab${activeTab === "overview" ? " is-active" : ""}`}
                  onClick={() => setTab("overview")}
                >
                  {t("v2.tasks.inspectorOverview")}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "files"}
                  className={`v2-inspector__tab${activeTab === "files" ? " is-active" : ""}`}
                  onClick={() => setTab("files")}
                >
                  {t("v2.tasks.inspectorFiles")}
                </button>
                {hasReport ? (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "report"}
                    className={`v2-inspector__tab${activeTab === "report" ? " is-active" : ""}`}
                    onClick={() => setTab("report")}
                  >
                    {t("v2.tasks.inspectorReport")}
                  </button>
                ) : null}
              </div>

              <div className="v2-inspector__body">
                {activeTab === "overview" ? (
                  <>
                    <div
                      style={{
                        padding: 12,
                        borderRadius: 6,
                        background: "var(--v2-recessed)",
                        border: "1px solid var(--v2-rule)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 4,
                      }}
                    >
                      <div style={{ fontWeight: 600, fontSize: 12 }}>{presentation.summary}</div>
                      {presentation.detail ? (
                        <div style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
                          {presentation.detail}
                        </div>
                      ) : null}
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {presentation.lifecycle.map((step) => (
                        <div
                          key={step.key}
                          style={{
                            padding: "8px 10px",
                            borderRadius: 6,
                            border: "1px solid var(--v2-rule)",
                            display: "flex",
                            flexDirection: "column",
                            gap: 3,
                          }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <span style={{ fontWeight: 600, fontSize: 12 }}>{step.label}</span>
                            <span className="v2-mono" style={{ fontSize: 11, color: "var(--v2-ash)" }}>
                              {step.time
                                ? formatDateTime(step.time, "compact")
                                : safeTranslate(`taskFlow.states.${step.state}`, step.state)}
                            </span>
                          </div>
                          <div style={{ fontSize: 12, color: "var(--v2-secondary)" }}>{step.detail}</div>
                        </div>
                      ))}
                    </div>
                  </>
                ) : null}

                {activeTab === "files" ? (
                  <div className="v2-settings-host">
                    <TaskFiles
                      key={task.id}
                      task={task}
                      onCopy={copyText}
                      onBusyChange={setEditingFiles}
                      onResolved={() => {
                        setEditingFiles(false);
                        reload();
                      }}
                    />
                  </div>
                ) : null}

                {activeTab === "report" && report ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <div className="v2-mono" style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
                      {report.groupName == null
                        ? t("resourceSelection.unrecordedGroup")
                        : report.groupName || t("resourceSelection.noGroupUsed")}{" "}
                      ·{" "}
                      {safeTranslate(
                        `resourceSelection.ends.${
                          report.end === "PREFERRED" && report.groupName === ""
                            ? "BEST_AVAILABLE"
                            : report.end
                        }`,
                        report.end,
                      )}
                    </div>
                    {report.partial ? (
                      <div style={{ fontSize: 12, color: "var(--v2-warning)" }}>
                        {t("resourceSelection.partial")}
                      </div>
                    ) : null}
                    <div style={{ fontSize: 12, fontWeight: 600 }}>
                      {t("resourceSelection.evaluatedResources", { count: report.evaluations.length })}
                    </div>
                    <ol
                      style={{
                        margin: 0,
                        padding: 0,
                        listStyle: "none",
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      {report.evaluations.map((evaluation, index) => {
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
                        return (
                          <li
                            key={evaluation.candidateId || `${evaluation.title}-${index}`}
                            style={{
                              padding: 10,
                              borderRadius: 6,
                              border: `1px solid ${evaluation.selected ? "var(--v2-success-border)" : "var(--v2-rule)"}`,
                              background: evaluation.selected
                                ? "var(--v2-success-wash)"
                                : "var(--v2-surface)",
                              display: "flex",
                              flexDirection: "column",
                              gap: 6,
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                alignItems: "flex-start",
                                justifyContent: "space-between",
                                gap: 8,
                              }}
                            >
                              <div
                                className="v2-mono"
                                style={{ fontSize: 12, fontWeight: 600, wordBreak: "break-all" }}
                              >
                                {evaluation.title || t("resourceSelection.unnamedResource")}
                              </div>
                              {evaluation.selected ? (
                                <V2StatusBadge
                                  label={t("resourceSelection.selectedWatermark")}
                                  tone="success"
                                />
                              ) : canChoose ? (
                                <button
                                  type="button"
                                  className="v2-btn v2-btn--sm"
                                  disabled={Boolean(unavailableText || !evaluation.candidateId)}
                                  title={unavailableText ?? evaluation.title}
                                  onClick={() => openReportChoice(evaluation)}
                                >
                                  {t("reportChoice.choose")}
                                </button>
                              ) : null}
                            </div>

                            <div
                              className="v2-mono"
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                gap: 8,
                                fontSize: 11,
                                color: "var(--v2-secondary)",
                              }}
                            >
                              <span>
                                {evaluation.size != null
                                  ? formatBytes(evaluation.size)
                                  : t("resourceSelection.truth.UNKNOWN")}{" "}
                                · S{" "}
                                {evaluation.seeders != null
                                  ? evaluation.seeders
                                  : t("resourceSelection.truth.UNKNOWN")}
                              </span>
                              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                                {evaluation.recommended && !evaluation.selected ? (
                                  <V2StatusBadge
                                    label={t("reportChoice.recommended")}
                                    tone="accent"
                                  />
                                ) : null}
                                <span>
                                  {evaluation.tierName ||
                                    safeTranslate(
                                      `resourceSelection.statuses.${evaluation.status}`,
                                      evaluation.status,
                                    )}
                                </span>
                              </span>
                            </div>

                            {evaluation.reasons.length > 0 ? (
                              <ul
                                style={{
                                  margin: 0,
                                  paddingLeft: 16,
                                  fontSize: 11,
                                  color: "var(--v2-secondary)",
                                }}
                              >
                                {evaluation.reasons.map((reason, rIdx) => (
                                  <li key={rIdx}>{formatReportReason(evaluation, reason)}</li>
                                ))}
                              </ul>
                            ) : null}

                            {canChoose && unavailableText ? (
                              <small style={{ fontSize: 11, color: "var(--v2-ash)" }}>
                                {unavailableText}
                              </small>
                            ) : null}
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                ) : null}
              </div>
            </>
          ) : null}
        </div>
      </aside>

      {/* Secondary task actions & confirmations always open in standalone Portal modals */}
      <V2TaskActionDialog
        taskId={taskId}
        initialTask={task}
        mode={dialogMode}
        onClose={() => setDialogMode(null)}
        onUpdated={reload}
        onDeleted={(id) => {
          onDeleted?.(id);
          onClose();
        }}
        pushToast={pushToast}
      />

      {reportChoice ? (
        <Drawer
          visibleDrawer="confirm"
          closing={false}
          title={t(reportChoice.replacing ? "reportChoice.replace" : "reportChoice.confirm")}
          closeDisabled={selectingCandidate}
          onClose={() => {
            if (!selectingCandidate) {
              setReportChoice(null);
              setReportChoiceError("");
            }
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {report?.evaluations.find((item) => item.selected) ? (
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
                <span style={{ fontSize: 11, fontWeight: 600, color: "var(--v2-secondary)" }}>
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
              <span style={{ fontSize: 11, fontWeight: 600, color: "var(--v2-accent)" }}>
                {t("reportChoice.target")}
              </span>
              <span className="v2-mono" style={{ fontSize: 12, fontWeight: 600, wordBreak: "break-all" }}>
                {reportChoice.target.title || t("resourceSelection.unnamedResource")}
              </span>
              <span className="v2-mono" style={{ fontSize: 11, color: "var(--v2-secondary)" }}>
                {reportChoice.target.size != null ? formatBytes(reportChoice.target.size) : "—"} · S{" "}
                {reportChoice.target.seeders ?? "—"}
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
            {reportChoiceError ? (
              <div
                role="alert"
                style={{
                  padding: 8,
                  borderRadius: 6,
                  background: "var(--v2-danger-wash)",
                  border: "1px solid var(--v2-danger-border)",
                  color: "var(--v2-danger)",
                  fontSize: 12,
                }}
              >
                {reportChoiceError}
              </div>
            ) : reportChoiceStale && !selectingCandidate ? (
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
                disabled={selectingCandidate}
                onClick={() => {
                  setReportChoice(null);
                  setReportChoiceError("");
                }}
              >
                {t("taskRoute.cancel")}
              </button>
              <button
                type="button"
                className={`v2-btn ${reportChoice.replacing ? "v2-btn--danger" : "v2-btn--primary"}`}
                disabled={selectingCandidate || reportChoiceStale}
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
        </Drawer>
      ) : null}
    </>
  );
}
