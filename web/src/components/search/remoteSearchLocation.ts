import {
  parseDiscoverSearchParams,
  serializeDiscoverSearchParams,
  type DiscoverSearchState,
} from "../../app/searchParams";

const prefix = "search.remote.";

export function readRemoteSearch(
  params: URLSearchParams,
): DiscoverSearchState | null {
  const source = params.get(prefix + "source");
  if (source !== "stashbox" && source !== "indexers") return null;
  const local = new URLSearchParams();
  for (const [key, value] of params)
    if (key.startsWith(prefix)) local.append(key.slice(prefix.length), value);
  const state = parseDiscoverSearchParams(local);
  return state.q || state.run ? state : null;
}

export function closeRemoteSearch(params: URLSearchParams) {
  const next = new URLSearchParams(params);
  for (const key of [...next.keys()])
    if (key.startsWith(prefix)) next.delete(key);
  return next;
}

export function writeRemoteSearch(
  params: URLSearchParams,
  state: DiscoverSearchState,
) {
  const next = closeRemoteSearch(params);
  for (const [key, value] of serializeDiscoverSearchParams(state))
    next.append(prefix + key, value);
  // The marker is explicit even though StashBox is the discovery default.
  next.set(prefix + "source", state.source);
  return next;
}

export function openRemoteSearch(
  params: URLSearchParams,
  source: DiscoverSearchState["source"],
  query: string,
  run = "",
) {
  return writeRemoteSearch(
    params,
    parseDiscoverSearchParams(
      new URLSearchParams({ source, q: query.trim(), run }),
    ),
  );
}
