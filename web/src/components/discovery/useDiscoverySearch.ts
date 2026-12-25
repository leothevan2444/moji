import { useDeferredValue, useEffect, useRef, useState } from "react";
import { useAppTimezone } from "../../hooks/useAppTimezone";
import { useDiscoverScenes } from "../../hooks/useDiscoverScenes";
import { useTorrentSearch } from "../../hooks/useTorrentSearch";
import { useTorrentSelectionPreview } from "../../hooks/useTorrentSelectionPreview";
import { useSearchHistory } from "../../hooks/useSearchHistory";
import { DISCOVERY_PAGE_SIZE } from "../../constants";
import {
  DiscoverSortBy,
  TorrentSearchSort,
  TorrentSearchState,
  type DiscoverScenesDocumentQuery,
  type TaskFilmFieldsFragment,
} from "../../graphql/generated/graphql";
import type { DiscoverSearchState } from "../../app/searchParams";
export type ResourceChoice = {
  resourceOnly?: boolean;
  searchId?: string;
  candidateId?: string;
  title?: string;
  sourceName?: string;
  resourceUrl?: string;
  endpoint?: string;
  sceneId?: string;
};

export type DiscoverySearchUpdate = (
  patch: Partial<DiscoverSearchState>,
  replace?: boolean,
) => void;
export function useDiscoverySearch(
  state: DiscoverSearchState,
  update: DiscoverySearchUpdate,
) {
  useAppTimezone();
  const history = useSearchHistory();
  const [confirmResource, setConfirmResource] = useState<ResourceChoice | null>(
    null,
  );
  const current = useRef({ state, update });
  current.current = { state, update };
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const query = useDeferredValue(state.q);
  const mode = state.source;
  const stashSort = state.sort
    .toUpperCase()
    .replaceAll("-", "_") as DiscoverSortBy;
  const torrentSort = state.sort
    .toUpperCase()
    .replaceAll("-", "_") as TorrentSearchSort;
  const [ruleGroup, setRuleGroup] = useState(state.ruleGroup);
  useEffect(() => setRuleGroup(state.ruleGroup), [state.ruleGroup]);
  const [selectionTarget, setSelectionTarget] =
    useState<TaskFilmFieldsFragment | null>(null);
  const discovered = useDiscoverScenes(query, {
    enabled: mode === "stashbox",
    sortBy: stashSort,
  });
  const runID = mode === "indexers" && state.run ? state.run : null;
  const torrents = useTorrentSearch(
    runID,
    (state.page - 1) * DISCOVERY_PAGE_SIZE,
    DISCOVERY_PAGE_SIZE,
    torrentSort,
    "",
    "",
    state.instances,
  );
  const preview = useTorrentSelectionPreview();
  useEffect(() => {
    preview.clear();
  }, [runID]);
  const snapshot = torrents.snapshot;
  const running =
    snapshot?.state === TorrentSearchState.Queued ||
    snapshot?.state === TorrentSearchState.Running;
  const [previewSites, setPreviewSites] = useState("");
  const activePreview =
    preview.value?.searchId === runID &&
    preview.value.searchRevision === snapshot?.revision &&
    preview.value.offset === (state.page - 1) * DISCOVERY_PAGE_SIZE &&
    previewSites === [...state.instances].sort().join("\0")
      ? preview.value
      : null;
  const resultsLoading = torrents.fetching || torrents.starting || preview.busy;
  const candidates = resultsLoading
    ? []
    : (activePreview?.candidates ?? snapshot?.candidates ?? []);
  const total =
    mode === "stashbox"
      ? discovered.results.length
      : (activePreview?.total ?? snapshot?.total ?? 0);
  const pages = Math.max(1, Math.ceil(total / DISCOVERY_PAGE_SIZE));
  const page = state.page;
  const keywords = snapshot?.keywords ?? state.q;
  useEffect(() => {
    if (
      mode === "indexers" &&
      snapshot &&
      !running &&
      !torrents.fetching &&
      !activePreview &&
      state.page > pages
    )
      update({ page: pages });
  }, [
    mode,
    snapshot?.id,
    snapshot?.revision,
    running,
    torrents.fetching,
    state.page,
    pages,
    !!activePreview,
  ]);

  const beginSearch = async (q: string, refresh = false) => {
    if (!q.trim()) return;
    history.push(q.trim());
    const scope = current.current.state;
    const id = await torrents.start({
      keywords: q.trim(),
      refresh,
    });
    if (
      id &&
      mounted.current &&
      current.current.state.q === scope.q &&
      current.current.state.source === scope.source &&
      current.current.state.run === scope.run
    )
      current.current.update(
        { q: q.trim(), source: "indexers", run: id, page: 1 },
        false,
      );
  };
  const applyPreview = async (
    targetPage = state.page,
    sort = torrentSort,
    instances = state.instances,
  ) => {
    if (!runID || running) return false;
    if (!selectionTarget) return false;
    const result = await preview.preview({
      searchId: runID,
      groupID: ruleGroup,
      instanceIds: instances,
      endpoint: selectionTarget.endpoint,
      sceneId: selectionTarget.sceneId,
      confirmationDigest: selectionTarget.confirmationDigest,
      offset: (targetPage - 1) * DISCOVERY_PAGE_SIZE,
      limit: DISCOVERY_PAGE_SIZE,
      sortBy: sort,
    });
    if (result) {
      setPreviewSites([...instances].sort().join("\0"));
      update({
        ruleGroup,
        instances,
        page: targetPage,
        sort: String(sort).toLowerCase().replaceAll("_", "-"),
      });
    }
    return !!result;
  };
  const move = async (targetPage: number, sort = state.sort) => {
    if (
      activePreview &&
      !(await applyPreview(
        targetPage,
        sort.toUpperCase().replaceAll("-", "_") as TorrentSearchSort,
      ))
    )
      return;
    update({ page: targetPage, sort });
  };
  const queueCandidate = async (id: string, _code: string) => {
    setConfirmResource({
      searchId: runID ?? undefined,
      candidateId: id,
      title: candidates.find((c) => c.id === id)?.title,
      sourceName: candidates.find((c) => c.id === id)?.instanceName,
    });
    return true;
  };
  const chooseScene = (
    item: DiscoverScenesDocumentQuery["discoverScenes"]["items"][number],
  ) => {
    setConfirmResource({
      endpoint: item.stashBoxEndpoint,
      sceneId: item.sceneId,
    });
  };
  return {
    state,
    update,
    history,
    confirmResource,
    setConfirmResource,
    query,
    mode,
    stashSort,
    torrentSort,
    ruleGroup,
    setRuleGroup,
    selectionTarget,
    setSelectionTarget,
    discovered,
    runID,
    torrents,
    preview,
    snapshot,
    running,
    activePreview,
    resultsLoading,
    candidates,
    total,
    pages,
    page,
    keywords,
    beginSearch,
    applyPreview,
    move,
    queueCandidate,
    chooseScene,
  };
}
export type DiscoverySearch = ReturnType<typeof useDiscoverySearch>;
