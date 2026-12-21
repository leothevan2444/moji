import { useClient } from "urql";
import { useFreshQuery as useQuery } from "./useFreshQuery";
import {
  PerformerWorkspaceDocument,
  StashPerformerDetailDocument,
  StashPerformerProfileDocument,
  type PerformerListOptions,
  type PerformerWorkspaceQuery,
  type PerformerWorkspaceQueryVariables,
  type StashPerformerDetailQuery,
  type StashPerformerDetailQueryVariables,
  type StashPerformerProfileQuery,
  type StashPerformerProfileQueryVariables
} from "../graphql/generated/graphql";


interface Options { options?: PerformerListOptions; enabled: boolean; preferCachedList?: boolean; search: string | null; page: number; pageSize: number; performerId: string | null; }

export function usePerformers({ enabled, preferCachedList = false, search, page, pageSize, performerId, options }: Options) {
  const client = useClient();
  const [{ data: listData, pending: fetchingStashPerformers, loading: loadingStashPerformers, error: stashPerformersError }, refreshStashPerformers] = useQuery<PerformerWorkspaceQuery, PerformerWorkspaceQueryVariables>({
    query: PerformerWorkspaceDocument, variables: { search, page, pageSize, options }, requestPolicy: preferCachedList ? "cache-first" : "cache-and-network", pause: !enabled
  });
  const [{ data: detailData, pending: fetchingPerformerDetail, loading: loadingPerformerDetail, error: performerDetailError }, refreshPerformerDetail] = useQuery<StashPerformerProfileQuery, StashPerformerProfileQueryVariables>({
    query: StashPerformerProfileDocument, variables: { id: performerId ?? "" }, requestPolicy: "cache-and-network", pause: !enabled || !performerId
  });
  const [{ data: summaryData, pending: fetchingPerformerSummary, loading: loadingPerformerSummary, error: performerSummaryError }, refreshPerformerSummary] = useQuery<StashPerformerDetailQuery, StashPerformerDetailQueryVariables>({
    query: StashPerformerDetailDocument, variables: { id: performerId ?? "" }, requestPolicy: "cache-and-network", pause: !enabled || !performerId
  });
  const stashPerformerPage = listData?.performerWorkspace.performers ?? null;
  const reloadStashPerformers = () => client.query(PerformerWorkspaceDocument, { search, page, pageSize, options }, { requestPolicy: "network-only" }).toPromise();
  return { loadingStashPerformers, loadingPerformerDetail, loadingPerformerSummary, performerFilterCounts: listData?.performerWorkspace.filterCounts ?? null, performerActivities:listData?.performerWorkspace.activities ?? [], performerSummary: summaryData?.stashPerformerDetail.performer.id === performerId ? summaryData.stashPerformerDetail : null, fetchingPerformerSummary, performerSummaryError, refreshPerformerSummary, stashPerformerPage, stashPerformers: stashPerformerPage?.items ?? [], subscribedPerformers: listData?.performerWorkspace.subscribedPerformers ?? [], performerDetail: detailData?.stashPerformerProfile.performer.id === performerId ? detailData.stashPerformerProfile : null, fetchingStashPerformers, fetchingPerformerDetail, stashPerformersError, performerDetailError, refreshStashPerformers, reloadStashPerformers, refreshPerformerDetail };
}
