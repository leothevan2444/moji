import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowRight } from "@fortawesome/free-solid-svg-icons";
import { useMemo } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { LoadingContent } from "../../components/common/LoadingContent";
import { hasResourceConditionValue } from "../../components/settings/resourceSelectionDraft";
import { ResourceSelectionEditor } from "../../components/settings/ResourceSelectionEditor";
import {
  SettingsSubpanel,
  useSettingsPanel,
} from "../../components/settings/SettingsPanels";
import "../../styles/resource-selection.scss";
import {
  parseNumericInput,
  SettingsError,
  SettingsLoading,
  SettingsSaveStatus,
} from "../../components/settings/SettingsTabCommon";
import { useSettingsAutosave } from "../../components/settings/useSettingsAutosave";
import { EMPTY_POLICY_SETTINGS_FORM } from "../../constants";
import {
  SettingsPolicySectionDocument,
  SubscriptionReleaseBehavior,
  SubscriptionReleaseDateRange,
  TaskDeletePolicy,
  TaskDeletionSettingsDocument,
  TaskProcessingFrequency,
  type SettingsPolicySectionQuery,
} from "../../graphql/generated/graphql";
import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import { V2StatusBadge } from "../components/V2StatusBadge";
import {
  V2SettingsCard,
  V2SettingsRadioCard,
  V2SettingsRow,
  V2SettingsSaveBadge,
  V2SettingsSegmented,
  V2SettingsSwitch,
  V2SettingsUnitInput,
} from "./V2SettingsPrimitives";

type RuntimeSettings = SettingsPolicySectionQuery["settings"];
type PolicyForm = typeof EMPTY_POLICY_SETTINGS_FORM;

const RELEASE_DATE_RANGE_KEYS: Record<SubscriptionReleaseDateRange, string> = {
  [SubscriptionReleaseDateRange.All]: "all",
  [SubscriptionReleaseDateRange.OneYear]: "oneYear",
  [SubscriptionReleaseDateRange.TwoYears]: "twoYears",
  [SubscriptionReleaseDateRange.ThreeYears]: "threeYears",
  [SubscriptionReleaseDateRange.FiveYears]: "fiveYears",
};

const RELEASE_DATE_RANGE_OPTIONS = [
  SubscriptionReleaseDateRange.OneYear,
  SubscriptionReleaseDateRange.TwoYears,
  SubscriptionReleaseDateRange.ThreeYears,
  SubscriptionReleaseDateRange.FiveYears,
  SubscriptionReleaseDateRange.All,
] as const;

function torrentSelectionFromRuntime(settings: RuntimeSettings) {
  const p = settings.policies.torrentSelection;
  return {
    version: p.version,
    activeGroup: p.activeGroup,
    rules: p.rules.map((r) => ({
      id: r.id,
      name: r.name,
      conditions: r.conditions.map(({ scope, value, minimum, maximum }) => ({
        scope,
        value,
        minimum,
        maximum,
      })),
    })),
    groups: p.groups.map((g) => ({
      id: g.id,
      name: g.name,
      fallback: g.fallback,
      require: [...g.require],
      exclude: [...g.exclude],
      tiers: g.tiers.map((tier) => ({ id: tier.id, name: tier.name, rules: [...tier.rules] })),
    })),
  };
}

function encodeTasksPolicy(form: PolicyForm) {
  return {
    tasks: {
      task_processing_frequency: form.taskProcessingFrequency,
      sourcing_retry_interval_hours: parseNumericInput(form.sourcingRetryIntervalHours),
      subscription_release_policy: {
        solo_behavior: form.subscriptionReleasePolicy.soloBehavior,
        group_behavior: form.subscriptionReleasePolicy.groupBehavior,
        compilation_behavior: form.subscriptionReleasePolicy.compilationBehavior,
        vr_behavior: form.subscriptionReleasePolicy.vrBehavior,
        max_group_performer_count: parseNumericInput(
          form.subscriptionReleasePolicy.maxGroupPerformerCount,
        ),
        release_date_range: form.subscriptionReleasePolicy.releaseDateRange,
        review_out_of_range: form.subscriptionReleasePolicy.reviewOutOfRange,
      },
    },
  };
}

