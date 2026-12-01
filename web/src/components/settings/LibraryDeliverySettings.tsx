import { LoadingContent } from "../common/LoadingContent";
import { SettingsGroup } from "./SettingsPanels";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import { LibraryDeliverySettingsDocument } from "../../graphql/generated/graphql";
import { useSettingsAutosave } from "./useSettingsAutosave";
import { FieldLabel, SettingsCard, SettingsSaveStatus, SettingsError, SettingsLoading } from "./SettingsTabCommon";
import "../../styles/settings-system.scss";

interface LibraryDeliveryDraft { keepSubtitles: boolean; generateTranscodes: boolean; qbRoot: string; mojiDownloadsRoot: string; mojiLibraryRoot: string; stashRoot: string; transferAction: string }

export default function LibraryDeliverySettings() {
  const { t } = useTranslation();
  const [{ data, fetching, error }, refresh] = useQuery({ query: LibraryDeliverySettingsDocument });
  const initial = useMemo<LibraryDeliveryDraft>(() => ({
    keepSubtitles: data?.settings.delivery.keepSubtitles ?? false,
    generateTranscodes: data?.settings.delivery.generateTranscodes ?? false,
    qbRoot: data?.settings.delivery.downloads.qbRoot ?? "",
    mojiDownloadsRoot: data?.settings.delivery.downloads.mojiRoot ?? "",
    mojiLibraryRoot: data?.settings.delivery.library.mojiRoot ?? "",
    stashRoot: data?.settings.delivery.library.stashRoot ?? "",
    transferAction: data?.settings.delivery.transfer.action ?? "COPY"
  }), [data]);
  const autosave = useSettingsAutosave("stash:delivery", initial, value => ({stash:{ingest:{
    keep_subtitles:value.keepSubtitles, generate_transcodes:value.generateTranscodes,
    downloads:{qb_root:value.qbRoot.trim(),moji_root:value.mojiDownloadsRoot.trim()},
    library:{moji_root:value.mojiLibraryRoot.trim(),stash_root:value.stashRoot.trim()},
    transfer:{action:value.transferAction}
  }}}));
  const {value:form,setValue:setForm}=autosave;

  if (fetching && !data) return <SettingsLoading title={t("libraryDelivery.title")} />;
  if (error && !data) return <SettingsError title={t("libraryDelivery.title")} error={error} onRetry={() => refresh({ requestPolicy: "network-only" })} />;

  const libraries = data?.settingsStatus.stashLibraries ?? [];

  return <LoadingContent variant="section" loading={fetching} preserve><SettingsCard title={t("libraryDelivery.title")}>
    <form className="settings-form" onSubmit={event => event.preventDefault()}>
      <SettingsGroup title={t("settingsLayout.groups.processing")}>
        <label className="switch-row"><span className="switch-row__label"><FieldLabel text={t("libraryDelivery.generateTranscodes")} info={t("libraryDelivery.generateTranscodesInfo")} /></span><span className="switch"><input type="checkbox" checked={form.generateTranscodes} aria-label={t("libraryDelivery.generateTranscodes")} onChange={event => setForm(current => ({...current,generateTranscodes:event.target.checked}))} /><span className="switch__track" aria-hidden="true" /><span className="switch__thumb" aria-hidden="true" /></span></label>
        <label className="switch-row"><span className="switch-row__label"><FieldLabel text={t("mediaFiles.keepSubtitles")} info={t("mediaFiles.keepSubtitlesInfo")} /></span><span className="switch"><input type="checkbox" checked={form.keepSubtitles} aria-label={t("mediaFiles.keepSubtitles")} onChange={event => setForm(current => ({...current,keepSubtitles:event.target.checked}))} /><span className="switch__track" aria-hidden="true" /><span className="switch__thumb" aria-hidden="true" /></span></label>
        <label className="settings-field"><FieldLabel text={t("libraryDelivery.action")} info={t("libraryDelivery.actionInfo")} /><select value={form.transferAction} onChange={event => setForm(current => ({...current,transferAction:event.target.value}))}><option value="COPY">{t("libraryDelivery.copy")}</option><option value="MOVE">{t("libraryDelivery.move")}</option></select></label>
      </SettingsGroup>
      <SettingsGroup title={t("settingsLayout.groups.downloadMapping")} description={t("settingsLayout.groups.downloadMappingHelp")}>
        <div className="settings-grid">
          <label className="settings-field"><FieldLabel text={t("libraryDelivery.qbRoot")} /><input value={form.qbRoot} onChange={event => setForm(current => ({...current,qbRoot:event.target.value}))} placeholder="/downloads" /></label>
          <label className="settings-field"><FieldLabel text={t("libraryDelivery.mojiDownloadRoot")} /><input value={form.mojiDownloadsRoot} onChange={event => setForm(current => ({...current,mojiDownloadsRoot:event.target.value}))} /></label>
        </div>
      </SettingsGroup>
      <SettingsGroup title={t("settingsLayout.groups.libraryMapping")}>
        <div className="settings-grid">
          <label className="settings-field"><FieldLabel text={t("libraryDelivery.mojiLibraryRoot")} /><input value={form.mojiLibraryRoot} onChange={event => setForm(current => ({...current,mojiLibraryRoot:event.target.value}))} /></label>
          <label className="settings-field"><FieldLabel text={t("libraryDelivery.stashRoot")} /><select value={form.stashRoot} onChange={event => setForm(current => ({...current,stashRoot:event.target.value}))}><option value="">{libraries.length ? t("libraryDelivery.selectStashRoot") : t("libraryDelivery.noStashRoot")}</option>{form.stashRoot && !libraries.some(item => item.path === form.stashRoot) ? <option value={form.stashRoot}>{form.stashRoot}</option> : null}{libraries.map(item => <option key={item.path} value={item.path}>{item.path}</option>)}</select></label>
        </div>
        {data?.settingsStatus.stashLibrariesLoadError ? <p className="service-card__error" role="alert">{data.settingsStatus.stashLibrariesLoadError}</p> : null}
      </SettingsGroup>
      <SettingsSaveStatus {...autosave} />
    </form>
  </SettingsCard></LoadingContent>;
}
