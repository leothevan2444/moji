import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowLeft,
  faArrowRotateLeft,
  faMagnifyingGlass,
  faTrash,
  faUpload,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { useEffect, useState } from "react";
import { useNavigate, useOutletContext } from "react-router";
import { useTranslation } from "react-i18next";
import { ConfirmDeleteDrawer } from "../../components/drawers/ConfirmDeleteDrawer";
import { BlockedSourcingResolution } from "../../components/tasks/BlockedSourcingResolution";
import { TaskFiles } from "../../components/tasks/TaskFiles";
import { TaskMediaUpload } from "../../components/tasks/TaskMediaUpload";
import { TaskDeletionSettingsDocument } from "../../graphql/generated/graphql";
import { useFreshQuery } from "../../hooks/useFreshQuery";
import { useTaskDetail } from "../../hooks/useTaskDetail";
import { useTaskMutations } from "../../hooks/useTaskMutations";
import { describeQueryError } from "../../services/queryError";
import { formatBytes, formatDateTime } from "../../utils/formatters";
import {
  canReplaceTaskSource,
  canUploadTaskMedia,
  taskPresentation,
  taskSummary,
  type DashboardTask,
} from "../../utils/taskUtils";
import { isCodeVr } from "../utils/upcomingGrouping";
import type { V2OutletContext } from "../V2AppLayout";
import { mapTaskToneToV2, V2StatusBadge } from "./V2StatusBadge";

export interface V2TaskInspectorProps {
  readonly taskId: string | null;
  readonly onClose: () => void;
  readonly onRetry: (id: string) => void;
  readonly retrying: boolean;
  readonly onDeleted?: (id: string) => void;
  readonly onUpdated?: () => void;
}

type InspectorTab = "overview" | "files" | "report";
type InspectorActionMode = "none" | "resolve" | "upload" | "restart" | "delete";

