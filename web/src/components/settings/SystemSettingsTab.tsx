import { LoadingContent } from "../common/LoadingContent";
import { useAppTimezone } from "../../hooks/useAppTimezone";
import { TIMEZONES } from "../../utils/timezones";
import { SettingsSubpanel, useSettingsPanel } from "./SettingsPanels";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useOutletContext } from "react-router";
import { useMutation } from "urql";
import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import type { AppOutletContext } from "../../app/AppLayout";
import { ClearImageCacheDocumentDocument, SystemSettingsTabDocument } from "../../graphql/generated/graphql";
import { SUPPORTED_LOCALES, isLocalePreference, type LocalePreference } from "../../i18n/locales";
import { describeQueryError } from "../../services/queryError";
import { formatBytes, formatDateTime } from "../../utils";
import { ConfirmationDialog } from "../common/ConfirmationDialog";
import { useSettingsAutosave } from "./useSettingsAutosave";
import { FieldLabel, SettingsCard, SettingsSaveStatus, SettingsError, SettingsLoading } from "./SettingsTabCommon";
import { readStoredUiVersion, switchUiVersion, type UiVersion } from "../../uiVersion";
import "../../styles/settings-system.scss";
import AccessSettingsPanel from "./AccessSettingsPanel";

interface SystemDraft { timezone: string; developerMode: boolean; language: LocalePreference; enabled: boolean; maxSizeMb: string; retentionDays: string }

