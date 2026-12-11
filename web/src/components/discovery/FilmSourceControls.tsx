import { useTranslation } from "react-i18next";
import type { CombinedError } from "urql";
import type { TaskFilmSource } from "../../graphql/generated/graphql";
import { describeQueryError } from "../../services/queryError";
import { formatFilmSourceLabel } from "./useFilmCandidateSearch";

export function StashBoxSourceSelect({
  ariaLabel,
  endpoint,
  disabled,
  sources,
  onChange
}: {
  ariaLabel?: string;
  endpoint: string;
  disabled: boolean;
  sources: readonly Pick<TaskFilmSource, "endpoint" | "name">[];
  onChange: (endpoint: string) => void;
}) {
  const { t } = useTranslation();

  return (
    <label>
      {t("filmCreation.source")}
      <select
        aria-label={ariaLabel}
        value={endpoint}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        {sources.map((source) => (
          <option key={source.endpoint} value={source.endpoint}>
            {formatFilmSourceLabel(source.endpoint, sources)}
          </option>
        ))}
      </select>
    </label>
  );
}

export function FilmSourceError({
  error,
  onRetry
}: {
  error: CombinedError;
  onRetry: () => void;
}) {
  const { t } = useTranslation();

  return (
    <p className="inline-error" role="alert">
      {describeQueryError(error)}{" "}
      <button type="button" onClick={onRetry}>
        {t("common.retry")}
      </button>
    </p>
  );
}
