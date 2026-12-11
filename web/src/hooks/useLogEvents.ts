import { useRef } from "react";
import {
  LogEventsDocumentDocument,
  type LogEventsDocumentSubscription,
  type LogsDocumentQuery
} from "../graphql/generated/graphql";
import { evaluateSequence, useSequencedSubscription, type SequenceDecision } from "./useSequencedSubscription";

export type StreamedLogEntry = LogEventsDocumentSubscription["logEvents"]["entry"];
export type LogEntry = LogsDocumentQuery["logs"][number];
export type LogSequenceDecision = SequenceDecision;
export const evaluateLogSequence = evaluateSequence;

export function mergeLogEntries(
  snapshot: readonly LogEntry[],
  streamed: readonly StreamedLogEntry[],
  limit = 200
): LogEntry[] {
  const entries = new Map<number, LogEntry>();
  for (const entry of [...snapshot, ...streamed]) entries.set(entry.sequence, entry);
  return [...entries.values()]
    .sort((left, right) => right.sequence - left.sequence)
    .slice(0, Math.max(0, limit));
}

interface UseLogEventsOptions {
  pause?: boolean;
  onEvent?: (entry: StreamedLogEntry) => void;
  onResync?: () => void;
}

export function useLogEvents(options: UseLogEventsOptions = {}) {
  const callbacks = useRef(options);
  callbacks.current = options;

  return useSequencedSubscription({
    query: LogEventsDocumentDocument,
    pause: options.pause,
    extractEvent: (data) => data?.logEvents,
    getSequence: (event) => event.sequence,
    onReconnect: () => {
      if (import.meta.env.DEV) console.info("GraphQL log subscription recovered; refreshing snapshot");
      callbacks.current.onResync?.();
    },
    onErrorRecovery: () => {
      if (import.meta.env.DEV) console.info("GraphQL log subscription resumed after an error; refreshing snapshot");
      callbacks.current.onResync?.();
    },
    onGap: (event) => {
      if (import.meta.env.DEV) console.warn("GraphQL log subscription sequence gap; refreshing snapshot", event.sequence);
      callbacks.current.onResync?.();
    },
    onEvent: (event) => {
      callbacks.current.onEvent?.(event.entry);
    },
    onError: (error) => {
      if (import.meta.env.DEV) console.error("GraphQL log subscription error", error);
    }
  });
}