export default function SystemSettingsTab() {
  useAppTimezone();
  const { t } = useTranslation();
  const panel = useSettingsPanel();
  const { pushToast, onDeveloperModeChange, onLanguageChange, onTimezoneChange, localeLoadError, retryLocale } = useOutletContext<AppOutletContext>();
  const [{ data, fetching, error }, refresh] = useQuery({ query: SystemSettingsTabDocument });
  const [{ fetching: clearing }, clearImageCache] = useMutation(ClearImageCacheDocumentDocument);

  const [confirming, setConfirming] = useState(false);
  const [clearError, setClearError] = useState<string | null>(null);

  const initial = useMemo<SystemDraft>(() => ({ timezone: data?.settings.system.timezone ?? "auto", developerMode: data?.settings.system.developerMode ?? false, language: isLocalePreference(data?.settings.system.language) ? data.settings.system.language : "auto", enabled: data?.settings.system.imageCache.enabled ?? true, maxSizeMb: String(data?.settings.system.imageCache.maxSizeMb ?? 1024), retentionDays: String(data?.settings.system.imageCache.retentionDays ?? 30) }), [data]);
  const autosave = useSettingsAutosave("system", initial, value => ({system:{
    timezone:value.timezone,language:value.language,developer_mode:value.developerMode,
    image_cache:{enabled:value.enabled,max_size_mb:value.maxSizeMb.trim() ? Number(value.maxSizeMb) : NaN,retention_days:value.retentionDays.trim() ? Number(value.retentionDays) : NaN}
  }}), {onSaved:(value, patch)=>{
    const system = patch.system as Record<string,unknown>;
    if ("developer_mode" in system) onDeveloperModeChange?.(value.developerMode);
    if ("language" in system) onLanguageChange?.(value.language);
    if ("timezone" in system) {
      onTimezoneChange?.(value.timezone);
      refresh({ requestPolicy: "network-only", silent: true });
    }
  }});
  const {value:form,setValue:setForm}=autosave;


  if (panel === "access") return <AccessSettingsPanel />;
  if (fetching && !data) return <SettingsLoading title={t("settings.tabs.system")} />;
  if (error && !data) return <SettingsError title={t("settings.tabs.system")} error={error} onRetry={() => refresh({ requestPolicy: "network-only" })} />;
  const image = data?.settingsStatus.imageCache;

  const clear = async () => {
    const released = Number(image?.usedBytes ?? 0);
    const result = await clearImageCache({});
    if (result.error) { setClearError(describeQueryError(result.error)); return; }
    setConfirming(false); pushToast("tone-success", released ? t("systemSettings.clearedBytes", { size: formatBytes(released) }) : t("systemSettings.cleared"));
    refresh();
  };

  return <LoadingContent variant="section" loading={fetching} preserve><SettingsCard title={t(panel ? `settingsLayout.panels.${panel}` : "settings.tabs.system")}><form className="settings-form" onSubmit={event => event.preventDefault()}>
    <SettingsSubpanel id="general">
    <label className="settings-field"><FieldLabel text={t("common.language")} /><select aria-label={t("common.language")} aria-describedby="system-language-help" value={form.language} onChange={event => setForm(current => ({...current,language:event.target.value as LocalePreference}))}><option value="auto">{t("common.auto")}</option>{Object.entries(SUPPORTED_LOCALES).map(([value,meta]) => <option key={value} value={value}>{meta.label}</option>)}</select><small id="system-language-help">{t("systemSettings.languageHelp")}</small></label>
    <label className="settings-field"><FieldLabel text={t("systemSettings.timezone")} /><select aria-label={t("systemSettings.timezone")} value={form.timezone} onChange={event => setForm(current => ({...current,timezone:event.target.value}))}>
      <option value="auto">{t("systemSettings.timezoneAuto", { timezone: data?.settings.system.systemTimezone ?? "UTC" })}</option>
      {form.timezone !== "auto" && !TIMEZONES.some(zone => zone === form.timezone) ? <option value={form.timezone}>{form.timezone}</option> : null}
      {TIMEZONES.map(zone => <option value={zone} key={zone}>{zone}</option>)}
    </select></label>
    {localeLoadError ? <p className="settings-feedback tone-danger" role="alert">{t("localeUi.loadFailed")} <button type="button" onClick={retryLocale}>{t("localeUi.retry")}</button></p> : null}
    <div className="settings-field"><label className="switch-row image-cache-switch developer-mode-switch"><FieldLabel text={t("systemSettings.developerMode")} info={t("systemSettings.developerModeInfo")} /><span className="switch"><input role="switch" type="checkbox" aria-checked={form.developerMode} checked={form.developerMode} aria-label={t("systemSettings.developerMode")} onChange={(event) => setForm((current) => ({ ...current, developerMode: event.target.checked }))} /><span className="switch__track" aria-hidden="true" /><span className="switch__thumb" aria-hidden="true" /></span></label></div>
    <label className="settings-field">
      <FieldLabel text={t("uiVersion.label")} />
      <select
        aria-label={t("uiVersion.label")}
        aria-describedby="system-ui-version-help"
        value={readStoredUiVersion()}
        onChange={(event) => switchUiVersion(event.target.value as UiVersion)}
      >
        <option value="v1">{t("uiVersion.v1")}</option>
        <option value="v2">{t("uiVersion.v2")}</option>
      </select>
      <small id="system-ui-version-help">{t("uiVersion.help")}</small>
    </label>

    </SettingsSubpanel>
    <SettingsSubpanel id="imageCache">
    <div className="settings-field"><label className="switch-row image-cache-switch"><FieldLabel text={t("systemSettings.enableCache")} info={t("systemSettings.cacheInfo")} /><span className="switch" role="switch" aria-checked={form.enabled}><input type="checkbox" checked={form.enabled} aria-label={t("systemSettings.enableCache")} onChange={(event) => setForm((current) => ({ ...current, enabled: event.target.checked }))} /><span className="switch__track" aria-hidden="true" /><span className="switch__thumb" aria-hidden="true" /></span></label></div>
    <div className="image-cache-config">
      <label className="settings-field"><FieldLabel text={t("systemSettings.maxSize")} info={t("systemSettings.maxSizeInfo")} /><input type="number" min="64" max="20480" value={form.maxSizeMb} onChange={(event) => setForm((current) => ({ ...current, maxSizeMb: event.target.value }))} /></label>
      <label className="settings-field"><FieldLabel text={t("systemSettings.retention")} info={t("systemSettings.retentionInfo")} /><input type="number" min="1" max="365" value={form.retentionDays} onChange={(event) => setForm((current) => ({ ...current, retentionDays: event.target.value }))} /></label>
    </div>
    <div className="image-cache-management"><div><div className="settings-meta"><span>{t("systemSettings.usage", { size: formatBytes(Number(image?.usedBytes ?? 0)) })}</span><span>{t("systemSettings.images", { count: image?.entryCount ?? 0 })}</span><span>{t("systemSettings.cleanup", { time: formatDateTime(image?.lastCleanupAt) })}</span></div></div><button type="button" className="image-cache-management__clear" disabled={clearing || !image?.entryCount} onClick={() => setConfirming(true)}>{clearing ? t("systemSettings.clearing") : t("systemSettings.clear")}</button></div>
    {confirming ? <ConfirmationDialog title={t("systemSettings.clearTitle")} confirmLabel={t(clearing ? "systemSettings.clearing" : "systemSettings.confirm")} cancelLabel={t("systemSettings.cancel")} pending={clearing} error={clearError} onConfirm={() => { setClearError(null); void clear(); }} onCancel={() => { setConfirming(false); setClearError(null); }}>
      <p>{t("systemSettings.clearDescription", { count: image?.entryCount ?? 0, size: formatBytes(Number(image?.usedBytes ?? 0)) })}</p>
    </ConfirmationDialog> : null}
    {image?.lastError ? <p className="settings-feedback tone-danger">{image.lastError}</p> : null}
    </SettingsSubpanel>
    <SettingsSaveStatus {...autosave} />
  </form></SettingsCard></LoadingContent>;
}
