import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleCheck, faCircleExclamation, faSpinner } from "@fortawesome/free-solid-svg-icons";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { SettingsInfoTooltip } from "../../components/settings/SettingsInfoTooltip";
import { describeQueryError } from "../../services/queryError";

export interface V2SettingsCardProps {
  readonly title: string;
  readonly description?: string;
  readonly right?: ReactNode;
  readonly footer?: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
}

/**
 * Editorial settings card matching the Stitch v2 settings specification:
 * clean header strip (title + optional subtitle + right action/badge),
 * structured body, and optional recessed Warm Stone footer bar.
 */
export function V2SettingsCard({
  title,
  description,
  right,
  footer,
  children,
  className = "",
}: Readonly<V2SettingsCardProps>) {
  return (
    <section className={`v2-scard${className ? ` ${className}` : ""}`}>
      <header className="v2-scard__head">
        <div className="v2-scard__title-wrap">
          <h2 className="v2-scard__title">{title}</h2>
          {description ? <p className="v2-scard__desc">{description}</p> : null}
        </div>
        {right ? <div className="v2-scard__right">{right}</div> : null}
      </header>
      <div className="v2-scard__body">{children}</div>
      {footer ? <footer className="v2-scard__footer">{footer}</footer> : null}
    </section>
  );
}

export interface V2SettingsRowProps {
  readonly title: string;
  readonly description?: string;
  readonly info?: string;
  readonly htmlFor?: string;
  readonly control: ReactNode;
}

/** Horizontal split setting row: label + help on the left, control on the right. */
export function V2SettingsRow({
  title,
  description,
  info,
  htmlFor,
  control,
}: Readonly<V2SettingsRowProps>) {
  return (
    <div className="v2-srow">
      <div className="v2-srow__meta">
        <div className="v2-srow__title">
          {htmlFor ? <label htmlFor={htmlFor}>{title}</label> : <span>{title}</span>}
          {info ? <SettingsInfoTooltip info={info} /> : null}
        </div>
        {description ? <p className="v2-srow__desc">{description}</p> : null}
      </div>
      <div className="v2-srow__control">{control}</div>
    </div>
  );
}

export interface V2SettingsMetricItem {
  readonly label: string;
  readonly value: ReactNode;
  readonly sub?: ReactNode;
  readonly accent?: boolean;
}

export function V2SettingsMetricStrip({
  items,
  columns = 4,
}: Readonly<{
  items: readonly V2SettingsMetricItem[];
  columns?: 3 | 4;
}>) {
  return (
    <dl className={`v2-smetrics v2-smetrics--${columns}`}>
      {items.map((item) => (
        <div key={item.label} className="v2-smetrics__cell">
          <dt className="v2-smetrics__label">{item.label}</dt>
          <dd className={`v2-smetrics__value v2-mono${item.accent ? " is-accent" : ""}`}>
            {item.value}
          </dd>
          {item.sub ? <div className="v2-smetrics__sub">{item.sub}</div> : null}
        </div>
      ))}
    </dl>
  );
}

export function V2SettingsUnitInput({
  id,
  value,
  unit,
  type = "number",
  min,
  max,
  step,
  required,
  disabled,
  placeholder,
  ariaLabel,
  onChange,
}: Readonly<{
  id?: string;
  value: string;
  unit: string;
  type?: "number" | "text";
  min?: number;
  max?: number;
  step?: number | string;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  onChange: (value: string) => void;
}>) {
  return (
    <div className="v2-sunit">
      <input
        id={id}
        type={type}
        value={value}
        min={min}
        max={max}
        step={step}
        required={required}
        disabled={disabled}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="v2-sunit__input v2-mono"
        onChange={(event) => onChange(event.target.value)}
      />
      <span className="v2-sunit__suffix v2-mono">{unit}</span>
    </div>
  );
}

export function V2SettingsSwitch({
  checked,
  disabled = false,
  label,
  onChange,
}: Readonly<{
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}>) {
  return (
    <span className="switch">
      <input
        role="switch"
        type="checkbox"
        aria-checked={checked}
        aria-label={label}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="switch__track" aria-hidden="true" />
      <span className="switch__thumb" aria-hidden="true" />
    </span>
  );
}

export interface V2SettingsSegmentedOption<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly tone?: "default" | "warning";
}

export function V2SettingsSegmented<T extends string>({
  value,
  options,
  ariaLabel,
  disabled = false,
  onChange,
}: Readonly<{
  value: T;
  options: readonly V2SettingsSegmentedOption<T>[];
  ariaLabel: string;
  disabled?: boolean;
  onChange: (next: T) => void;
}>) {
  return (
    <div className="v2-sseg" role="group" aria-label={ariaLabel}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            disabled={disabled}
            aria-pressed={active}
            className={`v2-sseg__btn${active ? " is-active" : ""}${active && opt.tone === "warning" ? " is-warning" : ""}`}
            onClick={() => onChange(opt.value)}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function V2SettingsRadioCard({
  name,
  checked,
  title,
  description,
  badge,
  rightMeta,
  disabled = false,
  onSelect,
}: Readonly<{
  name: string;
  checked: boolean;
  title: string;
  description?: string;
  badge?: ReactNode;
  rightMeta?: ReactNode;
  disabled?: boolean;
  onSelect: () => void;
}>) {
  return (
    <label className={`v2-sradio${checked ? " is-selected" : ""}${disabled ? " is-disabled" : ""}`}>
      <div className="v2-sradio__main">
        <input
          type="radio"
          name={name}
          checked={checked}
          disabled={disabled}
          onChange={onSelect}
        />
        <div className="v2-sradio__text">
          <div className="v2-sradio__head">
            <span className="v2-sradio__title">{title}</span>
            {badge}
          </div>
          {description ? <p className="v2-sradio__desc">{description}</p> : null}
        </div>
      </div>
      {rightMeta ? <div className="v2-sradio__meta v2-mono">{rightMeta}</div> : null}
    </label>
  );
}

export function V2SettingsSaveBadge({
  state,
  error,
  retry,
}: Readonly<{
  state: string;
  error: unknown;
  retry: () => void;
}>) {
  const { t } = useTranslation();
  if (state === "error") {
    const errorText = error ? describeQueryError(error) : t("settings.autosave.error");
    return (
      <span className="v2-ssave v2-ssave--error" role="alert">
        <FontAwesomeIcon icon={faCircleExclamation} aria-hidden="true" />
        <span>{errorText}</span>
        <button type="button" className="v2-btn v2-btn--sm" onClick={retry}>
          {t("common.retry")}
        </button>
      </span>
    );
  }
  if (state === "saving" || state === "pending") {
    return (
      <span className="v2-ssave v2-ssave--busy" role="status">
        <FontAwesomeIcon icon={faSpinner} spin aria-hidden="true" />
        <span>{t("settings.autosave.saving")}</span>
      </span>
    );
  }
  if (state === "saved") {
    return (
      <span className="v2-ssave v2-ssave--saved" role="status">
        <FontAwesomeIcon icon={faCircleCheck} aria-hidden="true" />
        <span>{t("v2.settings.autosaved")}</span>
      </span>
    );
  }
  return (
    <span className="v2-ssave v2-ssave--idle">
      <span className="v2-ssave__dot" aria-hidden="true" />
      <span>{t("v2.settings.autosaveReady")}</span>
    </span>
  );
}
