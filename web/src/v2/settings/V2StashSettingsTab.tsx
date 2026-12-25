import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowDown,
  faArrowRightArrowLeft,
  faArrowUp,
  faCheck,
  faGripVertical,
  faRotate,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext } from "react-router";
import { useTranslation } from "react-i18next";
import { useMutation } from "urql";
import type { AppOutletContext } from "../../app/AppLayout";
import { ConfirmationDialog } from "../../components/common/ConfirmationDialog";
import { LoadingContent } from "../../components/common/LoadingContent";
import { LoadingIndicator } from "../../components/common/LoadingIndicator";
import { SettingsSubpanel } from "../../components/settings/SettingsPanels";
import {
  FieldLabel,
  SecretInput,
  SettingsError,
  SettingsLoading,
} from "../../components/settings/SettingsTabCommon";
import { useSettingsAutosave } from "../../components/settings/useSettingsAutosave";
import {
  ClearStashBoxDataCacheDocumentDocument,
  LibraryDeliverySettingsDocument,
  RefreshStashBoxesDocument,
  ServiceConnectionSettingsDocument,
  ServiceConnectionTestCode,
  SettingsConnectionService,
  SettingsPolicySectionDocument,
  SystemSettingsTabDocument,
  TestServiceConnectionDocument,
  type RefreshStashBoxesMutation,
} from "../../graphql/generated/graphql";
import { useAppTimezone } from "../../hooks/useAppTimezone";
import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import { describeQueryError } from "../../services/queryError";
import { formatBytes, formatDateTime } from "../../utils";
import { V2StatusBadge } from "../components/V2StatusBadge";
import {
  V2SettingsCard,
  V2SettingsMetricStrip,
  V2SettingsRow,
  V2SettingsSaveBadge,
  V2SettingsSegmented,
  V2SettingsSwitch,
  V2SettingsUnitInput,
} from "./V2SettingsPrimitives";

