import { useCallback, useRef, useState } from "react";
import { createRequest } from "@urql/core";
import {
  useQuery,
  type AnyVariables,
  type UseQueryArgs,
  type UseQueryResponse,
} from "urql";

type QueryContext = Parameters<UseQueryResponse<unknown, AnyVariables>[1]>[0];
type ExecuteQuery = (context?: QueryContext & { silent?: boolean }) => void;
type FreshQueryResponse<Data, Variables extends AnyVariables> = [
  UseQueryResponse<Data, Variables>[0] & { loading: boolean; pending: boolean },
  ExecuteQuery,
];

/** User reads have visible loading; events and polling opt into silent execution. */
export function useFreshQuery<
  Data,
  Variables extends AnyVariables = AnyVariables,
>(args: UseQueryArgs<Variables, Data>): FreshQueryResponse<Data, Variables> {
  const [result, execute] = useQuery<Data, Variables>(args);
  const [, render] = useState(0);
  const key = createRequest(args.query, args.variables).key;
  const currentResult = useRef(result);
  currentResult.current = result;
  const scope = useRef({
    key,
    ready: false,
    manual: false,
    requestedFrom: result,
    error: result.error,
  });
  if (scope.current.key !== key)
    scope.current = {
      key,
      ready: false,
      manual: false,
      requestedFrom: result,
      error: result.error,
    };
  const pending = Boolean(result.fetching || result.stale);
  if (!pending && result !== scope.current.requestedFrom)
    scope.current.manual = false;
  if (
    !pending &&
    (result.data !== undefined || result.error !== undefined) &&
    (!result.operation || result.operation.key === key)
  ) {
    scope.current.ready = true;
    scope.current.error = result.error;
  }
  const loading = (pending && !scope.current.ready) || scope.current.manual;
  const error = loading
    ? undefined
    : pending
      ? (scope.current.error ?? result.error)
      : result.error;
  const refresh = useCallback<ExecuteQuery>(
    (context = {}) => {
      const { silent = false, ...options } = context;
      if (!silent) {
        scope.current.manual = true;
        scope.current.requestedFrom = currentResult.current;
        render((value) => value + 1);
      }
      execute(options);
    },
    [execute],
  );
  return [{ ...result, error, pending, fetching: loading, loading }, refresh];
}
