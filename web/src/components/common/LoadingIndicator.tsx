import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faSpinner } from "@fortawesome/free-solid-svg-icons";
import "../../styles/loading.scss";

export function LoadingIndicator({
  label,
  inline = false,
  variant = "page",
}: {
  label: string;
  inline?: boolean;
  variant?: "page" | "section";
}) {
  const shimmer = inline || variant === "section";
  return (
    <span
      className={`loading-indicator${inline ? " loading-indicator--inline" : ""}${shimmer ? " loading-indicator--shimmer" : ""}`}
      role="status"
      aria-live="polite"
      aria-label={label}
      aria-busy="true"
    >
      {shimmer ? (
        <span
          className="loading-indicator__shimmer data-loading"
          aria-hidden="true"
        />
      ) : (
        <FontAwesomeIcon
          className="loading-indicator__icon"
          icon={faSpinner}
          spin
          aria-hidden="true"
        />
      )}
      <span className="loading-indicator__label-hidden">{label}</span>
    </span>
  );
}
