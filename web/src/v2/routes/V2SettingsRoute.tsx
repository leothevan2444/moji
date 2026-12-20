import {
  Component as ReactComponent,
  lazy,
  Suspense,
  type ErrorInfo,
  type ReactNode,
} from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { Provider } from "urql";
import { SettingsAutosaveProvider } from "../../components/settings/SettingsAutosaveProvider";
import { SETTINGS_PANELS, SettingsPanelContext } from "../../components/settings/SettingsPanels";
import { SettingsLoading } from "../../components/settings/SettingsTabCommon";
import { SETTINGS_TABS } from "../../constants";
import { settingsClient } from "../../graphql/client";
import type { SettingsTab } from "../../types";

const tabs = {
  indexers: lazy(() => import("../../components/settings/IndexersSettingsTab")),
  stash: lazy(() => import("../../components/settings/StashSettingsTab")),
  tasks: lazy(() => import("../../components/settings/TaskSubscriptionSettingsTab")),
  downloader: lazy(() => import("../../components/settings/DownloaderSettingsTab")),
  system: lazy(() => import("../../components/settings/SystemSettingsTab")),
  logs: lazy(() => import("../../components/settings/LogsSettingsTab")),
  about: lazy(() => import("../../components/settings/AboutSettingsTab")),
} satisfies Record<SettingsTab, ReturnType<typeof lazy>>;

class V2TabErrorBoundary extends ReactComponent<
  { resetKey: string; fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    if (import.meta.env.DEV) console.error("Settings tab failed to load", error, info);
  }
  componentDidUpdate(previous: Readonly<{ resetKey: string }>) {
    if (previous.resetKey !== this.props.resetKey && this.state.failed) {
      this.setState({ failed: false });
    }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function Component() {
  const { t } = useTranslation();
  const { section = "indexers" } = useParams();
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParams();

  const legacy: Record<string, string> = {
    connections: "indexers",
    ingest: "stash",
    automation: "tasks",
  };
  if (legacy[section]) return <Navigate replace to={`/settings/${legacy[section]}`} />;
  if (!SETTINGS_TABS.includes(section as SettingsTab)) {
    return <Navigate replace to="/settings/indexers" />;
  }

  const active = section as SettingsTab;
  const ActiveTab = tabs[active];
  const panels: readonly string[] = SETTINGS_PANELS[active];
  const requested =
    active === "indexers" && search.get("panel") === "queryOrder" ? "sites" : search.get("panel");
  const panel = requested && panels.includes(requested) ? requested : (panels[0] ?? null);

  const selectPanel = (next: string) =>
    setSearch(
      (current) => {
        const value = new URLSearchParams(current);
        value.set("panel", next);
        return value;
      },
      { replace: true },
    );

  const loading = <SettingsLoading title={t(`settings.tabs.${active}`)} />;
  const failed = (
    <section className="v2-panel" style={{ padding: 20 }}>
      <h3 style={{ margin: "0 0 8px", fontSize: 14 }}>{t(`settings.tabs.${active}`)}</h3>
      <p style={{ margin: "0 0 12px", color: "var(--v2-danger)" }}>{t("errors.moduleLoad")}</p>
      <button type="button" className="v2-btn v2-btn--sm" onClick={() => window.location.reload()}>
        {t("common.retry")}
      </button>
    </section>
  );

  return (
    <div className="v2-settings-shell">
      <nav className="v2-settings-nav" aria-label={t("settings.title")}>
        {SETTINGS_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            aria-current={active === tab ? "page" : undefined}
            className={`v2-settings-nav__item${active === tab ? " is-active" : ""}`}
            onClick={() => navigate(`/settings/${tab}`)}
          >
            {t(`settings.tabs.${tab}`)}
          </button>
        ))}
      </nav>

      <div className="v2-settings-host">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
            borderBottom: "1px solid var(--v2-rule)",
            paddingBottom: 10,
          }}
        >
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>
            {t(`settings.tabs.${active}`)}
          </h2>
          {panels.length > 0 ? (
            <div className="v2-segmented" role="tablist" aria-label={t(`settings.tabs.${active}`)}>
              {panels.map((item, index) => (
                <button
                  key={item}
                  type="button"
                  role="tab"
                  id={`v2-settings-tab-${item}`}
                  aria-selected={panel === item}
                  aria-controls="v2-settings-panel"
                  tabIndex={panel === item ? 0 : -1}
                  className={`v2-segmented__btn${panel === item ? " is-active" : ""}`}
                  onClick={() => selectPanel(item)}
                  onKeyDown={(event) => {
                    const rtl = document.documentElement.dir === "rtl";
                    const dir =
                      event.key === "ArrowRight"
                        ? rtl
                          ? -1
                          : 1
                        : event.key === "ArrowLeft"
                          ? rtl
                            ? 1
                            : -1
                          : 0;
                    const target =
                      event.key === "Home"
                        ? 0
                        : event.key === "End"
                          ? panels.length - 1
                          : dir
                            ? (index + dir + panels.length) % panels.length
                            : null;
                    if (target === null) return;
                    event.preventDefault();
                    selectPanel(panels[target]);
                    document.getElementById(`v2-settings-tab-${panels[target]}`)?.focus();
                  }}
                >
                  {t(
                    active === "indexers" && item === "connection"
                      ? "indexers.external"
                      : `settingsLayout.panels.${item}`,
                  )}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div
          id="v2-settings-panel"
          role={panels.length ? "tabpanel" : undefined}
          aria-labelledby={panel ? `v2-settings-tab-${panel}` : undefined}
        >
          <Provider value={settingsClient}>
            <SettingsAutosaveProvider>
              <SettingsPanelContext.Provider value={panel}>
                <V2TabErrorBoundary resetKey={active} fallback={failed}>
                  <Suspense fallback={loading}>
                    <ActiveTab />
                  </Suspense>
                </V2TabErrorBoundary>
              </SettingsPanelContext.Provider>
            </SettingsAutosaveProvider>
          </Provider>
        </div>
      </div>
    </div>
  );
}
