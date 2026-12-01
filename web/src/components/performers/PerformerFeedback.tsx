import { useTranslation } from "react-i18next";
import { describeQueryError } from "../../services/queryError";

export function PerformerError({ error, onRetry }: { error: Error; onRetry?: () => void; }) {
  const { t } = useTranslation();
  return <div className="performer-query-error settings-feedback tone-danger" role="alert"><p>{describeQueryError(error)}</p>{onRetry ? <button type="button" className="ghost-button" onClick={onRetry}>{t("performerWorkspace.retry")}</button> : null}</div>;
}
