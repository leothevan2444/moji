import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowRight } from "@fortawesome/free-solid-svg-icons";
import { LoadingIndicator } from "../components/common/LoadingIndicator";
import { DailyStackedBars } from "../components/stats/DailyStackedBars";
import { LineSeries } from "../components/stats/LineSeries";
import { DistributionBars, type DistributionBarItem } from "../components/stats/DistributionBars";
import { useAppTimezone } from "../hooks/useAppTimezone";
import { formatBytes, formatDateTime } from "../utils";
import type {
  DurationStat,
  IndexerReview,
  LibraryGrowth,
  SubscriptionReview,
  TaskReview
} from "../graphql/generated/graphql";

export type StatsRangeDays = 7 | 30 | 90;

export interface StatsSectionState<T> {
  data: T | null;
  fetching: boolean;
  error: string | null;
  onRetry: () => void;
}

export interface StatsPageProps {
  days: StatsRangeDays;
  onChangeDays: (days: StatsRangeDays) => void;
  taskReview: StatsSectionState<TaskReview>;
  subscriptionReview: StatsSectionState<SubscriptionReview>;
  libraryGrowth: StatsSectionState<LibraryGrowth>;
  indexerReview: StatsSectionState<IndexerReview>;
}

const RANGE_OPTIONS: StatsRangeDays[] = [7, 30, 90];

