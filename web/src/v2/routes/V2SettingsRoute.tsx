import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCheck, faCircleExclamation, faSpinner } from "@fortawesome/free-solid-svg-icons";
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
import {
  SettingsAutosaveProvider,
  useSettingsAutosaveAggregate,
} from "../../components/settings/SettingsAutosaveProvider";
import { SETTINGS_PANELS, SettingsPanelContext } from "../../components/settings/SettingsPanels";
import { SETTINGS_TABS } from "../../constants";
import { settingsClient } from "../../graphql/client";
import { describeQueryError } from "../../services/queryError";
import type { SettingsTab } from "../../types";
import { V2LoadingState } from "../components/V2LoadingState";

function V2SettingsAutosaveFloat() {
  const { t } = useTranslation();
  const { status, error, retryAll } = useSettingsAutosaveAggregate();

  if (status === "idle") return null;

  if (status === "error") {
    const message = error ? describeQueryError(error) : t("settings.autosave.error");
    return (
      <div
        className="v2-settings-save-float v2-settings-save-float--error"
        role="alert"
        aria-live="assertive"
      >
        <FontAwesomeIcon
          icon={faCircleExclamation}
          className="v2-settings-save-float__icon"
          aria-hidden="true"
        />
        <span className="v2-settings-save-float__text">{message}</span>
        <button type="button" className="v2-btn v2-btn--sm" onClick={retryAll}>
          {t("common.retry")}
        </button>
      </div>
    );
  }

  if (status === "saving") {
    return (
      <div
        className="v2-settings-save-float v2-settings-save-float--saving"
        role="status"
        aria-live="polite"
        aria-label={t("settings.autosave.saving")}
        title={t("settings.autosave.saving")}
      >
        <FontAwesomeIcon
          icon={faSpinner}
          spin
          className="v2-settings-save-float__spinner"
          aria-hidden="true"
        />
      </div>
    );
  }

  return (
    <div
      className="v2-settings-save-float v2-settings-save-float--saved"
      role="status"
      aria-live="polite"
      aria-label={t("v2.settings.autosaved")}
      title={t("v2.settings.autosaved")}
    >
      <span className="v2-settings-save-float__check" aria-hidden="true">
        <FontAwesomeIcon icon={faCheck} />
      </span>
    </div>
  );
}

type V2SettingsTab = Exclude<SettingsTab, "logs">;

const V2_SETTINGS_TABS: readonly V2SettingsTab[] = SETTINGS_TABS.filter(
  (tab): tab is V2SettingsTab => tab !== "logs",
);

const tabs = {
  indexers: lazy(() => import("../settings/V2IndexersSettingsTab")),
  stash: lazy(() => import("../settings/V2StashSettingsTab")),
  tasks: lazy(() => import("../settings/V2TasksSettingsTab")),
  downloader: lazy(() => import("../settings/V2DownloaderSettingsTab")),
  system: lazy(() => import("../settings/V2SystemSettingsTab")),
  about: lazy(() => import("../settings/V2AboutSettingsTab")),
} satisfies Record<V2SettingsTab, ReturnType<typeof lazy>>;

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

  if (section === "logs") return <Navigate replace to="/ops/logs" />;

  const legacy: Record<string, string> = {
    connections: "indexers",
    ingest: "stash",
    automation: "tasks",
  };
  if (legacy[section]) return <Navigate replace to={`/settings/${legacy[section]}`} />;
  if (!V2_SETTINGS_TABS.includes(section as V2SettingsTab)) {
    return <Navigate replace to="/settings/indexers" />;
  }

  const active = section as V2SettingsTab;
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

  const loading = (
    <section className="v2-panel">
      <V2LoadingState />
    </section>
  );
  const failed = (
    <section className="v2-panel" style={{ padding: 20 }}>
      <h3 style={{ margin: "0 0 8px", fontSize: 14 }}>{t(`settings.tabs.${active}`)}</h3>
      <p style={{ margin: "0 0 12px", color: "var(--v2-danger)" }}>{t("errors.moduleLoad")}</p>
      <button type="button" className="v2-btn v2-btn--sm" onClick={() => window.location.reload()}>
        {t("common.retry")}
      </button>
    </section>
  );

  const panelLabel = (tab: V2SettingsTab, item: string) =>
    t(
      tab === "indexers" && item === "connection"
        ? "indexers.external"
        : `settingsLayout.panels.${item}`,
    );

  return (
    <div className="v2-settings-shell">
      <nav className="v2-settings-nav" aria-label={t("v2.settings.groupsLabel")}>
        {V2_SETTINGS_TABS.map((tab) => {
          const isActive = active === tab;
          const tabPanels: readonly string[] = SETTINGS_PANELS[tab];
          return (
            <div key={tab} className={`v2-settings-nav__group${isActive ? " is-active" : ""}`}>
              <button
                type="button"
                aria-current={isActive && tabPanels.length === 0 ? "page" : undefined}
                aria-expanded={tabPanels.length > 0 ? isActive : undefined}
                className={`v2-settings-nav__item${isActive ? " is-active" : ""}`}
                onClick={() => navigate(`/settings/${tab}`)}
              >
                {t(`settings.tabs.${tab}`)}
              </button>
              {isActive && tabPanels.length > 0 ? (
                <div
                  className="v2-settings-subnav"
                  role="tablist"
                  aria-orientation="vertical"
                  aria-label={t(`settings.tabs.${tab}`)}
                >
                  {tabPanels.map((item, index) => (
                    <button
                      key={item}
                      type="button"
                      role="tab"
                      id={`v2-settings-tab-${item}`}
                      aria-selected={panel === item}
                      aria-controls="v2-settings-panel"
                      tabIndex={panel === item ? 0 : -1}
                      className={`v2-settings-subnav__item${panel === item ? " is-active" : ""}`}
                      onClick={() => selectPanel(item)}
                      onKeyDown={(event) => {
                        const dir =
                          event.key === "ArrowDown" || event.key === "ArrowRight"
                            ? 1
                            : event.key === "ArrowUp" || event.key === "ArrowLeft"
                              ? -1
                              : 0;
                        const target =
                          event.key === "Home"
                            ? 0
                            : event.key === "End"
                              ? tabPanels.length - 1
                              : dir
                                ? (index + dir + tabPanels.length) % tabPanels.length
                                : null;
                        if (target === null) return;
                        event.preventDefault();
                        selectPanel(tabPanels[target]);
                        document.getElementById(`v2-settings-tab-${tabPanels[target]}`)?.focus();
                      }}
                    >
                      {panelLabel(tab, item)}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
      </nav>

      <div className="v2-settings-host">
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
              <V2SettingsAutosaveFloat />
            </SettingsAutosaveProvider>
          </Provider>
        </div>
      </div>
    </div>
  );
}
