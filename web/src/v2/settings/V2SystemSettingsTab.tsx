import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faKey, faPenToSquare, faTrash } from "@fortawesome/free-solid-svg-icons";
import { useMemo, useState } from "react";
import { useOutletContext } from "react-router";
import { useTranslation } from "react-i18next";
import { useMutation } from "urql";
import type { AppOutletContext } from "../../app/AppLayout";
import { ConfirmationDialog } from "../../components/common/ConfirmationDialog";
import { LoadingContent } from "../../components/common/LoadingContent";
import { AccountCredentialsDialog } from "../../components/settings/AccountCredentialsDialog";
import { APIKeyDialog } from "../../components/settings/APIKeyDialog";
import {
  SettingsSubpanel,
  useSettingsPanel,
} from "../../components/settings/SettingsPanels";
import {
  FieldLabel,
  SettingsError,
  SettingsLoading,
} from "../../components/settings/SettingsTabCommon";
import { useSettingsAutosave } from "../../components/settings/useSettingsAutosave";
import { useFragment } from "../../graphql/generated/fragment-masking";
import {
  AccessKeyFieldsFragmentDoc,
  AccessSettingsDocument,
  AccessSettingsFieldsFragmentDoc,
  ClearImageCacheDocumentDocument,
  DeleteApiKeyDocument,
  SystemSettingsTabDocument,
  UpdateAccessOriginsDocument,
  type AccessKeyFieldsFragment,
} from "../../graphql/generated/graphql";
import { useAppTimezone } from "../../hooks/useAppTimezone";
import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import {
  isLocalePreference,
  SUPPORTED_LOCALES,
  type LocalePreference,
} from "../../i18n/locales";
import { logout } from "../../services/auth";
import { describeQueryError } from "../../services/queryError";
import { readStoredUiVersion, switchUiVersion, type UiVersion } from "../../uiVersion";
import { formatBytes, formatDateTime, formatPublishDate } from "../../utils";
import { TIMEZONES } from "../../utils/timezones";
import { V2StatusBadge } from "../components/V2StatusBadge";
import {
  V2SettingsCard,
  V2SettingsRow,
  V2SettingsSaveBadge,
  V2SettingsSwitch,
  V2SettingsUnitInput,
} from "./V2SettingsPrimitives";

interface SystemDraft {
  timezone: string;
  developerMode: boolean;
  language: LocalePreference;
  enabled: boolean;
  maxSizeMb: string;
  retentionDays: string;
}

/* ── Subpage 16: 系统 · 访问控制 (access) ─────────────────────────────── */
function V2AllowedOriginsCard({ origins }: { origins: readonly string[] }) {
  const { t } = useTranslation();
  const [, update] = useMutation(UpdateAccessOriginsDocument);
  const initial = useMemo(() => ({ text: origins.join("\n") }), [origins]);
  const form = useSettingsAutosave(
    "access:origins",
    initial,
    (value) => ({
      origins: [
        ...new Set(
          value.text
            .split("\n")
            .map((v) => v.trim())
            .filter(Boolean),
        ),
      ],
    }),
    {
      persist: async (patch) => {
        const result = await update({ origins: patch.origins as string[] });
        if (result.error) throw result.error;
        if (!result.data) throw new Error(t("settings.autosave.noAcknowledgement"));
      },
    },
  );
  const lineCount = form.value.text
    .split("\n")
    .map((v) => v.trim())
    .filter(Boolean).length;

  return (
    <V2SettingsCard
      title={t("access.origins")}
      description={t("access.originsHelp")}
      right={
        <div style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
          <span className="v2-mono v2-scard__tag">
            {t("v2.settings.originsCount", { count: lineCount })}
          </span>
          <V2SettingsSaveBadge state={form.state} error={form.error} retry={form.retry} />
        </div>
      }
    >
      <div className="v2-sform">
        <textarea
          rows={3}
          className="v2-mono"
          aria-label={t("access.origins")}
          value={form.value.text}
          placeholder="https://stash.example.com"
          spellCheck={false}
          onChange={(e) => form.setValue({ text: e.target.value })}
        />
      </div>
    </V2SettingsCard>
  );
}

