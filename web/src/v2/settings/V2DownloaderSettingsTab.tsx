import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCheck, faCircleInfo, faXmark } from "@fortawesome/free-solid-svg-icons";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "urql";
import { LoadingContent } from "../../components/common/LoadingContent";
import QBTransferSettings from "../../components/settings/QBTransferSettings";
import { SettingsSubpanel } from "../../components/settings/SettingsPanels";
import {
  FieldLabel,
  SecretInput,
  SettingsError,
  SettingsLoading,
} from "../../components/settings/SettingsTabCommon";
import { useSettingsAutosave } from "../../components/settings/useSettingsAutosave";
import {
  CapacityCleanupOrder,
  DownloaderSettingsDocumentDocument,
  ServiceConnectionSettingsDocument,
  ServiceConnectionTestCode,
  SetDownloaderSpeedLimitDocumentDocument,
  SettingsConnectionService,
  TestServiceConnectionDocument,
  UpdateDownloaderPolicyDocumentDocument,
  type DownloaderSettingsDocumentQuery,
} from "../../graphql/generated/graphql";
import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import {
  V2SettingsCard,
  V2SettingsRadioCard,
  V2SettingsRow,
  V2SettingsSaveBadge,
  V2SettingsSwitch,
  V2SettingsUnitInput,
} from "./V2SettingsPrimitives";

type Snapshot = DownloaderSettingsDocumentQuery["downloader"];

interface PolicyDraft {
  enabled: boolean;
  afterIngest: boolean;
  capacityEnabled: boolean;
  minFreeGb: string;
  capacityOrder: CapacityCleanupOrder;
  deleteFiles: boolean;
}

