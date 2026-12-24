import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCheck,
  faChevronLeft,
  faChevronRight,
  faClipboardCheck,
  faRotateRight,
} from "@fortawesome/free-solid-svg-icons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "urql";
import { LoadingIndicator } from "../../components/common/LoadingIndicator";
import { Drawer } from "../../components/layout/Drawer";
import { BlockedSourcingResolution } from "../../components/tasks/BlockedSourcingResolution";
import { TaskFiles } from "../../components/tasks/TaskFiles";
import {
  RetryTaskDocumentDocument,
  TaskAttentionQueueDocument,
} from "../../graphql/generated/graphql";
import { useTaskSnapshotRecoveryGeneration } from "../../graphql/taskRecovery";
import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import { useTaskDetail } from "../../hooks/useTaskDetail";
import { describeQueryError } from "../../services/queryError";
import { taskSummaryToDashboard } from "../../utils/taskSummary";
import {
  needsTaskFileSelection,
  taskFailureSummary,
  taskGroup,
  taskSummary,
  type DashboardTask,
} from "../../utils/taskUtils";
import { taskProcessingQueue, type TaskQueueDraft } from "../../utils/taskProcessingQueue";
import { isCodeVr } from "../utils/upcomingGrouping";
import { V2StatusBadge } from "./V2StatusBadge";

type TaskResult = Pick<DashboardTask, "id" | "stage" | "stageStatus">;
type Notify = (tone: "tone-success" | "tone-danger", message: string) => void;

export interface V2TaskTriageModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onCopy: (value: string, message: string) => void | Promise<void>;
  readonly onNotify: Notify;
  readonly onAnyResolved?: () => void;
}

/**
 * Global standalone modal for streaming attention-task processing.
 * Openable from any route via `?triage=1` without navigating away.
 * Preserves v1 streaming queue behavior: fixed session snapshot, progress bar,
 * automatic advancement once a task leaves attention, and per-task draft state.
 */
