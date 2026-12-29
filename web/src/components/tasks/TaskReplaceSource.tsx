import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowUpFromBracket,
  faArrowUpRightFromSquare,
  faChevronLeft,
  faChevronRight,
  faCircleExclamation,
  faFileLines,
  faLink,
  faMagnifyingGlass,
  faRotateRight,
  faStop,
  faTriangleExclamation,
  faWandMagicSparkles,
} from "@fortawesome/free-solid-svg-icons";
import { type FormEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useMutation } from "urql";
import { ResourceRuleGroupPicker } from "../discovery/ResourceRuleGroupPicker";
import { PreparedTorrentDownloadActions } from "./PreparedTorrentDownloadActions";
import { TaskSelectionReportPanel } from "./TaskSelectionReportPanel";
import { candidateURL } from "./TorrentCandidateLinks";
import { INDEXER_SORT_OPTIONS } from "../../constants";
import {
  ResolveBlockedSourcingTaskDocumentDocument,
  type ResolveBlockedSourcingTaskDocumentMutation,
  type ResolveBlockedSourcingTaskDocumentMutationVariables,
  type ResolveBlockedSourcingTaskInput,
} from "../../graphql/generated/graphql";
import { useTaskIndexerSearch } from "../../hooks/useTaskIndexerSearch";
import { useTorrentSelectionPreview } from "../../hooks/useTorrentSelectionPreview";
import { describeQueryError } from "../../services/queryError";
import {
  formatBytes,
  formatPublishDate,
  inspectManualMagnetCode,
  type DashboardTask,
} from "../../utils";
import { LoadingBar, LoadingState } from "../common/LoadingState";
import { StatusBadge, type BadgeTone } from "../common/StatusBadge";

function buildPageRange(current: number, totalPages: number): Array<number | "ellipsis"> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  const items: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);
  if (start > 2) items.push("ellipsis");
  for (let p = start; p <= end; p++) items.push(p);
  if (end < totalPages - 1) items.push("ellipsis");
  items.push(totalPages);
  return items;
}

