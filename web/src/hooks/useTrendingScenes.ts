import { useEffect, useRef, useState } from "react";
import { useClient } from "urql";
import type { CombinedError } from "@urql/core";
import { useFragment as readFragment } from "../graphql/generated/fragment-masking";
import {
  TrendingScenesDocument,
  TrendingPageFieldsFragmentDoc,
  type TrendingPageFieldsFragment,
} from "../graphql/generated/graphql";
import { useFreshQuery } from "./useFreshQuery";

export const TRENDING_PAGE_SIZE = 12;
export type TrendingScene = TrendingPageFieldsFragment["items"][number];

// Mounted per source so changing sources discards pagination and cancels reads.
export function useTrendingScenes(endpoint: string, columns: number) {
  const client = useClient();
  const input = {
    endpoint: endpoint || undefined,
    page: 1,
    pageSize: TRENDING_PAGE_SIZE,
  };
  const [result, reload] = useFreshQuery({
    query: TrendingScenesDocument,
    variables: { input },
    requestPolicy: "cache-and-network",
  });
  const [expanded, setExpanded] = useState<{
    batchId: string;
    pages: TrendingPageFieldsFragment[];
    count: number;
  } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<CombinedError>();
  const moreRequest = useRef<AbortController | null>(null);
  useEffect(() => () => moreRequest.current?.abort(), []);
  const data = readFragment(
    TrendingPageFieldsFragmentDoc,
    result.data?.trendingScenes,
  );
  // A newer first page immediately discards expansion from the previous batch.
  const currentExpansion =
    expanded?.batchId === data?.batchId ? expanded : null;
  const pages = currentExpansion?.pages ?? [];
  const requestedCount = currentExpansion?.count ?? 0;
  const loaded = [
    ...new Map(
      [...(data?.items ?? []), ...pages.flatMap((page) => page.items)].map(
        (scene) => [scene.key, scene],
      ),
    ).values(),
  ];
  const visibleCount = Math.max(columns * 2, requestedCount);
  const lastPage = pages.at(-1) ?? data;
  const loading = result.fetching;

  const loadMore = async () => {
    if (!data || loading || moreRequest.current) return;
    const target = visibleCount + columns * 2;
    setMoreError(undefined);
    if (
      target <= loaded.length ||
      !lastPage ||
      lastPage.page >= lastPage.totalPages
    ) {
      setExpanded({ batchId: data.batchId, pages, count: target });
      return;
    }
    const controller = new AbortController();
    moreRequest.current = controller;
    setLoadingMore(true);
    try {
      const next = await client
        .query(
          TrendingScenesDocument,
          {
            input: { ...input, page: lastPage.page + 1 },
          },
          {
            requestPolicy: "network-only",
            fetchOptions: { signal: controller.signal },
          },
        )
        .toPromise();
      if (controller.signal.aborted) return;
      if (next.error) {
        setMoreError(next.error);
        return;
      }
      const page = readFragment(
        TrendingPageFieldsFragmentDoc,
        next.data?.trendingScenes,
      );
      if (page && page.batchId !== data.batchId) {
        // Expiry or another browser's refresh started a new ranking. Read its
        // first page rather than appending the new page to the old list.
        const first = await client
          .query(
            TrendingScenesDocument,
            { input },
            {
              requestPolicy: "network-only",
              fetchOptions: { signal: controller.signal },
            },
          )
          .toPromise();
        if (controller.signal.aborted) return;
        if (first.error) {
          setMoreError(first.error);
          return;
        }
        setExpanded(null);
      } else if (page) {
        setExpanded({
          batchId: data.batchId,
          pages: [...pages, page],
          count: target,
        });
      }
    } finally {
      if (!controller.signal.aborted) setLoadingMore(false);
      moreRequest.current = null;
    }
  };
  return {
    data,
    items: loaded.slice(0, visibleCount),
    loading,
    loadingMore,
    error: result.error,
    moreError,
    hasMore: Boolean(
      data &&
      (loaded.length > visibleCount ||
        (lastPage && lastPage.page < lastPage.totalPages)),
    ),
    retry: () => reload({ requestPolicy: "network-only" }),
    loadMore,
  };
}
