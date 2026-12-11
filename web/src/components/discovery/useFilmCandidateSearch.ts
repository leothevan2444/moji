import { useCallback, useEffect, useRef, useState } from "react";
import { useClient } from "urql";
import { useFreshQuery } from "../../hooks/useFreshQuery";
import { useFragment } from "../../graphql/generated/fragment-masking";
import {
  ConfirmedTaskFilmDocument,
  TaskFilmCandidatesDocument,
  TaskFilmFieldsFragmentDoc,
  TaskFilmSourcesDocument,
  type TaskFilmFieldsFragment,
  type TaskFilmSearchInput,
  type TaskFilmSource
} from "../../graphql/generated/graphql";
import { describeQueryError } from "../../services/queryError";

export function formatFilmSourceLabel(endpoint: string, sources: readonly Pick<TaskFilmSource, "endpoint" | "name">[]): string {
  const name = sources.find((source) => source.endpoint === endpoint)?.name;
  if (name) return name;
  try {
    return new URL(endpoint).host;
  } catch {
    return endpoint;
  }
}

interface UseFilmCandidateSearchOptions {
  pause?: boolean;
  initialEndpoint?: string;
  fallbackEndpoint?: string;
}

export function useFilmCandidateSearch({
  pause = false,
  initialEndpoint = "",
  fallbackEndpoint = ""
}: UseFilmCandidateSearchOptions = {}) {
  const client = useClient();
  const [selectedEndpoint, setEndpoint] = useState(initialEndpoint);
  const [sourceQuery, retrySources] = useFreshQuery({
    query: TaskFilmSourcesDocument,
    pause
  });
  const sources = sourceQuery.data?.taskFilmSources ?? [];
  const endpoint =
    sources.find((source) => source.endpoint === selectedEndpoint)?.endpoint ??
    sources[0]?.endpoint ??
    fallbackEndpoint;

  const [items, setItems] = useState<TaskFilmFieldsFragment[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempted, setAttempted] = useState(false);
  const ticket = useRef(0);

  useEffect(
    () => () => {
      ticket.current++;
    },
    []
  );

  const reset = useCallback(() => {
    setItems([]);
    setError(null);
    setAttempted(false);
  }, []);

  const cancelPending = useCallback(() => {
    ticket.current++;
    setBusy(false);
  }, []);

  const runGuarded = useCallback(async <T,>(
    work: () => Promise<T>,
    beforeStart?: () => void
  ): Promise<{ completed: boolean; value?: T }> => {
    const current = ++ticket.current;
    beforeStart?.();
    setBusy(true);
    setError(null);
    try {
      const value = await work();
      if (current !== ticket.current) return { completed: false };
      return { completed: true, value };
    } catch (failure) {
      if (current === ticket.current) setError(describeQueryError(failure));
      return { completed: false };
    } finally {
      if (current === ticket.current) setBusy(false);
    }
  }, []);

  const searchCandidates = useCallback(async (input: TaskFilmSearchInput): Promise<void> => {
    const result = await runGuarded(
      async () => {
        const response = await client
          .query(
            TaskFilmCandidatesDocument,
            { input },
            { requestPolicy: "network-only" }
          )
          .toPromise();
        if (response.error) throw response.error;
        return (response.data?.taskFilmCandidates ?? []).map((item) =>
          useFragment(TaskFilmFieldsFragmentDoc, item)
        );
      },
      () => {
        setItems([]);
        setAttempted(true);
      }
    );
    if (result.completed && result.value) {
      setItems(result.value);
    }
  }, [client, runGuarded]);

  const confirmCandidate = useCallback(async (targetEndpoint: string, sceneId: string): Promise<TaskFilmFieldsFragment | null> => {
    const result = await runGuarded(async () => {
      const response = await client
        .query(
          ConfirmedTaskFilmDocument,
          { endpoint: targetEndpoint, sceneId },
          { requestPolicy: "network-only" }
        )
        .toPromise();
      if (response.error) throw response.error;
      if (!response.data) return null;
      return useFragment(TaskFilmFieldsFragmentDoc, response.data.taskFilm);
    });
    return result.completed ? (result.value ?? null) : null;
  }, [client, runGuarded]);

  return {
    sources,
    endpoint,
    setEndpoint,
    sourcesFetching: sourceQuery.fetching,
    sourcesError: sourceQuery.error,
    retrySources,
    items,
    busy,
    error,
    attempted,
    reset,
    cancelPending,
    runGuarded,
    searchCandidates,
    confirmCandidate
  };
}
