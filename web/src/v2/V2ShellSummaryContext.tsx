import { createContext, useContext } from "react";
import type { CombinedError } from "urql";
import type {
  HomePageDocumentQuery,
  HomeSubscriptionChecksQuery,
  ReleaseWorkSummaryQuery,
} from "../graphql/generated/graphql";

export type V2ShellRefresh = (options?: {
  requestPolicy?: "cache-first" | "cache-and-network" | "network-only" | "cache-only";
  silent?: boolean;
}) => void;

export interface V2ShellSummaryValue {
  readonly homeData: HomePageDocumentQuery | undefined;
  readonly homeError: CombinedError | undefined;
  readonly homeFetching: boolean;
  readonly refreshHome: V2ShellRefresh;
  readonly releaseData: ReleaseWorkSummaryQuery | undefined;
  readonly refreshRelease: V2ShellRefresh;
  readonly checksData: HomeSubscriptionChecksQuery | undefined;
  readonly refreshChecks: V2ShellRefresh;
  readonly openCheckHistory: (runId?: string | null) => void;
  readonly openTriageModal: () => void;
  readonly openReviewQueue: () => void;
}

export const V2ShellSummaryContext = createContext<V2ShellSummaryValue | null>(null);

export function useV2ShellSummary(): V2ShellSummaryValue {
  const ctx = useContext(V2ShellSummaryContext);
  if (!ctx) {
    throw new Error("useV2ShellSummary must be used inside V2AppLayout");
  }
  return ctx;
}
