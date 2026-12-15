import { useCallback } from "react";
import { useSearchParams } from "react-router";
import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import {
  IndexerReviewDocument,
  LibraryGrowthDocument,
  SubscriptionReviewDocument,
  TaskReviewDocument
} from "../../graphql/generated/graphql";
import { describeQueryError } from "../../services/queryError";
import { StatsPage, type StatsRangeDays } from "../../pages/StatsPage";

function parseRangeDays(raw: string | null): StatsRangeDays {
  if (raw === "7") return 7;
  if (raw === "90") return 90;
  return 30;
}

export function Component() {
  const [params, setParams] = useSearchParams();
  const days = parseRangeDays(params.get("range"));

  const onChangeDays = useCallback(
    (nextDays: StatsRangeDays) => {
      setParams(
        prev => {
          const next = new URLSearchParams(prev);
          next.set("range", String(nextDays));
          return next;
        },
        { preventScrollReset: true }
      );
    },
    [setParams]
  );

  const [taskRes, refreshTask] = useQuery({
    query: TaskReviewDocument,
    variables: { days },
    requestPolicy: "cache-and-network"
  });
  const [subRes, refreshSub] = useQuery({
    query: SubscriptionReviewDocument,
    variables: { days },
    requestPolicy: "cache-and-network"
  });
  const [libRes, refreshLib] = useQuery({
    query: LibraryGrowthDocument,
    variables: { days },
    requestPolicy: "cache-and-network"
  });
  const [idxRes, refreshIdx] = useQuery({
    query: IndexerReviewDocument,
    variables: { days },
    requestPolicy: "cache-and-network"
  });

  return (
    <StatsPage
      days={days}
      onChangeDays={onChangeDays}
      taskReview={{
        data: taskRes.data?.taskReview ?? null,
        fetching: taskRes.fetching,
        error: taskRes.error ? describeQueryError(taskRes.error) : null,
        onRetry: () => refreshTask({ requestPolicy: "network-only" })
      }}
      subscriptionReview={{
        data: subRes.data?.subscriptionReview ?? null,
        fetching: subRes.fetching,
        error: subRes.error ? describeQueryError(subRes.error) : null,
        onRetry: () => refreshSub({ requestPolicy: "network-only" })
      }}
      libraryGrowth={{
        data: libRes.data?.libraryGrowth ?? null,
        fetching: libRes.fetching,
        error: libRes.error ? describeQueryError(libRes.error) : null,
        onRetry: () => refreshLib({ requestPolicy: "network-only" })
      }}
      indexerReview={{
        data: idxRes.data?.indexerReview ?? null,
        fetching: idxRes.fetching,
        error: idxRes.error ? describeQueryError(idxRes.error) : null,
        onRetry: () => refreshIdx({ requestPolicy: "network-only" })
      }}
    />
  );
}
