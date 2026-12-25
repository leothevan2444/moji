import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowDown,
  faArrowRight,
  faArrowUp,
  faBullhorn,
  faCopy,
  faDownload,
  faPause,
  faPlay,
  faRotate,
  faRotateRight,
  faSort,
  faSortDown,
  faSortUp,
  faTrash,
  faTriangleExclamation,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Link, useLocation, useOutletContext, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { Provider, useMutation, useSubscription } from "urql";
import { TorrentPieces } from "../../components/downloader/TorrentPieces";
import { LogEventStream } from "../../components/settings/LogEventStream";
import { DailyStackedBars } from "../../components/stats/DailyStackedBars";
import { LineSeries } from "../../components/stats/LineSeries";
import {
  getGraphQLConnectionSnapshot,
  settingsClient,
  subscribeGraphQLConnection,
} from "../../graphql/client";
import { useFragment as readFragment } from "../../graphql/generated/fragment-masking";
import {
  ControlTorrentDocumentDocument,
  DatabasePerformanceDocumentDocument,
  DownloaderDocumentDocument,
  type DurationStat,
  IndexerReviewDocument,
  LibraryGrowthDocument,
  LogLevel,
  LogsDocumentDocument,
  RefreshDownloaderDocumentDocument,
  SortDirection,
  SubscriptionReviewDocument,
  TaskReviewDocument,
  TorrentAction,
  TorrentFileBlockFieldsFragmentDoc,
  TorrentSort,
  type DownloaderDocumentQuery,
} from "../../graphql/generated/graphql";
import { useAppTimezone } from "../../hooks/useAppTimezone";
import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import { mergeLogEntries, type LogEntry, type StreamedLogEntry } from "../../hooks/useLogEvents";
import type { StatsRangeDays } from "../../pages/StatsPage";
import { describeQueryError } from "../../services/queryError";
import { formatBytes, formatBytesRate, formatDateTime, formatLogEntries } from "../../utils";
import { qbittorrentStateLabel } from "../../utils/qbittorrentState";
import { progressPercent } from "../../utils/taskUtils";
import { ToolbarSearch } from "../../components/common/workspace-toolbar/ToolbarSearch";
import { taskHref } from "../../components/tasks/taskLocation";
import { V2LoadingBar, V2LoadingState } from "../components/V2LoadingState";
import { V2PieChart, type V2PieItem } from "../components/V2PieChart";
import { V2StatusBadge } from "../components/V2StatusBadge";
import type { V2OutletContext } from "../V2AppLayout";

type TorrentEntry = DownloaderDocumentQuery["downloader"]["torrents"][number];

const RANGE_OPTIONS: readonly StatsRangeDays[] = [7, 30, 90];
const LOG_RANK: Record<LogLevel, number> = {
  [LogLevel.Debug]: 0,
  [LogLevel.Info]: 1,
  [LogLevel.Warning]: 2,
  [LogLevel.Error]: 3,
};

function parseRangeDays(raw: string | null): StatsRangeDays {
  if (raw === "7") return 7;
  if (raw === "90") return 90;
  return 30;
}

