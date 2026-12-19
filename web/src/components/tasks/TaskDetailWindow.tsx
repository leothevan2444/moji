import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { Drawer } from "../layout/Drawer";
import { LoadingIndicator } from "../common/LoadingIndicator";
import { LoadingContent } from "../common/LoadingContent";
import { ConfirmDeleteDrawer } from "../drawers/ConfirmDeleteDrawer";
import { BlockedSourcingResolution } from "./BlockedSourcingResolution";
import { TaskDetail } from "./TaskDetail";
import { TaskFiles } from "./TaskFiles";
import { TaskMediaUpload } from "./TaskMediaUpload";
import { useTaskDetail } from "../../hooks/useTaskDetail";
import { useTaskMutations } from "../../hooks/useTaskMutations";
import { useFreshQuery } from "../../hooks/useFreshQuery";
import { TaskDeletionSettingsDocument } from "../../graphql/generated/graphql";
import { describeQueryError } from "../../services/queryError";
import { taskSummary, canReplaceTaskSource, canUploadTaskMedia } from "../../utils/taskUtils";
import type { TaskWindowMode } from "./taskLocation";
import type { AppOutletContext } from "../../app/AppLayout";

type Props = Pick<AppOutletContext, "pushToast" | "copyText"> & {
  id: string;
  mode: TaskWindowMode;
  onModeChange: (mode: TaskWindowMode) => void;
  onClose: () => void;
};

