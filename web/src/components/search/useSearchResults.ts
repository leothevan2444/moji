import { useCallback, useEffect, useRef, useState } from "react";
import {
  LocalSearchDocument,
  LocalSearchSource,
  type LocalSearchQuery,
} from "../../graphql/generated/graphql";
import { useFreshQuery } from "../../hooks/useFreshQuery";
import { mergeFilms, type SearchItem } from "./searchResultsModel";

// 6 × 96px = 8 × 72px = 12 × 48px = 576px (aggregate-search.scss).
export const SEARCH_PAGE_SIZES = { films: 6, performers: 8, work: 12 };
type Batch = NonNullable<LocalSearchQuery["localSearch"]>;

function useSource(
  source: LocalSearchSource,
  query: string,
  size: number,
  waiting: boolean,
) {
  const [batch, setBatch] = useState(1);
  const batches = useRef(new Map<number, Batch>());
  const [read, refresh] = useFreshQuery({
    query: LocalSearchDocument,
    variables: { query, source, page: batch, pageSize: size },
    pause: !query || waiting,
    requestPolicy: "cache-and-network",
  });
  const result =
    !waiting &&
    !read.fetching &&
    !read.error &&
    read.operation?.variables.page === batch
      ? read.data?.localSearch
      : null;
  if (result) batches.current.set(batch, result);
  const loaded = [...batches.current.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, value]) => value);
  const total = loaded.at(-1)?.total ?? null;
  const ready =
    batches.current.has(batch) && !read.fetching && !read.error && !waiting;
  const next = useCallback(() => setBatch((previous) => previous + 1), []);
  return {
    source,
    items: waiting ? [] : loaded.flatMap((value) => value.items),
    loading: waiting || read.fetching,
    error: waiting ? undefined : read.error,
    issues: waiting
      ? []
      : [...new Set(loaded.flatMap((value) => value.issues))],
    total,
    hasMore: total !== null && batch * size < total,
    next: ready && total !== null && batch * size < total ? next : null,
    refresh: () => refresh({ requestPolicy: "network-only" }),
  };
}

// Source batches and visible pages are deliberately separate: merging a film
// must not repeat it on a later page or turn source counts into a false total.
export function useSearchResults(
  query: string,
  compact: boolean,
  waiting: boolean,
  page: number,
) {
  const size = compact ? 3 : 8;
  const local = useSource(LocalSearchSource.Films, query, size, waiting);
  const stash = useSource(LocalSearchSource.Scenes, query, size, waiting);
  const performers = useSource(
    LocalSearchSource.Performers,
    query,
    size,
    waiting,
  );
  const work = useSource(LocalSearchSource.Work, query, size, waiting);
  const filmOrder = useRef<string[]>([]);
  const films = mergeFilms([...local.items, ...stash.items]);
  for (const item of films)
    if (!item.identities.some((key) => filmOrder.current.includes(key)))
      filmOrder.current.push(item.identities[0] ?? item.id);
  const filmIndex = (item: SearchItem) =>
    Math.min(
      ...item.identities.map((key) => {
        const index = filmOrder.current.indexOf(key);
        return index < 0 ? Number.MAX_SAFE_INTEGER : index;
      }),
    );
  films.sort((a, b) => filmIndex(a) - filmIndex(b));
  const definitions = [
    {
      category: "films" as const,
      sources: [local, stash],
      items: films,
      keyFor: (item: SearchItem) =>
        filmOrder.current[filmIndex(item)] ?? item.id,
    },
    {
      category: "performers" as const,
      sources: [performers],
      items: performers.items,
      keyFor: (item: SearchItem) => item.id,
    },
    {
      category: "work" as const,
      sources: [work],
      items: work.items,
      keyFor: (item: SearchItem) => item.id,
    },
  ];
  const groups = definitions.map((group) => {
    const capacity = compact ? 2 : SEARCH_PAGE_SIZES[group.category];
    const end = page * capacity;
    const totalKnown =
      group.category !== "films" &&
      group.sources.every(
        (source) =>
          source.total !== null && source.issues.length === 0 && !source.error,
      );
    const total = totalKnown
      ? group.sources.reduce((sum, source) => sum + source.total!, 0)
      : null;
    const complete = group.sources.every(
      (source) =>
        source.total !== null &&
        !source.hasMore &&
        !source.loading &&
        !source.error &&
        source.issues.length === 0,
    );
    const groupTotal = total ?? (complete ? group.items.length : null);
    return {
      ...group,
      rows: group.items.slice((page - 1) * capacity, end),
      loading:
        group.sources.some((source) => source.loading) &&
        group.items.length < end,
      hasNext: group.items.length > end || (total !== null && total > end),
      total: groupTotal,
      capacity,
      finished:
        groupTotal !== null &&
        groupTotal > 0 &&
        (page - 1) * capacity >= groupTotal,
      // One unique film of lookahead establishes whether a real next page
      // exists; actors/work already have exact, non-overlapping source totals.
      target: end + (group.category === "films" ? 1 : 0),
    };
  });
  useEffect(() => {
    if (compact || waiting) return;
    for (const group of groups) {
      if (group.items.length >= group.target) continue;
      for (const source of group.sources) source.next?.();
    }
  });
  return {
    groups,
    loading: groups.some((group) => group.loading),
    hasNext: groups.some((group) => group.hasNext),
    totalPages: groups.every((group) => group.total !== null)
      ? Math.max(
          1,
          ...groups.map((group) => Math.ceil(group.total! / group.capacity)),
        )
      : null,
  };
}
export type SearchGroup = ReturnType<typeof useSearchResults>["groups"][number];
