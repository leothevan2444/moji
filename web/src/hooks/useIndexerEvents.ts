import { useCallback, useRef } from "react";
import { IndexerEventsDocument, IndexerEventKind } from "../graphql/generated/graphql";
import { useInvalidationSubscription } from "./useInvalidationSubscription";

// Notifications invalidate a bounded current-state query. Sequence gaps and a
// new stream therefore recover with the same read as an ordinary change.
export function useIndexerEvents(onRefresh: () => void, kinds?: readonly IndexerEventKind[]) {
  const accepted = useRef(kinds);
  accepted.current = kinds;

  const { schedule, error, restart } = useInvalidationSubscription({
    query: IndexerEventsDocument,
    extractEvent: (data) => data?.indexerEvents,
    shouldSchedule: (event) => event.kind === IndexerEventKind.Ready || !accepted.current || accepted.current.includes(event.kind),
    onRefresh
  });

  const retry = useCallback(() => restart({ pause: false }), [restart]);
  return { schedule, error, retry };
}