function V2AccessSettingsPanel() {
  const { t } = useTranslation();
  const [{ data, fetching, error }, refresh] = useQuery({ query: AccessSettingsDocument });
  const [, remove] = useMutation(DeleteApiKeyDocument);
  const [accountOpen, setAccountOpen] = useState(false);
  const [editingKey, setEditingKey] = useState<AccessKeyFieldsFragment | "new" | null>(null);
  const [deleting, setDeleting] = useState<AccessKeyFieldsFragment | null>(null);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState("");

  const settings = useFragment(AccessSettingsFieldsFragmentDoc, data?.accessSettings);
  const keys = useFragment(AccessKeyFieldsFragmentDoc, settings?.apiKeys ?? []);
  const reload = () => refresh({ requestPolicy: "network-only", silent: true });

  if (!settings && fetching) return <SettingsLoading title={t("access.title")} />;
  if (!settings && error) {
    return <SettingsError title={t("access.title")} error={error} onRetry={() => refresh()} />;
  }
  if (!settings) return null;

  const initials = settings.authenticationEnabled
    ? (settings.username || "AD").slice(0, 2).toUpperCase()
    : "—";

  return (
    <div className="v2-sstack">
      {/* Card 1: Account Credentials Status Bar */}
      <section className="v2-scard v2-saccount-bar">
        <div className="v2-saccount-bar__left">
          <div className="v2-saccount-bar__avatar v2-mono" aria-hidden="true">
            {initials}
          </div>
          <div className="v2-saccount-bar__info">
            <div className="v2-saccount-bar__row">
              <span style={{ fontWeight: 600, fontSize: 13 }}>{t("access.account")}</span>
              <strong className="v2-mono" style={{ fontSize: 13 }}>
                {settings.authenticationEnabled
                  ? settings.username
                  : t("access.accountNotConfigured")}
              </strong>
              <V2StatusBadge
                label={t(
                  settings.authenticationEnabled
                    ? "v2.settings.accountEnabledBadge"
                    : "v2.settings.accountDisabledBadge",
                )}
                tone={settings.authenticationEnabled ? "success" : "neutral"}
              />
            </div>
            <p className="v2-scard__desc">{t("access.apiKeyHelp")}</p>
          </div>
        </div>
        <div className="v2-saccount-bar__actions">
          <button type="button" className="v2-btn v2-btn--sm" onClick={() => setAccountOpen(true)}>
            {t("access.configureAccount")}
          </button>
          {settings.authenticationEnabled ? (
            <button
              type="button"
              className="v2-btn v2-btn--danger v2-btn--sm"
              onClick={() => {
                setFailure("");
                void logout().catch(() => setFailure(t("access.logoutFailed")));
              }}
            >
              {t("access.logout")}
            </button>
          ) : null}
        </div>
      </section>

      {/* Card 2: Allowed CORS Origins */}
      <V2AllowedOriginsCard origins={settings.allowedOrigins} />

      {/* Card 3: API Keys Table */}
      <V2SettingsCard
        title={t("access.apiKey")}
        description={t("access.apiKeyHelp")}
        right={
          <button
            type="button"
            className="v2-btn v2-btn--primary v2-btn--sm"
            disabled={!settings.authenticationEnabled || settings.apiKeys.length >= 100}
            title={
              settings.apiKeys.length >= 100
                ? t("access.keyLimit")
                : !settings.authenticationEnabled
                  ? t("access.apiKeyHelp")
                  : undefined
            }
            onClick={() => setEditingKey("new")}
          >
            <FontAwesomeIcon icon={faKey} aria-hidden="true" />
            <span>{t("access.generateKey")}</span>
          </button>
        }
      >
        {keys.length > 0 ? (
          <div className="v2-table-wrap">
            <table className="v2-table">
              <thead>
                <tr>
                  <th scope="col">{t("access.keyName")}</th>
                  <th scope="col">{t("access.keyValue")}</th>
                  <th scope="col">{t("access.createdAt")}</th>
                  <th scope="col">{t("access.lastUsedAt")}</th>
                  <th scope="col" style={{ textAlign: "right" }}>
                    {t("access.actions")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {keys.map((key) => (
                  <tr key={key.id}>
                    <td style={{ fontWeight: 500 }}>{key.name}</td>
                    <td>
                      <code className="v2-mono v2-skey-mask">{key.maskedKey}</code>
                    </td>
                    <td className="v2-mono" style={{ color: "var(--v2-secondary)", fontSize: 12 }}>
                      <time dateTime={key.createdAt ?? undefined}>
                        {key.createdAt ? formatPublishDate(key.createdAt) : "—"}
                      </time>
                    </td>
                    <td className="v2-mono" style={{ color: "var(--v2-secondary)", fontSize: 12 }}>
                      <time dateTime={key.lastUsedAt ?? undefined}>
                        {key.lastUsedAt ? formatPublishDate(key.lastUsedAt) : "—"}
                      </time>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <div className="v2-site-actions">
                        <button
                          type="button"
                          className="v2-btn v2-btn--sm"
                          aria-label={t("access.renameNamedKey", { name: key.name })}
                          title={t("access.renameKey")}
                          onClick={() => setEditingKey(key)}
                        >
                          <FontAwesomeIcon icon={faPenToSquare} aria-hidden="true" />
                          <span>{t("access.renameKey")}</span>
                        </button>
                        <button
                          type="button"
                          className="v2-btn v2-btn--danger v2-btn--sm"
                          aria-label={t("access.deleteNamedKey", { name: key.name })}
                          title={t("access.deleteKey")}
                          onClick={() => {
                            setFailure("");
                            setDeleting(key);
                          }}
                        >
                          <FontAwesomeIcon icon={faTrash} aria-hidden="true" />
                          <span>{t("access.deleteKey")}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="v2-sempty">{t("access.noKeys")}</div>
        )}
      </V2SettingsCard>

      {failure && !deleting ? (
        <div role="alert" className="v2-salert v2-salert--danger">
          {failure}
        </div>
      ) : null}

      {accountOpen ? (
        <AccountCredentialsDialog
          username={settings.username}
          enabled={settings.authenticationEnabled}
          onClose={() => setAccountOpen(false)}
          onSaved={reload}
        />
      ) : null}
      {editingKey ? (
        <APIKeyDialog
          apiKey={editingKey === "new" ? undefined : editingKey}
          onClose={() => setEditingKey(null)}
          onSaved={reload}
        />
      ) : null}
      {deleting ? (
        <ConfirmationDialog
          title={t("access.deleteKey")}
          confirmLabel={t("access.deleteKey")}
          cancelLabel={t("systemSettings.cancel")}
          pending={pending}
          error={failure || null}
          onConfirm={() => {
            setPending(true);
            setFailure("");
            void remove({ id: deleting.id }).then((result) => {
              setPending(false);
              if (result.error || !result.data?.deleteAPIKey) {
                setFailure(
                  result.error
                    ? describeQueryError(result.error)
                    : t("settings.autosave.noAcknowledgement"),
                );
                return;
              }
              setDeleting(null);
              reload();
            });
          }}
          onCancel={() => {
            if (!pending) {
              setDeleting(null);
              setFailure("");
            }
          }}
        >
          <p>{t("access.deleteKeyHelp", { name: deleting.name })}</p>
        </ConfirmationDialog>
      ) : null}
    </div>
  );
}

/* ── Subpages 15 & 17: 常规 (general) + 图片缓存 (imageCache) ─────────── */
export default function V2SystemSettingsTab() {
  useAppTimezone();
  const { t } = useTranslation();
  const panel = useSettingsPanel();
  const {
    pushToast,
    onDeveloperModeChange,
    onLanguageChange,
    onTimezoneChange,
    localeLoadError,
    retryLocale,
  } = useOutletContext<AppOutletContext>();
  const [{ data, fetching, error }, refresh] = useQuery({ query: SystemSettingsTabDocument });
  const [{ fetching: clearing }, clearImageCache] = useMutation(ClearImageCacheDocumentDocument);

  const [confirming, setConfirming] = useState(false);
  const [clearError, setClearError] = useState<string | null>(null);

  const initial = useMemo<SystemDraft>(
    () => ({
      timezone: data?.settings.system.timezone ?? "auto",
      developerMode: data?.settings.system.developerMode ?? false,
      language: isLocalePreference(data?.settings.system.language)
        ? data.settings.system.language
        : "auto",
      enabled: data?.settings.system.imageCache.enabled ?? true,
      maxSizeMb: String(data?.settings.system.imageCache.maxSizeMb ?? 1024),
      retentionDays: String(data?.settings.system.imageCache.retentionDays ?? 30),
    }),
    [data],
  );

  const autosave = useSettingsAutosave(
    "system",
    initial,
    (value) => ({
      system: {
        timezone: value.timezone,
        language: value.language,
        developer_mode: value.developerMode,
        image_cache: {
          enabled: value.enabled,
          max_size_mb: value.maxSizeMb.trim() ? Number(value.maxSizeMb) : NaN,
          retention_days: value.retentionDays.trim() ? Number(value.retentionDays) : NaN,
        },
      },
    }),
    {
      onSaved: (value, patch) => {
        const system = patch.system as Record<string, unknown>;
        if ("developer_mode" in system) onDeveloperModeChange?.(value.developerMode);
        if ("language" in system) onLanguageChange?.(value.language);
        if ("timezone" in system) {
          onTimezoneChange?.(value.timezone);
          refresh({ requestPolicy: "network-only", silent: true });
        }
      },
    },
  );
  const { value: form, setValue: setForm } = autosave;

  if (panel === "access") return <V2AccessSettingsPanel />;
  if (fetching && !data) return <SettingsLoading title={t("settings.tabs.system")} />;
  if (error && !data) {
    return (
      <SettingsError
        title={t("settings.tabs.system")}
        error={error}
        onRetry={() => refresh({ requestPolicy: "network-only" })}
      />
    );
  }
  const image = data?.settingsStatus.imageCache;

  const clear = async () => {
    const released = Number(image?.usedBytes ?? 0);
    const result = await clearImageCache({});
    if (result.error) {
      setClearError(describeQueryError(result.error));
      return;
    }
    setConfirming(false);
    pushToast(
      "tone-success",
      released
        ? t("systemSettings.clearedBytes", { size: formatBytes(released) })
        : t("systemSettings.cleared"),
    );
    refresh();
  };

  const saveBadge = (
    <V2SettingsSaveBadge state={autosave.state} error={autosave.error} retry={autosave.retry} />
  );

  return (
    <LoadingContent variant="section" loading={fetching} preserve>
      <div className="v2-sstack">
        {/* Subpage 15: General */}
        <SettingsSubpanel id="general">
          <V2SettingsCard title={t("settingsLayout.panels.general")} right={saveBadge}>
            <div className="v2-srows">
              <V2SettingsRow
                title={t("common.language")}
                description={t("systemSettings.languageHelp")}
                htmlFor="v2-system-language"
                control={
                  <select
                    id="v2-system-language"
                    className="v2-select"
                    style={{ width: 220 }}
                    aria-label={t("common.language")}
                    value={form.language}
                    onChange={(event) =>
                      setForm((cur) => ({
                        ...cur,
                        language: event.target.value as LocalePreference,
                      }))
                    }
                  >
                    <option value="auto">{t("common.auto")}</option>
                    {Object.entries(SUPPORTED_LOCALES).map(([value, meta]) => (
                      <option key={value} value={value}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                }
              />
              {localeLoadError ? (
                <div role="alert" className="v2-salert v2-salert--danger v2-salert--inset">
                  <span>{t("localeUi.loadFailed")}</span>
                  <button type="button" className="v2-btn v2-btn--sm" onClick={retryLocale}>
                    {t("localeUi.retry")}
                  </button>
                </div>
              ) : null}

              <V2SettingsRow
                title={t("systemSettings.timezone")}
                htmlFor="v2-system-timezone"
                control={
                  <select
                    id="v2-system-timezone"
                    className="v2-select v2-mono"
                    style={{ width: 220 }}
                    aria-label={t("systemSettings.timezone")}
                    value={form.timezone}
                    onChange={(event) =>
                      setForm((cur) => ({ ...cur, timezone: event.target.value }))
                    }
                  >
                    <option value="auto">
                      {t("systemSettings.timezoneAuto", {
                        timezone: data?.settings.system.systemTimezone ?? "UTC",
                      })}
                    </option>
                    {form.timezone !== "auto" &&
                    !TIMEZONES.some((zone) => zone === form.timezone) ? (
                      <option value={form.timezone}>{form.timezone}</option>
                    ) : null}
                    {TIMEZONES.map((zone) => (
                      <option value={zone} key={zone}>
                        {zone}
                      </option>
                    ))}
                  </select>
                }
              />

              <V2SettingsRow
                title={t("systemSettings.developerMode")}
                description={t("systemSettings.developerModeInfo")}
                control={
                  <V2SettingsSwitch
                    checked={form.developerMode}
                    label={t("systemSettings.developerMode")}
                    onChange={(developerMode) => setForm((cur) => ({ ...cur, developerMode }))}
                  />
                }
              />

              <V2SettingsRow
                title={t("uiVersion.label")}
                description={t("uiVersion.help")}
                htmlFor="v2-system-ui-version"
                control={
                  <select
                    id="v2-system-ui-version"
                    className="v2-select"
                    style={{ width: 220 }}
                    aria-label={t("uiVersion.label")}
                    value={readStoredUiVersion()}
                    onChange={(event) => switchUiVersion(event.target.value as UiVersion)}
                  >
                    <option value="v1">{t("uiVersion.v1")}</option>
                    <option value="v2">{t("uiVersion.v2")}</option>
                  </select>
                }
              />
            </div>
          </V2SettingsCard>
        </SettingsSubpanel>

        {/* Subpage 17: Image cache */}
        <SettingsSubpanel id="imageCache">
          <V2SettingsCard
            title={t("systemSettings.cache")}
            description={t("systemSettings.cacheInfo")}
            right={saveBadge}
          >
            <div className="v2-srows">
              <V2SettingsRow
                title={t("systemSettings.enableCache")}
                description={t("systemSettings.cacheInfo")}
                control={
                  <V2SettingsSwitch
                    checked={form.enabled}
                    label={t("systemSettings.enableCache")}
                    onChange={(enabled) => setForm((cur) => ({ ...cur, enabled }))}
                  />
                }
              />

              <div className="v2-sform">
                <div className="v2-sgrid v2-sgrid--2">
                  <div className="v2-sfield">
                    <FieldLabel
                      text={t("systemSettings.maxSize")}
                      info={t("systemSettings.maxSizeInfo")}
                    />
                    <V2SettingsUnitInput
                      value={form.maxSizeMb}
                      unit="MB"
                      min={64}
                      max={20480}
                      onChange={(maxSizeMb) => setForm((cur) => ({ ...cur, maxSizeMb }))}
                    />
                    <span className="v2-mono v2-sfield__hint">
                      {t("v2.settings.imageCacheSizeRange")}
                    </span>
                  </div>
                  <div className="v2-sfield">
                    <FieldLabel
                      text={t("systemSettings.retention")}
                      info={t("systemSettings.retentionInfo")}
                    />
                    <V2SettingsUnitInput
                      value={form.retentionDays}
                      unit={t("v2.settings.unitDays")}
                      min={1}
                      max={365}
                      onChange={(retentionDays) => setForm((cur) => ({ ...cur, retentionDays }))}
                    />
                    <span className="v2-mono v2-sfield__hint">
                      {t("v2.settings.imageCacheDaysRange")}
                    </span>
                  </div>
                </div>

                {/* Bottom Warm Stone Management Strip */}
                <div className="v2-smanage-strip">
                  <div className="v2-smanage-strip__stats v2-mono">
                    <div className="v2-smanage-strip__item">
                      <span className="v2-smanage-strip__label">
                        {t("v2.settings.imageCacheUsageLabel")}
                      </span>
                      <strong>{formatBytes(Number(image?.usedBytes ?? 0))}</strong>
                    </div>
                    <span className="v2-smanage-strip__sep" aria-hidden="true" />
                    <div className="v2-smanage-strip__item">
                      <span className="v2-smanage-strip__label">
                        {t("v2.settings.imageCacheCountLabel")}
                      </span>
                      <strong>{image?.entryCount ?? 0}</strong>
                    </div>
                    <span className="v2-smanage-strip__sep" aria-hidden="true" />
                    <div className="v2-smanage-strip__item">
                      <span className="v2-smanage-strip__label">
                        {t("v2.settings.imageCacheCleanupLabel")}
                      </span>
                      <span>{formatDateTime(image?.lastCleanupAt, "compact")}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="v2-btn v2-btn--danger v2-btn--sm"
                    disabled={clearing || !image?.entryCount}
                    onClick={() => setConfirming(true)}
                  >
                    {clearing ? t("systemSettings.clearing") : t("systemSettings.clear")}
                  </button>
                </div>

                {image?.lastError ? (
                  <div role="alert" className="v2-salert v2-salert--danger">
                    {image.lastError}
                  </div>
                ) : null}
              </div>
            </div>

            {confirming ? (
              <ConfirmationDialog
                title={t("systemSettings.clearTitle")}
                confirmLabel={t(clearing ? "systemSettings.clearing" : "systemSettings.confirm")}
                cancelLabel={t("systemSettings.cancel")}
                pending={clearing}
                error={clearError}
                onConfirm={() => {
                  setClearError(null);
                  void clear();
                }}
                onCancel={() => {
                  setConfirming(false);
                  setClearError(null);
                }}
              >
                <p>
                  {t("systemSettings.clearDescription", {
                    count: image?.entryCount ?? 0,
                    size: formatBytes(Number(image?.usedBytes ?? 0)),
                  })}
                </p>
              </ConfirmationDialog>
            ) : null}
          </V2SettingsCard>
        </SettingsSubpanel>
      </div>
    </LoadingContent>
  );
}
