import { useId, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { useMutation } from "urql";
import { useOutletContext } from "react-router";
import type { AppOutletContext } from "../../app/AppLayout";
import { CreateApiKeyDocument, RenameApiKeyDocument, type AccessKeyFieldsFragment } from "../../graphql/generated/graphql";
import { describeQueryError } from "../../services/queryError";
import { Drawer } from "../layout/Drawer";
import { FieldLabel } from "./SettingsTabCommon";

export function APIKeyDialog({ apiKey, onClose, onSaved }: { apiKey?: AccessKeyFieldsFragment; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation();
  const { copyText } = useOutletContext<AppOutletContext>();
  const id = useId();
  const [, create] = useMutation(CreateApiKeyDocument);
  const [, rename] = useMutation(RenameApiKeyDocument);
  const [name, setName] = useState(apiKey?.name ?? "");
  const [key, setKey] = useState("");
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState("");
  const close = () => { if (!pending) onClose(); };
  return createPortal(<Drawer visibleDrawer="settings" className="access-dialog" closing={false} title={t(key ? "access.keyCreated" : apiKey ? "access.renameKey" : "access.generateKey")} closeDisabled={pending} onClose={close} footer={key ? <div className="settings-actions"><button type="button" onClick={close}>{t("access.done")}</button></div> : <div className="settings-actions"><button type="button" className="ghost-button" disabled={pending} onClick={close}>{t("systemSettings.cancel")}</button><button className="primary-button" type="submit" form={id} disabled={pending || !name.trim() || name.trim() === apiKey?.name} aria-busy={pending}>{t(pending ? "access.saving" : apiKey ? "access.renameKey" : "access.generateKey")}</button></div>}>
    {key ? <div className="access-created-key"><p>{t("access.keyOnce")}</p><code className="access-key">{key}</code><button type="button" onClick={() => void copyText(key, t("access.copied"))}>{t("access.copyKey")}</button></div> : <form id={id} className="settings-form" onSubmit={async event => {
      event.preventDefault(); setPending(true); setFailure("");
      if (apiKey) {
        const result = await rename({ id: apiKey.id, name: name.trim() });
        setPending(false);
        if (result.error || !result.data) { setFailure(result.error ? describeQueryError(result.error) : t("settings.autosave.noAcknowledgement")); return; }
        onSaved(); onClose();
      } else {
        const result = await create({ name: name.trim() });
        setPending(false);
        if (result.error || !result.data?.createAPIKey.key) { setFailure(result.error ? describeQueryError(result.error) : t("settings.autosave.noAcknowledgement")); return; }
        setKey(result.data.createAPIKey.key); onSaved();
      }
    }}><label className="settings-field"><FieldLabel text={t("access.keyName")} /><input name="name" required maxLength={128} value={name} disabled={pending} onChange={event => setName(event.target.value)} placeholder={t("access.keyNamePlaceholder")} /></label>{failure ? <p className="inline-error" role="alert">{failure}</p> : null}</form>}
  </Drawer>, document.body);
}
