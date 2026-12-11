import { useCallback, useEffect, useRef } from "react";
import { PerformerSubscriptionEventsDocument } from "../graphql/generated/graphql";
import { evaluateSequence, useSequencedSubscription, type SequenceDecision } from "./useSequencedSubscription";

export type PerformerSubscriptionSequenceDecision = SequenceDecision;
export const evaluatePerformerSubscriptionSequence = evaluateSequence;

interface Options {
  enabled: boolean;
  onRefresh: () => void | Promise<unknown>;
  delay?: number;
}

export function usePerformerSubscriptionEvents({ enabled, onRefresh, delay = 200 }: Options) {
  const refreshRef = useRef(onRefresh);
  refreshRef.current = onRefresh;
  const timer = useRef<number | null>(null);

  const scheduleRefresh = useCallback((reason: "reconnect" | "sequence-gap" | "error-recovery") => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      if (import.meta.env.DEV) console.info("GraphQL performer subscription snapshot recalibrating", reason);
      void refreshRef.current();
    }, delay);
  }, [delay]);

  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);

  return useSequencedSubscription({
    query: PerformerSubscriptionEventsDocument,
    pause: !enabled,
    resetGenerationOnPause: true,
    extractEvent: (data) => data?.performerSubscriptionEvents,
    getSequence: (event) => event.sequence,
    onReconnect: () => scheduleRefresh("reconnect"),
    onErrorRecovery: () => scheduleRefresh("error-recovery"),
    onGap: (event) => {
      if (import.meta.env.DEV) console.warn("GraphQL performer subscription sequence gap", event.sequence);
      scheduleRefresh("sequence-gap");
    },
    onError: (error) => {
      if (import.meta.env.DEV) console.error("GraphQL performer subscription error", error);
    }
  });
}