export function V2TaskTriageModal({
  open,
  onClose,
  onCopy,
  onNotify,
  onAnyResolved,
}: Readonly<V2TaskTriageModalProps>) {
  const { t } = useTranslation();
  const [{ data, fetching, error }, refresh] = useQuery({
    query: TaskAttentionQueueDocument,
    pause: !open,
    requestPolicy: "network-only",
  });
  const recovery = useTaskSnapshotRecoveryGeneration();
  const prevRecovery = useRef(recovery);

  useEffect(() => {
    if (!open) return;
    if (prevRecovery.current !== recovery) {
      prevRecovery.current = recovery;
      refresh({ requestPolicy: "network-only", silent: true });
    }
  }, [open, recovery, refresh]);

  const tasks = useMemo(
    () =>
      (data?.taskAttentionQueue.items ?? []).map((entry) =>
        taskSummaryToDashboard({
          ...entry,
          stageLabel: "",
          stageStatusLabel: "",
          performerNames: [],
          performerLinks: [],
          stallSeconds: 0,
          stallCounting: false,
          deadScore: 0,
          deadReasons: [],
        }),
      ),
    [data?.taskAttentionQueue.items],
  );

  if (!open) return null;

  if (!data) {
    return (
      <Drawer
        visibleDrawer="task-queue"
        closing={false}
        title={t("taskProcessingQueue.title")}
        titleIcon={<FontAwesomeIcon icon={faClipboardCheck} aria-hidden="true" />}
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
    <V2TaskTriageSession
      tasks={tasks}
      onClose={onClose}
      onCopy={onCopy}
      onNotify={onNotify}
      onAnyResolved={onAnyResolved}
    />
  );
}

function V2TaskTriageSession({
  tasks,
  onClose,
  onCopy,
  onNotify,
  onAnyResolved,
}: {
  readonly tasks: DashboardTask[];
  readonly onClose: () => void;
  readonly onCopy: V2TaskTriageModalProps["onCopy"];
  readonly onNotify: Notify;
  readonly onAnyResolved?: () => void;
}) {
  const { t } = useTranslation();
  const [session] = useState(() => taskProcessingQueue(tasks));
  const [finished, setFinished] = useState<Set<string>>(() => new Set());
  const [currentId, setCurrentId] = useState<string | undefined>(session[0]?.id);
  const [busy, setBusy] = useState(false);
  const drafts = useRef(new Map<string, TaskQueueDraft>());
  const headingRef = useRef<HTMLHeadingElement>(null);

  const liveTasks = useMemo(() => new Map(tasks.map((item) => [item.id, item])), [tasks]);
  const remaining = useMemo(
    () => session.filter((item) => !finished.has(item.id)),
    [session, finished],
  );
  const index = Math.max(
    0,
    remaining.findIndex((item) => item.id === currentId),
  );
  const item = remaining[index];
  const task = item ? (liveTasks.get(item.id) ?? item) : undefined;

  const remove = useCallback(
    (ids: string[]) => {
      if (!ids.length) return;
      const removed = new Set(ids);
      setFinished((current) => new Set([...current, ...ids]));
      if (item && removed.has(item.id)) {
        const next =
          remaining.slice(index + 1).find((entry) => !removed.has(entry.id)) ??
          remaining
            .slice(0, index)
            .reverse()
            .find((entry) => !removed.has(entry.id));
        setCurrentId(next?.id);
      }
      for (const id of ids) drafts.current.delete(id);
      onAnyResolved?.();
    },
    [index, item, onAnyResolved, remaining],
  );

  useEffect(() => {
    if (busy) return;
    const resolvedIds = remaining
      .filter((entry) => {
        const live = liveTasks.get(entry.id);
        return !live || taskGroup(live) !== "attention";
      })
      .map((entry) => entry.id);
    if (resolvedIds.length) remove(resolvedIds);
  }, [busy, liveTasks, remaining, remove]);

  useEffect(() => {
    const body = headingRef.current?.closest(".drawer__viewport");
    if (body) body.scrollTop = 0;
    headingRef.current?.focus({ preventScroll: true });
  }, [item?.id]);

  const close = () => {
    if (!busy) onClose();
  };

  const progressPct = session.length > 0 ? Math.min(100, (finished.size / session.length) * 100) : 0;

  const footer = (
    <nav className="v2-triage-footer" aria-label={t("taskProcessingQueue.navigation")}>
      {item ? (
        <>
          <button
            type="button"
            className="v2-btn v2-btn--sm"
            disabled={busy || index === 0}
            title={t("taskProcessingQueue.previous")}
            onClick={() => setCurrentId(remaining[index - 1].id)}
          >
            <FontAwesomeIcon icon={faChevronLeft} aria-hidden="true" />
            <span>{t("taskProcessingQueue.previous")}</span>
          </button>
          <span className="v2-mono v2-triage-footer__pos" role="status">
            {t("taskProcessingQueue.position", { current: index + 1, count: remaining.length })}
          </span>
          <button
            type="button"
            className="v2-btn v2-btn--sm"
            disabled={busy || index === remaining.length - 1}
            title={t("taskProcessingQueue.next")}
            onClick={() => setCurrentId(remaining[index + 1].id)}
          >
            <span>{t("taskProcessingQueue.next")}</span>
            <FontAwesomeIcon icon={faChevronRight} aria-hidden="true" />
          </button>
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
      visibleDrawer="task-queue"
      closing={false}
      title={t("taskProcessingQueue.title")}
      titleIcon={<FontAwesomeIcon icon={faClipboardCheck} aria-hidden="true" />}
      onClose={close}
      closeDisabled={busy}
      footer={footer}
    >
      <div className="v2-settings-host v2-triage-modal">
        <section className="v2-triage-summary" aria-label={t("taskProcessingQueue.progressLabel")}>
          <div className="v2-triage-summary__head">
            <span style={{ fontWeight: 600, fontSize: 13 }}>
              {t("taskProcessingQueue.progressLabel")}
            </span>
            <span className="v2-mono" style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
              {t("taskProcessingQueue.progress", {
                done: finished.size,
                remaining: remaining.length,
              })}
            </span>
          </div>
          {session.length > 0 ? (
            <div className="v2-progress" role="progressbar" aria-valuenow={finished.size} aria-valuemax={session.length}>
              <div className="v2-progress__fill" style={{ width: `${progressPct}%` }} />
            </div>
          ) : null}
          <span style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
            {t("taskProcessingQueue.hint")}
          </span>
        </section>

        <section className="v2-triage-body">
          {task ? (
            <>
              <div className="v2-triage-task-head">
                <span style={{ fontSize: 11, color: "var(--v2-secondary)" }}>
                  {t("taskProcessingQueue.currentTask")}
                </span>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <h3 ref={headingRef} tabIndex={-1} className="v2-mono v2-triage-task-title">
                    {taskSummary(task)}
                  </h3>
                  {isCodeVr(task.code) ? (
                    <span className="v2-media-card__pill v2-media-card__pill--vr">VR</span>
                  ) : null}
                  <V2StatusBadge label={t("tasks.filters.failed")} tone="danger" />
                </div>
              </div>
              <V2TaskTriageItem
                key={task.id}
                task={task}
                draft={drafts.current.get(task.id)}
                onDraftChange={(draft) =>
                  drafts.current.set(task.id, { ...drafts.current.get(task.id), ...draft })
                }
                onBusyChange={setBusy}
                onCopy={onCopy}
                onNotify={onNotify}
                onDone={() => remove([task.id])}
              />
            </>
          ) : (
            <div className="v2-triage-empty">
              <span className="v2-triage-empty__icon" aria-hidden="true">
                <FontAwesomeIcon icon={faCheck} />
              </span>
              <h3 ref={headingRef} tabIndex={-1} style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>
                {t(session.length ? "taskProcessingQueue.finished" : "taskProcessingQueue.empty")}
              </h3>
              <p style={{ margin: 0, fontSize: 12, color: "var(--v2-secondary)" }}>
                {t(
                  session.length
                    ? "taskProcessingQueue.finishedHelp"
                    : "taskProcessingQueue.emptyHelp",
                )}
              </p>
            </div>
          )}
        </section>
      </div>
    </Drawer>
  );
}

function V2TaskTriageItem({
  task: snapshot,
  draft,
  onDraftChange,
  onBusyChange,
  onCopy,
  onNotify,
  onDone,
}: {
  readonly task: DashboardTask;
  readonly draft?: TaskQueueDraft;
  readonly onDraftChange: (draft: TaskQueueDraft) => void;
  readonly onBusyChange: (busy: boolean) => void;
  readonly onCopy: V2TaskTriageModalProps["onCopy"];
  readonly onNotify: Notify;
  readonly onDone: () => void;
}) {
  const { t } = useTranslation();
  const [{ data, fetching, error }, refresh] = useTaskDetail(snapshot.id);
  const [{ fetching: retrying }, retry] = useMutation(RetryTaskDocumentDocument);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const submission = useRef(false);

  const task = data?.task?.id === snapshot.id ? { ...snapshot, ...data.task } : snapshot;
  const failure = taskFailureSummary(task);
  const changeBusy = (value: boolean) => {
    setActionBusy(value);
    onBusyChange(value);
  };

  useEffect(() => {
    if (!actionBusy && data?.task?.id === snapshot.id && taskGroup({ ...snapshot, ...data.task }) !== "attention") {
      onDone();
    }
  }, [actionBusy, data?.task, onDone, snapshot]);

  const accept = (result: TaskResult) => {
    if (result.id !== snapshot.id) return;
    if (taskGroup({ ...task, ...result }) !== "attention") onDone();
    else refresh({ requestPolicy: "network-only" });
  };

  const retryTask = async () => {
    if (submission.current) return;
    submission.current = true;
    setSubmitting(true);
    changeBusy(true);
    setMessage("");
    try {
      const result = await retry({ id: task.id });
      if (result.error) throw result.error;
      const next = result.data?.retryTask;
      if (!next?.id) throw new Error(t("taskProcessingQueue.noResult"));
      if (taskGroup({ ...task, ...next }) === "attention") {
        setMessage(t("taskProcessingQueue.stillBlocked"));
        refresh({ requestPolicy: "network-only" });
      } else {
        onNotify("tone-success", t("taskProcessingQueue.retried", { task: taskSummary(task) }));
        accept(next);
      }
    } catch (err) {
      const text = describeQueryError(err);
      setMessage(text);
      onNotify("tone-danger", text);
    } finally {
      submission.current = false;
      setSubmitting(false);
      changeBusy(false);
    }
  };

  if (error) {
    return (
      <div className="v2-triage-reason">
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
    );
  }

  if (fetching) return <LoadingIndicator label={t("taskRoute.loading")} />;

  if (data && !data.task) {
    return (
      <div className="v2-triage-reason">
        <p style={{ margin: 0 }}>{t("taskRoute.notFound")}</p>
        <button type="button" className="v2-btn v2-btn--sm" style={{ alignSelf: "flex-start" }} onClick={onDone}>
          {t("taskProcessingQueue.removeMissing")}
        </button>
      </div>
    );
  }

  if (taskGroup(task) !== "attention") {
    return <p role="status">{t("taskProcessingQueue.advancing")}</p>;
  }

  const isSourcing = task.stage === "SOURCING";
  const needsFiles = needsTaskFileSelection(task);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div className="v2-triage-reason">
        <strong style={{ fontSize: 13 }}>{failure.title}</strong>
        <p style={{ margin: 0, fontSize: 12, color: "var(--v2-secondary)" }}>{failure.detail}</p>
        {task.stageErrorMessage ? (
          <details style={{ fontSize: 12 }}>
            <summary style={{ cursor: "pointer", color: "var(--v2-secondary)" }}>
              {t("taskProcessingQueue.errorDetails")}
            </summary>
            <p className="v2-mono" style={{ margin: "6px 0 0", fontSize: 11, wordBreak: "break-word" }}>
              {task.stageErrorMessage}
            </p>
          </details>
        ) : null}
      </div>

      {message ? (
        <p role="alert" style={{ margin: 0, fontSize: 12, color: "var(--v2-danger)" }}>
          {message}
        </p>
      ) : null}

      {isSourcing ? (
        <BlockedSourcingResolution
          task={task}
          initialMagnetURL={draft?.magnet}
          onMagnetChange={(magnet) => onDraftChange({ magnet })}
          onBusyChange={changeBusy}
          onNotify={onNotify}
          onResolved={accept}
        />
      ) : (
        <>
          {!needsFiles ? (
            <div className="v2-triage-retry">
              <p style={{ margin: 0, fontSize: 12, color: "var(--v2-secondary)" }}>
                {t("taskProcessingQueue.retryHelp")}
              </p>
              <button
                type="button"
                className="v2-btn v2-btn--primary"
                disabled={submitting || retrying}
                aria-busy={submitting}
                onClick={() => void retryTask()}
              >
                <FontAwesomeIcon icon={faRotateRight} spin={submitting || retrying} aria-hidden="true" />
                <span>
                  {t(submitting ? "taskExperience.actions.pending" : "taskExperience.actions.retry")}
                </span>
              </button>
            </div>
          ) : null}
          <TaskFiles
            task={task}
            onCopy={onCopy}
            initialSelection={draft?.videoIndices}
            onSelectionChange={(videoIndices) => onDraftChange({ videoIndices })}
            onBusyChange={changeBusy}
            onResolved={(result) => {
              onNotify("tone-success", t("mediaFiles.selectionSaved"));
              accept(result);
            }}
          />
        </>
      )}
    </div>
  );
}
