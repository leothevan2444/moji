import { useCallback } from "react";
import { TorrentSearchEventsDocument } from "../graphql/generated/graphql";
import { useInvalidationSubscription } from "./useInvalidationSubscription";

export function useTorrentSearchEvents(id: string | null, onRefresh: () => void, enabled = true) {
  const { schedule, error, restart } = useInvalidationSubscription({
    query: TorrentSearchEventsDocument,
    variables: { id: id ?? "" },
    pause: !id || !enabled,
    resetKey: id,
    canSchedule: Boolean(id),
    extractEvent: (data) => {
      const event = data?.torrentSearchEvents;
      return event && event.searchId === id ? event : null;
    },
    onRefresh
  });

  const retry = useCallback(() => {
    if (id && enabled) restart({ pause: false });
    schedule();
  }, [id, enabled, restart, schedule]);

  return { error, retry };
}
