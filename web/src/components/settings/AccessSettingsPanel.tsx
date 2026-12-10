import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faPenToSquare, faTrash } from "@fortawesome/free-solid-svg-icons";
import { useMutation } from "urql";
import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import { AccessSettingsDocument, AccessSettingsFieldsFragmentDoc, AccessKeyFieldsFragmentDoc, UpdateAccessOriginsDocument, DeleteApiKeyDocument, type AccessKeyFieldsFragment } from "../../graphql/generated/graphql";
import { useFragment } from "../../graphql/generated/fragment-masking";
import { describeQueryError } from "../../services/queryError";
import { formatPublishDate } from "../../utils";
import { logout } from "../../services/auth";
import { ConfirmationDialog } from "../common/ConfirmationDialog";
import { useSettingsAutosave } from "./useSettingsAutosave";
import { AccountCredentialsDialog } from "./AccountCredentialsDialog";
import { APIKeyDialog } from "./APIKeyDialog";
import { FieldLabel, SettingsCard, SettingsError, SettingsLoading, SettingsSaveStatus } from "./SettingsTabCommon";
import "../../styles/access-settings.scss";

function AllowedOrigins({ origins }: { origins: readonly string[] }) {
  const { t } = useTranslation();
  const [, update] = useMutation(UpdateAccessOriginsDocument);
  const initial = useMemo(() => ({ text: origins.join("\n") }), [origins]);
  const form = useSettingsAutosave("access:origins", initial, value => ({ origins: [...new Set(value.text.split("\n").map(v => v.trim()).filter(Boolean))] }), {
    persist: async patch => {
      const result = await update({ origins: patch.origins as string[] });
      if (result.error) throw result.error;
      if (!result.data) throw new Error(t("settings.autosave.noAcknowledgement"));
    }
  });
  return <div className="access-origins"><label className="settings-field"><FieldLabel text={t("access.origins")} info={t("access.originsHelp")} /><textarea rows={3} value={form.value.text} onChange={e => form.setValue({ text: e.target.value })} placeholder="https://stash.example.com" spellCheck={false} /></label><SettingsSaveStatus state={form.state} error={form.error} retry={form.retry} /></div>;
}

export default function AccessSettingsPanel() {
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
  if (!settings && error) return <SettingsError title={t("access.title")} error={error} onRetry={() => refresh()} />;
  if (!settings) return null;
  return <SettingsCard title={t("access.title")}><div className="access-settings">
    <div className="access-account"><div><span className="settings-field__label">{t("access.account")}</span><strong>{settings.authenticationEnabled ? settings.username : t("access.accountNotConfigured")}</strong></div><div className="settings-actions"><button type="button" onClick={() => setAccountOpen(true)}>{t("access.configureAccount")}</button>{settings.authenticationEnabled ? <button type="button" className="ghost-button" onClick={() => { setFailure(""); void logout().catch(() => setFailure(t("access.logoutFailed"))); }}>{t("access.logout")}</button> : null}</div></div>
    <AllowedOrigins origins={settings.allowedOrigins} />
    <section className="access-key-section" aria-labelledby="access-key-title"><div className="access-key-heading"><div><h4 id="access-key-title">{t("access.apiKey")}</h4><p className="settings-note">{t("access.apiKeyHelp")}</p></div><button type="button" className="primary-button" disabled={!settings.authenticationEnabled || settings.apiKeys.length >= 100} title={settings.apiKeys.length >= 100 ? t("access.keyLimit") : !settings.authenticationEnabled ? t("access.apiKeyHelp") : undefined} onClick={() => setEditingKey("new")}>{t("access.generateKey")}</button></div>
      {settings.apiKeys.length ? <div className="access-key-scroll"><table className="access-key-table"><thead><tr><th scope="col">{t("access.keyName")}</th><th scope="col">{t("access.keyValue")}</th><th scope="col">{t("access.createdAt")}</th><th scope="col">{t("access.lastUsedAt")}</th><th scope="col">{t("access.actions")}</th></tr></thead><tbody>{keys.map(key => <tr key={key.id}><td className="access-key-name">{key.name}</td><td><code>{key.maskedKey}</code></td><td><time dateTime={key.createdAt ?? undefined}>{key.createdAt ? formatPublishDate(key.createdAt) : "—"}</time></td><td><time dateTime={key.lastUsedAt ?? undefined}>{key.lastUsedAt ? formatPublishDate(key.lastUsedAt) : "—"}</time></td><td><div className="access-key-actions"><button type="button" className="ghost-button" aria-label={t("access.renameNamedKey", { name: key.name })} title={t("access.renameKey")} onClick={() => setEditingKey(key)}><FontAwesomeIcon icon={faPenToSquare} aria-hidden="true" /></button><button type="button" className="ghost-button tone-danger" aria-label={t("access.deleteNamedKey", { name: key.name })} title={t("access.deleteKey")} onClick={() => { setFailure(""); setDeleting(key); }}><FontAwesomeIcon icon={faTrash} aria-hidden="true" /></button></div></td></tr>)}</tbody></table></div> : <p className="settings-note access-key-empty">{t("access.noKeys")}</p>}
    </section>
    {failure && !deleting ? <p role="alert" className="inline-error">{failure}</p> : null}
    {accountOpen ? <AccountCredentialsDialog username={settings.username} enabled={settings.authenticationEnabled} onClose={() => setAccountOpen(false)} onSaved={reload} /> : null}
    {editingKey ? <APIKeyDialog apiKey={editingKey === "new" ? undefined : editingKey} onClose={() => setEditingKey(null)} onSaved={reload} /> : null}
    {deleting ? <ConfirmationDialog title={t("access.deleteKey")} confirmLabel={t("access.deleteKey")} cancelLabel={t("systemSettings.cancel")} pending={pending} error={failure || null} onConfirm={() => {
      setPending(true); setFailure("");
      void remove({ id: deleting.id }).then(result => {
        setPending(false);
        if (result.error || !result.data?.deleteAPIKey) { setFailure(result.error ? describeQueryError(result.error) : t("settings.autosave.noAcknowledgement")); return; }
        setDeleting(null); reload();
      });
    }} onCancel={() => { if (!pending) { setDeleting(null); setFailure(""); } }}><p>{t("access.deleteKeyHelp", { name: deleting.name })}</p></ConfirmationDialog> : null}
  </div></SettingsCard>;
}
