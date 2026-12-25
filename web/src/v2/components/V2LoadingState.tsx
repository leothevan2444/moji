import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faSpinner } from "@fortawesome/free-solid-svg-icons";
import { useTranslation } from "react-i18next";

export interface V2LoadingStateProps {
  readonly label?: string;
  readonly compact?: boolean;
  readonly className?: string;
}

/** Explicit centered editorial loading state with FontAwesome spinner. */
export function V2LoadingState({
  label,
  compact = false,
  className = "",
}: Readonly<V2LoadingStateProps>) {
  const { t } = useTranslation();
  const text = label ?? t("common.loading");
  return (
    <div
      className={`v2-loading-state${compact ? " v2-loading-state--compact" : ""}${className ? ` ${className}` : ""}`}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <FontAwesomeIcon
        icon={faSpinner}
        spin
        className="v2-loading-state__spinner"
        aria-hidden="true"
      />
      <span className="v2-loading-state__label">{text}</span>
    </div>
  );
}

/**
 * Slim indeterminate progress bar docked to the top of a `.v2-panel` or
 * `.v2-inspector` while re-fetching, filtering, or paging existing data.
 */
export function V2LoadingBar({ active }: Readonly<{ active: boolean }>) {
  const { t } = useTranslation();
  if (!active) return null;
  return (
    <div
      className="v2-loading-bar"
      role="status"
      aria-live="polite"
      aria-label={t("common.loading")}
    >
      <span className="v2-loading-bar__fill" aria-hidden="true" />
    </div>
  );
}
