import { MultiFilterControl } from "../common/workspace-toolbar/MultiFilterControl";
import { useTranslation } from "react-i18next";
import type { TorrentSearchFieldsFragment } from "../../graphql/generated/graphql";
import "../../styles/workspace-toolbar.scss";
import "../../styles/discovery-sources.scss";

type Snapshot = Pick<TorrentSearchFieldsFragment, "sites">;
export function TorrentSearchSources({
  selected,
  onChange,
  disabled,
  snapshot,
}: {
  selected: string[];
  onChange: (ids: string[]) => void;
  disabled: boolean;
  snapshot?: Snapshot | null;
}) {
  const { t } = useTranslation();
  const sites = snapshot?.sites ?? [];
  return (
    <fieldset
      className="discovery-sources"
      disabled={disabled || !sites.length}
    >
      <MultiFilterControl
        measuring={false}
        filter={{
          id: "discovery-sites",
          multiple: true,
          label: t("discoverUi.filters.title"),
          value: selected,
          allLabel: t("candidateFilters.allSites"),
          selectedLabel: t("discoveryWorkspace.selectedSites", {
            count: selected.length,
          }),
          onChange,
          options: sites.map((site) => ({
            value: site.instanceId,
            label: `${site.name} (${site.candidateCount}) · ${t(`torrentSearch.siteStates.${site.state}`)}`,
          })),
        }}
      />
    </fieldset>
  );
}
