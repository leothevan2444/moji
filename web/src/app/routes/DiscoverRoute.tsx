import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation, useSearchParams } from "react-router";
import { DiscoveryPage } from "../../pages/DiscoveryPage";
import { TrendingScenes } from "../../components/discovery/TrendingScenes";
import { DiscoverySearchWindow } from "../../components/discovery/DiscoverySearchWindow";
import { useDiscoverySearch } from "../../components/discovery/useDiscoverySearch";
import {
  parseDiscoverSearchParams,
  serializeDiscoverSearchParams,
} from "../searchParams";
import { describeQueryError } from "../../services/queryError";

export function Component() {
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const state = parseDiscoverSearchParams(params);
  const latestSearch = useRef({ search: location.search, state });
  if (latestSearch.current.search !== location.search)
    latestSearch.current = { search: location.search, state };
  const update = (patch: Partial<typeof state>, replace = true) => {
    const nextState = { ...latestSearch.current.state, ...patch };
    latestSearch.current.state = nextState;
    setParams(serializeDiscoverSearchParams(nextState), {
      replace,
      preventScrollReset: true,
    });
  };
  const search = useDiscoverySearch(state, update);
  const { mode, discovered, torrents, history, setConfirmResource } = search;
  const [draft, setDraft] = useState(state.q);
  const [focused, setFocused] = useState(false);
  const [historyVisible, setHistoryVisible] = useState(false);
  useEffect(() => setDraft(state.q), [state.q]);
  const beginSearch = (q: string) => {
    setHistoryVisible(false);
    return search.beginSearch(q);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const q = draft.trim();
    if (!q) return;
    if (mode === "indexers") void beginSearch(q);
    else {
      history.push(q);
      setHistoryVisible(false);
      update({ q, page: 1 }, false);
    }
  };
  return (
    <>
      <DiscoveryPage
        query={draft}
        searching={
          mode === "stashbox" ? discovered.fetching : torrents.starting
        }
        inputFocused={focused}
        mode={mode}
        history={history.history}
        historyVisible={historyVisible}
        onQueryChange={(value) => {
          setDraft(value);
          setHistoryVisible(!value.trim() && focused);
        }}
        onInputFocus={() => {
          setFocused(true);
          setHistoryVisible(!draft.trim());
        }}
        onInputBlur={() => {
          setFocused(false);
          setHistoryVisible(false);
        }}
        onSubmit={submit}
        onModeChange={(source) =>
          update({ source, run: "", sort: "relevance", page: 1 })
        }
        onPickHistory={(q) => {
          setDraft(q);
          setHistoryVisible(false);
          if (mode === "indexers") void beginSearch(q);
          else {
            history.push(q);
            update({ q, page: 1 }, false);
          }
        }}
        onRemoveHistory={history.remove}
        onClearHistory={history.clear}
        onDismissHistory={() => setHistoryVisible(false)}
        onCreateTask={() => setConfirmResource({ resourceOnly: true })}
      >
        <TrendingScenes
          onDownload={(scene) =>
            setConfirmResource({
              endpoint: scene.stashBoxEndpoint,
              sceneId: scene.sceneId,
            })
          }
        />
      </DiscoveryPage>
      {mode === "indexers" && torrents.error && !state.q && !state.run ? (
        <p className="inline-error">{describeQueryError(torrents.error)}</p>
      ) : null}

      <DiscoverySearchWindow
        search={search}
        onClose={() => update({ q: "", run: "", page: 1 })}
      />
    </>
  );
}
