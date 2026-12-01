import { useCallback, useEffect, useState } from "react";

import { useFreshQuery as useQuery } from "./useFreshQuery";
import { useIndexerEvents } from "./useIndexerEvents";
import { HomeIndexerSummaryDocument, IndexerEventKind, type HomeIndexerSummaryQuery } from "../graphql/generated/graphql";

export function useHomeIndexers(hours = 72) {
  const [{ data, error, fetching }, requery] = useQuery({ query: HomeIndexerSummaryDocument, variables: {hours}, requestPolicy: "network-only" });
  const [snapshot, setSnapshot] = useState<HomeIndexerSummaryQuery["homeIndexerSummary"] | null>(null);
  const read = useCallback(() => requery({ requestPolicy: "network-only", silent: true }), [requery]);
  const events = useIndexerEvents(read, [IndexerEventKind.Configuration, IndexerEventKind.Catalog, IndexerEventKind.Site]);
  const refresh = useCallback(() => { requery({ requestPolicy: "network-only" }); if (events.error) events.retry(); }, [requery, events.error, events.retry]);
  useEffect(() => { if (data?.homeIndexerSummary?.hours === hours) setSnapshot(data.homeIndexerSummary); }, [data, hours]);
  useEffect(() => {
    const visible = () => { if (!document.hidden) read(); };
    document.addEventListener("visibilitychange", visible);
    return () => document.removeEventListener("visibilitychange", visible);
  }, [read]);
  return { snapshot, error: error ?? events.error, fetching, refresh };
}
