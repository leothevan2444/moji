import { useEffect, useRef, useSyncExternalStore } from "react";
import { useSubscription, type CombinedError, type DocumentInput } from "urql";
import {
  getGraphQLConnectionSnapshot,
  subscribeGraphQLConnection
} from "../graphql/client";

type EmptyVariables = Record<string, never>;

export interface SequenceDecision {
  accept: boolean;
  gap: boolean;
  nextSequence: number | null;
}

export function evaluateSequence(previous: number | null, next: number): SequenceDecision {
  if (previous === null) return { accept: true, gap: false, nextSequence: next };
  if (next <= previous) return { accept: false, gap: false, nextSequence: previous };
  return { accept: true, gap: next !== previous + 1, nextSequence: next };
}

interface UseSequencedSubscriptionOptions<TData, TEvent> {
  query: DocumentInput<TData, EmptyVariables>;
  pause?: boolean;
  resetGenerationOnPause?: boolean;
  extractEvent: (data: TData | undefined) => TEvent | null | undefined;
  getSequence: (event: TEvent) => number;
  onEvent?: (event: TEvent, decision: SequenceDecision) => void;
  onGap?: (event: TEvent) => void;
  onReconnect?: () => void;
  onErrorRecovery?: () => void;
  onError?: (error: CombinedError) => void;
}

export function useSequencedSubscription<TData, TEvent>(
  options: UseSequencedSubscriptionOptions<TData, TEvent>
) {
  const [{ data, error, fetching }] = useSubscription<TData, TData, EmptyVariables>({
    query: options.query,
    pause: options.pause
  });
  const connection = useSyncExternalStore(
    subscribeGraphQLConnection,
    getGraphQLConnectionSnapshot,
    getGraphQLConnectionSnapshot
  );
  const callbacks = useRef(options);
  callbacks.current = options;

  const lastSequence = useRef<number | null>(null);
  const connectionGeneration = useRef<number | null>(null);
  const recoveringFromError = useRef(false);

  useEffect(() => {
    if (options.pause) {
      lastSequence.current = null;
      if (options.resetGenerationOnPause) connectionGeneration.current = null;
      return;
    }
    if (connection.status !== "connected") return;
    if (connectionGeneration.current === null) {
      connectionGeneration.current = connection.generation;
      return;
    }
    if (connection.generation !== connectionGeneration.current) {
      connectionGeneration.current = connection.generation;
      lastSequence.current = null;
      recoveringFromError.current = false;
      callbacks.current.onReconnect?.();
    }
  }, [connection.generation, connection.status, options.pause, options.resetGenerationOnPause]);

  useEffect(() => {
    if (options.pause) return;
    const event = callbacks.current.extractEvent(data);
    if (!event) return;
    if (recoveringFromError.current) {
      recoveringFromError.current = false;
      lastSequence.current = null;
      callbacks.current.onErrorRecovery?.();
    }
    const decision = evaluateSequence(lastSequence.current, callbacks.current.getSequence(event));
    if (!decision.accept) return;
    lastSequence.current = decision.nextSequence;
    if (decision.gap) callbacks.current.onGap?.(event);
    callbacks.current.onEvent?.(event, decision);
  }, [data, options.pause]);

  useEffect(() => {
    if (!error) return;
    recoveringFromError.current = true;
    callbacks.current.onError?.(error);
  }, [error]);

  return {
    event: options.extractEvent(data) ?? null,
    error,
    fetching,
    connectionStatus: connection.status,
    lastSequence: lastSequence.current
  };
}