/* ── Subpage 12: 下载器 · 连接 (connection) ──────────────────────────── */
function V2DownloaderConnectionPanel() {
  const { t } = useTranslation();
  const [{ data, fetching, error }, refreshSettings] = useQuery({
    query: ServiceConnectionSettingsDocument,
  });
  const [{ fetching: testing }, testConnection] = useMutation(TestServiceConnectionDocument);
  const [testResult, setTestResult] = useState<{ revision: number; code: string } | null>(null);

  const initial = useMemo(
    () => ({
      url: data?.settings.qbittorrent.url ?? "",
      username: data?.settings.qbittorrent.username ?? "",
      password: data?.settings.qbittorrent.password ?? "",
      defaultSavePath: data?.settings.qbittorrent.defaultSavePath ?? "",
      category: data?.settings.qbittorrent.category ?? "",
      tags: data?.settings.qbittorrent.tags ?? "",
    }),
    [data],
  );

  const autosave = useSettingsAutosave("qbittorrent:connection", initial, (value) => ({
    downloader: {
      qbittorrent: {
        url: value.url.trim(),
        username: value.username.trim(),
        password: value.password.trim(),
        default_save_path: value.defaultSavePath.trim(),
        category: value.category.trim(),
        tags: value.tags.trim(),
      },
    },
  }));
  const { value: form, setValue: setForm } = autosave;

  const draft = JSON.stringify(form);
  const currentDraft = useRef({ draft, revision: 0 });
  if (currentDraft.current.draft !== draft) {
    currentDraft.current = { draft, revision: currentDraft.current.revision + 1 };
  }

  useEffect(() => {
    if (!testResult) return;
    const timeout = window.setTimeout(() => setTestResult(null), 5000);
    return () => window.clearTimeout(timeout);
  }, [testResult]);

  const runTest = async () => {
    const sent = currentDraft.current.revision;
    setTestResult(null);
    const result = await testConnection({
      input: {
        service: SettingsConnectionService.Qbittorrent,
        url: form.url,
        username: form.username,
        password: form.password,
      },
    });
    if (currentDraft.current.revision === sent) {
      setTestResult({
        revision: sent,
        code: result.error ? "FAILED" : (result.data?.testServiceConnection.code ?? "FAILED"),
      });
    }
  };

  if (fetching && !data) return <SettingsLoading title="qBittorrent" />;
  if (error && !data) {
    return (
      <SettingsError
        title="qBittorrent"
        error={error}
        onRetry={() => refreshSettings({ requestPolicy: "network-only" })}
      />
    );
  }

  const showTestResult = !testing && testResult?.revision === currentDraft.current.revision;

  return (
    <LoadingContent variant="section" loading={fetching} preserve>
      <div className="v2-sstack">
        <V2SettingsCard
          title="qBittorrent"
          right={<span className="v2-mono v2-scard__tag">WebUI API v2</span>}
        >
          <form className="v2-sform" onSubmit={(event) => event.preventDefault()}>
            <label className="v2-sfield">
              <span className="v2-sfield__label">{t("serviceConnection.url")}</span>
              <input
                className="v2-mono"
                value={form.url}
                placeholder="http://qbittorrent:8080"
                onChange={(event) => setForm((cur) => ({ ...cur, url: event.target.value }))}
              />
            </label>
            <div className="v2-sgrid v2-sgrid--2">
              <label className="v2-sfield">
                <span className="v2-sfield__label">{t("serviceConnection.username")}</span>
                <input
                  className="v2-mono"
                  value={form.username}
                  onChange={(event) =>
                    setForm((cur) => ({ ...cur, username: event.target.value }))
                  }
                />
              </label>
              <div className="v2-sfield">
                <span className="v2-sfield__label">{t("serviceConnection.password")}</span>
                <SecretInput
                  value={form.password}
                  onChange={(password) => setForm((cur) => ({ ...cur, password }))}
                />
              </div>
            </div>
            <div className="v2-stest-row">
              <button
                type="button"
                className="v2-btn v2-btn--primary"
                aria-busy={testing}
                disabled={testing || !form.url.trim()}
                onClick={() => void runTest()}
              >
                {t(testing ? "serviceConnection.testing" : "serviceConnection.test")}
              </button>
              {showTestResult ? (
                <div
                  className={`v2-stest-pill ${
                    testResult.code === ServiceConnectionTestCode.Ok ? "is-ok" : "is-fail"
                  }`}
                  role={testResult.code === ServiceConnectionTestCode.Ok ? "status" : "alert"}
                >
                  <FontAwesomeIcon
                    icon={testResult.code === ServiceConnectionTestCode.Ok ? faCheck : faXmark}
                    aria-hidden="true"
                  />
                  <span>{t(`serviceConnection.results.${testResult.code}`)}</span>
                </div>
              ) : null}
            </div>
          </form>
        </V2SettingsCard>

        <V2SettingsCard
          title={t("settingsLayout.groups.downloads")}
          description={t("settingsLayout.groups.downloadsHelp")}
          right={
            <V2SettingsSaveBadge
              state={autosave.state}
              error={autosave.error}
              retry={autosave.retry}
            />
          }
        >
          <div className="v2-sform">
            <div className="v2-sgrid v2-sgrid--3">
              <label className="v2-sfield">
                <span className="v2-sfield__label">{t("serviceConnection.defaultSavePath")}</span>
                <input
                  className="v2-mono"
                  value={form.defaultSavePath}
                  placeholder="/downloads/moji"
                  onChange={(event) =>
                    setForm((cur) => ({ ...cur, defaultSavePath: event.target.value }))
                  }
                />
              </label>
              <label className="v2-sfield">
                <span className="v2-sfield__label">{t("serviceConnection.defaultCategory")}</span>
                <input
                  className="v2-mono"
                  value={form.category}
                  onChange={(event) =>
                    setForm((cur) => ({ ...cur, category: event.target.value }))
                  }
                />
              </label>
              <label className="v2-sfield">
                <span className="v2-sfield__label">{t("serviceConnection.defaultTags")}</span>
                <input
                  className="v2-mono"
                  value={form.tags}
                  onChange={(event) => setForm((cur) => ({ ...cur, tags: event.target.value }))}
                />
              </label>
            </div>
          </div>
        </V2SettingsCard>
      </div>
    </LoadingContent>
  );
}