function encodeResourcesPolicy(form: PolicyForm) {
  const p = form.torrentSelection;
  return {
    tasks: {
      torrent_selection: {
        version: p.version,
        active_group: p.activeGroup,
        rules: p.rules.map(({ id, name, conditions }) => ({
          id,
          name,
          conditions: conditions
            .filter(hasResourceConditionValue)
            .map(({ scope, value, minimum, maximum }) => ({
              scope,
              value,
              minimum: minimum.trim(),
              maximum: maximum.trim(),
            })),
        })),
        groups: p.groups.map(({ id, name, fallback, require, exclude, tiers }) => ({
          id,
          name,
          fallback,
          require: [...require],
          exclude: [...exclude],
          tiers: tiers.map(({ id: tid, name: tname, rules }) => ({
            id: tid,
            name: tname,
            rules: [...rules],
          })),
        })),
      },
    },
  };
}

/* ── Subpages 8 & 9: 执行频率 (schedule) + 新发行策略 (releases) ──────── */
function V2TasksScheduleAndReleases({ settings }: { settings: RuntimeSettings }) {
  const { t } = useTranslation();
  const initial = useMemo<PolicyForm>(
    () => ({
      taskProcessingFrequency: settings.policies.taskProcessingFrequency,
      sourcingRetryIntervalHours: String(settings.policies.sourcingRetryIntervalHours || 6),
      stashBoxEndpoints: [...(settings.policies.stashBoxEndpoints ?? [])],
      subscriptionReleasePolicy: {
        ...settings.policies.subscriptionReleasePolicy,
        vrBehavior:
          settings.policies.subscriptionReleasePolicy.vrBehavior ??
          SubscriptionReleaseBehavior.Review,
        maxGroupPerformerCount: String(
          settings.policies.subscriptionReleasePolicy.maxGroupPerformerCount || 3,
        ),
      },
      torrentSelection: torrentSelectionFromRuntime(settings),
    }),
    [settings],
  );

  const autosave = useSettingsAutosave("tasks:policies", initial, encodeTasksPolicy);
  const { value: form, setValue: setForm } = autosave;

  const behaviorOptions = useMemo(
    () =>
      [
        {
          value: SubscriptionReleaseBehavior.Download,
          label: t("releasePolicy.behaviors.download"),
        },
        {
          value: SubscriptionReleaseBehavior.Review,
          label: t("releasePolicy.behaviors.review"),
          tone: "warning" as const,
        },
        {
          value: SubscriptionReleaseBehavior.Block,
          label: t("releasePolicy.behaviors.block"),
        },
      ] as const,
    [t],
  );

  const updateBehavior = (
    key: "soloBehavior" | "groupBehavior" | "compilationBehavior" | "vrBehavior",
    next: SubscriptionReleaseBehavior,
  ) =>
    setForm((cur) => ({
      ...cur,
      subscriptionReleasePolicy: { ...cur.subscriptionReleasePolicy, [key]: next },
    }));

  const saveBadge = (
    <V2SettingsSaveBadge state={autosave.state} error={autosave.error} retry={autosave.retry} />
  );

  const activeGroupObj = settings.policies.torrentSelection.groups.find(
    (g) => g.id === settings.policies.torrentSelection.activeGroup,
  );

  return (
    <>
      {/* Subpage 8: Schedule — includes sourcingRetryIntervalHours */}
      <SettingsSubpanel id="schedule">
        <div className="v2-sstack">
          <V2SettingsCard
            title={t("taskSettings.frequency")}
            description={t("taskSettings.frequencyScope")}
            right={saveBadge}
          >
            <div className="v2-sform">
              <div className="v2-sradio-list" role="radiogroup" aria-label={t("taskSettings.frequency")}>
                {(
                  [
                    TaskProcessingFrequency.High,
                    TaskProcessingFrequency.Medium,
                    TaskProcessingFrequency.Low,
                  ] as const
                ).map((freq) => (
                  <V2SettingsRadioCard
                    key={freq}
                    name="v2-task-frequency"
                    checked={form.taskProcessingFrequency === freq}
                    title={t(`taskSettings.frequencyOptions.${freq}`)}
                    description={t(`taskSettings.frequencyHelp.${freq}`)}
                    badge={
                      freq === TaskProcessingFrequency.Medium ? (
                        <V2StatusBadge label={t("v2.settings.recommendedBadge")} tone="accent" />
                      ) : null
                    }
                    onSelect={() =>
                      setForm((cur) => ({ ...cur, taskProcessingFrequency: freq }))
                    }
                  />
                ))}
              </div>
              <div className="v2-snote-strip">{t("taskSettings.frequencyScope")}</div>
            </div>
          </V2SettingsCard>

          {/* Sourcing retry interval */}
          <V2SettingsCard
            title={t("v2.settings.scheduleSourcingTitle")}
            description={t("resourceTracking.intervalHelp")}
            right={saveBadge}
          >
            <div className="v2-srows">
              <V2SettingsRow
                title={t("resourceTracking.interval")}
                description={t("resourceTracking.intervalHelp")}
                htmlFor="v2-sourcing-retry-interval"
                control={
                  <div style={{ width: 176 }}>
                    <V2SettingsUnitInput
                      id="v2-sourcing-retry-interval"
                      value={form.sourcingRetryIntervalHours}
                      unit={t("v2.settings.unitHours")}
                      min={1}
                      max={168}
                      required
                      onChange={(next) =>
                        setForm((cur) => ({ ...cur, sourcingRetryIntervalHours: next }))
                      }
                    />
                  </div>
                }
              />
            </div>
          </V2SettingsCard>
        </div>
      </SettingsSubpanel>

      {/* Subpage 9: Releases */}
      <SettingsSubpanel id="releases">
        <div className="v2-sstack">
          <V2SettingsCard
            title={t("taskSettings.policyTitle")}
            description={t("taskSettings.policyScope")}
            right={
              <div style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                <V2StatusBadge label={t("v2.settings.releasesPriorityBadge")} tone="info" />
                {saveBadge}
              </div>
            }
          >
            <div className="v2-srows">
              <V2SettingsRow
                title={t("taskSettings.solo")}
                control={
                  <V2SettingsSegmented
                    value={form.subscriptionReleasePolicy.soloBehavior}
                    ariaLabel={t("taskSettings.solo")}
                    options={behaviorOptions}
                    onChange={(next) => updateBehavior("soloBehavior", next)}
                  />
                }
              />
              <V2SettingsRow
                title={t("taskSettings.group")}
                control={
                  <V2SettingsSegmented
                    value={form.subscriptionReleasePolicy.groupBehavior}
                    ariaLabel={t("taskSettings.group")}
                    options={behaviorOptions}
                    onChange={(next) => updateBehavior("groupBehavior", next)}
                  />
                }
              />
              <V2SettingsRow
                title={t("taskSettings.compilation")}
                info={t("taskSettings.compilationInfo")}
                control={
                  <V2SettingsSegmented
                    value={form.subscriptionReleasePolicy.compilationBehavior}
                    ariaLabel={t("taskSettings.compilation")}
                    options={behaviorOptions}
                    onChange={(next) => updateBehavior("compilationBehavior", next)}
                  />
                }
              />
              <V2SettingsRow
                title={t("taskSettings.vr")}
                info={t("taskSettings.vrInfo")}
                control={
                  <V2SettingsSegmented
                    value={form.subscriptionReleasePolicy.vrBehavior}
                    ariaLabel={t("taskSettings.vr")}
                    options={behaviorOptions}
                    onChange={(next) => updateBehavior("vrBehavior", next)}
                  />
                }
              />
            </div>
          </V2SettingsCard>

          <V2SettingsCard
            title={t("taskSettings.dateRange")}
            description={t("taskSettings.dateRangeInfo")}
          >
            <div className="v2-srows">
              <V2SettingsRow
                title={t("taskSettings.dateRange")}
                info={t("taskSettings.dateRangeInfo")}
                htmlFor="v2-release-date-range"
                control={
                  <select
                    id="v2-release-date-range"
                    className="v2-select"
                    style={{ width: 220 }}
                    value={form.subscriptionReleasePolicy.releaseDateRange}
                    onChange={(event) =>
                      setForm((cur) => ({
                        ...cur,
                        subscriptionReleasePolicy: {
                          ...cur.subscriptionReleasePolicy,
                          releaseDateRange: event.target.value as SubscriptionReleaseDateRange,
                        },
                      }))
                    }
                  >
                    {RELEASE_DATE_RANGE_OPTIONS.map((dateRange) => (
                      <option key={dateRange} value={dateRange}>
                        {t(`releasePolicy.ranges.${RELEASE_DATE_RANGE_KEYS[dateRange]}`)}
                      </option>
                    ))}
                  </select>
                }
              />
              <V2SettingsRow
                title={t("taskSettings.reviewOutOfRange")}
                description={t("taskSettings.reviewOutOfRangeInfo")}
                control={
                  <V2SettingsSwitch
                    checked={form.subscriptionReleasePolicy.reviewOutOfRange}
                    disabled={
                      form.subscriptionReleasePolicy.releaseDateRange ===
                      SubscriptionReleaseDateRange.All
                    }
                    label={t("taskSettings.reviewOutOfRange")}
                    onChange={(reviewOutOfRange) =>
                      setForm((cur) => ({
                        ...cur,
                        subscriptionReleasePolicy: {
                          ...cur.subscriptionReleasePolicy,
                          reviewOutOfRange,
                        },
                      }))
                    }
                  />
                }
              />
            </div>
            <div className="v2-sform" style={{ paddingTop: 12 }}>
              <div className="v2-snote-strip">
                {[
                  t("taskSettings.behaviorHelp"),
                  t("taskSettings.priorityHelp"),
                  t("taskSettings.reviewHelp"),
                ].join(" ")}
              </div>
            </div>
          </V2SettingsCard>

          {/* Related quick-navigation summary cards matching prototype */}
          <div className="v2-sgrid v2-sgrid--2">
            <div className="v2-slink-card">
              <div>
                <div className="v2-slink-card__title">
                  {t("v2.settings.releasesRelatedResources")}
                </div>
                <div className="v2-slink-card__desc">
                  {activeGroupObj ? activeGroupObj.name : t("resourceSelection.noGroupUsed")}
                </div>
              </div>
              <Link to="/settings/tasks?panel=resources" className="v2-btn v2-btn--sm">
                <span>{t("v2.settings.releasesRelatedResourcesBtn")}</span>
                <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
              </Link>
            </div>
            <div className="v2-slink-card">
              <div>
                <div className="v2-slink-card__title">
                  {t("v2.settings.releasesRelatedDeletion")}
                </div>
                <div className="v2-slink-card__desc">{t("taskDeletion.info")}</div>
              </div>
              <Link to="/settings/tasks?panel=deletion" className="v2-btn v2-btn--sm">
                <span>{t("v2.settings.releasesRelatedDeletionBtn")}</span>
                <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </SettingsSubpanel>
    </>
  );
}