function V2StatsSection() {
  useAppTimezone();
  const { t, i18n } = useTranslation();
  const [params, setParams] = useSearchParams();
  const days = parseRangeDays(params.get("range"));

  const changeDays = useCallback(
    (nextDays: StatsRangeDays) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set("range", String(nextDays));
          return next;
        },
        { preventScrollReset: true },
      );
    },
    [setParams],
  );

  const [taskRes, refreshTask] = useQuery({
    query: TaskReviewDocument,
    variables: { days },
    requestPolicy: "cache-and-network",
  });
  const [subRes, refreshSub] = useQuery({
    query: SubscriptionReviewDocument,
    variables: { days },
    requestPolicy: "cache-and-network",
  });
  const [libRes, refreshLib] = useQuery({
    query: LibraryGrowthDocument,
    variables: { days },
    requestPolicy: "cache-and-network",
  });
  const [idxRes, refreshIdx] = useQuery({
    query: IndexerReviewDocument,
    variables: { days },
    requestPolicy: "cache-and-network",
  });

  const formatInt = (value: number) => new Intl.NumberFormat(i18n.language).format(value);
  const formatDec = (value: number, max = 1) =>
    new Intl.NumberFormat(i18n.language, { maximumFractionDigits: max }).format(value);
  const formatDuration = (seconds: number | null | undefined): string => {
    if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return "—";
    if (seconds < 60) return t("stats.units.seconds", { value: formatDec(seconds, 0) });
    if (seconds < 3600) return t("stats.units.minutes", { value: formatDec(seconds / 60, 0) });
    if (seconds < 86400) return t("stats.units.hours", { value: formatDec(seconds / 3600, 1) });
    return t("stats.units.days", { value: formatDec(seconds / 86400, 1) });
  };

  const tr = taskRes.data?.taskReview ?? null;
  const sr = subRes.data?.subscriptionReview ?? null;
  const lg = libRes.data?.libraryGrowth ?? null;
  const ir = idxRes.data?.indexerReview ?? null;

  const autoRate =
    tr && tr.subscriptionCompleted > 0
      ? `${formatDec((tr.subscriptionAutomatic / tr.subscriptionCompleted) * 100, 0)}%`
      : "—";

  const durationStages: Array<{
    key: "sourcing" | "downloading" | "delivering";
    stat: DurationStat | null | undefined;
    tone: V2PieItem["tone"];
  }> = tr
    ? [
        { key: "sourcing", stat: tr.durations.sourcing, tone: "warning" },
        { key: "downloading", stat: tr.durations.downloading, tone: "accent" },
        { key: "delivering", stat: tr.durations.delivering, tone: "success" },
      ]
    : [];

  const durationItems: V2PieItem[] = durationStages
    .filter(
      (
        entry,
      ): entry is {
        key: "sourcing" | "downloading" | "delivering";
        stat: DurationStat;
        tone: V2PieItem["tone"];
      } => Boolean(entry.stat && entry.stat.sampleCount > 0),
    )
    .map((entry) => ({
      key: entry.key,
      label: t(`stats.durations.stages.${entry.key}`),
      value: Math.max(0.1, entry.stat.medianSeconds),
      displayValue: `${t("stats.durations.median")} ${formatDuration(entry.stat.medianSeconds)}`,
      secondaryValue: `${t("stats.durations.p90")} ${formatDuration(entry.stat.p90Seconds)} · ${t("stats.durations.samples", { count: entry.stat.sampleCount })}`,
      tone: entry.tone,
    }));

  const blockedItems: V2PieItem[] = (tr?.blockedReasons ?? []).map((reason) => {
    const issueKey = `workbench.issues.${reason.code}`;
    const stageKey = `stats.blocked.stages.${reason.stage}`;
    const stageLabel = i18n.exists(stageKey) ? t(stageKey) : reason.stage;
    const label =
      reason.code && i18n.exists(issueKey)
        ? t(issueKey)
        : reason.code
          ? `${stageLabel} · ${reason.code}`
          : t("stats.blocked.unknownReason", { stage: stageLabel });
    return {
      key: `${reason.stage}:${reason.code}`,
      label,
      value: reason.count,
      displayValue: formatInt(reason.count),
      tone: "warning",
      to: "/tasks?status=failed",
    };
  });

  const decisionItems: V2PieItem[] = sr
    ? [
        { key: "auto", label: t("stats.subscriptions.autoQueued"), value: sr.autoQueued, displayValue: formatInt(sr.autoQueued), tone: "success" },
        { key: "review", label: t("stats.subscriptions.sentToReview"), value: sr.sentToReview, displayValue: formatInt(sr.sentToReview), tone: "accent" },
        { key: "skip", label: t("stats.subscriptions.policySkipped"), value: sr.policySkipped, displayValue: formatInt(sr.policySkipped), tone: "muted" },
        { key: "undecided", label: t("stats.subscriptions.undecided"), value: sr.undecided, displayValue: formatInt(sr.undecided), tone: "warning" },
      ]
    : [];

  const waitingItems: V2PieItem[] = tr
    ? [
        { key: "underDay", label: t("stats.waiting.buckets.underDay"), value: tr.waiting.underDay, displayValue: formatInt(tr.waiting.underDay), tone: "success" },
        { key: "underWeek", label: t("stats.waiting.buckets.underWeek"), value: tr.waiting.underWeek, displayValue: formatInt(tr.waiting.underWeek), tone: "accent" },
        { key: "underMonth", label: t("stats.waiting.buckets.underMonth"), value: tr.waiting.underMonth, displayValue: formatInt(tr.waiting.underMonth), tone: "warning" },
        { key: "overMonth", label: t("stats.waiting.buckets.overMonth"), value: tr.waiting.overMonth, displayValue: formatInt(tr.waiting.overMonth), tone: "danger" },
      ]
    : [];

  const samples = lg?.samples ?? [];
  const latestSample = samples.length ? samples[samples.length - 1] : null;
  const firstSample = samples.length ? samples[0] : null;
  const sceneDelta =
    latestSample && firstSample && samples.length > 1
      ? latestSample.sceneCount - firstSample.sceneCount
      : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <section className="v2-health-strip">
        <div className="v2-health-cell">
          <span style={{ color: "var(--v2-secondary)", fontSize: 12 }}>{t("stats.summary.delivered")}</span>
          <strong className="v2-mono">{tr ? formatInt(tr.deliveredCount) : "—"}</strong>
        </div>
        <div className="v2-health-cell">
          <span style={{ color: "var(--v2-secondary)", fontSize: 12 }}>{t("stats.summary.deliveredBytes")}</span>
          <strong className="v2-mono">{tr ? formatBytes(tr.deliveredBytes) : "—"}</strong>
        </div>
        <div className="v2-health-cell">
          <span style={{ color: "var(--v2-secondary)", fontSize: 12 }}>{t("stats.summary.medianDuration")}</span>
          <strong className="v2-mono">{tr ? formatDuration(tr.durations.total?.medianSeconds) : "—"}</strong>
        </div>
        <div className="v2-health-cell">
          <span style={{ color: "var(--v2-secondary)", fontSize: 12 }}>{t("stats.summary.subscriptionAuto")}</span>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <strong className="v2-mono">{autoRate}</strong>
            <div className="v2-segmented" role="group" aria-label={t("stats.rangeLabel")}>
              {RANGE_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`v2-segmented__btn${days === option ? " is-active" : ""}`}
                  aria-pressed={days === option}
                  onClick={() => changeDays(option)}
                >
                  {t(`stats.ranges.${option}`)}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="v2-stats-grid">
        <section className="v2-panel v2-stats-card--wide">
          <V2LoadingBar active={taskRes.fetching && Boolean(tr)} />
          <div className="v2-panel__header">
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{t("stats.throughput.title")}</h3>
            {taskRes.error ? (
              <button
                type="button"
                className="v2-btn v2-btn--sm"
                onClick={() => refreshTask({ requestPolicy: "network-only" })}
              >
                {t("common.retry")}
              </button>
            ) : null}
          </div>
          <div style={{ padding: 16 }}>
            {taskRes.error ? (
              <div role="alert" style={{ color: "var(--v2-danger)" }}>
                {describeQueryError(taskRes.error)}
              </div>
            ) : !tr ? (
              <V2LoadingState compact />
            ) : (
              <DailyStackedBars
                days={tr.days}
                emptyLabel={t("stats.throughput.empty")}
                summaryLabel={t("stats.throughput.chartSummary", { count: tr.deliveredCount })}
                dateLabel={t("stats.throughput.date")}
                totalLabel={t("stats.throughput.total")}
                sourceLabels={{
                  subscription: t("stats.throughput.sources.SUBSCRIPTION"),
                  search: t("stats.throughput.sources.SEARCH"),
                  manual: t("stats.throughput.sources.MANUAL"),
                }}
              />
            )}
          </div>
        </section>

        <section className="v2-panel">
          <div className="v2-panel__header">
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{t("stats.durations.title")}</h3>
            {tr?.durations.total && tr.durations.total.sampleCount > 0 ? (
              <span className="v2-mono" style={{ fontSize: 11, color: "var(--v2-secondary)" }}>
                {t("stats.durations.stages.total")} {formatDuration(tr.durations.total.medianSeconds)}
              </span>
            ) : null}
          </div>
          <div style={{ padding: 16 }}>
            {!tr ? (
              <V2LoadingState compact />
            ) : (
              <V2PieChart
                items={durationItems}
                summaryLabel={t("stats.durations.title")}
                emptyLabel={t("stats.durations.empty")}
              />
            )}
          </div>
        </section>

        <section className="v2-panel">
          <div className="v2-panel__header">
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{t("stats.blocked.title")}</h3>
            <Link to="/tasks?status=failed" className="v2-inline-link">
              <span>{t("stats.blocked.viewTasks")}</span>
              <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
            </Link>
          </div>
          <div style={{ padding: 16 }}>
            {!tr ? (
              <V2LoadingState compact />
            ) : (
              <V2PieChart
                items={blockedItems}
                summaryLabel={t("stats.blocked.title")}
                emptyLabel={t("stats.blocked.empty")}
              />
            )}
          </div>
        </section>

        <section className="v2-panel">
          <div className="v2-panel__header">
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{t("stats.subscriptions.title")}</h3>
            {subRes.error ? (
              <button
                type="button"
                className="v2-btn v2-btn--sm"
                onClick={() => refreshSub({ requestPolicy: "network-only" })}
              >
                {t("common.retry")}
              </button>
            ) : null}
          </div>
          <div style={{ padding: 16 }}>
            {subRes.error ? (
              <div role="alert" style={{ color: "var(--v2-danger)" }}>
                {describeQueryError(subRes.error)}
              </div>
            ) : !sr ? (
              <V2LoadingState compact />
            ) : (
              <>
                <div className="v2-mono" style={{ fontSize: 12, color: "var(--v2-secondary)", marginBottom: 10 }}>
                  {t("stats.subscriptions.discovered")}: {formatInt(sr.discovered)} ·{" "}
                  {t("stats.subscriptions.approved")}: {formatInt(sr.reviewApproved)} ·{" "}
                  {t("stats.subscriptions.rejected")}: {formatInt(sr.reviewRejected)}
                </div>
                <V2PieChart
                  items={decisionItems}
                  summaryLabel={t("stats.subscriptions.title")}
                />
                <div className="v2-stats-checks">
                  <div className="v2-stats-checks__head">
                    <span>{t("stats.subscriptions.checks")}</span>
                    {sr.checkCoverageStartedAt ? (
                      <span className="v2-mono">
                        {t("stats.subscriptions.checkCoverage", {
                          time: formatDateTime(sr.checkCoverageStartedAt, "compact"),
                        })}
                      </span>
                    ) : null}
                  </div>
                  {sr.checkRuns === 0 ? (
                    <div className="v2-stats-checks__empty">
                      {t("stats.subscriptions.checkEmpty")}
                    </div>
                  ) : (
                    <dl className="v2-stats-checks__grid">
                      <div className="v2-stats-checks__cell">
                        <dt>{t("stats.subscriptions.checkRuns")}</dt>
                        <dd className="v2-mono">{formatInt(sr.checkRuns)}</dd>
                      </div>
                      <div className="v2-stats-checks__cell">
                        <dt>{t("stats.subscriptions.checkSucceeded")}</dt>
                        <dd className="v2-mono" style={{ color: "var(--v2-success)" }}>
                          {formatInt(sr.checkSucceeded)}
                        </dd>
                      </div>
                      <div className="v2-stats-checks__cell">
                        <dt>{t("stats.subscriptions.checkFailed")}</dt>
                        <dd
                          className="v2-mono"
                          style={{
                            color: sr.checkFailed > 0 ? "var(--v2-danger)" : undefined,
                          }}
                        >
                          {formatInt(sr.checkFailed)}
                        </dd>
                      </div>
                      <div className="v2-stats-checks__cell">
                        <dt>{t("stats.subscriptions.checkSkipped")}</dt>
                        <dd className="v2-mono" style={{ color: "var(--v2-secondary)" }}>
                          {formatInt(sr.checkSkipped)}
                        </dd>
                      </div>
                    </dl>
                  )}
                </div>
              </>
            )}
          </div>
        </section>

        <section className="v2-panel">
          <div className="v2-panel__header">
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{t("stats.waiting.title")}</h3>
            <Link to="/tasks?status=waiting" className="v2-inline-link">
              <span>{t("stats.waiting.viewWaiting")}</span>
              <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
            </Link>
          </div>
          <div style={{ padding: 16 }}>
            {!tr ? (
              <V2LoadingState compact />
            ) : (
              <V2PieChart
                items={waitingItems}
                summaryLabel={t("stats.waiting.title")}
                emptyLabel={t("stats.waiting.empty")}
              />
            )}
          </div>
        </section>

        <section className="v2-panel v2-stats-card--wide">
          <div className="v2-panel__header">
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{t("stats.library.title")}</h3>
            {libRes.error ? (
              <button
                type="button"
                className="v2-btn v2-btn--sm"
                onClick={() => refreshLib({ requestPolicy: "network-only" })}
              >
                {t("common.retry")}
              </button>
            ) : latestSample ? (
              <span className="v2-mono" style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
                {formatInt(latestSample.sceneCount)} ({sceneDelta == null ? "—" : `${sceneDelta > 0 ? "+" : ""}${formatInt(sceneDelta)}`}) ·{" "}
                {formatBytes(latestSample.scenesBytes)} · {formatInt(latestSample.performerCount)} {t("stats.library.performers")}
              </span>
            ) : null}
          </div>
          <div style={{ padding: 16 }}>
            {libRes.error ? (
              <div role="alert" style={{ color: "var(--v2-danger)" }}>
                {describeQueryError(libRes.error)}
              </div>
            ) : !lg ? (
              <V2LoadingState compact />
            ) : !lg.firstSampledOn ? (
              <div style={{ color: "var(--v2-secondary)" }}>{t("stats.library.empty")}</div>
            ) : (
              <LineSeries
                points={samples.map((sample) => ({ date: sample.date, value: sample.sceneCount }))}
                emptyLabel={t("stats.library.emptyInRange")}
                summaryLabel={t("stats.library.chartSummary", { count: samples.length })}
                dateLabel={t("stats.throughput.date")}
                valueLabel={t("stats.library.scenes")}
                formatValue={formatInt}
              />
            )}
          </div>
        </section>

        <section className="v2-panel v2-stats-card--wide">
          <div className="v2-panel__header">
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{t("stats.indexers.title")}</h3>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {days > 14 ? (
                <span style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
                  {t("stats.indexers.retentionNote")}
                </span>
              ) : null}
              {idxRes.error ? (
                <button
                  type="button"
                  className="v2-btn v2-btn--sm"
                  onClick={() => refreshIdx({ requestPolicy: "network-only" })}
                >
                  {t("common.retry")}
                </button>
              ) : null}
            </div>
          </div>
          {idxRes.error ? (
            <div role="alert" style={{ padding: 16, color: "var(--v2-danger)" }}>
              {describeQueryError(idxRes.error)}
            </div>
          ) : !ir ? (
            <V2LoadingState compact />
          ) : ir.statisticsErrorCode ? (
            <div style={{ padding: 16, color: "var(--v2-secondary)" }}>{t("stats.indexers.unavailable")}</div>
          ) : ir.sites.length === 0 ? (
            <div style={{ padding: 16, color: "var(--v2-secondary)" }}>{t("stats.indexers.empty")}</div>
          ) : (
            <div className="v2-table-wrap">
              <table className="v2-table">
                <thead>
                  <tr>
                    <th>{t("stats.indexers.site")}</th>
                    <th>{t("stats.indexers.searches")}</th>
                    <th>{t("stats.indexers.successRate")}</th>
                    <th>{t("stats.indexers.avgElapsed")}</th>
                  </tr>
                </thead>
                <tbody>
                  {ir.sites.map((site) => (
                    <tr key={site.instanceId}>
                      <td style={{ fontWeight: 500 }}>{site.name}</td>
                      <td className="v2-mono">{formatInt(site.searches)}</td>
                      <td className="v2-mono">
                        {site.successRate == null ? "—" : `${formatDec(site.successRate, 1)}%`}
                      </td>
                      <td className="v2-mono">
                        {site.averageElapsedMs == null
                          ? "—"
                          : t("stats.units.seconds", { value: formatDec(site.averageElapsedMs / 1000, 1) })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function formatTorrentEta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds >= 8640000) return "—";
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function formatTorrentDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "—";
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${Math.max(1, m)}m`;
}

function SortableTorrentHeader({
  label,
  field,
  activeField,
  direction,
  onSort,
  align = "left",
}: {
  readonly label: string;
  readonly field: TorrentSort;
  readonly activeField: TorrentSort | null;
  readonly direction: SortDirection;
  readonly onSort: (field: TorrentSort) => void;
  readonly align?: "left" | "right";
}) {
  const { t } = useTranslation();
  const isActive = activeField === field;
  return (
    <th style={{ textAlign: align }}>
      <button
        type="button"
        className={`v2-th-sort${isActive ? " is-active" : ""}`}
        aria-sort={
          isActive ? (direction === SortDirection.Asc ? "ascending" : "descending") : "none"
        }
        title={t("v2.ops.sortBy", { column: label })}
        onClick={() => onSort(field)}
      >
        <span>{label}</span>
        <FontAwesomeIcon
          icon={!isActive ? faSort : direction === SortDirection.Asc ? faSortUp : faSortDown}
          aria-hidden="true"
          className="v2-th-sort__icon"
        />
      </button>
    </th>
  );
}

function V2TorrentsInner() {
  const { t } = useTranslation();
  const location = useLocation();
  const { pushToast } = useOutletContext<V2OutletContext>();
  const [searchParams, setSearchParams] = useSearchParams();
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState("");
  const [attentionOnly, setAttentionOnly] = useState(false);
  const [sortField, setSortField] = useState<TorrentSort | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>(SortDirection.Desc);
  const [pending, setPending] = useState<string | null>(null);
  const [activeHash, setActiveHash] = useState<string | null>(() => searchParams.get("torrent"));
  const [confirmRemove, setConfirmRemove] = useState<{ hash: string; action: TorrentAction } | null>(null);

  const paramHash = searchParams.get("torrent");
  useEffect(() => {
    if (paramHash) setActiveHash(paramHash);
  }, [paramHash]);

  const toggleSort = (field: TorrentSort) => {
    setOffset(0);
    if (sortField === field) {
      setSortDirection((prev) =>
        prev === SortDirection.Desc ? SortDirection.Asc : SortDirection.Desc,
      );
    } else {
      setSortField(field);
      setSortDirection(
        field === TorrentSort.Name || field === TorrentSort.TaskCode || field === TorrentSort.Eta
          ? SortDirection.Asc
          : SortDirection.Desc,
      );
    }
  };

  const closeActiveTorrent = () => {
    setActiveHash(null);
    if (searchParams.has("torrent")) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete("torrent");
          return next;
        },
        { replace: true },
      );
    }
  };

  const [{ data, error, fetching }, requery] = useQuery({
    query: DownloaderDocumentDocument,
    variables: {
      offset,
      limit: 30,
      search,
      attentionOnly,
      sort: sortField ?? undefined,
      direction: sortField ? sortDirection : undefined,
    },
    requestPolicy: "network-only",
  });
  const [, refreshServer] = useMutation(RefreshDownloaderDocumentDocument);
  const [, controlTorrent] = useMutation(ControlTorrentDocumentDocument);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden) requery({ requestPolicy: "network-only", silent: true });
    }, 3000);
    return () => window.clearInterval(timer);
  }, [requery]);

  const [confirmed, setConfirmed] = useState<DownloaderDocumentQuery["downloader"] | null>(null);
  useEffect(() => {
    if (data?.downloader && !error && !fetching) setConfirmed(data.downloader);
  }, [data, error, fetching]);

  const snapshot = (error ? confirmed : data?.downloader) ?? confirmed;
  const torrents = useMemo(
    () => snapshot?.torrents.filter((torrent) => torrent.present) ?? [],
    [snapshot],
  );
  const activeTorrent: TorrentEntry | null =
    torrents.find((item) => item.hash === activeHash) ?? null;

  const observationAvailable = Boolean(snapshot && snapshot.connected && !snapshot.stale && !error);
  const controlsDisabled = Boolean(pending) || !observationAvailable;

  const handleRefresh = async () => {
    setPending("refresh");
    try {
      const result = await refreshServer({});
      if (result.error) pushToast("tone-danger", describeQueryError(result.error));
      requery({ requestPolicy: "network-only" });
    } finally {
      setPending(null);
    }
  };

  const handleAction = async (hash: string, action: TorrentAction) => {
    setPending(hash);
    try {
      const result = await controlTorrent({ hash, action });
      if (result.error) {
        pushToast("tone-danger", describeQueryError(result.error));
      } else {
        const actionKey =
          action === TorrentAction.Resume
            ? "downloader.resume"
            : action === TorrentAction.Pause
              ? "downloader.pause"
              : action === TorrentAction.Reannounce
                ? "downloader.reannounce"
                : action === TorrentAction.Recheck
                  ? "downloader.recheck"
                  : action === TorrentAction.RemoveFiles
                    ? "downloader.removeFiles"
                    : "downloader.remove";
        pushToast("tone-success", t(actionKey));
      }
      requery({ requestPolicy: "network-only" });
    } finally {
      setPending(null);
      setConfirmRemove(null);
    }
  };

  const activeIsPaused = activeTorrent
    ? activeTorrent.state === "pausedDL" ||
      activeTorrent.state === "pausedUP" ||
      activeTorrent.state === "stoppedDL" ||
      activeTorrent.state === "stoppedUP"
    : false;
  const activeFileBlock = activeTorrent?.fileBlock
    ? readFragment(TorrentFileBlockFieldsFragmentDoc, activeTorrent.fileBlock)
    : null;
  const activeCanControl = Boolean(
    activeTorrent &&
      !controlsDisabled &&
      activeTorrent.taskId &&
      !activeTorrent.associationConflict &&
      !activeTorrent.managementTagMissing,
  );

  return (
    <div className="v2-torrents-stack">
      <section className="v2-health-strip">
        <div className="v2-health-cell">
          <span style={{ color: "var(--v2-secondary)", fontSize: 12 }}>{t("downloader.download")}</span>
          <strong className="v2-mono">{snapshot ? formatBytesRate(snapshot.downloadSpeed) : "—"}</strong>
        </div>
        <div className="v2-health-cell">
          <span style={{ color: "var(--v2-secondary)", fontSize: 12 }}>{t("downloader.upload")}</span>
          <strong className="v2-mono">{snapshot ? formatBytesRate(snapshot.uploadSpeed) : "—"}</strong>
        </div>
        <div className="v2-health-cell">
          <span style={{ color: "var(--v2-secondary)", fontSize: 12 }}>{t("downloader.freeSpace")}</span>
          <strong className="v2-mono">
            {snapshot?.freeSpace != null ? formatBytes(snapshot.freeSpace) : "—"}
          </strong>
        </div>
        <div className="v2-health-cell">
          <span style={{ color: "var(--v2-secondary)", fontSize: 12 }}>{t("downloader.torrentList")}</span>
          <strong className="v2-mono">{snapshot ? snapshot.total : "—"}</strong>
        </div>
      </section>

      {snapshot && (snapshot.stale || error) ? (
        <div
          className="v2-panel"
          role="status"
          style={{
            padding: "10px 14px",
            background: "var(--v2-warning-wash)",
            borderColor: "var(--v2-warning-border)",
            color: "var(--v2-warning)",
            fontSize: 12,
          }}
        >
          {t("downloader.stale")}
        </div>
      ) : null}

      <section className="v2-panel" aria-busy={fetching}>
        <V2LoadingBar active={fetching && Boolean(snapshot)} />
        <div
          style={{
            padding: "10px 16px",
            display: "flex",
            alignItems: "center",
            gap: 8,
            flexWrap: "wrap",
            background: "var(--v2-canvas)",
            borderBottom: "1px solid var(--v2-rule)",
          }}
        >
          <ToolbarSearch
            label={t("downloader.search")}
            value={search}
            onChange={(value) => {
              setSearch(value);
              setOffset(0);
            }}
          />
          <button
            type="button"
            className={`v2-btn v2-btn--sm${attentionOnly ? " v2-btn--active" : ""}`}
            onClick={() => {
              setAttentionOnly((value) => !value);
              setOffset(0);
            }}
          >
            {t("downloader.attention", { count: snapshot?.attentionCount ?? 0 })}
          </button>
          <button
            type="button"
            className="v2-btn v2-btn--sm"
            disabled={Boolean(pending) || fetching}
            title={t("downloader.refresh")}
            onClick={() => void handleRefresh()}
          >
            <FontAwesomeIcon icon={faRotate} aria-hidden="true" />
            <span>{t("downloader.refresh")}</span>
          </button>
        </div>

        {!snapshot && fetching ? (
          <V2LoadingState />
        ) : torrents.length === 0 ? (
          <div style={{ padding: 24, color: "var(--v2-secondary)" }}>{t("downloader.empty")}</div>
        ) : (
          <div className="v2-table-wrap">
            <table className="v2-table v2-table--torrents" aria-label={t("downloader.torrentList")}>
              <thead>
                <tr>
                  <SortableTorrentHeader
                    label={t("downloader.torrent")}
                    field={TorrentSort.Name}
                    activeField={sortField}
                    direction={sortDirection}
                    onSort={toggleSort}
                  />
                  <SortableTorrentHeader
                    label={t("downloader.linkedTasks")}
                    field={TorrentSort.TaskCode}
                    activeField={sortField}
                    direction={sortDirection}
                    onSort={toggleSort}
                  />
                  <SortableTorrentHeader
                    label={t("downloader.stateProgress")}
                    field={TorrentSort.Progress}
                    activeField={sortField}
                    direction={sortDirection}
                    onSort={toggleSort}
                  />
                  <SortableTorrentHeader
                    label={t("v2.ops.colSelectedSize")}
                    field={TorrentSort.Size}
                    activeField={sortField}
                    direction={sortDirection}
                    onSort={toggleSort}
                  />
                  <SortableTorrentHeader
                    label={t("downloader.transferSpeeds")}
                    field={TorrentSort.DownloadSpeed}
                    activeField={sortField}
                    direction={sortDirection}
                    onSort={toggleSort}
                  />
                  <SortableTorrentHeader
                    label={t("v2.ops.colSeeds")}
                    field={TorrentSort.Seeds}
                    activeField={sortField}
                    direction={sortDirection}
                    onSort={toggleSort}
                  />
                  <SortableTorrentHeader
                    label={t("v2.ops.colPeers")}
                    field={TorrentSort.Peers}
                    activeField={sortField}
                    direction={sortDirection}
                    onSort={toggleSort}
                  />
                  <SortableTorrentHeader
                    label={t("v2.ops.colEta")}
                    field={TorrentSort.Eta}
                    activeField={sortField}
                    direction={sortDirection}
                    onSort={toggleSort}
                  />
                  <SortableTorrentHeader
                    label={t("v2.ops.colStall")}
                    field={TorrentSort.StallSeconds}
                    activeField={sortField}
                    direction={sortDirection}
                    onSort={toggleSort}
                  />
                  <SortableTorrentHeader
                    label={t("downloader.ratio")}
                    field={TorrentSort.Ratio}
                    activeField={sortField}
                    direction={sortDirection}
                    onSort={toggleSort}
                  />
                  <th>{t("downloader.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {torrents.map((torrent) => {
                  const pct = progressPercent(torrent.progress);
                  const stateLabel = qbittorrentStateLabel(torrent.state, t);
                  const isPaused =
                    torrent.state === "pausedDL" ||
                    torrent.state === "pausedUP" ||
                    torrent.state === "stoppedDL" ||
                    torrent.state === "stoppedUP";
                  const canControl =
                    !controlsDisabled &&
                    Boolean(torrent.taskId) &&
                    !torrent.associationConflict &&
                    !torrent.managementTagMissing;

                  return (
                    <tr
                      key={torrent.hash}
                      className={activeHash === torrent.hash ? "is-selected" : undefined}
                      style={{ cursor: "pointer" }}
                      onClick={() => setActiveHash(torrent.hash)}
                    >
                      <td style={{ minWidth: 180, maxWidth: 300 }}>
                        <button
                          type="button"
                          className="v2-row-link v2-clamp-2"
                          title={torrent.name || torrent.hash}
                          onClick={(event) => {
                            event.stopPropagation();
                            setActiveHash(torrent.hash);
                          }}
                        >
                          {torrent.name || torrent.hash}
                        </button>
                        <div className="v2-mono" style={{ fontSize: 11, color: "var(--v2-ash)" }}>
                          {torrent.hash.slice(0, 12)}
                        </div>
                      </td>
                      <td className="v2-torrents-cell--nowrap" onClick={(event) => event.stopPropagation()}>
                        {torrent.associationConflict ? (
                          <V2StatusBadge label={t("downloader.associationConflict")} tone="danger" />
                        ) : torrent.taskId ? (
                          <Link
                            to={taskHref(location, torrent.taskId)}
                            preventScrollReset
                            className="v2-mono"
                            style={{ color: "var(--v2-accent)", fontWeight: 600, whiteSpace: "nowrap" }}
                          >
                            {torrent.taskCode || torrent.taskId}
                          </Link>
                        ) : (
                          <span style={{ color: "var(--v2-ash)" }}>—</span>
                        )}
                      </td>
                      <td style={{ minWidth: 140 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 6, marginBottom: 4 }}>
                          <V2StatusBadge
                            label={stateLabel}
                            tone={torrent.needsAttention ? "danger" : "neutral"}
                          />
                          <span className="v2-mono" style={{ fontSize: 11 }}>{pct}%</span>
                        </div>
                        <div className="v2-progress">
                          <div className="v2-progress__fill" style={{ width: `${pct}%` }} />
                        </div>
                      </td>
                      <td className="v2-mono v2-torrents-cell--nowrap" style={{ fontSize: 12 }}>
                        {formatBytes(torrent.size)}
                      </td>
                      <td className="v2-mono v2-torrents-cell--nowrap" style={{ fontSize: 12 }}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <FontAwesomeIcon icon={faArrowDown} aria-hidden="true" style={{ fontSize: 10 }} />
                          <span>{formatBytesRate(torrent.downloadSpeed)}</span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 4, color: "var(--v2-secondary)" }}>
                          <FontAwesomeIcon icon={faArrowUp} aria-hidden="true" style={{ fontSize: 10 }} />
                          <span>{formatBytesRate(torrent.uploadSpeed)}</span>
                        </div>
                      </td>
                      <td className="v2-mono v2-torrents-cell--nowrap" style={{ fontSize: 12 }}>
                        {torrent.seeds >= 0 ? torrent.seeds : "—"}
                        {torrent.seedsTotal != null ? (
                          <span style={{ color: "var(--v2-ash)" }}> ({torrent.seedsTotal})</span>
                        ) : null}
                      </td>
                      <td className="v2-mono v2-torrents-cell--nowrap" style={{ fontSize: 12 }}>
                        {torrent.peers >= 0 ? torrent.peers : "—"}
                        {torrent.peersTotal != null ? (
                          <span style={{ color: "var(--v2-ash)" }}> ({torrent.peersTotal})</span>
                        ) : null}
                      </td>
                      <td className="v2-mono v2-torrents-cell--nowrap" style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
                        {formatTorrentEta(torrent.eta)}
                      </td>
                      <td
                        className="v2-mono v2-torrents-cell--nowrap"
                        style={{
                          fontSize: 12,
                          color: torrent.stallCounting
                            ? "var(--v2-warning)"
                            : torrent.stallSeconds > 0
                              ? "var(--v2-secondary)"
                              : "var(--v2-ash)",
                        }}
                      >
                        {torrent.stallSeconds > 0 ? formatTorrentDuration(torrent.stallSeconds) : "—"}
                      </td>
                      <td className="v2-mono v2-torrents-cell--nowrap" style={{ fontSize: 12 }}>
                        <div>{torrent.ratio.toFixed(2)}</div>
                        <div style={{ fontSize: 11, color: "var(--v2-ash)" }}>
                          {(torrent.seedingSeconds / 3600).toFixed(1)}h
                        </div>
                      </td>
                      <td className="v2-torrents-cell--nowrap" onClick={(event) => event.stopPropagation()}>
                        <div style={{ display: "inline-flex", gap: 4 }}>
                          <button
                            type="button"
                            className="v2-btn v2-btn--sm v2-btn--icon"
                            disabled={!canControl}
                            aria-label={t(isPaused ? "downloader.resume" : "downloader.pause")}
                            title={t(isPaused ? "downloader.resume" : "downloader.pause")}
                            onClick={() =>
                              void handleAction(
                                torrent.hash,
                                isPaused ? TorrentAction.Resume : TorrentAction.Pause,
                              )
                            }
                          >
                            <FontAwesomeIcon icon={isPaused ? faPlay : faPause} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="v2-btn v2-btn--danger v2-btn--sm v2-btn--icon"
                            disabled={!canControl}
                            aria-label={t("downloader.remove")}
                            title={t("downloader.remove")}
                            onClick={() =>
                              setConfirmRemove({ hash: torrent.hash, action: TorrentAction.Remove })
                            }
                          >
                            <FontAwesomeIcon icon={faTrash} aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {snapshot && snapshot.total > 30 ? (
          <div
            style={{
              padding: "10px 16px",
              borderTop: "1px solid var(--v2-rule)",
              display: "flex",
              justifyContent: "flex-end",
              gap: 8,
            }}
          >
            <button
              type="button"
              className="v2-btn v2-btn--sm"
              disabled={fetching || offset === 0}
              onClick={() => setOffset(Math.max(0, offset - 30))}
            >
              {t("downloader.previous")}
            </button>
            <button
              type="button"
              className="v2-btn v2-btn--sm"
              disabled={fetching || offset + 30 >= snapshot.total}
              onClick={() => setOffset(offset + 30)}
            >
              {t("downloader.next")}
            </button>
          </div>
        ) : null}
      </section>

      {confirmRemove ? (
        <div className="v2-batch-bar" role="alertdialog" aria-label={t("downloader.confirmTitle")}>
          <span style={{ fontSize: 12 }}>
            {t(
              confirmRemove.action === TorrentAction.RemoveFiles
                ? "downloader.confirmRemoveFiles"
                : confirmRemove.action === TorrentAction.Recheck
                  ? "downloader.confirmRecheck"
                  : "downloader.confirmRemove",
            )}
          </span>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className={`v2-btn v2-btn--sm ${
                confirmRemove.action === TorrentAction.Recheck ? "v2-btn--primary" : "v2-btn--danger"
              }`}
              disabled={Boolean(pending)}
              onClick={() => void handleAction(confirmRemove.hash, confirmRemove.action)}
            >
              {t("downloader.confirm")}
            </button>
            <button
              type="button"
              className="v2-btn v2-btn--sm"
              onClick={() => setConfirmRemove(null)}
            >
              {t("downloader.cancel")}
            </button>
          </div>
        </div>
      ) : null}

      {/* Rich below-table torrent detail panel */}
      {activeTorrent ? (
        <section className="v2-panel v2-torrent-detail" aria-label={t("v2.ops.detailPanelTitle")}>
          <div className="v2-panel__header">
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", minWidth: 0 }}>
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>
                {t("v2.ops.detailPanelTitle")}
              </h3>
              <span className="v2-mono" style={{ fontWeight: 600, color: "var(--v2-accent)" }}>
                {activeTorrent.taskCode || activeTorrent.hash.slice(0, 12)}
              </span>
              <V2StatusBadge
                label={qbittorrentStateLabel(activeTorrent.state, t)}
                tone={activeTorrent.needsAttention ? "danger" : "neutral"}
              />
              <span className="v2-mono" style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
                {progressPercent(activeTorrent.progress)}%
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <button
                type="button"
                className="v2-btn v2-btn--sm"
                disabled={!activeCanControl}
                title={t(activeIsPaused ? "downloader.resume" : "downloader.pause")}
                onClick={() =>
                  void handleAction(
                    activeTorrent.hash,
                    activeIsPaused ? TorrentAction.Resume : TorrentAction.Pause,
                  )
                }
              >
                <FontAwesomeIcon icon={activeIsPaused ? faPlay : faPause} aria-hidden="true" />
                <span>{t(activeIsPaused ? "downloader.resume" : "downloader.pause")}</span>
              </button>
              <button
                type="button"
                className="v2-btn v2-btn--sm"
                disabled={!activeCanControl}
                title={t("downloader.reannounce")}
                onClick={() => void handleAction(activeTorrent.hash, TorrentAction.Reannounce)}
              >
                <FontAwesomeIcon icon={faBullhorn} aria-hidden="true" />
                <span>{t("downloader.reannounce")}</span>
              </button>
              <button
                type="button"
                className="v2-btn v2-btn--sm"
                disabled={!activeCanControl}
                title={t("downloader.recheck")}
                onClick={() =>
                  setConfirmRemove({ hash: activeTorrent.hash, action: TorrentAction.Recheck })
                }
              >
                <FontAwesomeIcon icon={faRotateRight} aria-hidden="true" />
                <span>{t("downloader.recheck")}</span>
              </button>
              <button
                type="button"
                className="v2-btn v2-btn--danger v2-btn--sm"
                disabled={!activeCanControl}
                title={t("downloader.remove")}
                onClick={() =>
                  setConfirmRemove({ hash: activeTorrent.hash, action: TorrentAction.Remove })
                }
              >
                <FontAwesomeIcon icon={faTrash} aria-hidden="true" />
                <span>{t("downloader.remove")}</span>
              </button>
              {activeTorrent.canDeleteFiles ? (
                <button
                  type="button"
                  className="v2-btn v2-btn--danger v2-btn--sm"
                  disabled={!activeCanControl}
                  title={t("downloader.removeFiles")}
                  onClick={() =>
                    setConfirmRemove({
                      hash: activeTorrent.hash,
                      action: TorrentAction.RemoveFiles,
                    })
                  }
                >
                  <span>{t("downloader.removeFiles")}</span>
                </button>
              ) : null}
              <button
                type="button"
                className="v2-btn v2-btn--ghost v2-btn--sm v2-btn--icon"
                aria-label={t("v2.tasks.closeInspector")}
                title={t("v2.tasks.closeInspector")}
                onClick={closeActiveTorrent}
              >
                <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="v2-torrent-detail__body">
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <div style={{ fontWeight: 600, wordBreak: "break-word" }}>
                {activeTorrent.name || activeTorrent.hash}
              </div>
              {activeTorrent.taskId ? (
                <Link
                  to={taskHref(location, activeTorrent.taskId)}
                  preventScrollReset
                  className="v2-inline-link"
                >
                  <span>{t("releaseReview.openTask")} ({activeTorrent.taskCode || activeTorrent.taskId})</span>
                  <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
                </Link>
              ) : null}
            </div>

            {activeFileBlock || activeTorrent.associationConflict || activeTorrent.managementTagMissing ? (
              <div className="v2-torrent-detail__alert" role="alert">
                <FontAwesomeIcon icon={faTriangleExclamation} aria-hidden="true" />
                <span>
                  {activeTorrent.associationConflict
                    ? t("downloader.associationConflict")
                    : activeTorrent.managementTagMissing
                      ? t("downloader.managementTagMissing")
                      : activeFileBlock
                        ? `${activeFileBlock.reason}: ${activeFileBlock.otherName || activeFileBlock.otherPath}`
                        : null}
                </span>
              </div>
            ) : null}

            <div className="v2-torrent-detail__pieces">
              <TorrentPieces
                hash={activeTorrent.hash}
                observedAt={snapshot?.checkedAt ?? activeTorrent.lastSeenAt}
                enabled={observationAvailable}
              />
            </div>

            <dl className="v2-kv-grid v2-torrent-detail__grid">
              <div className="v2-kv-item" style={{ gridColumn: "span 2" }}>
                <dt>{t("downloader.hash")}</dt>
                <dd className="v2-mono" style={{ fontSize: 11, wordBreak: "break-all" }}>
                  {activeTorrent.hash}
                </dd>
              </div>
              <div className="v2-kv-item" style={{ gridColumn: "span 2" }}>
                <dt>{t("downloader.path")}</dt>
                <dd className="v2-mono" style={{ fontSize: 11, wordBreak: "break-all" }}>
                  {activeTorrent.savePath || "—"}
                </dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("v2.ops.colSelectedSize")}</dt>
                <dd className="v2-mono">{formatBytes(activeTorrent.size)}</dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("torrentCard.completedSize")}</dt>
                <dd className="v2-mono">{formatBytes(activeTorrent.completedBytes)}</dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("downloader.downloaded")}</dt>
                <dd className="v2-mono">{formatBytes(activeTorrent.downloaded)}</dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("downloader.uploaded")}</dt>
                <dd className="v2-mono">{formatBytes(activeTorrent.uploaded)}</dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("downloader.download")}</dt>
                <dd className="v2-mono">{formatBytesRate(activeTorrent.downloadSpeed)}</dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("downloader.upload")}</dt>
                <dd className="v2-mono">{formatBytesRate(activeTorrent.uploadSpeed)}</dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("v2.ops.colSeeds")}</dt>
                <dd className="v2-mono">
                  {activeTorrent.seeds >= 0 ? activeTorrent.seeds : "—"} (
                  {activeTorrent.seedsTotal ?? "—"})
                </dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("v2.ops.colPeers")}</dt>
                <dd className="v2-mono">
                  {activeTorrent.peers >= 0 ? activeTorrent.peers : "—"} (
                  {activeTorrent.peersTotal ?? "—"})
                </dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("v2.ops.colEta")}</dt>
                <dd className="v2-mono">{formatTorrentEta(activeTorrent.eta)}</dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("v2.ops.colStall")}</dt>
                <dd className="v2-mono">
                  {activeTorrent.stallSeconds > 0
                    ? formatTorrentDuration(activeTorrent.stallSeconds)
                    : "—"}
                </dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("downloader.ratio")}</dt>
                <dd className="v2-mono">{activeTorrent.ratio.toFixed(2)}</dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("downloader.seedTime")}</dt>
                <dd className="v2-mono">{formatTorrentDuration(activeTorrent.seedingSeconds)}</dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("downloader.activeTime")}</dt>
                <dd className="v2-mono">
                  {activeTorrent.activeSeconds != null
                    ? formatTorrentDuration(activeTorrent.activeSeconds)
                    : "—"}
                </dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("downloader.availability")}</dt>
                <dd className="v2-mono">
                  {activeTorrent.availability != null && activeTorrent.availability >= 0
                    ? activeTorrent.availability.toFixed(2)
                    : "—"}
                </dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("downloader.category")}</dt>
                <dd>{activeTorrent.category || "—"}</dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("downloader.tags")}</dt>
                <dd>{activeTorrent.tags || "—"}</dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("downloader.seenComplete")}</dt>
                <dd className="v2-mono">
                  {activeTorrent.lastSeenCompleteAt
                    ? formatDateTime(activeTorrent.lastSeenCompleteAt, "compact")
                    : "—"}
                </dd>
              </div>
              <div className="v2-kv-item">
                <dt>{t("downloader.lastSeen")}</dt>
                <dd className="v2-mono">
                  {activeTorrent.lastSeenAt
                    ? formatDateTime(activeTorrent.lastSeenAt, "compact")
                    : "—"}
                </dd>
              </div>
            </dl>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function V2LogsSection() {
  const { t } = useTranslation();
  const { pushToast, copyText } = useOutletContext<V2OutletContext>();
  const [level, setLevel] = useState(LogLevel.Info);
  const [keyword, setKeyword] = useState("");
  const [streamed, setStreamed] = useState<StreamedLogEntry[]>([]);
  const [frozenEntries, setFrozenEntries] = useState<LogEntry[] | null>(null);
  const [downloading, setDownloading] = useState(false);
  const viewportRef = useRef<HTMLDivElement>(null);

  const [{ data, fetching, error }, refresh] = useQuery({
    query: LogsDocumentDocument,
    variables: { minLevel: level },
    requestPolicy: "network-only",
  });

  const liveMerged = useMemo(
    () =>
      mergeLogEntries(
        data?.logs ?? [],
        streamed.filter((entry) => LOG_RANK[entry.level] >= LOG_RANK[level]),
      ),
    [data, level, streamed],
  );

  const following = frozenEntries === null;

  const logs = useMemo(() => {
    const chronological = [...(frozenEntries ?? liveMerged)].reverse();
    const term = keyword.trim().toLowerCase();
    if (!term) return chronological;
    return chronological.filter(
      (entry) =>
        entry.message.toLowerCase().includes(term) ||
        entry.level.toLowerCase().includes(term) ||
        entry.time.toLowerCase().includes(term),
    );
  }, [frozenEntries, liveMerged, keyword]);

  useLayoutEffect(() => {
    if (following && viewportRef.current) {
      viewportRef.current.scrollTop = viewportRef.current.scrollHeight;
    }
  }, [logs, following]);

  const downloadLog = async () => {
    setDownloading(true);
    try {
      const response = await fetch("/api/logs/current");
      if (!response.ok) throw new Error(t("logsUi.downloadHttpError", { status: response.status }));
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "moji.log";
      link.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      pushToast("tone-danger", cause instanceof Error ? cause.message : t("logsUi.downloadFailed"));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <section className="v2-panel" aria-busy={fetching}>
      <V2LoadingBar active={fetching && logs.length > 0} />
      <LogEventStream
        pause={false}
        onEntries={(entries) => setStreamed((current) => mergeLogEntries([], [...entries, ...current]))}
        onResync={() => void refresh({ requestPolicy: "network-only", silent: true })}
      />
      <div className="v2-panel__header">
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", flex: 1 }}>
          <select
            className="v2-select"
            aria-label={t("logsUi.level")}
            value={level}
            onChange={(event) => {
              setLevel(event.target.value as LogLevel);
              setStreamed([]);
              setFrozenEntries(null);
            }}
          >
            <option value={LogLevel.Debug}>DEBUG</option>
            <option value={LogLevel.Info}>INFO</option>
            <option value={LogLevel.Warning}>WARNING</option>
            <option value={LogLevel.Error}>ERROR</option>
          </select>
          <input
            type="search"
            className="v2-input"
            style={{ minWidth: 200, flex: "1 1 200px" }}
            placeholder={t("v2.ops.filterLogs")}
            aria-label={t("v2.ops.filterLogs")}
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
          />
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button
            type="button"
            className={`v2-btn v2-btn--sm${!following ? " v2-btn--active" : ""}`}
            aria-pressed={!following}
            onClick={() => setFrozenEntries(following ? liveMerged : null)}
          >
            <FontAwesomeIcon icon={following ? faPause : faPlay} aria-hidden="true" />
            <span>{t(following ? "logsUi.pauseFollow" : "logsUi.resumeFollow")}</span>
          </button>
          <button
            type="button"
            className="v2-btn v2-btn--sm"
            onClick={() => {
              setFrozenEntries(null);
              void refresh({ requestPolicy: "network-only" });
            }}
          >
            <FontAwesomeIcon icon={faRotate} aria-hidden="true" />
            <span>{t("logsUi.refresh")}</span>
          </button>
          <button
            type="button"
            className="v2-btn v2-btn--sm"
            disabled={logs.length === 0}
            onClick={() => void copyText(formatLogEntries(logs), t("logsUi.copy"))}
          >
            <FontAwesomeIcon icon={faCopy} aria-hidden="true" />
            <span>{t("logsUi.copy")}</span>
          </button>
          <button
            type="button"
            className="v2-btn v2-btn--sm"
            disabled={downloading}
            onClick={() => void downloadLog()}
          >
            <FontAwesomeIcon icon={faDownload} aria-hidden="true" />
            <span>{downloading ? t("logsUi.downloading") : t("logsUi.download")}</span>
          </button>
        </div>
      </div>

      <div className="v2-logs-status">
        <span>{t("logsUi.loaded", { count: logs.length })}</span>
        <span>{`${t(following ? "logsUi.following" : "logsUi.readingHistory")}…`}</span>
      </div>

      {error ? (
        <div role="alert" style={{ padding: 16, color: "var(--v2-danger)" }}>
          {describeQueryError(error)}
        </div>
      ) : null}

      <div
        ref={viewportRef}
        className="v2-mono"
        role="log"
        aria-label={t("settings.tabs.logs")}
        aria-live={following ? "polite" : "off"}
        tabIndex={0}
        onScroll={() => {
          const node = viewportRef.current;
          if (!node || node.scrollHeight <= node.clientHeight) return;
          const distanceFromBottom = node.scrollHeight - node.clientHeight - node.scrollTop;
          if (following && distanceFromBottom > 24) {
            setFrozenEntries(liveMerged);
          } else if (!following && distanceFromBottom <= 8) {
            setFrozenEntries(null);
          }
        }}
        style={{
          maxHeight: "68dvh",
          overflowY: "auto",
          fontSize: 12,
          padding: 12,
          display: "flex",
          flexDirection: "column",
          gap: 4,
          background: "var(--v2-canvas)",
        }}
      >
        {fetching && logs.length === 0 ? (
          <V2LoadingState />
        ) : logs.length === 0 ? (
          <div style={{ color: "var(--v2-ash)" }}>{t("logsUi.empty")}</div>
        ) : (
          logs.map((entry, idx) => (
            <div
              key={`${entry.sequence}-${idx}`}
              style={{
                display: "grid",
                gridTemplateColumns: "152px 68px minmax(0, 1fr)",
                gap: 8,
                padding: "4px 6px",
                borderBottom: "1px solid var(--v2-rule)",
              }}
            >
              <span style={{ color: "var(--v2-ash)" }}>{formatDateTime(entry.time, "compact")}</span>
              <span
                style={{
                  fontWeight: 600,
                  color:
                    entry.level === LogLevel.Error
                      ? "var(--v2-danger)"
                      : entry.level === LogLevel.Warning
                        ? "var(--v2-warning)"
                        : entry.level === LogLevel.Info
                          ? "var(--v2-accent)"
                          : "var(--v2-secondary)",
                }}
              >
                {entry.level}
              </span>
              <span style={{ wordBreak: "break-word" }}>{entry.message}</span>
            </div>
          ))
        )}
      </div>

      <div className="v2-logs-footer">{t("logsUi.scope")}</div>
    </section>
  );
}

function V2PerformanceSection() {
  useAppTimezone();
  const { t, i18n } = useTranslation();
  const [visible, setVisible] = useState(() => document.visibilityState === "visible");
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  const [{ data, fetching, error }, restart] = useSubscription({
    query: DatabasePerformanceDocumentDocument,
    pause: !visible,
  });
  const connection = useSyncExternalStore(
    subscribeGraphQLConnection,
    getGraphQLConnectionSnapshot,
    getGraphQLConnectionSnapshot,
  );
  const metrics = data?.databasePerformance;
  const [expired, setExpired] = useState(true);
  useEffect(() => {
    if (!metrics?.sampledAt) {
      setExpired(true);
      return;
    }
    const remaining = Date.parse(metrics.sampledAt) + 15000 - Date.now();
    setExpired(remaining <= 0);
    const deadline = window.setTimeout(() => setExpired(true), Math.max(0, remaining));
    return () => window.clearTimeout(deadline);
  }, [metrics?.sampledAt]);

  const disconnected =
    connection.status === "disconnected" || connection.status === "error";
  const stale = expired && !disconnected;
  const fmt = (value: number) =>
    new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 2 }).format(value);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {error || metrics?.lastError || stale ? (
        <div
          className="v2-panel"
          role="status"
          style={{
            padding: "10px 14px",
            background: "var(--v2-warning-wash)",
            borderColor: "var(--v2-warning-border)",
            color: "var(--v2-warning)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span>{error ? describeQueryError(error) : metrics?.lastError || t("performance.stale")}</span>
          <button type="button" className="v2-btn v2-btn--sm" onClick={() => restart()}>
            {t("common.retry")}
          </button>
        </div>
      ) : null}

      {!metrics && fetching ? (
        <div className="v2-panel">
          <V2LoadingState />
        </div>
      ) : null}

      <div className="v2-stats-grid">
        {metrics?.databases.map((db) => (
          <section className="v2-panel" key={db.role}>
            <div className="v2-panel__header">
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>
                {t(`performance.roles.${db.role}`)}
              </h3>
              <span className="v2-mono" style={{ fontSize: 12, color: "var(--v2-secondary)" }}>
                {formatBytes(Number(db.databaseBytes))} + WAL {formatBytes(Number(db.walBytes))}
              </span>
            </div>
            <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
              <dl className="v2-kv-grid">
                <div className="v2-kv-item">
                  <dt>{t("performance.writeRate")}</dt>
                  <dd className="v2-mono">
                    {metrics.intervalSeconds > 0 ? `${fmt(db.writesPerSecond)} /s` : "—"}
                  </dd>
                </div>
                <div className="v2-kv-item">
                  <dt>{t("performance.writeSlots")}</dt>
                  <dd className="v2-mono">
                    {db.queued} / {db.queueCapacity}
                  </dd>
                </div>
                <div className="v2-kv-item">
                  <dt>{t("performance.writeErrors")}</dt>
                  <dd
                    className="v2-mono"
                    style={{ color: Number(db.writeErrors) ? "var(--v2-danger)" : undefined }}
                  >
                    {fmt(Number(db.writeErrors))}
                  </dd>
                </div>
                <div className="v2-kv-item">
                  <dt>{t("performance.freeSpace")}</dt>
                  <dd className="v2-mono">{formatBytes(Number(db.freeBytes))}</dd>
                </div>
              </dl>
              <div className="v2-table-wrap">
                <table className="v2-table">
                  <thead>
                    <tr>
                      <th>{t("performance.pool")}</th>
                      <th>{t("performance.connections")}</th>
                      <th>{t("performance.inUse")}</th>
                      <th>{t("performance.poolWaits")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(["reader", "writer"] as const).map((role) => (
                      <tr key={role}>
                        <td>{t(`performance.${role}`)}</td>
                        <td className="v2-mono">
                          {db[role].open} / {db[role].limit}
                        </td>
                        <td className="v2-mono">{db[role].inUse}</td>
                        <td className="v2-mono">{fmt(Number(db[role].waitCount))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

export function Component() {
  const location = useLocation();
  const activeTab = location.pathname.startsWith("/ops/torrents")
    ? "torrents"
    : location.pathname.startsWith("/ops/logs")
      ? "logs"
      : location.pathname.startsWith("/ops/performance")
        ? "performance"
        : "stats";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {activeTab === "stats" ? (
        <V2StatsSection />
      ) : activeTab === "torrents" ? (
        <Provider value={settingsClient}>
          <V2TorrentsInner />
        </Provider>
      ) : activeTab === "logs" ? (
        <V2LogsSection />
      ) : (
        <V2PerformanceSection />
      )}
    </div>
  );
}
