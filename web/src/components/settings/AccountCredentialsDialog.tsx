import { useId, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { useMutation } from "urql";
import { UpdateAccountCredentialsDocument } from "../../graphql/generated/graphql";
import { describeQueryError } from "../../services/queryError";
import { Drawer } from "../layout/Drawer";
import { ConfirmationDialog } from "../common/ConfirmationDialog";
import { FieldLabel, SecretInput } from "./SettingsTabCommon";

export function AccountCredentialsDialog({ username: currentUsername, enabled, onClose, onSaved }: { username: string; enabled: boolean; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation();
  const formId = useId();
  const [, update] = useMutation(UpdateAccountCredentialsDocument);
  const [username, setUsername] = useState(currentUsername);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState("");
  const [disabling, setDisabling] = useState(false);
  const close = () => { if (!pending) onClose(); };
  const save = async (disable = false) => {
    if (!disable && password !== confirmation) { setFailure(t("access.passwordMismatch")); return; }
    setPending(true); setFailure("");
    const result = await update({ input: { username: disable ? "" : username.trim(), password: disable ? "" : password } });
    if (result.error || !result.data) { setFailure(result.error ? describeQueryError(result.error) : t("settings.autosave.noAcknowledgement")); setPending(false); return; }
    if (disable || username.trim() !== currentUsername || password) { window.location.reload(); return; }
    setPending(false); onSaved(); onClose();
  };
  return createPortal(<>
    <Drawer visibleDrawer="settings" className="access-dialog" closing={false} title={t("access.configureAccount")} closeDisabled={pending} onClose={close} footer={<div className="settings-actions"><button type="button" className="ghost-button" disabled={pending} onClick={close}>{t("systemSettings.cancel")}</button><button className="primary-button" type="submit" form={formId} disabled={pending || !username.trim() || (!enabled && !password) || (username.trim() === currentUsername && !password)} aria-busy={pending}>{t(pending ? "access.saving" : "access.saveAccount")}</button></div>}>
      <form id={formId} className="settings-form" onSubmit={event => { event.preventDefault(); void save(); }}>
        <label className="settings-field"><FieldLabel text={t("access.username")} /><input name="username" autoComplete="username" required maxLength={128} value={username} disabled={pending} onChange={e => setUsername(e.target.value)} /></label>
        <div className="settings-field"><label htmlFor={`${formId}-password`}><FieldLabel text={t("access.password")} /></label><SecretInput id={`${formId}-password`} name="new-password" autoComplete="new-password" value={password} onChange={setPassword} disabled={pending} required={!enabled} placeholder={t(enabled ? "access.keepPassword" : "access.newPassword")} /><small>{t("access.passwordHelp")}</small></div>
        {password ? <div className="settings-field"><label htmlFor={`${formId}-confirmation`}><FieldLabel text={t("access.confirmPassword")} /></label><SecretInput id={`${formId}-confirmation`} name="confirm-password" autoComplete="new-password" required value={confirmation} onChange={setConfirmation} disabled={pending} /></div> : null}
        {failure && !disabling ? <p className="inline-error" role="alert">{failure}</p> : null}
        {enabled ? <div className="access-account-disable"><button type="button" className="ghost-button tone-danger" disabled={pending} onClick={() => { setFailure(""); setDisabling(true); }}>{t("access.disableAccount")}</button></div> : null}
      </form>
    </Drawer>
    {disabling ? <ConfirmationDialog title={t("access.confirm.disable")} confirmLabel={t("access.disableAccount")} cancelLabel={t("systemSettings.cancel")} pending={pending} error={failure || null} onConfirm={() => void save(true)} onCancel={() => { if (!pending) { setDisabling(false); setFailure(""); } }}><p>{t("access.confirm.disableHelp")}</p></ConfirmationDialog> : null}
  </>, document.body);
}
