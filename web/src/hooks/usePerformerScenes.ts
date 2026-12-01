import { useCallback, useEffect } from "react";
import { usePerformerSubscriptionEvents } from "./usePerformerSubscriptionEvents";

import { useFreshQuery as useQuery } from "./useFreshQuery";
import { StashPerformerScenesDocument, type SceneCastFilter, type LibraryFilter, type SceneSourceFilter, type StashPerformerScenesQuery, type StashPerformerScenesQueryVariables } from "../graphql/generated/graphql";

interface Options { enabled: boolean; performerId: string | null; search: string | null; source: SceneSourceFilter; cast: SceneCastFilter; library: LibraryFilter; page: number; pageSize: number; }

export function usePerformerScenes({ enabled, performerId, search, source, cast, library, page, pageSize }: Options) {
  const [{ data, pending: fetchingPerformerScenes, loading: loadingPerformerScenes, error: performerScenesError }, refreshPerformerScenes] = useQuery<StashPerformerScenesQuery, StashPerformerScenesQueryVariables>({
    query: StashPerformerScenesDocument,
    variables: { id: performerId ?? "", input: { search, source, cast, inLibrary: library, page, pageSize } },
    requestPolicy: "cache-and-network", pause: !enabled || !performerId
  });
  const refresh = useCallback(() => {
    if (enabled && performerId) refreshPerformerScenes({ requestPolicy: "network-only", silent: true });
  }, [enabled, performerId, refreshPerformerScenes]);
  const { event } = usePerformerSubscriptionEvents({ enabled: enabled && Boolean(performerId), onRefresh: refresh });
  useEffect(() => {
    if (!enabled || !performerId || event?.performerId !== performerId) return;
    // One page read for a burst of release updates; never one request per card.
    const timer = window.setTimeout(refresh, 200);
    return () => window.clearTimeout(timer);
  }, [enabled, performerId, event?.performerId, event?.sequence, refresh]);
  return { loadingPerformerScenes, performerScenePage: data?.stashPerformerScenes ?? null, performerScenes: data?.stashPerformerScenes.items ?? [], fetchingPerformerScenes, performerScenesError, refreshPerformerScenes };
}
