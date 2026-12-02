import { useFreshQuery as useQuery } from "./useFreshQuery";
import {
  DiscoverScenesDocumentDocument,
  type DiscoverScenesDocumentQuery,
  type DiscoverScenesDocumentQueryVariables,
  type DiscoverScenesInput,
  type DiscoverSortBy
} from "../graphql/generated/graphql";

const DISCOVER_PAGE_SIZE = 50;

interface UseDiscoverScenesOptions {
  enabled: boolean;
  sortBy?: DiscoverSortBy;
}

export function useDiscoverScenes(deferredQuery: string, options: UseDiscoverScenesOptions | boolean) {
  const { enabled, sortBy } = typeof options === "boolean" ? { enabled: options, sortBy: undefined } : options;

  const [{ data, fetching, error }] = useQuery<
    DiscoverScenesDocumentQuery,
    DiscoverScenesDocumentQueryVariables
  >({
    query: DiscoverScenesDocumentDocument,
    variables: {
      input: {
        query: deferredQuery,
        limit: DISCOVER_PAGE_SIZE,
        ...(sortBy ? { sortBy } : {})
      } satisfies DiscoverScenesInput
    },
    requestPolicy: "cache-and-network",
    pause: !enabled || deferredQuery.length === 0
  });

  return {
    result: data?.discoverScenes ?? null,
    results: data?.discoverScenes.items ?? [],
    fetching,
    error
  };
}