export function V2TaskInspector({
  taskId,
  onClose,
  onRetry,
  retrying,
  onDeleted,
  onUpdated,
}: Readonly<V2TaskInspectorProps>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pushToast, copyText } = useOutletContext<V2OutletContext>();

  const [tab, setTab] = useState<InspectorTab>("overview");
  const [actionMode, setActionMode] = useState<InspectorActionMode>("none");
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    setActionMode("none");
    setEditing(false);
  }, [taskId]);

  const [read, refresh] = useTaskDetail(taskId);
  const { deleteTask, deletingTask, restartTaskSourcing, restartingTaskSourcing } =
    useTaskMutations();
  const [policy, refreshPolicy] = useFreshQuery({
    query: TaskDeletionSettingsDocument,
    pause: actionMode !== "delete",
    requestPolicy: "cache-and-network",
  });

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
  const hasReport = Boolean(task?.selectionReport);
  const activeTab: InspectorTab = tab === "report" && !hasReport ? "overview" : tab;
  const busy = retrying || editing || deletingTask || restartingTaskSourcing;

  const handleRestart = async () => {
    if (busy || !task) return;
    const result = await restartTaskSourcing({ id: task.id });
    if (result.error) {
      pushToast("tone-danger", describeQueryError(result.error));
      return;
    }
    if (!result.data?.restartTaskSourcing?.id) {
      pushToast("tone-danger", t("taskRestart.noResult"));
      return;
    }
    pushToast(
      "tone-success",
      t("taskRestart.ready", { task: taskSummary(result.data.restartTaskSourcing) }),
    );
    setActionMode("none");
    reload();
  };

  const handleDelete = async (deleteStashScene: boolean) => {
    if (busy || !task || !policy.data) return;
    const result = await deleteTask({
      id: task.id,
      deleteStashScene: Boolean(task.stashSceneIds.length) && deleteStashScene,
    });
    if (result.error) {
      pushToast("tone-danger", describeQueryError(result.error));
      return;
    }
    if (!result.data?.deleteTask?.id) {
      pushToast("tone-danger", t("taskRoute.deleteNoResult"));
      return;
    }
    pushToast("tone-success", t("taskRoute.deleted", { task: taskSummary(task) }));
    setActionMode("none");
    onDeleted?.(task.id);
    onClose();
  };

  return (
    <aside className="v2-inspector" aria-label={t("taskRoute.details")}>
      <div className="v2-inspector__header">
        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          {actionMode !== "none" ? (
            <button
              type="button"
              className="v2-btn v2-btn--ghost v2-btn--sm"
              disabled={busy}
              aria-label={t("performerUi.back")}
              onClick={() => setActionMode("none")}
            >
              <FontAwesomeIcon icon={faArrowLeft} aria-hidden="true" />
            </button>
          ) : null}
          <h2 className="v2-mono" style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>
            {task?.code || taskId}
          </h2>
          {presentation ? (
            <V2StatusBadge label={presentation.label} tone={mapTaskToneToV2(presentation.tone)} />
          ) : null}
        </div>
        <button
          type="button"
          className="v2-btn v2-btn--ghost v2-btn--sm"
          disabled={busy}
          aria-label={t("v2.tasks.closeInspector")}
          onClick={onClose}
        >
          <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
        </button>
      </div>

      {actionMode === "none" ? (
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
      ) : null}

      <div className="v2-inspector__body">
        {read.error ? (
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
        ) : null}

        {read.fetching && !task ? (
          <div style={{ color: "var(--v2-secondary)" }}>{t("taskRoute.loading")}</div>
        ) : null}

        {!read.fetching && !task && !read.error ? (
          <div style={{ color: "var(--v2-secondary)" }}>{t("taskRoute.notFound")}</div>
        ) : null}

        {task && presentation ? (
          actionMode === "resolve" ? (
            <div className="v2-settings-host">
              {canReplaceTaskSource(task) ? (
                <BlockedSourcingResolution
                  key={task.id}
                  task={task}
                  onNotify={pushToast}
                  onBusyChange={setEditing}
                  onResolved={() => {
                    setEditing(false);
                    setActionMode("none");
                    reload();
                  }}
                />
              ) : (
                <div style={{ color: "var(--v2-secondary)" }}>{t("taskUi.cannotResolveDetail")}</div>
              )}
            </div>
          ) : actionMode === "upload" ? (
            <div className="v2-settings-host">
              {canUploadTaskMedia(task) ? (
                <TaskMediaUpload
                  key={task.id}
                  task={task}
                  onNotify={pushToast}
                  onBusyChange={setEditing}
                  onCancel={() => setActionMode("none")}
                  onUploaded={() => {
                    setEditing(false);
                    setActionMode("none");
                    reload();
                  }}
                />
              ) : (
                <div style={{ color: "var(--v2-secondary)" }}>{t("taskUpload.unavailableDetail")}</div>
              )}
            </div>
          ) : actionMode === "restart" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ fontWeight: 600 }}>{t("taskRestart.title")}</div>
              <p style={{ margin: 0, fontSize: 12, color: "var(--v2-secondary)" }}>
                {t("taskRestart.description")}
              </p>
              <p style={{ margin: 0, fontSize: 12, color: "var(--v2-warning)" }}>
                {t("taskRestart.warning")}
              </p>
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                <button
                  type="button"
                  className="v2-btn v2-btn--sm"
                  disabled={busy}
                  onClick={() => setActionMode("none")}
                >
                  {t("taskRoute.cancel")}
                </button>
                <button
                  type="button"
                  className="v2-btn v2-btn--danger v2-btn--sm"
                  disabled={busy}
                  onClick={() => void handleRestart()}
                >
                  {t(restartingTaskSourcing ? "taskRestart.pending" : "taskRestart.confirm")}
                </button>
              </div>
            </div>
          ) : actionMode === "delete" ? (
            <div className="v2-settings-host">
              {policy.fetching ? (
                <div style={{ color: "var(--v2-secondary)" }}>{t("common.loading")}</div>
              ) : policy.error ? (
                <div role="alert" style={{ color: "var(--v2-danger)" }}>
                  <p>{describeQueryError(policy.error)}</p>
                  <button
                    type="button"
                    className="v2-btn v2-btn--sm"
                    onClick={() => refreshPolicy({ requestPolicy: "network-only" })}
                  >
                    {t("common.retry")}
                  </button>
                </div>
              ) : policy.data ? (
                <ConfirmDeleteDrawer
                  taskLabel={taskSummary(task)}
                  hasStashScenes={Boolean(task.stashSceneIds.length)}
                  deletePolicy={policy.data.settings.system.taskDeletePolicy}
                  pending={busy}
                  onConfirm={(deleteStash) => void handleDelete(deleteStash)}
                  onCancel={() => setActionMode("none")}
                  onConfigure={() => navigate("/settings/tasks?panel=deletion")}
                />
              ) : null}
            </div>
          ) : (
            <>
              {task.film?.imageUrl ? (
                <div
                  className="v2-media-card__cover"
                  style={{ borderRadius: 6, border: "1px solid var(--v2-rule)" }}
                >
                  <img
                    className="v2-media-card__img"
                    src={task.film.imageUrl}
                    alt={task.code}
                    data-nsfw="true"
                  />
                  {isCodeVr(task.code) ? (
                    <div className="v2-media-card__overlay-br">
                      <span className="v2-media-card__pill v2-media-card__pill--vr">VR</span>
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div>
                <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 4 }}>
                  {task.film?.title || task.torrentName || task.code}
                </div>
                <div className="v2-mono" style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
                  {[task.film?.studio, task.film?.date || task.releaseDate]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </div>
              </div>

              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {task.stageStatus === "BLOCKED" ? (
                  <button
                    type="button"
                    className="v2-btn v2-btn--primary v2-btn--sm"
                    disabled={busy}
                    onClick={() => onRetry(task.id)}
                  >
                    {retrying ? t("taskUi.card.retrying") : t("taskUi.card.retry")}
                  </button>
                ) : null}
                {canReplaceTaskSource(task) ? (
                  <button
                    type="button"
                    className="v2-btn v2-btn--sm"
                    disabled={busy}
                    onClick={() => setActionMode("resolve")}
                  >
                    <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden="true" />
                    <span>{t("v2.tasks.replaceSource")}</span>
                  </button>
                ) : null}
                {canUploadTaskMedia(task) ? (
                  <button
                    type="button"
                    className="v2-btn v2-btn--sm"
                    disabled={busy}
                    onClick={() => setActionMode("upload")}
                  >
                    <FontAwesomeIcon icon={faUpload} aria-hidden="true" />
                    <span>{t("v2.tasks.uploadMedia")}</span>
                  </button>
                ) : null}
                {task.stage === "DOWNLOADING" ? (
                  <button
                    type="button"
                    className="v2-btn v2-btn--sm"
                    disabled={busy}
                    onClick={() => setActionMode("restart")}
                  >
                    <FontAwesomeIcon icon={faArrowRotateLeft} aria-hidden="true" />
                    <span>{t("taskRestart.title")}</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  className="v2-btn v2-btn--danger v2-btn--sm"
                  disabled={busy}
                  onClick={() => setActionMode("delete")}
                >
                  <FontAwesomeIcon icon={faTrash} aria-hidden="true" />
                  <span>{t("taskRoute.deleteTitle")}</span>
                </button>
              </div>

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
                            {step.time ? formatDateTime(step.time, "compact") : step.state}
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
                    onBusyChange={setEditing}
                    onResolved={() => {
                      setEditing(false);
                      reload();
                    }}
                  />
                </div>
              ) : null}

              {activeTab === "report" && task.selectionReport ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <div className="v2-mono" style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
                    {task.selectionReport.groupName || t("resourceSelection.noGroupUsed")} ·{" "}
                    {t(`resourceSelection.ends.${task.selectionReport.end}`, {
                      defaultValue: task.selectionReport.end,
                    })}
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
                    {task.selectionReport.evaluations.map((evaluation, index) => (
                      <li
                        key={`${evaluation.title}-${index}`}
                        style={{
                          padding: 10,
                          borderRadius: 6,
                          border: "1px solid var(--v2-rule)",
                          background: evaluation.selected
                            ? "var(--v2-success-wash)"
                            : "var(--v2-surface)",
                        }}
                      >
                        <div
                          className="v2-mono"
                          style={{ fontSize: 12, fontWeight: 600, wordBreak: "break-all" }}
                        >
                          {evaluation.title || t("resourceSelection.unnamedResource")}
                        </div>
                        <div
                          className="v2-mono"
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            fontSize: 11,
                            color: "var(--v2-secondary)",
                            marginTop: 4,
                          }}
                        >
                          <span>
                            {evaluation.size != null ? formatBytes(evaluation.size) : "—"} · S{" "}
                            {evaluation.seeders ?? "—"}
                          </span>
                          <span>
                            {evaluation.tierName ||
                              t(`resourceSelection.statuses.${evaluation.status}`, {
                                defaultValue: evaluation.status,
                              })}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              ) : null}
            </>
          )
        ) : null}
      </div>
    </aside>
  );
}