function CandPagination({
  page,
  pages,
  total,
  disabled,
  onChange,
}: {
  readonly page: number;
  readonly pages: number;
  readonly total: number;
  readonly disabled: boolean;
  readonly onChange: (nextPage: number) => void;
}) {
  const { t } = useTranslation();
  const pageItems = buildPageRange(page, pages);

  return (
    <nav className="v2-cand-pager" aria-label={t("sourcingManual.candidates")}>
      <span className="v2-cand-pager__summary v2-mono">
        {t("performerWorkspace.total", { count: total })} ·{" "}
        {t("performerUi.page", { page, pages })}
      </span>
      <div className="v2-cand-pager__controls">
        <button
          type="button"
          className="v2-cand-pager__btn"
          disabled={disabled || page <= 1}
          aria-label={t("performerUi.previous")}
          title={t("performerUi.previous")}
          onClick={() => onChange(page - 1)}
        >
          <FontAwesomeIcon icon={faChevronLeft} aria-hidden="true" />
        </button>
        {pageItems.map((entry, idx) =>
          entry === "ellipsis" ? (
            <span key={`e-${idx}`} className="v2-cand-pager__ellipsis v2-mono" aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              className={`v2-cand-pager__btn v2-mono${entry === page ? " is-active" : ""}`}
              disabled={disabled}
              aria-current={entry === page ? "page" : undefined}
              onClick={() => {
                if (entry !== page) onChange(entry);
              }}
            >
              {entry}
            </button>
          ),
        )}
        <button
          type="button"
          className="v2-cand-pager__btn"
          disabled={disabled || page >= pages}
          aria-label={t("performerUi.next")}
          title={t("performerUi.next")}
          onClick={() => onChange(page + 1)}
        >
          <FontAwesomeIcon icon={faChevronRight} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}

export interface TaskReplaceSourceProps {
  readonly task: DashboardTask;
  readonly initialMagnetURL?: string;
  readonly onMagnetChange?: (magnet: string) => void;
  readonly onResolved: (
    task: Pick<DashboardTask, "id" | "stage" | "stageStatus">,
  ) => void | Promise<void>;
  readonly onNotify?: (tone: "tone-success" | "tone-danger" | "tone-info", message: string) => void;
  readonly onBusyChange?: (busy: boolean) => void;
}

function TaskIndexerSearchPanel({
  task,
  disabled,
  onResolved,
  onNotify,
  onBusyChange,
}: {
  readonly task: DashboardTask;
  readonly disabled: boolean;
  readonly onResolved: TaskReplaceSourceProps["onResolved"];
  readonly onNotify?: TaskReplaceSourceProps["onNotify"];
  readonly onBusyChange?: TaskReplaceSourceProps["onBusyChange"];
}) {
  const { t, i18n } = useTranslation();
  const headingId = useId();
  const [params, setParams] = useSearchParams();
  const savedGroup = params.get("sourcingGroup") ?? undefined;
  const [groupID, setGroupID] = useState(savedGroup);
  useEffect(() => setGroupID(savedGroup), [savedGroup]);

  const {
    site,
    keyword,
    search,
    snapshot,
    progress,
    running,
    wrongTask,
    page,
    pages,
    total,
    sort,
    runID,
    start,
    location,
    choose,
    choosing,
    busy,
    failure,
  } = useTaskIndexerSearch({ task, disabled, onResolved, onNotify, onBusyChange });

  const preview = useTorrentSelectionPreview();
  const previewResult =
    preview.value &&
    runID &&
    snapshot &&
    preview.value.searchId === runID &&
    preview.value.searchRevision === snapshot.revision
      ? preview.value
      : null;

  const recommendedCandidate =
    previewResult && previewResult.evaluations[0]?.status === "ACCEPTABLE"
      ? previewResult.candidates[0]
      : null;
  const recommendedEval =
    recommendedCandidate && previewResult ? previewResult.evaluations[0] : null;

  const evaluationsByCandidate = useMemo(() => {
    if (!previewResult) return null;
    return new Map(previewResult.evaluations.map((item) => [item.candidateId, item]));
  }, [previewResult]);

  const runPreview = async () => {
    if (!runID || !snapshot || running || busy || preview.busy) return;
    const res = await preview.preview({
      searchId: runID,
      taskId: task.id,
      groupID,
      limit: 100,
    });
    if (!res) {
      if (preview.error) onNotify?.("tone-danger", describeQueryError(preview.error));
      return;
    }
    if (res.evaluations[0]?.status !== "ACCEPTABLE" || !res.candidates[0]) {
      const msg = res.partial
        ? `${t("resourceSelection.ends.NO_ACCEPTABLE_RESOURCE")} · ${t("resourceSelection.partial")}`
        : t("resourceSelection.ends.NO_ACCEPTABLE_RESOURCE");
      onNotify?.("tone-info", msg);
    }
  };

  useEffect(() => {
    if (preview.error) {
      onNotify?.("tone-danger", describeQueryError(preview.error));
    }
  }, [preview.error, onNotify]);

  const totalSiteCandidates = progress
    ? progress.sites.reduce((sum, item) => sum + item.candidateCount, 0)
    : total;

  const formatEvalBadge = (
    evaluation: NonNullable<typeof previewResult>["evaluations"][number],
  ): { label: string; tone: BadgeTone; title?: string } => {
    const reasonText = (code: string) => {
      const key = `resourceSelection.reasons.${code}`;
      return i18n.exists(key) ? t(key) : code;
    };
    const detailTitle = evaluation.reasons.map(reasonText).join(" · ") || undefined;
    if (evaluation.status === "ACCEPTABLE") {
      const label = evaluation.tierName
        ? t("resourceSelection.tierReason", { name: evaluation.tierName })
        : t("resourceSelection.fallbackReason");
      return { label, tone: "success", title: detailTitle ?? label };
    }
    if (evaluation.status === "EXCLUDED") {
      const firstReason = evaluation.reasons[0] ? reasonText(evaluation.reasons[0]) : null;
      const statusKey = `resourceSelection.statuses.${evaluation.status}`;
      const statusLabel = i18n.exists(statusKey) ? t(statusKey) : evaluation.status;
      const label = firstReason ? `${statusLabel} · ${firstReason}` : statusLabel;
      return { label, tone: "danger", title: detailTitle ?? label };
    }
    const statusKey = `resourceSelection.statuses.${evaluation.status}`;
    const label = i18n.exists(statusKey) ? t(statusKey) : evaluation.status;
    return { label, tone: "neutral", title: detailTitle };
  };

  const showEvalColumn = Boolean(evaluationsByCandidate && evaluationsByCandidate.size > 0);

  return (
    <section
      className="v2-cand-panel"
      aria-labelledby={headingId}
      aria-busy={search.fetching || search.starting}
    >
      <LoadingBar active={search.fetching || search.starting || running} />

      {/* 1. Candidate Status & Site Filter Chips Bar */}
      <div className="v2-cand-topbar">
        <div className="v2-cand-topbar__left">
          <div className="v2-cand-topbar__heading">
            <FontAwesomeIcon
              icon={faMagnifyingGlass}
              className="v2-cand-topbar__icon"
              aria-hidden="true"
            />
            <h4 id={headingId}>{t("sourcingManual.candidates")}</h4>
            {progress ? (
              <span
                className={`v2-dot ${
                  running
                    ? "v2-dot--accent"
                    : progress.state === "FAILED"
                      ? "v2-dot--danger"
                      : "v2-dot--success"
                }`}
                title={t(`torrentSearch.states.${progress.state}`)}
              />
            ) : null}
          </div>

          {progress && progress.sites.length > 0 ? (
            <div className="v2-cand-chips" role="group" aria-label={t("candidateFilters.site")}>
              <button
                type="button"
                className={`v2-cand-chip v2-mono${!site ? " is-active" : ""}`}
                disabled={busy || !runID}
                onClick={() => {
                  if (runID) location(runID, 1, sort, "");
                }}
              >
                <span>{t("candidateFilters.allSites")}</span>
                <span className="v2-cand-chip__count">{totalSiteCandidates}</span>
              </button>
              {progress.sites.map((item) => {
                const isFailed = item.state === "FAILED" || item.state === "INTERRUPTED";
                const isActive = site === item.instanceId;
                const errorTip =
                  item.errorCode && i18n.exists(`indexerErrors.${item.errorCode}`)
                    ? t(`indexerErrors.${item.errorCode}`)
                    : item.errorCode || undefined;

                if (isFailed && item.candidateCount === 0) {
                  return (
                    <span
                      key={item.instanceId}
                      className="v2-cand-chip v2-cand-chip--failed v2-mono"
                      title={errorTip ?? t(`torrentSearch.siteStates.${item.state}`)}
                    >
                      <FontAwesomeIcon icon={faTriangleExclamation} aria-hidden="true" />
                      <span>{item.name}</span>
                      <span>{t(`torrentSearch.siteStates.${item.state}`)}</span>
                    </span>
                  );
                }

                return (
                  <button
                    key={item.instanceId}
                    type="button"
                    className={`v2-cand-chip v2-mono${isActive ? " is-active" : ""}${
                      isFailed ? " is-warn" : ""
                    }`}
                    disabled={busy || !runID}
                    title={errorTip}
                    onClick={() => {
                      if (runID) location(runID, 1, sort, isActive ? "" : item.instanceId);
                    }}
                  >
                    <span>{item.name}</span>
                    <span className="v2-cand-chip__count">{item.candidateCount}</span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        <div className="v2-cand-topbar__right">
          {running && progress ? (
            <button
              type="button"
              className="v2-btn v2-btn--sm"
              disabled={busy || Boolean(progress.cancelRequested) || search.cancelling}
              onClick={() => void search.cancel()}
            >
              <FontAwesomeIcon icon={faStop} aria-hidden="true" />
              <span>
                {t(progress.cancelRequested ? "torrentSearch.cancelling" : "torrentSearch.cancel")}
              </span>
            </button>
          ) : null}
          <button
            type="button"
            className="v2-btn v2-btn--sm"
            disabled={busy || search.starting}
            onClick={() => {
              preview.clear();
              void start(true);
            }}
          >
            <FontAwesomeIcon icon={faRotateRight} aria-hidden="true" />
            <span>{t("taskUi.resolution.searchAgain")}</span>
          </button>
        </div>
      </div>

      {/* 2. Smart Rule Recommendation Strip */}
      {runID &&
      snapshot &&
      !running &&
      !search.fetching &&
      !search.starting &&
      total > 0 &&
      recommendedCandidate &&
      recommendedEval ? (
        <div className="v2-cand-rec">
          <div className="v2-cand-rec__main">
            <span className="v2-cand-rec__pill">{t("resourceSelection.recommend")}</span>
            <span className="v2-cand-rec__title" title={recommendedCandidate.title}>
              {recommendedCandidate.title}
            </span>
            <span className="v2-cand-rec__sep" aria-hidden="true">|</span>
            {recommendedEval.tierName ? (
              <span className="v2-mono v2-cand-rec__tier">
                {t("resourceSelection.tierReason", { name: recommendedEval.tierName })}
              </span>
            ) : null}
            <span className="v2-mono v2-cand-rec__meta">
              {recommendedCandidate.size != null
                ? formatBytes(Number(recommendedCandidate.size))
                : t("torrentSearch.unknownSize")}
            </span>
            <span className="v2-mono v2-cand-rec__seeders">
              S {recommendedCandidate.seeders ?? "—"}
            </span>
          </div>
          <button
            type="button"
            className="v2-btn v2-btn--primary v2-btn--sm"
            disabled={busy || !task.revision}
            aria-busy={choosing === recommendedCandidate.id}
            onClick={() => void choose(recommendedCandidate.id)}
          >
            {t("resourceSelection.chooseRecommended")}
          </button>
        </div>
      ) : null}

      {/* Inline non-transient search state warnings */}
      {failure ? (
        <div className="v2-cand-alert v2-cand-alert--danger" role="alert">
          <FontAwesomeIcon icon={faCircleExclamation} aria-hidden="true" />
          <span>{describeQueryError(failure)}</span>
        </div>
      ) : null}

      {wrongTask ? (
        <div className="v2-cand-alert v2-cand-alert--danger" role="alert">
          <FontAwesomeIcon icon={faCircleExclamation} aria-hidden="true" />
          <span>{t("indexerErrors.TORRENT_SEARCH_TASK_SCOPE_INVALID")}</span>
        </div>
      ) : null}

      {snapshot?.errorCode && snapshot.errorCode !== "INDEXER_SEARCH_INCOMPLETE" ? (
        <div className="v2-cand-alert v2-cand-alert--warning" role="status">
          <FontAwesomeIcon icon={faTriangleExclamation} aria-hidden="true" />
          <span>
            {t(`indexerErrors.${snapshot.errorCode}`, {
              defaultValue: t("indexerErrors.INDEXER_SEARCH_INCOMPLETE"),
            })}
          </span>
        </div>
      ) : null}

      {snapshot?.truncated ? (
        <div className="v2-cand-alert v2-cand-alert--warning" role="status">
          <FontAwesomeIcon icon={faTriangleExclamation} aria-hidden="true" />
          <span>{t("torrentSearch.truncated")}</span>
        </div>
      ) : null}

      {/* 3. Filter, Rule Evaluation & Sort Bar */}
      {runID ? (
        <div className="v2-cand-toolbar">
          <div className="v2-cand-toolbar__left">
            <div className="v2-cand-search">
              <FontAwesomeIcon
                icon={faMagnifyingGlass}
                className="v2-cand-search__icon"
                aria-hidden="true"
              />
              <input
                type="search"
                className="v2-input v2-cand-search__input"
                value={keyword}
                maxLength={512}
                disabled={busy}
                aria-label={t("candidateFilters.keyword")}
                placeholder={t("candidateFilters.placeholder")}
                onChange={(event) => location(runID, 1, sort, undefined, event.target.value)}
              />
            </div>

            {snapshot && !running && total > 0 ? (
              <div className="v2-cand-rule-controls">
                <ResourceRuleGroupPicker
                  compact
                  selectClassName="v2-select"
                  value={groupID}
                  disabled={busy || preview.busy}
                  onChange={(value) => {
                    setGroupID(value);
                    preview.clear();
                    setParams(
                      (current) => {
                        const next = new URLSearchParams(current);
                        next.set("sourcingGroup", value);
                        return next;
                      },
                      { replace: true },
                    );
                  }}
                />
                <button
                  type="button"
                  className="v2-btn v2-btn--sm"
                  disabled={busy || preview.busy}
                  aria-busy={preview.busy}
                  onClick={() => void runPreview()}
                >
                  <FontAwesomeIcon icon={faWandMagicSparkles} aria-hidden="true" />
                  <span>
                    {t(
                      preview.busy
                        ? "resourceSelection.previewing"
                        : "resourceSelection.recommend",
                    )}
                  </span>
                </button>
              </div>
            ) : null}
          </div>

          <div className="v2-cand-toolbar__right">
            <span className="v2-cand-toolbar__label">{t("discoverUi.toolbar.sort")}</span>
            <select
              className="v2-select"
              aria-label={t("discoverUi.toolbar.sort")}
              value={sort}
              disabled={busy}
              onChange={(event) => location(runID, 1, event.target.value as typeof sort)}
            >
              {INDEXER_SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {t(option.label)}
                </option>
              ))}
            </select>
          </div>
        </div>
      ) : null}

      {/* 4. High-Density Columnar Candidate Table */}
      {(search.starting || search.fetching) && !snapshot?.candidates.length ? (
        <div style={{ padding: 20 }}>
          <LoadingState compact label={t("sourcingManual.searchingFor", { code: task.code })} />
        </div>
      ) : snapshot && !running && total === 0 ? (
        <div className="v2-cand-empty">{t("taskUi.resolution.none")}</div>
      ) : snapshot?.candidates.length ? (
        <div className="v2-cand-table-wrap">
          <table className="v2-cand-table">
            <thead>
              <tr>
                <th>{t("resourceSelection.scopes.TITLE")}</th>
                <th className="v2-cand-col-nowrap">{t("candidateFilters.site")}</th>
                <th className="v2-cand-col-right v2-cand-col-nowrap">
                  {t("resourceSelection.candidateSize")}
                </th>
                <th className="v2-cand-col-right v2-cand-col-nowrap">
                  {t("resourceSelection.scopes.SEEDERS")}
                </th>
                {showEvalColumn ? (
                  <th className="v2-cand-col-nowrap">{t("resourceSelection.recommend")}</th>
                ) : null}
                <th className="v2-cand-col-right v2-cand-col-nowrap">
                  {t("v2.tasks.colAction")}
                </th>
              </tr>
            </thead>
            <tbody>
              {snapshot.candidates.map((candidate) => {
                const isRec = recommendedCandidate?.id === candidate.id;
                const evaluation = evaluationsByCandidate?.get(candidate.id) ?? null;
                const evalBadge = evaluation ? formatEvalBadge(evaluation) : null;
                const isExcluded = evaluation?.status === "EXCLUDED";
                const seeders = candidate.seeders;
                const seedersTone =
                  seeders == null || seeders <= 0
                    ? "is-zero"
                    : seeders >= 10
                      ? "is-high"
                      : "is-normal";
                const detailsHref = candidateURL(candidate.detailsUrl);
                const usePrimaryBtn = isRec || (!isExcluded && (seeders == null || seeders > 0));

                return (
                  <tr
                    key={candidate.id}
                    className={`v2-cand-row${isRec ? " is-recommended" : ""}${
                      isExcluded ? " is-excluded" : ""
                    }`}
                  >
                    <td className="v2-cand-cell-title">
                      <div className="v2-cand-row__title" title={candidate.title}>
                        {candidate.title}
                      </div>
                      {candidate.publishedAt ? (
                        <div className="v2-cand-row__sub v2-mono">
                          <span>{formatPublishDate(candidate.publishedAt)}</span>
                        </div>
                      ) : null}
                    </td>

                    <td className="v2-cand-cell-site">{candidate.instanceName}</td>

                    <td className="v2-cand-cell-size v2-mono">
                      {candidate.size != null
                        ? formatBytes(Number(candidate.size))
                        : t("torrentSearch.unknownSize")}
                    </td>

                    <td className={`v2-cand-cell-seeders v2-mono ${seedersTone}`}>
                      {seeders ?? "—"}
                    </td>

                    {showEvalColumn ? (
                      <td className="v2-cand-cell-eval">
                        {evalBadge ? (
                          <StatusBadge label={evalBadge.label} tone={evalBadge.tone} />
                        ) : (
                          <span style={{ color: "var(--v2-ash)" }}>—</span>
                        )}
                      </td>
                    ) : null}

                    <td className="v2-cand-cell-actions">
                      <div className="v2-cand-row__actions">
                        <div className="v2-cand-row__actions-top">
                          {detailsHref ? (
                            <a
                              className="v2-btn v2-btn--sm v2-btn--icon"
                              href={detailsHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={t("indexers.details")}
                              aria-label={t("indexers.details")}
                            >
                              <FontAwesomeIcon
                                icon={faArrowUpRightFromSquare}
                                aria-hidden="true"
                              />
                            </a>
                          ) : null}
                          <button
                            type="button"
                            className={`v2-btn v2-btn--sm${usePrimaryBtn ? " v2-btn--primary" : ""}`}
                            disabled={busy || !task.revision}
                            aria-busy={choosing === candidate.id}
                            aria-label={t("sourcingManual.selectCandidate", {
                              title: candidate.title,
                            })}
                            onClick={() => void choose(candidate.id)}
                          >
                            {t(
                              choosing === candidate.id
                                ? "taskUi.resolution.selecting"
                                : "taskUi.resolution.select",
                            )}
                          </button>
                        </div>
                        {runID ? (
                          <div className="v2-cand-row__dl-link">
                            <PreparedTorrentDownloadActions
                              compact
                              searchId={runID}
                              candidateId={candidate.id}
                              disabled={busy}
                            />
                          </div>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      {/* 5. Stitch-Styled Centered Pagination Footer */}
      {runID && pages > 1 ? (
        <div className="v2-cand-foot">
          <CandPagination
            page={page}
            pages={pages}
            total={total}
            disabled={busy || search.fetching}
            onChange={(nextPage) => location(runID, nextPage)}
          />
        </div>
      ) : null}
    </section>
  );
}

export function TaskReplaceSource({
  task,
  initialMagnetURL = "",
  onMagnetChange,
  onResolved,
  onNotify,
  onBusyChange,
}: Readonly<TaskReplaceSourceProps>) {
  const { t } = useTranslation();
  const fileInput = useRef<HTMLInputElement>(null);
  const submitting = useRef(false);
  const [magnetURL, setMagnetURL] = useState(initialMagnetURL);
  const [confirmMismatch, setConfirmMismatch] = useState(false);
  const [resolvingKey, setResolvingKey] = useState<string | null>(null);
  const [uploadName, setUploadName] = useState("");
  const [indexedBusy, setIndexedBusy] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);

  const [, resolveSourcingTask] = useMutation<
    ResolveBlockedSourcingTaskDocumentMutation,
    ResolveBlockedSourcingTaskDocumentMutationVariables
  >(ResolveBlockedSourcingTaskDocumentDocument);

  const inspection = magnetURL.trim()
    ? inspectManualMagnetCode(magnetURL, task.code)
    : { status: "not_magnet" as const, dn: "", detectedCode: "" };
  const needsMagnetConfirm =
    inspection.status === "missing_dn" ||
    inspection.status === "missing_code" ||
    inspection.status === "different_code";
  const hasExistingTorrent = Boolean(task.torrentHash?.trim()) || task.stage === "DOWNLOADING";
  const busy = resolvingKey !== null || indexedBusy || reportBusy;

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  useEffect(
    () => () => {
      onBusyChange?.(false);
    },
    [onBusyChange],
  );

  const reportError = (message: string) => {
    onNotify?.("tone-danger", message);
  };

  const submit = async (input: ResolveBlockedSourcingTaskInput, key: string) => {
    if (submitting.current || busy) return;
    submitting.current = true;
    setResolvingKey(key);
    try {
      const payload: ResolveBlockedSourcingTaskInput = {
        ...input,
        ...(task.revision ? { expectedRevision: task.revision } : {}),
      };
      const result = await resolveSourcingTask({ id: task.id, input: payload });
      if (result.error) {
        reportError(describeQueryError(result.error));
        return;
      }
      if (!result.data?.resolveBlockedSourcingTask?.id) {
        reportError(t("taskUi.resolution.noResult"));
        return;
      }
      onNotify?.(
        "tone-success",
        t(hasExistingTorrent ? "sourcingManual.replaced" : "sourcingManual.accepted"),
      );
      await onResolved(result.data.resolveBlockedSourcingTask);
    } catch (error) {
      reportError(describeQueryError(error));
    } finally {
      submitting.current = false;
      setResolvingKey(null);
    }
  };

  const submitMagnet = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!magnetURL.trim()) return;
    if (needsMagnetConfirm && !confirmMismatch) return;
    void submit(
      {
        torrentUrl: magnetURL.trim(),
        ...(needsMagnetConfirm && confirmMismatch ? { confirmCodeMismatch: true } : {}),
      },
      "manual-magnet",
    );
  };

  const selectFile = (file: File | undefined) => {
    if (!file || submitting.current) return;
    if (!file.name.toLowerCase().endsWith(".torrent") || file.size === 0 || file.size > 8 * 1024 * 1024) {
      reportError(t("sourcingManual.invalidFile"));
      return;
    }
    setUploadName(file.name);
    void submit({ torrentFile: file }, "torrent-file");
  };

  const magnetWarning =
    inspection.status === "missing_dn"
      ? t("sourcingManual.magnetMissingDn", { code: task.code })
      : inspection.status === "different_code"
        ? t("sourcingManual.magnetDifferentCode", {
            detected: inspection.detectedCode,
            code: task.code,
          })
        : inspection.status === "missing_code"
          ? t("sourcingManual.magnetMissingCode", { code: task.code })
          : "";

  return (
    <div
      className="v2-source-dialog"
      aria-label={t(
        hasExistingTorrent ? "taskExperience.actions.replaceSource" : "taskExperience.actions.resolve",
      )}
    >
      {hasExistingTorrent ? (
        <div className="v2-action-notice v2-action-notice--warning" role="note">
          <FontAwesomeIcon icon={faTriangleExclamation} aria-hidden="true" />
          <span>{t("sourcingManual.replaceDownloadingHint")}</span>
        </div>
      ) : null}

      {/* Top layer: manual magnet / .torrent submission (unchanged) */}
      <section className="v2-source-section">
        <div className="v2-source-section__head">
          <div className="v2-source-section__title-group">
            <FontAwesomeIcon icon={faLink} aria-hidden="true" />
            <h4>{t("taskUi.resolution.magnetLabel")}</h4>
          </div>
        </div>

        <form className="v2-source-manual" onSubmit={submitMagnet}>
          <input
            className="v2-input v2-mono v2-source-manual__input"
            disabled={busy}
            value={magnetURL}
            onChange={(event) => {
              const next = event.target.value;
              setMagnetURL(next);
              onMagnetChange?.(next);
              setConfirmMismatch(false);
            }}
            placeholder={t("taskUi.resolution.magnetPlaceholder")}
            aria-label={t("taskUi.resolution.magnetLabel")}
          />
          <button
            type="submit"
            className="v2-btn v2-btn--primary"
            disabled={!magnetURL.trim() || busy || (needsMagnetConfirm && !confirmMismatch)}
            aria-busy={resolvingKey === "manual-magnet"}
          >
            {t(
              resolvingKey === "manual-magnet"
                ? "taskUi.resolution.submitting"
                : "taskUi.resolution.useMagnet",
            )}
          </button>
          <button
            type="button"
            className="v2-btn"
            disabled={busy}
            aria-busy={resolvingKey === "torrent-file"}
            title={t("sourcingManual.fileHelp")}
            onClick={() => fileInput.current?.click()}
          >
            <FontAwesomeIcon icon={faArrowUpFromBracket} aria-hidden="true" />
            <span>
              {t(
                resolvingKey === "torrent-file"
                  ? "sourcingManual.validating"
                  : "sourcingManual.fileLabel",
              )}
            </span>
          </button>
          <input
            ref={fileInput}
            type="file"
            hidden
            accept=".torrent,application/x-bittorrent"
            disabled={busy}
            aria-label={t("sourcingManual.fileLabel")}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              selectFile(file);
            }}
          />
        </form>

        {needsMagnetConfirm ? (
          <div
            className={`v2-source-mismatch${inspection.status === "different_code" ? " is-danger" : ""}`}
          >
            <div className="v2-source-mismatch__msg">
              <FontAwesomeIcon icon={faTriangleExclamation} aria-hidden="true" />
              <span>{magnetWarning}</span>
            </div>
            <label className="v2-source-mismatch__check">
              <input
                type="checkbox"
                disabled={busy}
                checked={confirmMismatch}
                onChange={(event) => setConfirmMismatch(event.target.checked)}
              />
              <span>{t("sourcingManual.confirmMagnetFilm", { code: task.code })}</span>
            </label>
          </div>
        ) : null}

        {resolvingKey === "torrent-file" ? (
          <div className="v2-source-status" role="status">
            {t("sourcingManual.validatingFile", { name: uploadName })}
          </div>
        ) : null}
      </section>

      {/* Bottom layer: candidate torrents for SOURCING, or persisted selection report for DOWNLOADING */}
      {task.stage === "SOURCING" ? (
        <>
          <div className="v2-source-or" aria-hidden="true">
            {t("v2.common.or")}
          </div>
          <TaskIndexerSearchPanel
            task={task}
            disabled={busy}
            onResolved={onResolved}
            onNotify={onNotify}
            onBusyChange={setIndexedBusy}
          />
        </>
      ) : task.stage === "DOWNLOADING" && task.selectionReport ? (
        <>
          <div className="v2-source-or" aria-hidden="true">
            {t("v2.common.or")}
          </div>
          <section className="v2-source-section" aria-label={t("v2.tasks.inspectorReport")}>
            <div className="v2-source-section__head">
              <div className="v2-source-section__title-group">
                <FontAwesomeIcon icon={faFileLines} aria-hidden="true" />
                <h4>{t("v2.tasks.inspectorReport")}</h4>
              </div>
            </div>
            <TaskSelectionReportPanel
              task={task}
              disabled={busy}
              inlineConfirm
              onNotify={onNotify}
              onBusyChange={setReportBusy}
              onSelected={onResolved}
            />
          </section>
        </>
      ) : null}
    </div>
  );
}
