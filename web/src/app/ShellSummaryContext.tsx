import { createContext, useContext } from "react";
import type { CombinedError } from "urql";
import type {
  HomePageDocumentQuery,
  HomeSubscriptionChecksQuery,
  ReleaseWorkSummaryQuery,
} from "../graphql/generated/graphql";

export type ShellRefresh = (options?: {
  requestPolicy?: "cache-first" | "cache-and-network" | "network-only" | "cache-only";
  silent?: boolean;
}) => void;

export interface ShellSummaryValue {
  readonly homeData: HomePageDocumentQuery | undefined;
  readonly homeError: CombinedError | undefined;
  readonly homeFetching: boolean;
  readonly refreshHome: ShellRefresh;
  readonly releaseData: ReleaseWorkSummaryQuery | undefined;
  readonly refreshRelease: ShellRefresh;
  readonly checksData: HomeSubscriptionChecksQuery | undefined;
  readonly refreshChecks: ShellRefresh;
  readonly openCheckHistory: (runId?: string | null) => void;
  readonly openTriageModal: () => void;
  readonly openReviewQueue: () => void;
}

export const ShellSummaryContext = createContext<ShellSummaryValue | null>(null);

export function useShellSummary(): ShellSummaryValue {
  const ctx = useContext(ShellSummaryContext);
  if (!ctx) {
    throw new Error("useShellSummary must be used inside AppLayout");
  }
  return ctx;
}
