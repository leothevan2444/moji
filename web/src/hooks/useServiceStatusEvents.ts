import { useCallback, useEffect, useRef } from "react";
import { ServiceStatusEventsDocument } from "../graphql/generated/graphql";
import { evaluateSequence, useSequencedSubscription, type SequenceDecision } from "./useSequencedSubscription";

export type ServiceStatusSequenceDecision = SequenceDecision;
export const evaluateServiceStatusSequence = evaluateSequence;

interface UseServiceStatusEventsOptions {
  onRefresh: () => void | Promise<unknown>;
  delay?: number;
}

export function useServiceStatusEvents({ onRefresh, delay = 200 }: UseServiceStatusEventsOptions) {
  const refreshRef = useRef(onRefresh);
  refreshRef.current = onRefresh;
  const timer = useRef<number | null>(null);

  const scheduleRefresh = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      void refreshRef.current();
    }, delay);
  }, [delay]);

  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);

  return useSequencedSubscription({
    query: ServiceStatusEventsDocument,
    extractEvent: (data) => data?.serviceStatusEvents,
    getSequence: (event) => event.sequence,
    onReconnect: () => {
      if (import.meta.env.DEV) console.info("GraphQL service status subscription recovered; refreshing snapshot");
      scheduleRefresh();
    },
    onErrorRecovery: () => {
      if (import.meta.env.DEV) console.info("GraphQL service status subscription resumed after an error; refreshing snapshot");
      scheduleRefresh();
    },
    onGap: (event) => {
      if (import.meta.env.DEV) console.warn("GraphQL service status subscription sequence gap; refreshing snapshot", event.sequence);
    },
    onEvent: () => {
      scheduleRefresh();
    },
    onError: (error) => {
      if (import.meta.env.DEV) console.error("GraphQL service status subscription error", error);
    }
  });
}
