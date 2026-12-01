import { useTranslation } from "react-i18next";

import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import { AboutSettingsTabDocument } from "../../graphql/generated/graphql";
import { SettingsCard, SettingsError, SettingsLoading } from "./SettingsTabCommon";
import { APP_VERSION } from "../../version";

export default function AboutSettingsTab() {
  const { t } = useTranslation();
  const [{ data, fetching, error }, refresh] = useQuery({ query: AboutSettingsTabDocument });
  if (fetching) return <SettingsLoading title={t("settings.tabs.about")} />;
  if (error && !data) return <SettingsError title={t("settings.tabs.about")} error={error} onRetry={() => refresh({ requestPolicy: "network-only" })} />;
  return <SettingsCard title={t("aboutSettings.version")}><p className="settings-note">{data?.version || APP_VERSION}</p></SettingsCard>;
}