export function TaskDetailWindow({ id, mode, onModeChange, onClose, pushToast, copyText }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const mounted = useRef(true);
  const navigation = useRef({ onClose, onModeChange });
  navigation.current = { onClose, onModeChange };
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [{ data, fetching, error }, refresh] = useTaskDetail(id);
  const task = data?.task;
  const { retryTask, deleteTask, deletingTask, restartTaskSourcing, restartingTaskSourcing } = useTaskMutations();
  const [retrying, setRetrying] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmation, setConfirmation] = useState<"delete" | "restart" | null>(null);
  const [policy, refreshPolicy] = useFreshQuery({ query: TaskDeletionSettingsDocument, requestPolicy: "cache-and-network" });
  const busy = retrying || editing || deletingTask || restartingTaskSourcing;
  const close = () => { if (!busy) onClose(); };
  const closeChildWindow = () => { if (!busy) onModeChange("details"); };
  const reload = () => refresh({ requestPolicy: "network-only", silent: true });
  const notifyError = (failure: unknown) => pushToast("tone-danger", describeQueryError(failure));
  const retry = async () => {
    if (busy) return;
    setRetrying(true);
    try {
      const result = await retryTask({ id });
      if (!mounted.current) return;
      if (result.error) notifyError(result.error);
      else if (!result.data?.retryTask?.id) pushToast("tone-danger", t("taskRoute.retryNoResult"));
      else {
        pushToast(result.data.retryTask.stageStatus === "BLOCKED" ? "tone-danger" : "tone-success",
          result.data.retryTask.stageStatus === "BLOCKED" ? t("taskProcessingQueue.stillBlocked") : t("taskRoute.retried", { task: task ? taskSummary(task) : id }));
        reload();
      }
    } catch (failure) { if (mounted.current) notifyError(failure); }
    finally { if (mounted.current) setRetrying(false); }
  };
  const restart = async () => {
    if (busy || !task) return;
    try {
      const result = await restartTaskSourcing({ id });
      if (!mounted.current) return;
      if (result.error) { notifyError(result.error); return; }
      if (!result.data?.restartTaskSourcing?.id) { pushToast("tone-danger", t("taskRestart.noResult")); return; }
      setConfirmation(null);
      navigation.current.onModeChange("details");
      reload();
      pushToast("tone-success", t("taskRestart.ready", { task: taskSummary(result.data.restartTaskSourcing) }));
    } catch (failure) { if (mounted.current) notifyError(failure); }
  };
  const remove = async (deleteStashScene: boolean) => {
    if (busy || !task || !policy.data) return;
    try {
      const result = await deleteTask({ id, deleteStashScene: Boolean(task.stashSceneIds.length) && deleteStashScene });
      if (!mounted.current) return;
      if (result.error) { notifyError(result.error); return; }
      if (!result.data?.deleteTask?.id) { pushToast("tone-danger", t("taskRoute.deleteNoResult")); return; }
      setConfirmation(null);
      pushToast("tone-success", t("taskRoute.deleted", { task: taskSummary(task) }));
      navigation.current.onClose();
    } catch (failure) { if (mounted.current) notifyError(failure); }
  };
  const baseTitle = task ? taskSummary(task) : t("taskRoute.details");
  const resolveTitle = t(task?.stage === "DOWNLOADING" ? "taskRoute.replaceSourceTitle" : "taskRoute.resolutionTitle", { task: task ? taskSummary(task) : t("taskRoute.task") });
  const uploadTitle = t("taskRoute.uploadTitle", { task: task ? taskSummary(task) : t("taskRoute.task") });
  return createPortal(<>
    <Drawer visibleDrawer="task" closing={false}
      title={baseTitle} onClose={close} closeDisabled={busy}>
      {error ? <div className="empty-card" role="alert"><h3>{t("taskRoute.loadFailed")}</h3><p>{describeQueryError(error)}</p>
        <button type="button" onClick={() => refresh({ requestPolicy: "network-only" })}>{t("common.retry")}</button></div> : null}
      <LoadingContent loading={fetching} preserve>
        {!task ? fetching ? <LoadingIndicator label={t("taskRoute.loading")} /> : !error ? <p>{t("taskRoute.notFound")}</p> : null
          : mode === "files" ? <TaskFiles key={id} task={task} onCopy={copyText} onBusyChange={setEditing}
              onResolved={() => { setEditing(false); onModeChange("details"); reload(); }} />
          : <div className="drawer-stack"><TaskDetail task={task} onReportChange={reload} pendingRetry={retrying} pendingDelete={deletingTask}
              pendingRestart={restartingTaskSourcing} onCopy={copyText} onBusyChange={setEditing}
              onResolveTask={() => onModeChange("resolve")} onUploadMedia={() => onModeChange("upload")} onRetryTask={() => void retry()}
              onDeleteTask={() => setConfirmation("delete")} onRestartTask={() => setConfirmation("restart")} /></div>}
      </LoadingContent>
    </Drawer>
    {task && mode === "resolve" ? <Drawer visibleDrawer="task-resolution" closing={false} title={resolveTitle}
      onClose={closeChildWindow} closeDisabled={busy}>
      {canReplaceTaskSource(task)
        ? <div className="drawer-stack"><BlockedSourcingResolution key={id} task={task} onNotify={pushToast} onBusyChange={setEditing}
            onResolved={() => { setEditing(false); onModeChange("details"); reload(); }} /></div>
        : <article className="drawer-card"><h3>{t("taskUi.cannotResolve")}</h3><p>{t("taskUi.cannotResolveDetail")}</p></article>}
    </Drawer> : null}
    {task && mode === "upload" ? <Drawer visibleDrawer="task" closing={false} title={uploadTitle}
      onClose={closeChildWindow} closeDisabled={busy}>
      {canUploadTaskMedia(task)
        ? <div className="drawer-stack"><TaskMediaUpload key={id} task={task} onNotify={pushToast} onBusyChange={setEditing}
            onCancel={closeChildWindow}
            onUploaded={() => { setEditing(false); onModeChange("details"); reload(); }} /></div>
        : <article className="drawer-card"><h3>{t("taskUpload.unavailableTitle")}</h3><p>{t("taskUpload.unavailableDetail")}</p></article>}
    </Drawer> : null}
    {confirmation === "restart" && task ? <Drawer visibleDrawer="confirm" closing={false} title={t("taskRestart.title")}
      onClose={() => { if (!busy) setConfirmation(null); }} closeDisabled={busy}>
      <div className="confirm-delete">
        <p className="confirm-delete__target">{taskSummary(task)}</p>
        <p>{t("taskRestart.description")}</p><p>{t("taskRestart.next")}</p><p><strong>{t("taskRestart.warning")}</strong></p>
        <div className="confirm-delete__actions">
          <button type="button" className="ghost-button" disabled={busy} onClick={() => setConfirmation(null)}>{t("taskRoute.cancel")}</button>
          <button type="button" className="confirm-delete__confirm" disabled={busy} aria-busy={restartingTaskSourcing}
            onClick={() => void restart()}>{t(restartingTaskSourcing ? "taskRestart.pending" : "taskRestart.confirm")}</button>
        </div>
      </div>
    </Drawer> : null}
    {confirmation === "delete" && task ? <Drawer className="drawer--task-delete" visibleDrawer="confirm" closing={false}
      title={t("taskRoute.deleteTitle")} onClose={() => { if (!busy) setConfirmation(null); }} closeDisabled={busy}>
      {policy.fetching ? <LoadingIndicator label={t("common.loading")} /> : policy.error ? <div role="alert"><p>{describeQueryError(policy.error)}</p>
        <button type="button" onClick={() => refreshPolicy({ requestPolicy: "network-only" })}>{t("common.retry")}</button></div>
        : policy.data ? <ConfirmDeleteDrawer taskLabel={taskSummary(task)} hasStashScenes={Boolean(task.stashSceneIds.length)}
            deletePolicy={policy.data.settings.system.taskDeletePolicy} pending={busy}
            onConfirm={remove} onCancel={() => setConfirmation(null)} onConfigure={() => navigate("/settings/tasks?panel=deletion")} /> : null}
    </Drawer> : null}
  </>, document.body);
}
