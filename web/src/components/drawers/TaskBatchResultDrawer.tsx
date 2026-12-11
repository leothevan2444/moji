import type { TaskBatchStatus } from "../../graphql/generated/graphql";
import { BatchResultDrawer } from "./BatchResultDrawer";

export interface TaskBatchResultView {
  batchId: string;
  summary: { requestedCount: number; succeededCount: number; skippedCount: number; failedCount: number };
  results: Array<{ taskId: string; status: TaskBatchStatus; reasonCode: string; task?: { id: string; code?: string | null } | null }>;
}

export function TaskBatchResultDrawer({ payload, onOpenTask }: { payload: TaskBatchResultView; onOpenTask: (id: string) => void }) {
  return <BatchResultDrawer
    i18nPrefix="taskBatch"
    batchId={payload.batchId}
    summary={payload.summary}
    items={payload.results.map((item) => ({
      id: item.taskId,
      label: item.task?.code || item.taskId,
      status: item.status,
      reasonCode: item.reasonCode,
      interactive: true,
      disabled: !item.task,
      onOpen: () => item.task && onOpenTask(item.task.id)
    }))}
  />;
}