/* ── Subpage 13: 下载器 · 限速与队列 (speed) ──────────────────────────── */
function V2SpeedLimitField({ snapshot, upload }: { snapshot: Snapshot; upload: boolean }) {
  const { t } = useTranslation();
  const initial = String(Math.round((upload ? snapshot.uploadLimit : snapshot.downloadLimit) / 1024));
  const [, save] = useMutation(SetDownloaderSpeedLimitDocumentDocument);
  const autosave = useSettingsAutosave(
    upload ? "downloader:upload" : "downloader:download",
    initial,
    (value) => ({ kibPerSecond: value.trim() ? Number(value) : NaN }),
    {
      persist: async (patch) => {
        if (snapshot.stale || !snapshot.storageAvailable) {
          throw new Error(t("downloader.unavailable"));
        }
        const result = await save({ upload, kibPerSecond: patch.kibPerSecond as number });
        if (result.error) throw result.error;
      },
    },
  );

  const num = Number(autosave.value);
  const hint =
    !Number.isFinite(num) || num <= 0
      ? t("v2.settings.unlimitedSpeed")
      : t("v2.settings.approxMiBs", { value: (num / 1024).toFixed(1) });

  return (
    <form className="v2-sfield" onSubmit={(event) => event.preventDefault()}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <span className="v2-sfield__label">
          {t(upload ? "downloader.uploadLimit" : "downloader.downloadLimit")}
        </span>
        <V2SettingsSaveBadge
          state={autosave.state}
          error={autosave.error}
          retry={autosave.retry}
        />
      </div>
      <V2SettingsUnitInput
        value={autosave.value}
        unit={t("v2.settings.unitKiBs")}
        min={0}
        max={10485760}
        step={1}
        required
        onChange={autosave.setValue}
      />
      <span className="v2-mono v2-sfield__hint">{hint}</span>
    </form>
  );
}

