import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useTaskDetail } from "../../hooks/useTaskDetail";
import { describeQueryError } from "../../services/queryError";
import { switchUiVersion } from "../../uiVersion";
import { formatBytes, formatDateTime } from "../../utils/formatters";
import { qbittorrentStateLabel } from "../../utils/qbittorrentState";
import { taskPresentation, type DashboardTask } from "../../utils/taskUtils";
import { mapTaskToneToV2, V2StatusBadge } from "./V2StatusBadge";

export interface V2TaskInspectorProps {
  readonly taskId: string | null;
  readonly onClose: () => void;
  readonly onRetry: (id: string) => void;
  readonly retrying: boolean;
}

type InspectorTab = "overview" | "files" | "report";

function formatStallSeconds(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return "—";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${Math.max(1, minutes)}m`;
}

export function V2TaskInspector({
  taskId,
  onClose,
  onRetry,
  retrying,
}: Readonly<V2TaskInspectorProps>) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<InspectorTab>("overview");
  const [skippedOpen, setSkippedOpen] = useState(false);
  const [read, refresh] = useTaskDetail(taskId);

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

  const selectedFiles = (task?.files ?? []).filter((file) => file.selected);
  const skippedFiles = (task?.files ?? []).filter((file) => !file.selected);

  return (
    <aside className="v2-inspector" aria-label={t("taskRoute.details")}>
      <div className="v2-inspector__header">
        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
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
          aria-label={t("v2.tasks.closeInspector")}
          onClick={onClose}
        >
          ×
        </button>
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
          <>
            {task.film?.imageUrl ? (
              <div
                style={{
                  borderRadius: 6,
                  overflow: "hidden",
                  border: "1px solid var(--v2-rule)",
                  background: "var(--v2-recessed)",
                }}
              >
                <img
                  src={task.film.imageUrl}
                  alt={task.code}
                  data-nsfw="true"
                  style={{ width: "100%", aspectRatio: "16 / 9", objectFit: "cover", display: "block" }}
                />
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

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {task.stageStatus === "BLOCKED" ? (
                <button
                  type="button"
                  className="v2-btn v2-btn--primary v2-btn--sm"
                  disabled={retrying}
                  onClick={() => onRetry(task.id)}
                >
                  {retrying ? t("taskUi.card.retrying") : t("taskUi.card.retry")}
                </button>
              ) : null}
              <button
                type="button"
                className="v2-btn v2-btn--sm"
                onClick={() => switchUiVersion("v1", `/tasks/${encodeURIComponent(task.id)}`)}
              >
                {t("v2.tasks.openFullDetail")}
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
                    <div style={{ fontSize: 12, color: "var(--v2-secondary)" }}>{presentation.detail}</div>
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
              <>
                <div
                  style={{
                    padding: 12,
                    borderRadius: 6,
                    border: "1px solid var(--v2-rule)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <span style={{ fontWeight: 600, fontSize: 12, wordBreak: "break-all" }}>
                      {task.torrentName || "—"}
                    </span>
                    {task.qbittorrentState ? (
                      <V2StatusBadge label={qbittorrentStateLabel(task.qbittorrentState, t)} mono />
                    ) : null}
                  </div>
                  <div
                    className="v2-mono"
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                      gap: 8,
                      fontSize: 12,
                      color: "var(--v2-secondary)",
                    }}
                  >
                    <div>
                      {t("taskDetail.progress")}：{presentation.progressPercent.toFixed(1)}%
                    </div>
                    <div>
                      {t("tasks.sorts.stalledDuration")}：{formatStallSeconds(task.stallSeconds)}
                    </div>
                    <div>
                      {t("tasks.sorts.deadScore")}：{task.deadScore ? `${task.deadScore}/100` : "—"}
                    </div>
                    <div>
                      {t("taskDetail.updated")}：{formatDateTime(task.updatedAt, "compact")}
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    padding: 12,
                    borderRadius: 6,
                    border: "1px solid var(--v2-rule)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  <div style={{ fontWeight: 600, fontSize: 12 }}>
                    {t("torrentCard.selectedFiles", {
                      selected: selectedFiles.length,
                      total: task.files.length,
                      size: formatBytes(selectedFiles.reduce((acc, f) => acc + (f.size ?? 0), 0)),
                    })}
                  </div>
                  {selectedFiles.map((file) => (
                    <div
                      key={file.index}
                      className="v2-mono"
                      style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 11 }}
                    >
                      <span style={{ wordBreak: "break-all" }}>{file.path}</span>
                      <span style={{ color: "var(--v2-secondary)", flexShrink: 0 }}>
                        {formatBytes(file.size ?? 0)}
                      </span>
                    </div>
                  ))}
                  {skippedFiles.length > 0 ? (
                    <>
                      <button
                        type="button"
                        className="v2-btn v2-btn--ghost v2-btn--sm"
                        style={{ justifyContent: "flex-start", padding: "0 4px" }}
                        onClick={() => setSkippedOpen((prev) => !prev)}
                      >
                        {skippedOpen ? "▾" : "▸"} {skippedFiles.length}
                      </button>
                      {skippedOpen
                        ? skippedFiles.map((file) => (
                            <div
                              key={file.index}
                              className="v2-mono"
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                gap: 8,
                                fontSize: 11,
                                color: "var(--v2-ash)",
                              }}
                            >
                              <span style={{ wordBreak: "break-all" }}>{file.path}</span>
                              <span style={{ flexShrink: 0 }}>{formatBytes(file.size ?? 0)}</span>
                            </div>
                          ))
                        : null}
                    </>
                  ) : null}
                </div>
              </>
            ) : null}

            {activeTab === "report" && task.selectionReport ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div className="v2-mono" style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
                  {task.selectionReport.groupName || t("resourceSelection.noGroupUsed")} ·{" "}
                  {t(`resourceSelection.ends.${task.selectionReport.end}`, {
                    defaultValue: task.selectionReport.end,
                  })}
                </div>
                <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 8 }}>
                  {task.selectionReport.evaluations.map((evaluation, index) => (
                    <li
                      key={`${evaluation.title}-${index}`}
                      style={{
                        padding: 10,
                        borderRadius: 6,
                        border: "1px solid var(--v2-rule)",
                        background: evaluation.selected ? "var(--v2-success-wash)" : "var(--v2-surface)",
                      }}
                    >
                      <div className="v2-mono" style={{ fontSize: 12, fontWeight: 600, wordBreak: "break-all" }}>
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
                          {evaluation.size != null ? formatBytes(evaluation.size) : "—"} · S {evaluation.seeders ?? "—"}
                        </span>
                        <span>
                          {evaluation.tierName || t(`resourceSelection.statuses.${evaluation.status}`, { defaultValue: evaluation.status })}
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </aside>
  );
}
