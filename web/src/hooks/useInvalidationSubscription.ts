import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { useSubscription, type AnyVariables, type DocumentInput } from "urql";
import { getGraphQLConnectionSnapshot, subscribeGraphQLConnection } from "../graphql/client";

interface SequencedInvalidationEvent {
  streamId: string;
  sequence: number;
}

interface UseInvalidationSubscriptionOptions<TData, TVariables extends AnyVariables, TEvent extends SequencedInvalidationEvent> {
  query: DocumentInput<TData, TVariables>;
  variables?: TVariables;
  pause?: boolean;
  resetKey?: string | null;
  canSchedule?: boolean;
  throttleMs?: number;
  extractEvent: (data: TData | undefined) => TEvent | null | undefined;
  shouldSchedule?: (event: TEvent) => boolean;
  onRefresh: () => void;
}

export function useInvalidationSubscription<
  TData,
  TVariables extends AnyVariables = AnyVariables,
  TEvent extends SequencedInvalidationEvent = SequencedInvalidationEvent
>(options: UseInvalidationSubscriptionOptions<TData, TVariables, TEvent>) {
  const {
    query,
    variables,
    pause = false,
    resetKey,
    canSchedule = true,
    throttleMs = 200,
    onRefresh
  } = options;
  const [{ data, error }, restart] = useSubscription<TData, TData, TVariables>({
    query,
    variables: variables as TVariables,
    pause
  });
  const connection = useSyncExternalStore(
    subscribeGraphQLConnection,
    getGraphQLConnectionSnapshot,
    getGraphQLConnectionSnapshot
  );

  const callbacks = useRef(options);
  callbacks.current = options;
  const currentResetKey = useRef(resetKey);
  currentResetKey.current = resetKey;

  const timer = useRef<number | null>(null);
  const cursor = useRef<SequencedInvalidationEvent | null>(null);
  const generation = useRef<number | null>(null);

  const schedule = useCallback(() => {
    if (!canSchedule || timer.current !== null) return;
    const expectedKey = resetKey;
    timer.current = window.setTimeout(() => {
      timer.current = null;
      if (currentResetKey.current === expectedKey) callbacks.current.onRefresh();
    }, throttleMs);
  }, [canSchedule, resetKey, throttleMs]);

  useEffect(() => {
    cursor.current = null;
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = null;
    };
  }, [resetKey]);

  useEffect(() => {
    const event = callbacks.current.extractEvent(data);
    if (!event) return;
    if (cursor.current?.streamId === event.streamId && cursor.current.sequence >= event.sequence) return;
    cursor.current = { streamId: event.streamId, sequence: event.sequence };
    if (callbacks.current.shouldSchedule && !callbacks.current.shouldSchedule(event)) return;
    schedule();
  }, [data, schedule]);

  useEffect(() => {
    if (connection.status !== "connected") return;
    if (generation.current !== null && generation.current !== connection.generation) {
      cursor.current = null;
      schedule();
    }
    generation.current = connection.generation;
  }, [connection.status, connection.generation, schedule]);

  return { schedule, error, restart, onRefresh };
}