/* ── Subpage 10: 资源选择规则 (resources) ─────────────────────────────── */
function V2TasksResourcesPanel({ settings }: { settings: RuntimeSettings }) {
  const panel = useSettingsPanel();
  const initial = useMemo<PolicyForm>(
    () => ({
      ...EMPTY_POLICY_SETTINGS_FORM,
      torrentSelection: torrentSelectionFromRuntime(settings),
    }),
    [settings],
  );
  const autosave = useSettingsAutosave("resources:policies", initial, encodeResourcesPolicy);

  return (
    <div className="v2-sresources">
      <ResourceSelectionEditor
        active={panel === null || panel === "resources"}
        saveStatus={<SettingsSaveStatus {...autosave} />}
        value={autosave.value.torrentSelection}
        onChange={(torrentSelection) =>
          autosave.setValue((cur) => ({ ...cur, torrentSelection }))
        }
      />
    </div>
  );
}

/* ── Subpage 11: 任务删除策略 (deletion) ──────────────────────────────── */
function V2TaskDeletionPanel() {
  const { t } = useTranslation();
  const [{ data, fetching, error }, refresh] = useQuery({
    query: TaskDeletionSettingsDocument,
  });
  const autosave = useSettingsAutosave(
    "tasks:deletion",
    data?.settings.system.taskDeletePolicy ?? TaskDeletePolicy.KeepOnly,
    (policy) => ({ tasks: { task_delete_policy: policy } }),
  );
  const { value: policy, setValue: setPolicy } = autosave;

  if (fetching && !data) return <SettingsLoading title={t("taskDeletion.title")} />;
  if (error && !data) {
    return (
      <SettingsError
        title={t("taskDeletion.title")}
        error={error}
        onRetry={() => refresh({ requestPolicy: "network-only" })}
      />
    );
  }

  return (
    <LoadingContent variant="section" loading={fetching} preserve>
      <V2SettingsCard
        title={t("taskDeletion.title")}
        description={t("taskDeletion.info")}
        right={
          <V2SettingsSaveBadge
            state={autosave.state}
            error={autosave.error}
            retry={autosave.retry}
          />
        }
      >
        <div className="v2-sform">
          <div className="v2-sradio-list" role="radiogroup" aria-label={t("taskDeletion.title")}>
            <V2SettingsRadioCard
              name="v2-task-delete-policy"
              checked={policy === TaskDeletePolicy.KeepOnly}
              title={t("taskDeletion.keep")}
              onSelect={() => setPolicy(TaskDeletePolicy.KeepOnly)}
            />
            <V2SettingsRadioCard
              name="v2-task-delete-policy"
              checked={policy === TaskDeletePolicy.RemoveTorrent}
              title={t("taskDeletion.removeTorrent")}
              onSelect={() => setPolicy(TaskDeletePolicy.RemoveTorrent)}
            />
            <V2SettingsRadioCard
              name="v2-task-delete-policy"
              checked={policy === TaskDeletePolicy.RemoveTorrentAndFiles}
              title={t("taskDeletion.removeFiles")}
              badge={
                <V2StatusBadge label={t("v2.settings.irreversibleBadge")} tone="warning" />
              }
              onSelect={() => setPolicy(TaskDeletePolicy.RemoveTorrentAndFiles)}
            />
          </div>
          <div className="v2-snote-strip">{t("taskDeletion.info")}</div>
        </div>
      </V2SettingsCard>
    </LoadingContent>
  );
}

export default function V2TasksSettingsTab() {
  const { t } = useTranslation();
  const [{ data, fetching, error }, refresh] = useQuery({
    query: SettingsPolicySectionDocument,
  });

  const policyUnavailable =
    fetching && !data ? (
      <SettingsLoading title={t("taskSettings.title")} />
    ) : error && !data ? (
      <SettingsError
        title={t("taskSettings.title")}
        error={error}
        onRetry={() => refresh({ requestPolicy: "network-only" })}
      />
    ) : null;

  return (
    <div className="v2-sstack">
      {data ? (
        <LoadingContent variant="section" loading={fetching} preserve>
          <V2TasksScheduleAndReleases settings={data.settings} />
          <SettingsSubpanel id="resources">
            <V2TasksResourcesPanel settings={data.settings} />
          </SettingsSubpanel>
        </LoadingContent>
      ) : (
        <SettingsSubpanel id={["schedule", "releases", "resources"]}>
          {policyUnavailable}
        </SettingsSubpanel>
      )}
      <SettingsSubpanel id="deletion">
        <V2TaskDeletionPanel />
      </SettingsSubpanel>
    </div>
  );
}