export function StatsPage({
  days,
  onChangeDays,
  taskReview,
  subscriptionReview,
  libraryGrowth,
  indexerReview
}: StatsPageProps) {
  useAppTimezone();
  const { t, i18n } = useTranslation();

  const formatInt = (value: number) => new Intl.NumberFormat(i18n.language).format(value);
  const formatDecimal = (value: number, maxFraction = 1) =>
    new Intl.NumberFormat(i18n.language, { maximumFractionDigits: maxFraction }).format(value);
  const formatDuration = (seconds: number | null | undefined): string => {
    if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return "—";
    if (seconds < 60) return t("stats.units.seconds", { value: formatDecimal(seconds, 0) });
    if (seconds < 3600) return t("stats.units.minutes", { value: formatDecimal(seconds / 60, 0) });
    if (seconds < 86400) return t("stats.units.hours", { value: formatDecimal(seconds / 3600, 1) });
    return t("stats.units.days", { value: formatDecimal(seconds / 86400, 1) });
  };

  const tr = taskReview.data;
  const sr = subscriptionReview.data;
  const lg = libraryGrowth.data;
  const ir = indexerReview.data;

  const autoRate =
    tr && tr.subscriptionCompleted > 0
      ? `${formatDecimal((tr.subscriptionAutomatic / tr.subscriptionCompleted) * 100, 0)}%`
      : "—";

  const durationStages: Array<{ key: "total" | "sourcing" | "downloading" | "delivering"; stat: DurationStat | null | undefined }> =
    tr
      ? [
          { key: "total", stat: tr.durations.total },
          { key: "sourcing", stat: tr.durations.sourcing },
          { key: "downloading", stat: tr.durations.downloading },
          { key: "delivering", stat: tr.durations.delivering }
        ]
      : [];
  const validDurations = durationStages.filter(
    (entry): entry is { key: "total" | "sourcing" | "downloading" | "delivering"; stat: DurationStat } =>
      Boolean(entry.stat && entry.stat.sampleCount > 0)
  );
  const durationItems: DistributionBarItem[] = validDurations.map(entry => ({
    key: entry.key,
    label: t(`stats.durations.stages.${entry.key}`),
    value: entry.stat.p90Seconds,
    displayValue: `${t("stats.durations.median")} ${formatDuration(entry.stat.medianSeconds)}`,
    secondaryValue: `${t("stats.durations.p90")} ${formatDuration(entry.stat.p90Seconds)} · ${t("stats.durations.samples", { count: entry.stat.sampleCount })}`,
    tone: entry.key === "total" ? "accent" : "muted"
  }));

  const blockedItems: DistributionBarItem[] = (tr?.blockedReasons ?? []).map(reason => {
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
      to: "/tasks?status=failed"
    };
  });

  const decisionItems: DistributionBarItem[] = sr
    ? [
        { key: "auto", label: t("stats.subscriptions.autoQueued"), value: sr.autoQueued, displayValue: formatInt(sr.autoQueued), tone: "success" },
        { key: "review", label: t("stats.subscriptions.sentToReview"), value: sr.sentToReview, displayValue: formatInt(sr.sentToReview), tone: "accent" },
        { key: "skip", label: t("stats.subscriptions.policySkipped"), value: sr.policySkipped, displayValue: formatInt(sr.policySkipped), tone: "muted" },
        { key: "undecided", label: t("stats.subscriptions.undecided"), value: sr.undecided, displayValue: formatInt(sr.undecided), tone: "warning" }
      ]
    : [];

  const waitingItems: DistributionBarItem[] = tr
    ? [
        { key: "underDay", label: t("stats.waiting.buckets.underDay"), value: tr.waiting.underDay, displayValue: formatInt(tr.waiting.underDay), tone: "accent" },
        { key: "underWeek", label: t("stats.waiting.buckets.underWeek"), value: tr.waiting.underWeek, displayValue: formatInt(tr.waiting.underWeek), tone: "accent" },
        { key: "underMonth", label: t("stats.waiting.buckets.underMonth"), value: tr.waiting.underMonth, displayValue: formatInt(tr.waiting.underMonth), tone: "warning" },
        { key: "overMonth", label: t("stats.waiting.buckets.overMonth"), value: tr.waiting.overMonth, displayValue: formatInt(tr.waiting.overMonth), tone: "warning" }
      ]
    : [];

  const samples = lg?.samples ?? [];
  const latestSample = samples.length > 0 ? samples[samples.length - 1] : null;
  const firstSample = samples.length > 0 ? samples[0] : null;
  const sceneDelta =
    latestSample && firstSample && samples.length > 1
      ? latestSample.sceneCount - firstSample.sceneCount
      : null;

  const renderSectionError = <T,>(state: StatsSectionState<T>) =>
    state.error ? (
      <div className="stats-error" role="status">
        <p>{state.error}</p>
        <button type="button" className="ghost-button" onClick={state.onRetry}>
          {t("common.retry")}
        </button>
      </div>
    ) : null;

  return (
    <section className="section-band stats-workspace" aria-labelledby="stats-page-title">
      <div className="stats-head">
        <h2 id="stats-page-title" tabIndex={-1}>
          {t("stats.title")}
        </h2>
        <div className="segmented-tab" data-size="md" role="group" aria-label={t("stats.rangeLabel")}>
          {RANGE_OPTIONS.map(option => (
            <button
              key={option}
              type="button"
              className={`segmented-tab__btn${days === option ? " is-active" : ""}`}
              aria-pressed={days === option}
              onClick={() => onChangeDays(option)}
            >
              {t(`stats.ranges.${option}`)}
            </button>
          ))}
        </div>
      </div>

      {renderSectionError(taskReview)}

      <div className="stats-summary-grid" aria-busy={taskReview.fetching}>
        <article className="stats-kpi">
          <span className="stats-kpi__label">{t("stats.summary.delivered")}</span>
          <strong className="stats-kpi__value">{tr ? formatInt(tr.deliveredCount) : "—"}</strong>
        </article>
        <article className="stats-kpi">
          <span className="stats-kpi__label">{t("stats.summary.deliveredBytes")}</span>
          <strong className="stats-kpi__value">{tr ? formatBytes(tr.deliveredBytes) : "—"}</strong>
        </article>
        <article className="stats-kpi">
          <span className="stats-kpi__label">{t("stats.summary.medianDuration")}</span>
          <strong className="stats-kpi__value">
            {tr ? formatDuration(tr.durations.total?.medianSeconds) : "—"}
          </strong>
        </article>
        <article className="stats-kpi">
          <span className="stats-kpi__label">{t("stats.summary.subscriptionAuto")}</span>
          <strong className="stats-kpi__value">{autoRate}</strong>
          {tr && tr.subscriptionCompleted > 0 ? (
            <span className="stats-kpi__sub">
              {t("stats.summary.autoRatio", {
                auto: tr.subscriptionAutomatic,
                total: tr.subscriptionCompleted
              })}
            </span>
          ) : null}
        </article>
      </div>

      <div className="stats-grid">
        <article className="stats-card stats-card--wide" aria-busy={taskReview.fetching}>
          <div className="stats-card__head">
            <h3>{t("stats.throughput.title")}</h3>
          </div>
          {!tr ? (
            !taskReview.error && <LoadingIndicator variant="section" label={t("common.loading")} />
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
                manual: t("stats.throughput.sources.MANUAL")
              }}
            />
          )}
        </article>

        <article className="stats-card" aria-busy={taskReview.fetching}>
          <div className="stats-card__head">
            <h3>{t("stats.durations.title")}</h3>
          </div>
          {!tr ? (
            !taskReview.error && <LoadingIndicator variant="section" label={t("common.loading")} />
          ) : validDurations.length === 0 ? (
            <p className="stats-empty">{t("stats.durations.empty")}</p>
          ) : (
            <>
              <DistributionBars items={durationItems} summaryLabel={t("stats.durations.title")} />
              <p className="stats-note">{t("stats.durations.note")}</p>
            </>
          )}
        </article>

        <article className="stats-card" aria-busy={taskReview.fetching}>
          <div className="stats-card__head">
            <h3>{t("stats.blocked.title")}</h3>
            <Link className="stats-card__link" to="/tasks?status=failed">
              {t("stats.blocked.viewTasks")}
              <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
            </Link>
          </div>
          {!tr ? (
            !taskReview.error && <LoadingIndicator variant="section" label={t("common.loading")} />
          ) : blockedItems.length === 0 ? (
            <p className="stats-empty">{t("stats.blocked.empty")}</p>
          ) : (
            <>
              <DistributionBars items={blockedItems} summaryLabel={t("stats.blocked.title")} />
              <p className="stats-note">{t("stats.blocked.note")}</p>
            </>
          )}
        </article>

        <article className="stats-card" aria-busy={subscriptionReview.fetching}>
          <div className="stats-card__head">
            <h3>{t("stats.subscriptions.title")}</h3>
          </div>
          {renderSectionError(subscriptionReview)}
          {!sr ? (
            !subscriptionReview.error && <LoadingIndicator variant="section" label={t("common.loading")} />
          ) : (
            <div className="stats-sub-sections">
              <dl className="stats-sub-metrics">
                <div>
                  <dt>{t("stats.subscriptions.discovered")}</dt>
                  <dd>{formatInt(sr.discovered)}</dd>
                </div>
                <div>
                  <dt>{t("stats.subscriptions.approved")}</dt>
                  <dd>{formatInt(sr.reviewApproved)}</dd>
                </div>
                <div>
                  <dt>{t("stats.subscriptions.rejected")}</dt>
                  <dd>{formatInt(sr.reviewRejected)}</dd>
                </div>
              </dl>
              <DistributionBars items={decisionItems} summaryLabel={t("stats.subscriptions.title")} />
              <div>
                <p className="stats-note">{t("stats.subscriptions.checks")}</p>
                {sr.checkRuns === 0 ? (
                  <p className="stats-empty">{t("stats.subscriptions.checkEmpty")}</p>
                ) : (
                  <>
                    <dl className="stats-sub-metrics">
                      <div>
                        <dt>{t("stats.subscriptions.checkRuns")}</dt>
                        <dd>{formatInt(sr.checkRuns)}</dd>
                      </div>
                      <div>
                        <dt>{t("stats.subscriptions.checkSucceeded")}</dt>
                        <dd>{formatInt(sr.checkSucceeded)}</dd>
                      </div>
                      <div>
                        <dt>{t("stats.subscriptions.checkFailed")}</dt>
                        <dd>{formatInt(sr.checkFailed)}</dd>
                      </div>
                      <div>
                        <dt>{t("stats.subscriptions.checkSkipped")}</dt>
                        <dd>{formatInt(sr.checkSkipped)}</dd>
                      </div>
                    </dl>
                    {sr.checkCoverageStartedAt ? (
                      <p className="stats-note">
                        {t("stats.subscriptions.checkCoverage", {
                          time: formatDateTime(sr.checkCoverageStartedAt, "compact")
                        })}
                      </p>
                    ) : null}
                  </>
                )}
              </div>
            </div>
          )}
        </article>

        <article className="stats-card" aria-busy={taskReview.fetching}>
          <div className="stats-card__head">
            <h3>{t("stats.waiting.title")}</h3>
            <Link className="stats-card__link" to="/tasks?status=waiting">
              {t("stats.waiting.viewWaiting")}
              <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
            </Link>
          </div>
          {!tr ? (
            !taskReview.error && <LoadingIndicator variant="section" label={t("common.loading")} />
          ) : tr.waiting.count === 0 ? (
            <p className="stats-empty">{t("stats.waiting.empty")}</p>
          ) : (
            <>
              <p className="stats-note">{t("stats.waiting.note", { count: tr.waiting.count })}</p>
              <DistributionBars items={waitingItems} summaryLabel={t("stats.waiting.title")} />
            </>
          )}
        </article>

        <article className="stats-card stats-card--wide" aria-busy={libraryGrowth.fetching}>
          <div className="stats-card__head">
            <h3>{t("stats.library.title")}</h3>
            {lg?.firstSampledOn ? (
              <span className="stats-note">
                {t("stats.library.startedOn", { date: lg.firstSampledOn })}
              </span>
            ) : null}
          </div>
          {renderSectionError(libraryGrowth)}
          {!lg ? (
            !libraryGrowth.error && <LoadingIndicator variant="section" label={t("common.loading")} />
          ) : !lg.firstSampledOn ? (
            <p className="stats-empty">{t("stats.library.empty")}</p>
          ) : (
            <>
              {latestSample ? (
                <dl className="stats-sub-metrics">
                  <div>
                    <dt>{t("stats.library.scenes")}</dt>
                    <dd>{formatInt(latestSample.sceneCount)}</dd>
                  </div>
                  <div>
                    <dt>{t("stats.library.delta")}</dt>
                    <dd>
                      {sceneDelta == null
                        ? "—"
                        : `${sceneDelta > 0 ? "+" : ""}${formatInt(sceneDelta)}`}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("stats.library.totalSize")}</dt>
                    <dd>{formatBytes(latestSample.scenesBytes)}</dd>
                  </div>
                  <div>
                    <dt>{t("stats.library.duration")}</dt>
                    <dd>{formatDuration(latestSample.scenesDurationSeconds)}</dd>
                  </div>
                  <div>
                    <dt>{t("stats.library.performers")}</dt>
                    <dd>{formatInt(latestSample.performerCount)}</dd>
                  </div>
                </dl>
              ) : null}
              <LineSeries
                points={samples.map(sample => ({ date: sample.date, value: sample.sceneCount }))}
                emptyLabel={t("stats.library.emptyInRange")}
                summaryLabel={t("stats.library.chartSummary", { count: samples.length })}
                dateLabel={t("stats.throughput.date")}
                valueLabel={t("stats.library.scenes")}
                formatValue={formatInt}
              />
            </>
          )}
        </article>

        <article className="stats-card stats-card--wide" aria-busy={indexerReview.fetching}>
          <div className="stats-card__head">
            <h3>{t("stats.indexers.title")}</h3>
            {days > 14 ? <span className="stats-note">{t("stats.indexers.retentionNote")}</span> : null}
          </div>
          {renderSectionError(indexerReview)}
          {!ir ? (
            !indexerReview.error && <LoadingIndicator variant="section" label={t("common.loading")} />
          ) : ir.statisticsErrorCode ? (
            <p className="stats-note">{t("stats.indexers.unavailable")}</p>
          ) : ir.sites.length === 0 ? (
            <p className="stats-empty">{t("stats.indexers.empty")}</p>
          ) : (
            <div className="stats-table-wrap">
              <table className="stats-table">
                <thead>
                  <tr>
                    <th>{t("stats.indexers.site")}</th>
                    <th>{t("stats.indexers.searches")}</th>
                    <th>{t("stats.indexers.successRate")}</th>
                    <th>{t("stats.indexers.avgElapsed")}</th>
                  </tr>
                </thead>
                <tbody>
                  {ir.sites.map(site => (
                    <tr key={site.instanceId}>
                      <td>{site.name}</td>
                      <td>{formatInt(site.searches)}</td>
                      <td>{site.successRate == null ? "—" : `${formatDecimal(site.successRate, 1)}%`}</td>
                      <td>
                        {site.averageElapsedMs == null
                          ? "—"
                          : t("stats.units.seconds", { value: formatDecimal(site.averageElapsedMs / 1000, 1) })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </article>
      </div>
    </section>
  );
}