/* ── Subpage 14: 下载器 · 自动清理 (cleanup) ──────────────────────────── */
function V2DownloaderCleanupPanel({
  snapshot,
  onSaved,
}: {
  snapshot: Snapshot;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const initial = useMemo<PolicyDraft>(() => {
    const p = snapshot.policy;
    return {
      enabled: p.enabled,
      afterIngest: p.afterIngest,
      capacityEnabled: p.capacityEnabled,
      minFreeGb: String(p.minFreeGb),
      capacityOrder: p.capacityOrder,
      deleteFiles: p.deleteFiles,
    };
  }, [snapshot.policy]);

  const [, save] = useMutation(UpdateDownloaderPolicyDocumentDocument);
  const autosave = useSettingsAutosave(
    "downloader:policy",
    initial,
    (value) => ({
      enabled: value.enabled,
      afterIngest: value.afterIngest,
      capacityEnabled: value.capacityEnabled,
      minFreeGb: value.minFreeGb.trim() ? Number(value.minFreeGb) : NaN,
      capacityOrder: value.capacityOrder,
      deleteFiles: value.deleteFiles,
    }),
    {
      persist: async (patch) => {
        const result = await save({ input: patch });
        if (result.error) throw result.error;
      },
      onSaved,
    },
  );
  const { value: draft, setValue: setDraft } = autosave;
  const patch = (value: Partial<PolicyDraft>) => setDraft((cur) => ({ ...cur, ...value }));

  return (
    <V2SettingsCard
      title={t("downloader.policy")}
      description={t("downloader.policyScope")}
      right={
        <div style={{ display: "inline-flex", alignItems: "center", gap: 12 }}>
          <V2SettingsSaveBadge
            state={autosave.state}
            error={autosave.error}
            retry={autosave.retry}
          />
          <V2SettingsSwitch
            checked={draft.enabled}
            label={t("downloader.enablePolicy")}
            onChange={(enabled) =>
              patch({
                enabled,
                ...(enabled && !draft.afterIngest && !draft.capacityEnabled
                  ? { afterIngest: true }
                  : {}),
              })
            }
          />
        </div>
      }
    >
      {draft.enabled ? (
        <div className="v2-srows">
          {/* Trigger mode 2-card selector */}
          <div className="v2-sform">
            <span className="v2-sfield__label">{t("downloader.cleanupTrigger")}</span>
            <div className="v2-sgrid v2-sgrid--2" role="radiogroup" aria-label={t("downloader.cleanupTrigger")}>
              <V2SettingsRadioCard
                name="v2-cleanup-trigger"
                checked={!draft.capacityEnabled}
                title={t("downloader.cleanupAfterIngest")}
                description={t("downloader.afterIngestHint")}
                onSelect={() => patch({ afterIngest: true, capacityEnabled: false })}
              />
              <V2SettingsRadioCard
                name="v2-cleanup-trigger"
                checked={draft.capacityEnabled}
                title={t("downloader.cleanupCapacity")}
                description={t("downloader.capacityHint")}
                onSelect={() =>
                  patch({ afterIngest: false, capacityEnabled: true, deleteFiles: true })
                }
              />
            </div>
          </div>

          {draft.capacityEnabled ? (
            <div className="v2-sform v2-sform--tinted">
              <div className="v2-sgrid v2-sgrid--2">
                <div className="v2-sfield">
                  <FieldLabel text={t("downloader.minFreeGb")} />
                  <V2SettingsUnitInput
                    value={draft.minFreeGb}
                    unit={t("v2.settings.unitGB")}
                    min={0.1}
                    max={100000000}
                    step="0.1"
                    required
                    onChange={(minFreeGb) => patch({ minFreeGb })}
                  />
                </div>
                <label className="v2-sfield">
                  <FieldLabel
                    text={t("downloader.capacityOrder")}
                    info={t("downloader.capacityOrderHint")}
                  />
                  <select
                    aria-label={t("downloader.capacityOrder")}
                    value={draft.capacityOrder}
                    onChange={(event) =>
                      patch({ capacityOrder: event.target.value as CapacityCleanupOrder })
                    }
                  >
                    {Object.values(CapacityCleanupOrder).map((order) => (
                      <option key={order} value={order}>
                        {t(`downloader.cleanupOrders.${order}`)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          ) : null}

          <div className="v2-sform">
            <V2SettingsRow
              title={t("downloader.policyDeleteFiles")}
              description={t("downloader.copyGuard")}
              control={
                <V2SettingsSwitch
                  checked={draft.deleteFiles}
                  disabled={draft.capacityEnabled}
                  label={t("downloader.policyDeleteFiles")}
                  onChange={(deleteFiles) => patch({ deleteFiles })}
                />
              }
            />
            <div className="v2-sinfo-box">
              <FontAwesomeIcon icon={faCircleInfo} aria-hidden="true" />
              <span>{t("downloader.copyGuard")}</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="v2-sform">
          <p className="v2-snote-strip">{t("downloader.policyHint")}</p>
        </div>
      )}
    </V2SettingsCard>
  );
}

export default function V2DownloaderSettingsTab() {
  const { t } = useTranslation();
  const [{ data, fetching, error }, refresh] = useQuery({
    query: DownloaderSettingsDocumentDocument,
    requestPolicy: "network-only",
  });

  if (fetching && !data) return <SettingsLoading title={t("settings.tabs.downloader")} />;
  if (error && !data) {
    return (
      <div className="v2-sstack">
        <SettingsSubpanel id="connection">
          <V2DownloaderConnectionPanel />
        </SettingsSubpanel>
        <SettingsSubpanel id={["cleanup", "speed"]}>
          <SettingsError
            title={t("settings.tabs.downloader")}
            error={error}
            onRetry={() => refresh({ requestPolicy: "network-only" })}
          />
        </SettingsSubpanel>
      </div>
    );
  }
  if (!data) return null;

  return (
    <LoadingContent variant="section" loading={fetching} preserve>
      <div className="v2-sstack">
        <SettingsSubpanel id="connection">
          <V2DownloaderConnectionPanel />
        </SettingsSubpanel>
        <SettingsSubpanel id="speed">
          <div className="v2-sstack">
            <V2SettingsCard
              title={t("downloader.speedLimits")}
              description={t("downloader.limitHelp")}
            >
              <div className="v2-sform">
                <div className="v2-sgrid v2-sgrid--2">
                  <V2SpeedLimitField snapshot={data.downloader} upload={false} />
                  <V2SpeedLimitField snapshot={data.downloader} upload />
                </div>
              </div>
            </V2SettingsCard>
            {/*
             * Per user requirement: Seeding limits & Torrent queueing MUST preserve
             * QBTransferSettings' native qBittorrent proxy interaction semantics and
             * only adopt v2 visual design tokens via `.v2-qb-proxy-host`.
             */}
            <div className="v2-qb-proxy-host">
              <QBTransferSettings />
            </div>
          </div>
        </SettingsSubpanel>
        <SettingsSubpanel id="cleanup">
          <V2DownloaderCleanupPanel
            snapshot={data.downloader}
            onSaved={() => refresh({ requestPolicy: "network-only", silent: true })}
          />
        </SettingsSubpanel>
      </div>
    </LoadingContent>
  );
}