/* ── Subpage 5: Stash 连接 (connection) ───────────────────────────────── */
function V2StashConnectionPanel() {
  const { t } = useTranslation();
  const [{ data, fetching, error }, refreshSettings] = useQuery({
    query: ServiceConnectionSettingsDocument,
  });
  const [{ fetching: testing }, testConnection] = useMutation(TestServiceConnectionDocument);
  const [testResult, setTestResult] = useState<{ revision: number; code: string } | null>(null);

  const initial = useMemo(
    () => ({
      url: data?.settings.stash.url ?? "",
      apiKey: data?.settings.stash.apiKey ?? "",
    }),
    [data],
  );
  const autosave = useSettingsAutosave("stash:connection", initial, (value) => ({
    stash: {
      connection: {
        url: value.url.trim(),
        api_key: value.apiKey.trim(),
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
        service: SettingsConnectionService.Stash,
        url: form.url,
        apiKey: form.apiKey,
      },
    });
    if (currentDraft.current.revision === sent) {
      setTestResult({
        revision: sent,
        code: result.error ? "FAILED" : (result.data?.testServiceConnection.code ?? "FAILED"),
      });
    }
  };

  if (fetching && !data) return <SettingsLoading title="Stash" />;
  if (error && !data) {
    return (
      <SettingsError
        title="Stash"
        error={error}
        onRetry={() => refreshSettings({ requestPolicy: "network-only" })}
      />
    );
  }

  const showTestResult = !testing && testResult?.revision === currentDraft.current.revision;

  return (
    <LoadingContent variant="section" loading={fetching} preserve>
      <V2SettingsCard
        title="Stash"
        description={t("v2.settings.stashEndpointHint")}
        right={<span className="v2-mono v2-scard__tag">GraphQL Endpoint</span>}
        footer={
          <V2SettingsSaveBadge
            state={autosave.state}
            error={autosave.error}
            retry={autosave.retry}
          />
        }
      >
        <form className="v2-sform" onSubmit={(event) => event.preventDefault()}>
          <label className="v2-sfield">
            <span className="v2-sfield__label">{t("serviceConnection.url")}</span>
            <input
              className="v2-mono"
              value={form.url}
              placeholder="http://stash:9999"
              onChange={(event) => setForm((cur) => ({ ...cur, url: event.target.value }))}
            />
          </label>
          <div className="v2-sfield">
            <span className="v2-sfield__label">{t("serviceConnection.apiKey")}</span>
            <SecretInput
              value={form.apiKey}
              onChange={(apiKey) => setForm((cur) => ({ ...cur, apiKey }))}
            />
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
    </LoadingContent>
  );
}

/* ── Subpage 6: 媒体交付与路径映射 (delivery) ─────────────────────────── */
function V2StashDeliveryPanel() {
  const { t } = useTranslation();
  const [{ data, fetching, error }, refresh] = useQuery({
    query: LibraryDeliverySettingsDocument,
  });

  const initial = useMemo(
    () => ({
      keepSubtitles: data?.settings.delivery.keepSubtitles ?? false,
      generateTranscodes: data?.settings.delivery.generateTranscodes ?? false,
      qbRoot: data?.settings.delivery.downloads.qbRoot ?? "",
      mojiDownloadsRoot: data?.settings.delivery.downloads.mojiRoot ?? "",
      mojiLibraryRoot: data?.settings.delivery.library.mojiRoot ?? "",
      stashRoot: data?.settings.delivery.library.stashRoot ?? "",
      transferAction: data?.settings.delivery.transfer.action ?? "COPY",
    }),
    [data],
  );

  const autosave = useSettingsAutosave("stash:delivery", initial, (value) => ({
    stash: {
      ingest: {
        keep_subtitles: value.keepSubtitles,
        generate_transcodes: value.generateTranscodes,
        downloads: {
          qb_root: value.qbRoot.trim(),
          moji_root: value.mojiDownloadsRoot.trim(),
        },
        library: {
          moji_root: value.mojiLibraryRoot.trim(),
          stash_root: value.stashRoot.trim(),
        },
        transfer: { action: value.transferAction },
      },
    },
  }));
  const { value: form, setValue: setForm } = autosave;

  if (fetching && !data) return <SettingsLoading title={t("libraryDelivery.title")} />;
  if (error && !data) {
    return (
      <SettingsError
        title={t("libraryDelivery.title")}
        error={error}
        onRetry={() => refresh({ requestPolicy: "network-only" })}
      />
    );
  }

  const libraries = data?.settingsStatus.stashLibraries ?? [];
  const mojiLibTrim = form.mojiLibraryRoot.trim().replace(/\/+$/, "");
  const stashRootTrim = form.stashRoot.trim().replace(/\/+$/, "");

  return (
    <LoadingContent variant="section" loading={fetching} preserve>
      <div className="v2-sstack">
        {/* Card 1: Processing & Delivery Strategy */}
        <V2SettingsCard
          title={t("settingsLayout.groups.processing")}
          right={
            <V2SettingsSaveBadge
              state={autosave.state}
              error={autosave.error}
              retry={autosave.retry}
            />
          }
        >
          <div className="v2-srows">
            <V2SettingsRow
              title={t("libraryDelivery.action")}
              description={t("libraryDelivery.actionInfo")}
              control={
                <V2SettingsSegmented
                  value={form.transferAction === "MOVE" ? "MOVE" : "COPY"}
                  ariaLabel={t("libraryDelivery.action")}
                  options={[
                    { value: "COPY", label: t("libraryDelivery.copy") },
                    { value: "MOVE", label: t("libraryDelivery.move") },
                  ]}
                  onChange={(transferAction) => setForm((cur) => ({ ...cur, transferAction }))}
                />
              }
            />
            <V2SettingsRow
              title={t("libraryDelivery.generateTranscodes")}
              description={t("libraryDelivery.generateTranscodesInfo")}
              control={
                <V2SettingsSwitch
                  checked={form.generateTranscodes}
                  label={t("libraryDelivery.generateTranscodes")}
                  onChange={(generateTranscodes) =>
                    setForm((cur) => ({ ...cur, generateTranscodes }))
                  }
                />
              }
            />
            <V2SettingsRow
              title={t("mediaFiles.keepSubtitles")}
              description={t("mediaFiles.keepSubtitlesInfo")}
              control={
                <V2SettingsSwitch
                  checked={form.keepSubtitles}
                  label={t("mediaFiles.keepSubtitles")}
                  onChange={(keepSubtitles) => setForm((cur) => ({ ...cur, keepSubtitles }))}
                />
              }
            />
          </div>
        </V2SettingsCard>

        {/* Card 2: Download Path Mapping */}
        <V2SettingsCard
          title={t("settingsLayout.groups.downloadMapping")}
          description={t("settingsLayout.groups.downloadMappingHelp")}
        >
          <div className="v2-sform">
            <div className="v2-spath-pair">
              <label className="v2-sfield">
                <span className="v2-sfield__label">{t("libraryDelivery.qbRoot")}</span>
                <input
                  className="v2-mono"
                  value={form.qbRoot}
                  placeholder="/downloads"
                  onChange={(event) => setForm((cur) => ({ ...cur, qbRoot: event.target.value }))}
                />
              </label>
              <span className="v2-spath-pair__arrow" aria-hidden="true">
                <FontAwesomeIcon icon={faArrowRightArrowLeft} />
              </span>
              <label className="v2-sfield">
                <span className="v2-sfield__label">{t("libraryDelivery.mojiDownloadRoot")}</span>
                <input
                  className="v2-mono"
                  value={form.mojiDownloadsRoot}
                  placeholder="/mnt/downloads"
                  onChange={(event) =>
                    setForm((cur) => ({ ...cur, mojiDownloadsRoot: event.target.value }))
                  }
                />
              </label>
            </div>
          </div>
        </V2SettingsCard>

        {/* Card 3: Library Path Mapping */}
        <V2SettingsCard
          title={t("settingsLayout.groups.libraryMapping")}
          right={
            <button
              type="button"
              className="v2-btn v2-btn--sm"
              disabled={fetching}
              onClick={() => refresh({ requestPolicy: "network-only" })}
            >
              <FontAwesomeIcon icon={faRotate} aria-hidden="true" />
              <span>{t("v2.settings.refreshStashRoots")}</span>
            </button>
          }
        >
          <div className="v2-sform">
            <div className="v2-spath-pair">
              <label className="v2-sfield">
                <span className="v2-sfield__label">{t("libraryDelivery.mojiLibraryRoot")}</span>
                <input
                  className="v2-mono"
                  value={form.mojiLibraryRoot}
                  placeholder="/mnt/library"
                  onChange={(event) =>
                    setForm((cur) => ({ ...cur, mojiLibraryRoot: event.target.value }))
                  }
                />
              </label>
              <span className="v2-spath-pair__arrow" aria-hidden="true">
                <FontAwesomeIcon icon={faArrowRightArrowLeft} />
              </span>
              <label className="v2-sfield">
                <span className="v2-sfield__label">{t("libraryDelivery.stashRoot")}</span>
                <select
                  className="v2-mono"
                  value={form.stashRoot}
                  onChange={(event) =>
                    setForm((cur) => ({ ...cur, stashRoot: event.target.value }))
                  }
                >
                  <option value="">
                    {libraries.length
                      ? t("libraryDelivery.selectStashRoot")
                      : t("libraryDelivery.noStashRoot")}
                  </option>
                  {form.stashRoot && !libraries.some((item) => item.path === form.stashRoot) ? (
                    <option value={form.stashRoot}>{form.stashRoot}</option>
                  ) : null}
                  {libraries.map((item) => (
                    <option key={item.path} value={item.path}>
                      {item.path}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {mojiLibTrim && stashRootTrim ? (
              <div className="v2-spreview v2-mono">
                {t("v2.settings.mappingPreview", {
                  from: `${mojiLibTrim}/CODE-001/CODE-001.mp4`,
                  to: `${stashRootTrim}/CODE-001/CODE-001.mp4`,
                })}
              </div>
            ) : null}
            {data?.settingsStatus.stashLibrariesLoadError ? (
              <div role="alert" className="v2-salert v2-salert--danger">
                {data.settingsStatus.stashLibrariesLoadError}
              </div>
            ) : null}
          </div>
        </V2SettingsCard>
      </div>
    </LoadingContent>
  );
}

/* ── Subpage 7: 元数据与缓存 (metadata) ───────────────────────────────── */
function V2StashMetadataPriorityCard() {
  const { t } = useTranslation();
  const { pushToast } = useOutletContext<AppOutletContext>();
  const [{ data, fetching, error }, refresh] = useQuery({
    query: SettingsPolicySectionDocument,
  });
  const [{ fetching: refreshingBoxes }, refreshBoxesMutation] =
    useMutation<RefreshStashBoxesMutation>(RefreshStashBoxesDocument);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const initial = useMemo(
    () => ({ endpoints: [...(data?.settings.policies.stashBoxEndpoints ?? [])] }),
    [data],
  );
  const autosave = useSettingsAutosave("metadata:policies", initial, (value) => ({
    stash: { metadata_priority: value.endpoints },
  }));

  if (fetching && !data) return <SettingsLoading title={t("metadataSources.title")} />;
  if (error && !data) {
    return (
      <SettingsError
        title={t("metadataSources.title")}
        error={error}
        onRetry={() => refresh({ requestPolicy: "network-only" })}
      />
    );
  }
  if (!data) return null;

  const stashBoxes = data.settingsStatus.metadataSources.stashBoxes ?? [];
  const loaded = data.settingsStatus.metadataSources.stashBoxesLoaded;
  const loadError = data.settingsStatus.metadataSources.stashBoxesLoadError;
  const byEndpoint = new Map(stashBoxes.map((box) => [box.endpoint, box]));
  const display: { endpoint: string; box: (typeof stashBoxes)[number] | null }[] = [];
  const used = new Set<string>();
  for (const endpoint of autosave.value.endpoints) {
    display.push({ endpoint, box: byEndpoint.get(endpoint) ?? null });
    used.add(endpoint);
  }
  for (const box of stashBoxes) {
    if (!used.has(box.endpoint)) display.push({ endpoint: box.endpoint, box });
  }

  const move = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= display.length || to >= display.length) return;
    const next = display.map((item) => item.endpoint);
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    autosave.setValue({ endpoints: next });
  };

  const handleRefreshBoxes = async () => {
    const result = await refreshBoxesMutation({});
    if (result.error) {
      pushToast(
        "tone-danger",
        t("metadataSources.loadFailed", { error: describeQueryError(result.error) }),
      );
      return;
    }
    pushToast("tone-success", t("metadataSources.refresh"));
    await refresh({ requestPolicy: "network-only" });
  };

  return (
    <V2SettingsCard
      title={t("metadataSources.title")}
      description={t("metadataSources.detail")}
      right={
        <div style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
          <V2SettingsSaveBadge
            state={autosave.state}
            error={autosave.error}
            retry={autosave.retry}
          />
          <button
            type="button"
            className="v2-btn v2-btn--sm"
            disabled={refreshingBoxes}
            onClick={() => void handleRefreshBoxes()}
          >
            <FontAwesomeIcon icon={faRotate} spin={refreshingBoxes} aria-hidden="true" />
            <span>
              {refreshingBoxes ? t("metadataSources.refreshing") : t("metadataSources.refresh")}
            </span>
          </button>
        </div>
      }
    >
      <div className="v2-sform">
        {!loaded ? (
          <LoadingIndicator variant="section" label={t("metadataSources.loading")} />
        ) : display.length === 0 ? (
          <div className="v2-salert v2-salert--danger">
            <div>
              <strong>{t("metadataSources.empty")}</strong>
              <p style={{ margin: "4px 0 0" }}>{t("metadataSources.emptyDetail")}</p>
              {loadError ? (
                <p style={{ margin: "4px 0 0" }}>
                  {t("metadataSources.loadFailed", { error: loadError })}
                </p>
              ) : null}
            </div>
          </div>
        ) : (
          <ul className="v2-spriority-list">
            {display.map((item, index) => (
              <li
                key={item.endpoint}
                className={`v2-spriority-item${draggedIndex === index ? " is-dragging" : ""}${
                  dragOverIndex === index ? " is-drop-target" : ""
                }`}
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", String(index));
                  setDraggedIndex(index);
                }}
                onDragOver={(event) => {
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                  setDragOverIndex(index);
                }}
                onDragLeave={() => {
                  if (dragOverIndex === index) setDragOverIndex(null);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  const from = Number.parseInt(event.dataTransfer.getData("text/plain"), 10);
                  move(Number.isNaN(from) ? (draggedIndex ?? -1) : from, index);
                  setDraggedIndex(null);
                  setDragOverIndex(null);
                }}
                onDragEnd={() => {
                  setDraggedIndex(null);
                  setDragOverIndex(null);
                }}
              >
                <div className="v2-spriority-item__left">
                  <span
                    className="v2-site-drag"
                    aria-hidden="true"
                    title={t("metadataSources.drag")}
                  >
                    <FontAwesomeIcon icon={faGripVertical} />
                  </span>
                  <V2StatusBadge
                    label={`#${index + 1}`}
                    tone={index === 0 ? "accent" : "neutral"}
                  />
                  <div className="v2-spriority-item__meta">
                    <div className="v2-spriority-item__name-row">
                      <strong>{item.box?.name || item.endpoint}</strong>
                      <V2StatusBadge
                        label={t(
                          item.box?.apiKeyConfigured
                            ? "metadataSources.keyReady"
                            : "metadataSources.keyMissing",
                        )}
                        tone={item.box?.apiKeyConfigured ? "success" : "warning"}
                      />
                    </div>
                    <span className="v2-mono v2-spriority-item__url">{item.endpoint}</span>
                  </div>
                </div>
                <div className="v2-spriority-item__actions">
                  <button
                    type="button"
                    className="v2-btn v2-btn--sm"
                    disabled={index === 0}
                    aria-label={t("settings.moveUp")}
                    onClick={() => move(index, index - 1)}
                  >
                    <FontAwesomeIcon icon={faArrowUp} aria-hidden="true" />
                    <span>{t("settings.moveUp")}</span>
                  </button>
                  <button
                    type="button"
                    className="v2-btn v2-btn--sm"
                    disabled={index === display.length - 1}
                    aria-label={t("settings.moveDown")}
                    onClick={() => move(index, index + 1)}
                  >
                    <FontAwesomeIcon icon={faArrowDown} aria-hidden="true" />
                    <span>{t("settings.moveDown")}</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </V2SettingsCard>
  );
}

function V2StashBoxCacheCard() {
  useAppTimezone();
  const { t } = useTranslation();
  const { pushToast } = useOutletContext<AppOutletContext>();
  const [{ data, fetching, error }, refresh] = useQuery({ query: SystemSettingsTabDocument });
  const [{ fetching: clearing }, clear] = useMutation(ClearStashBoxDataCacheDocumentDocument);
  const initial = useMemo(
    () => String(data?.settings.system.stashBoxDataCache.ttlHours ?? 24),
    [data],
  );
  const autosave = useSettingsAutosave("stash:cache", initial, (value) => ({
    stash: { data_cache: { ttl_hours: value.trim() ? Number(value) : NaN } },
  }));
  const [confirming, setConfirming] = useState(false);
  const [clearError, setClearError] = useState<string | null>(null);

  if (fetching && !data) return <SettingsLoading title={t("stashBoxCacheUi.title")} />;
  if (error && !data) {
    return (
      <SettingsError
        title={t("stashBoxCacheUi.title")}
        error={error}
        onRetry={() => refresh({ requestPolicy: "network-only" })}
      />
    );
  }
  const cache = data?.settingsStatus.stashBoxDataCache;

  const clearCache = async () => {
    const result = await clear({});
    if (result.error) {
      setClearError(describeQueryError(result.error));
      return;
    }
    setConfirming(false);
    pushToast("tone-success", t("stashBoxCacheUi.cleared"));
    refresh({ requestPolicy: "network-only" });
  };

  return (
    <LoadingContent variant="section" loading={fetching} preserve>
      <V2SettingsCard
        title={t("stashBoxCacheUi.title")}
        right={
          <V2SettingsSaveBadge
            state={autosave.state}
            error={autosave.error}
            retry={autosave.retry}
          />
        }
      >
        <div className="v2-sform">
          <div className="v2-scache-head-row">
            <div className="v2-sfield" style={{ maxWidth: 260 }}>
              <FieldLabel text={t("stashBoxCacheUi.ttl")} info={t("stashBoxCacheUi.ttlInfo")} />
              <V2SettingsUnitInput
                value={autosave.value}
                unit={t("v2.settings.unitHours")}
                min={12}
                max={360}
                required
                onChange={autosave.setValue}
              />
            </div>
            <button
              type="button"
              className="v2-btn v2-btn--danger"
              disabled={clearing || (!cache?.sceneCount && !cache?.performerCount)}
              onClick={() => setConfirming(true)}
            >
              {t(clearing ? "systemSettings.clearing" : "stashBoxCacheUi.clear")}
            </button>
          </div>

          <div className="v2-smetrics-box">
            <V2SettingsMetricStrip
              columns={4}
              items={[
                {
                  label: t("v2.settings.stashCacheSizeMetric"),
                  value: formatBytes(Number(cache?.usedBytes ?? 0)),
                },
                {
                  label: t("v2.settings.stashCacheScenesMetric"),
                  value: cache?.sceneCount ?? 0,
                },
                {
                  label: t("v2.settings.stashCachePerformersMetric"),
                  value: cache?.performerCount ?? 0,
                },
                {
                  label: t("v2.settings.stashCacheCleanupMetric"),
                  value: formatDateTime(cache?.lastCleanupAt, "compact"),
                },
              ]}
            />
          </div>

          {cache?.lastError ? (
            <div role="alert" className="v2-salert v2-salert--danger">
              {cache.lastError}
            </div>
          ) : null}
        </div>

        {confirming ? (
          <ConfirmationDialog
            title={t("stashBoxCacheUi.clearTitle")}
            confirmLabel={t(clearing ? "systemSettings.clearing" : "systemSettings.confirm")}
            cancelLabel={t("systemSettings.cancel")}
            pending={clearing}
            error={clearError}
            onConfirm={() => {
              setClearError(null);
              void clearCache();
            }}
            onCancel={() => {
              setConfirming(false);
              setClearError(null);
            }}
          >
            <p>{t("stashBoxCacheUi.clearDescription")}</p>
          </ConfirmationDialog>
        ) : null}
      </V2SettingsCard>
    </LoadingContent>
  );
}

export default function V2StashSettingsTab() {
  return (
    <div className="v2-sstack">
      <SettingsSubpanel id="connection">
        <V2StashConnectionPanel />
      </SettingsSubpanel>
      <SettingsSubpanel id="delivery">
        <V2StashDeliveryPanel />
      </SettingsSubpanel>
      <SettingsSubpanel id="metadata">
        <div className="v2-sstack">
          <V2StashMetadataPriorityCard />
          <V2StashBoxCacheCard />
        </div>
      </SettingsSubpanel>
    </div>
  );
}
