import { LoadingIndicator } from "../common/LoadingIndicator";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { SettingsInfoTooltip } from "./SettingsInfoTooltip";
import { faEye } from "@fortawesome/free-solid-svg-icons/faEye";
import { faEyeSlash } from "@fortawesome/free-solid-svg-icons/faEyeSlash";
import { useState, type ReactNode, type InputHTMLAttributes } from "react";
import { useTranslation } from "react-i18next";
import { Drawer } from "../layout/Drawer";
import { describeQueryError } from "../../services/queryError";
import "../../styles/settings-shell.scss";

export function SettingsLoading({ title, embedded = false }: { title: string; embedded?: boolean }) {
  const { t } = useTranslation();
  const content = <LoadingIndicator variant="section" label={t("common.loading")} />;
  return embedded ? content : <SettingsCard title={title}>{content}</SettingsCard>;
}

export function SettingsError({ title, error, onRetry, embedded = false }: { title: string; error: unknown; onRetry: () => void; embedded?: boolean }) {
  const { t } = useTranslation();
  const content = <><p className="settings-feedback tone-danger">{describeQueryError(error as Error)}</p><button type="button" onClick={onRetry}>{t("common.retry")}</button></>;
  return embedded ? content : <SettingsCard title={title}>{content}</SettingsCard>;
}

export function FieldLabel({ text, info }: { text: string; info?: string }) {
  return <span className="settings-field__label"><span>{text}</span>{info ? <SettingsInfoTooltip info={info} /> : null}</span>;
}

interface SecretInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> { value: string; onChange: (value: string) => void }
export function SecretInput({ value, onChange, placeholder, id, disabled = false, autoComplete = "off", ...inputProps }: SecretInputProps) {
  const [visible, setVisible] = useState(false);
  const { t } = useTranslation();
  return <div className="secret-input"><input {...inputProps} id={id} disabled={disabled} className="secret-input__field" type={visible ? "text" : "password"} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} autoComplete={autoComplete} spellCheck={false} /><button type="button" disabled={disabled} className="secret-input__toggle" aria-label={t(visible ? "settings.hideSecret" : "settings.showSecret")} onClick={() => setVisible((current) => !current)}><FontAwesomeIcon icon={visible ? faEyeSlash : faEye} aria-hidden="true" /></button></div>;
}

export function SettingsCard({ title, children, actions }: { title: ReactNode; children: ReactNode; actions?: ReactNode }) {
  return <article className="drawer-card"><div className="drawer-card__head"><h3>{title}</h3>{actions ? <div className="settings-card-actions">{actions}</div> : null}</div>{children}</article>;
}

export function parseNumericInput(value: string) {
  return value.trim() ? Number(value) : NaN;
}

export function SettingsReloadDrawer({
  showTrigger,
  saving,
  onReload,
  triggerClassName,
  cancelLabel,
  footerActions = false
}: {
  showTrigger: boolean;
  saving: boolean;
  onReload: () => Promise<boolean | void>;
  triggerClassName?: string;
  cancelLabel?: string;
  footerActions?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const runReload = async () => {
    setBusy(true);
    setError(null);
    try {
      const closed = await onReload();
      if (closed !== false) setOpen(false);
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  };

  const actions = (
    <div className="indexer-actions">
      <button
        type="button"
        className={footerActions ? "primary-button" : undefined}
        disabled={busy || saving}
        onClick={() => void runReload()}
      >
        {t("indexerCache.reload")}
      </button>
      <button type="button" disabled={busy} onClick={() => setOpen(false)}>
        {cancelLabel ?? t("common.close")}
      </button>
    </div>
  );

  return (
    <>
      {showTrigger ? (
        <button
          type="button"
          className={triggerClassName}
          onClick={() => {
            setError(null);
            setOpen(true);
          }}
        >
          {t("indexerCache.reload")}
        </button>
      ) : null}
      {open ? (
        <Drawer
          visibleDrawer="confirm"
          closing={false}
          title={t("indexerCache.reload")}
          closeDisabled={busy}
          onClose={() => {
            if (!busy) setOpen(false);
          }}
          footer={footerActions ? actions : undefined}
        >
          <p>{t("indexerCache.discard")}</p>
          {error ? <p role="alert">{describeQueryError(error)}</p> : null}
          {!footerActions ? actions : null}
        </Drawer>
      ) : null}
    </>
  );
}

export function SettingsSaveStatus({ state, error, retry }: { state: import("./settingsAutosave").SaveState; error: unknown; retry: () => void }) {
  const { t } = useTranslation();
  if (state === "idle" || state === "saved") return null;
  return <div className={`settings-save-status ${state === "error" ? "tone-danger" : "settings-note"}`} role={state === "error" ? "alert" : "status"} aria-live="polite">
    {t(`settings.autosave.${state}`)}{state === "error" ? <> {describeQueryError(error as Error)} <button type="button" onClick={retry}>{t("common.retry")}</button></> : null}
  </div>;
}
