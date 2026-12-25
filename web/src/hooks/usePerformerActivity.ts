import { useCallback } from "react";

import { useFreshQuery as useQuery } from "./useFreshQuery";
import { PerformerActivityDocument } from "../graphql/generated/graphql";
import { useSubscriptionCheckPolling } from "./useSubscriptionCheckPolling";

export function usePerformerActivity(id: string | null, checking: boolean) {
 const [result, refresh] = useQuery({ query: PerformerActivityDocument, variables: {id:id ?? ""}, pause:!id, requestPolicy: "cache-and-network" });
 const reload = useCallback(() => refresh({requestPolicy:"network-only"}),[refresh]);
 const poll=useCallback(()=>refresh({requestPolicy:"network-only",silent:true}),[refresh]);
 useSubscriptionCheckPolling(Boolean(id),checking,poll);
 return { loading: result.fetching, activity: result.data?.performerActivity.id === id ? result.data.performerActivity : undefined, error:result.operation?.variables.id === id ? result.error : undefined, reload };
}
