import type { PerformerBatchStatus } from "../../graphql/generated/graphql";
import { BatchResultDrawer } from "./BatchResultDrawer";

export interface PerformerBatchResultView {
  batchId: string;
  summary: { requestedCount: number; succeededCount: number; skippedCount: number; failedCount: number };
  results: Array<{ performerId: string; status: PerformerBatchStatus; reasonCode: string; performer?: { id: string; name: string } | null }>;
}

export function PerformerBatchResultDrawer({ payload }: { payload: PerformerBatchResultView }) {
  return <BatchResultDrawer
    i18nPrefix="performerBatch"
    batchId={payload.batchId}
    summary={payload.summary}
    items={payload.results.map((item) => ({
      id: item.performerId,
      label: item.performer?.name || item.performerId,
      status: item.status,
      reasonCode: item.reasonCode
    }))}
  />;
}
