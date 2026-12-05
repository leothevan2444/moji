import { useSearchParams } from "react-router";
import { DiscoverySearchWindow } from "../discovery/DiscoverySearchWindow";
import {
  useDiscoverySearch,
  type DiscoverySearchUpdate,
} from "../discovery/useDiscoverySearch";
import {
  closeRemoteSearch,
  readRemoteSearch,
  writeRemoteSearch,
} from "./remoteSearchLocation";
import type { DiscoverSearchState } from "../../app/searchParams";

export function RemoteSearchWindow({ state }: { state: DiscoverSearchState }) {
  const [, setParams] = useSearchParams();
  const update: DiscoverySearchUpdate = (patch, replace = true) => {
    setParams(
      (previous) => {
        const current = readRemoteSearch(previous);
        return current
          ? writeRemoteSearch(previous, { ...current, ...patch })
          : previous;
      },
      { replace, preventScrollReset: true },
    );
  };
  const search = useDiscoverySearch(state, update);
  return (
    <DiscoverySearchWindow
      search={search}
      onClose={() =>
        setParams(closeRemoteSearch, {
          replace: true,
          preventScrollReset: true,
        })
      }
    />
  );
}
