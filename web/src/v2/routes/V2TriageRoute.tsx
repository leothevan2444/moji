import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowLeft, faChevronLeft, faChevronRight, faRotate } from "@fortawesome/free-solid-svg-icons";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useOutletContext } from "react-router";
import { useTranslation } from "react-i18next";
import { TaskAttentionQueueDocument } from "../../graphql/generated/graphql";
import { useTaskSnapshotRecoveryGeneration } from "../../graphql/taskRecovery";
import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import { useTaskMutations } from "../../hooks/useTaskMutations";
import { describeQueryError } from "../../services/queryError";
import { taskSummaryToDashboard } from "../../utils/taskSummary";
import { taskCardPresentation } from "../../utils/taskUtils";
import { mapTaskToneToV2, V2StatusBadge } from "../components/V2StatusBadge";
import { V2TaskInspector } from "../components/V2TaskInspector";
import { isCodeVr } from "../utils/upcomingGrouping";
import { v2AttentionTasksHref } from "../utils/v2RouteMap";
import type { V2OutletContext } from "../V2AppLayout";

export function Component() {
  const { t } = useTranslation();
  const { pushToast } = useOutletContext<V2OutletContext>();
  const recoveryGeneration = useTaskSnapshotRecoveryGeneration();
  const observedRecovery = useRef(recoveryGeneration);

  const [cursorIndex, setCursorIndex] = useState(0);
  const [pendingRetry, setPendingRetry] = useState<string | null>(null);

  // Use TaskAttentionQueueDocument (unbounded oldest-first attention queue, no 96-item cap).
  const [{ data, fetching, error }, refresh] = useQuery({
    query: TaskAttentionQueueDocument,
    requestPolicy: "network-only",
  });

  useEffect(() => {
    if (observedRecovery.current !== recoveryGeneration) {
      observedRecovery.current = recoveryGeneration;
      refresh({ requestPolicy: "network-only", silent: true });
    }
  }, [recoveryGeneration, refresh]);

  const { retryTask } = useTaskMutations();

  const tasks = useMemo(
    () =>
      (data?.taskAttentionQueue.items ?? []).map((entry) =>
        taskSummaryToDashboard({
          ...entry,
          stageLabel: "",
          stageStatusLabel: "",
          stallSeconds: 0,
          stallCounting: false,
          deadScore: 0,
          deadReasons: [],
          performerNames: [],
        }),
      ),
    [data?.taskAttentionQueue.items],
  );

  useEffect(() => {
    if (tasks.length > 0 && cursorIndex >= tasks.length) {
      setCursorIndex(Math.max(0, tasks.length - 1));
    }
  }, [tasks.length, cursorIndex]);

  const currentTask = tasks[cursorIndex] ?? null;

  const handleRetry = async (id: string) => {
    if (pendingRetry) return;
    setPendingRetry(id);
    try {
      const result = await retryTask({ id });
      if (result.error) {
        pushToast("tone-danger", describeQueryError(result.error));
      } else {
        pushToast("tone-success", t("home.retried", { task: currentTask?.code || id }));
        refresh({ requestPolicy: "network-only", silent: true });
      }
    } finally {
      setPendingRetry(null);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div
        className="v2-panel"
        style={{
          padding: "10px 16px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <Link className="v2-btn v2-btn--sm" to={v2AttentionTasksHref()}>
            <FontAwesomeIcon icon={faArrowLeft} aria-hidden="true" />
            <span>{t("v2.console.viewAllTasks")}</span>
          </Link>
          <span style={{ fontWeight: 600 }}>{t("taskProcessingQueue.title")}</span>
          <V2StatusBadge
            label={
              tasks.length
                ? t("taskProcessingQueue.position", { current: cursorIndex + 1, count: tasks.length })
                : "0 / 0"
            }
            tone={tasks.length ? "warning" : "success"}
            mono
          />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button
            type="button"
            className="v2-btn v2-btn--sm"
            disabled={cursorIndex <= 0}
            onClick={() => setCursorIndex((i) => Math.max(0, i - 1))}
          >
            <FontAwesomeIcon icon={faChevronLeft} aria-hidden="true" />
            <span>{t("taskProcessingQueue.previous")}</span>
          </button>
          <button
            type="button"
            className="v2-btn v2-btn--sm"
            disabled={cursorIndex >= tasks.length - 1}
            onClick={() => setCursorIndex((i) => Math.min(tasks.length - 1, i + 1))}
          >
            <span>{t("taskProcessingQueue.next")}</span>
            <FontAwesomeIcon icon={faChevronRight} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="v2-btn v2-btn--sm"
            disabled={fetching}
            aria-label={t("common.refresh")}
            onClick={() => refresh({ requestPolicy: "network-only" })}
          >
            <FontAwesomeIcon icon={faRotate} aria-hidden="true" />
          </button>
        </div>
      </div>

      {error ? (
        <div
          className="v2-panel"
          role="alert"
          style={{
            padding: 14,
            background: "var(--v2-danger-wash)",
            borderColor: "var(--v2-danger-border)",
            color: "var(--v2-danger)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
          }}
        >
          <span>{describeQueryError(error)}</span>
          <button
            type="button"
            className="v2-btn v2-btn--sm"
            onClick={() => refresh({ requestPolicy: "network-only" })}
          >
            {t("common.retry")}
          </button>
        </div>
      ) : null}

      {fetching && tasks.length === 0 ? (
        <div className="v2-panel" style={{ padding: 24, color: "var(--v2-secondary)" }}>
          {t("common.loading")}
        </div>
      ) : !error && tasks.length === 0 ? (
        <div
          className="v2-panel"
          style={{
            padding: 28,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <span style={{ fontWeight: 500 }}>{t("taskProcessingQueue.empty")}</span>
          <Link className="v2-btn v2-btn--primary v2-btn--sm" to="/">
            {t("v2.nav.console")}
          </Link>
        </div>
      ) : tasks.length > 0 ? (
        <div className="v2-master-detail">
          <div className="v2-master-column">
            <section className="v2-panel">
              <div className="v2-table-wrap">
                <table className="v2-table">
                  <thead>
                    <tr>
                      <th style={{ width: 38 }}>#</th>
                      <th>{t("v2.tasks.colFilm")}</th>
                      <th>{t("v2.tasks.colStage")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tasks.map((task, idx) => {
                      const pres = taskCardPresentation(task);
                      return (
                        <tr
                          key={task.id}
                          className={idx === cursorIndex ? "is-selected" : undefined}
                          style={{ cursor: "pointer" }}
                          onClick={() => setCursorIndex(idx)}
                        >
                          <td className="v2-mono" style={{ color: "var(--v2-ash)" }}>
                            {idx + 1}
                          </td>
                          <td>
                            <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                <button
                                  type="button"
                                  className="v2-row-link v2-mono"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    setCursorIndex(idx);
                                  }}
                                >
                                  {task.code}
                                </button>
                                {isCodeVr(task.code) ? (
                                  <span className="v2-media-card__pill v2-media-card__pill--vr">VR</span>
                                ) : null}
                              </div>
                              <div className="v2-row-meta">{pres.summary}</div>
                            </div>
                          </td>
                          <td>
                            <V2StatusBadge label={pres.label} tone={mapTaskToneToV2(pres.tone)} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          <V2TaskInspector
            taskId={currentTask?.id ?? null}
            onClose={() => {}}
            onRetry={(id) => void handleRetry(id)}
            retrying={pendingRetry === currentTask?.id}
            onDeleted={() => refresh({ requestPolicy: "network-only", silent: true })}
            onUpdated={() => refresh({ requestPolicy: "network-only", silent: true })}
          />
        </div>
      ) : null}
    </div>
  );
}
