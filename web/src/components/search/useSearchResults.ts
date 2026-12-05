import { useRef } from "react";
import {
  LocalSearchDocument,
  LocalSearchSource,
} from "../../graphql/generated/graphql";
import { useFreshQuery } from "../../hooks/useFreshQuery";
import { SEARCH_LAYOUT } from "./searchLayout";

interface SearchScope {
  query: string;
  page: number;
  compact: boolean;
  waiting: boolean;
}

function useSearchGroup(source: LocalSearchSource, scope: SearchScope) {
  const { query, page, compact, waiting } = scope;
  const pageSize = compact ? 3 : SEARCH_LAYOUT[source].pageSize;
  const [read, refresh] = useFreshQuery({
    query: LocalSearchDocument,
    variables: { query, source, page, pageSize },
    pause: !query || waiting,
    requestPolicy: "cache-and-network",
  });
  const loading = waiting || read.fetching;
  const result = loading || read.error ? null : read.data?.localSearch;
  // Retain counts for navigation while a user read hides the old rows.
  const lastTotal = useRef<number | null>(null);
  if (result) lastTotal.current = result.total;
  const total = result?.total ?? lastTotal.current;
  const finished =
    total !== null && total > 0 && (page - 1) * pageSize >= total;
  return {
    source,
    pageSize,
    loading,
    error: read.error,
    result,
    total,
    // Task workspace reads clamp out-of-range requests to their last page.
    // A shared search page must show exhaustion instead of repeating that page.
    items: finished ? [] : (result?.items ?? []),
    finished,
    refresh: () => refresh({ requestPolicy: "network-only" }),
  };
}

export type SearchGroup = ReturnType<typeof useSearchGroup>;

export function useSearchResults(scope: SearchScope) {
  const tasks = useSearchGroup(LocalSearchSource.Tasks, scope);
  const downloads = useSearchGroup(LocalSearchSource.Downloads, scope);
  const scenes = useSearchGroup(LocalSearchSource.Scenes, scope);
  const performers = useSearchGroup(LocalSearchSource.Performers, scope);
  const groups = [tasks, downloads, scenes, performers];
  return {
    groups,
    loading: groups.some((group) => group.loading),
    incomplete: groups.some((group) => group.total === null || group.error),
    pages: Math.max(
      1,
      ...groups.map((group) => Math.ceil((group.total ?? 0) / group.pageSize)),
    ),
  };
}
