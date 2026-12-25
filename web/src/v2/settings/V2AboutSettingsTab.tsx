import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowRight, faArrowUpRightFromSquare } from "@fortawesome/free-solid-svg-icons";
import { Link, useOutletContext } from "react-router";
import { useTranslation } from "react-i18next";
import { SettingsError, SettingsLoading } from "../../components/settings/SettingsTabCommon";
import {
  AboutSettingsTabDocument,
  DownloaderSummaryDocumentDocument,
  HomeServiceStatusDocument,
} from "../../graphql/generated/graphql";
import { useFreshQuery as useQuery } from "../../hooks/useFreshQuery";
import { formatBytes } from "../../utils";
import { APP_VERSION } from "../../version";
import { V2StatusBadge } from "../components/V2StatusBadge";
import type { V2OutletContext } from "../V2AppLayout";
import { V2SettingsCard } from "./V2SettingsPrimitives";

/* ── Subpage 18: 关于 (about) ─────────────────────────────────────────── */
export default function V2AboutSettingsTab() {
  const { t, i18n } = useTranslation();
  const { openHelp } = useOutletContext<V2OutletContext>();
  const [{ data, fetching, error }, refresh] = useQuery({ query: AboutSettingsTabDocument });
  const [{ data: statusData }] = useQuery({
    query: HomeServiceStatusDocument,
    requestPolicy: "cache-and-network",
  });
  const [{ data: dlData }] = useQuery({
    query: DownloaderSummaryDocumentDocument,
    requestPolicy: "cache-and-network",
  });

  if (fetching && !data) return <SettingsLoading title={t("settings.tabs.about")} />;
  if (error && !data) {
    return (
      <SettingsError
        title={t("settings.tabs.about")}
        error={error}
        onRetry={() => refresh({ requestPolicy: "network-only" })}
      />
    );
  }

  const version = data?.version || APP_VERSION;
  const stashOk = Boolean(statusData?.settingsStatus.stash.ready);
  const stashStats = statusData?.settingsStatus.stashStats;
  const qbSnap = dlData?.downloader;
  const qbOk = Boolean(qbSnap?.connected && !qbSnap.stale);
  const formatInt = (n: number) => new Intl.NumberFormat(i18n.language).format(n);

  return (
    <div className="v2-sstack">
      {/* Card 1: Core Connected Services Read-Only Summary */}
      <V2SettingsCard
        title={t("v2.settings.aboutServicesTitle")}
        right={<span className="v2-mono v2-scard__tag">{t("v2.settings.aboutReadOnly")}</span>}
      >
        <div className="v2-srows">
          <div className="v2-srow">
            <div className="v2-srow__meta">
              <div className="v2-srow__title">
                <span>{t("v2.settings.aboutVersionLabel")}</span>
              </div>
              <p className="v2-srow__desc v2-mono">Moji</p>
            </div>
            <div className="v2-srow__control">
              <V2StatusBadge label={version} tone="accent" />
            </div>
          </div>

          <div className="v2-srow">
            <div className="v2-srow__meta">
              <div className="v2-srow__title">
                <span>Stash</span>
              </div>
              <p className="v2-srow__desc v2-mono">
                {[
                  stashStats?.version ? `v${stashStats.version}` : null,
                  stashStats?.sceneCount != null
                    ? t("v2.console.scenesCount", { count: formatInt(stashStats.sceneCount) })
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ") || "—"}
              </p>
            </div>
            <div className="v2-srow__control">
              <V2StatusBadge
                label={t(stashOk ? "v2.settings.aboutConnected" : "v2.settings.aboutDisconnected")}
                tone={stashOk ? "success" : "warning"}
              />
            </div>
          </div>

          <div className="v2-srow">
            <div className="v2-srow__meta">
              <div className="v2-srow__title">
                <span>qBittorrent</span>
              </div>
              <p className="v2-srow__desc v2-mono">
                {qbSnap
                  ? [
                      `${t("downloader.torrentList")}: ${qbSnap.total}`,
                      qbSnap.freeSpace != null
                        ? t("v2.console.qbFreeSpace", { size: formatBytes(qbSnap.freeSpace) })
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : "—"}
              </p>
            </div>
            <div className="v2-srow__control">
              <V2StatusBadge
                label={t(qbOk ? "v2.settings.aboutConnected" : "v2.settings.aboutDisconnected")}
                tone={qbOk ? "success" : "warning"}
              />
            </div>
          </div>
        </div>
      </V2SettingsCard>

      {/* Card 2: Diagnostics & Quick Entry Points */}
      <V2SettingsCard title={t("v2.settings.aboutQuickEntries")}>
        <div className="v2-sform">
          <div className="v2-sgrid v2-sgrid--3">
            <Link to="/ops/logs" className="v2-sentry-card">
              <div className="v2-sentry-card__head">
                <strong>{t("v2.settings.aboutLogsTitle")}</strong>
                <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
              </div>
              <p>{t("v2.settings.aboutLogsDesc")}</p>
            </Link>

            <Link to="/ops/stats" className="v2-sentry-card">
              <div className="v2-sentry-card__head">
                <strong>{t("v2.settings.aboutStatsTitle")}</strong>
                <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
              </div>
              <p>{t("v2.settings.aboutStatsDesc")}</p>
            </Link>

            <button
              type="button"
              className="v2-sentry-card v2-sentry-card--btn"
              onClick={() => openHelp("introduction")}
            >
              <div className="v2-sentry-card__head">
                <strong>{t("v2.settings.aboutHelpTitle")}</strong>
                <FontAwesomeIcon icon={faArrowUpRightFromSquare} aria-hidden="true" />
              </div>
              <p>{t("v2.settings.aboutHelpDesc")}</p>
            </button>
          </div>
        </div>
      </V2SettingsCard>
    </div>
  );
}
