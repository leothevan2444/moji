import { LoadingIndicator } from "../common/LoadingIndicator";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { SettingsInfoTooltip } from "./SettingsInfoTooltip";
import { faEye } from "@fortawesome/free-solid-svg-icons/faEye";
import { faEyeSlash } from "@fortawesome/free-solid-svg-icons/faEyeSlash";
import { useState, type ReactNode, type InputHTMLAttributes } from "react";
import { useTranslation } from "react-i18next";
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

export function SettingsSaveStatus({ state, error, retry }: { state: import("./settingsAutosave").SaveState; error: unknown; retry: () => void }) {
  const { t } = useTranslation();
  if (state === "idle" || state === "saved") return null;
  return <div className={`settings-save-status ${state === "error" ? "tone-danger" : "settings-note"}`} role={state === "error" ? "alert" : "status"} aria-live="polite">
    {t(`settings.autosave.${state}`)}{state === "error" ? <> {describeQueryError(error as Error)} <button type="button" onClick={retry}>{t("common.retry")}</button></> : null}
  </div>;
}
