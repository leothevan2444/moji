import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleCheck } from "@fortawesome/free-solid-svg-icons/faCircleCheck";
import { faCircleExclamation } from "@fortawesome/free-solid-svg-icons/faCircleExclamation";
import { faForward } from "@fortawesome/free-solid-svg-icons/faForward";
import { useTranslation } from "react-i18next";

export type BatchResultItemStatus = "SUCCEEDED" | "SKIPPED" | "FAILED" | string;

export interface BatchResultEntry {
  id: string;
  label: string;
  status: BatchResultItemStatus;
  reasonCode: string;
  interactive?: boolean;
  disabled?: boolean;
  onOpen?: () => void;
}

export interface BatchResultDrawerProps {
  i18nPrefix: "performerBatch" | "taskBatch";
  batchId: string;
  summary: { requestedCount: number; succeededCount: number; skippedCount: number; failedCount: number };
  items: BatchResultEntry[];
}

export function BatchResultDrawer({ i18nPrefix, batchId, summary, items }: BatchResultDrawerProps) {
  const { t, i18n } = useTranslation();
  const reason = (code: string) => (i18n.exists(`${i18nPrefix}.reasons.${code}`) ? t(`${i18nPrefix}.reasons.${code}`) : t(`${i18nPrefix}.reasons.UNKNOWN`));
  return <div className="drawer-stack">
    <article className="drawer-card">
      <div className="drawer-card__head"><div><h3>{t(`${i18nPrefix}.resultTitle`)}</h3><p>{t(`${i18nPrefix}.batchId`, { id: batchId })}</p></div></div>
      <dl className="settings-grid task-batch-summary">
        <div><dt>{t(`${i18nPrefix}.requested`)}</dt><dd>{summary.requestedCount}</dd></div>
        <div><dt>{t(`${i18nPrefix}.succeeded`)}</dt><dd>{summary.succeededCount}</dd></div>
        <div><dt>{t(`${i18nPrefix}.skipped`)}</dt><dd>{summary.skippedCount}</dd></div>
        <div><dt>{t(`${i18nPrefix}.failed`)}</dt><dd>{summary.failedCount}</dd></div>
      </dl>
    </article>
    <article className="drawer-card task-batch-results">
      {items.map((item) => {
        const icon = item.status === "SUCCEEDED" ? faCircleCheck : item.status === "SKIPPED" ? faForward : faCircleExclamation;
        const body = <><FontAwesomeIcon icon={icon} /><span><strong>{item.label}</strong><small>{reason(item.reasonCode)}</small></span></>;
        return item.interactive
          ? <button type="button" key={item.id} className="task-batch-result" disabled={item.disabled} onClick={item.onOpen}>{body}</button>
          : <div key={item.id} className="task-batch-result">{body}</div>;
      })}
    </article>
  </div>;
}
