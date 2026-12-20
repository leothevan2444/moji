import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBinoculars,
  faCalendarDay,
  faChartColumn,
  faCompass,
  faGear,
  faInbox,
  faRectangleList,
  faSliders,
  faUsers,
} from "@fortawesome/free-solid-svg-icons";
import { Suspense, useCallback, useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { TaskEventBridge } from "../components/events/TaskEventBridge";
import { ToastStack } from "../components/layout/ToastStack";
import { useInterfaceSettings } from "../hooks/useInterfaceSettings";
import { useNsfwMask } from "../hooks/useNsfwMask";
import { useTheme } from "../hooks/useTheme";
import { useToast } from "../hooks/useToast";
import { useLocale } from "../i18n/LocaleProvider";
import { switchUiVersion } from "../uiVersion";
import { V2CommandSearch } from "./components/V2CommandSearch";

export interface V2OutletContext {
  readonly pushToast: ReturnType<typeof useToast>["pushToast"];
  readonly copyText: ReturnType<typeof useToast>["copyText"];
  readonly openHelp: (topic?: string) => void;
}

export function V2AppLayout() {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const theme = useTheme();
  const { masked, toggle: toggleNsfw } = useNsfwMask();
  const { toasts, pushToast, dismissToast, copyText } = useToast();
  const interfaceSettings = useInterfaceSettings();
  const { setPreference } = useLocale();
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    if (interfaceSettings.language) {
      setPreference(interfaceSettings.language);
    }
  }, [interfaceSettings.language, setPreference]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const path = location.pathname;
    const key = path.startsWith("/tasks")
      ? "tasks"
      : path.startsWith("/performers")
        ? "performers"
        : path.startsWith("/discover")
          ? "discover"
          : path.startsWith("/settings")
            ? "settings"
            : path.startsWith("/stats") || path.startsWith("/ops")
              ? "stats"
              : "home";
    document.title = t(`titles.${key}`);
  }, [i18n.resolvedLanguage, location.pathname, t]);

  const cycleTheme = useCallback(() => {
    const next =
      theme.preference === "light"
        ? "dark"
        : theme.preference === "dark"
          ? "auto"
          : "light";
    theme.onSelect(next);
  }, [theme]);

  const breadcrumb = location.pathname.startsWith("/tasks")
    ? t("v2.nav.tasks")
    : location.pathname.startsWith("/reviews")
      ? t("v2.nav.reviews")
      : location.pathname.startsWith("/performers")
        ? t("v2.nav.performers")
        : location.pathname.startsWith("/upcoming")
          ? t("v2.nav.upcoming")
          : location.pathname.startsWith("/discover")
            ? t("v2.nav.discover")
            : location.pathname.startsWith("/stats") || location.pathname.startsWith("/ops")
              ? t("v2.nav.stats")
              : location.pathname.startsWith("/settings")
                ? t("v2.nav.settings")
                : t("v2.console.breadcrumb");

  const themeLabel =
    theme.preference === "light"
      ? t("theme.light", { defaultValue: "Light" })
      : theme.preference === "dark"
        ? t("theme.dark", { defaultValue: "Dark" })
        : t("common.auto", { defaultValue: "Auto" });

  return (
    <div className="v2-shell">
      <TaskEventBridge />
      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      <aside className={`v2-rail${railCollapsed ? " v2-rail--collapsed" : ""}`} aria-label={t("navigation.label")}>
        <div>
          <div className="v2-rail__brand">
            <Link to="/" className="v2-brand-link" aria-label={`Moji · ${t("v2.nav.console")}`}>
              <span className="v2-brand-mark">M</span>
              {!railCollapsed ? <span>Moji</span> : null}
            </Link>
            {!railCollapsed ? (
              <button
                type="button"
                className="v2-btn v2-btn--ghost v2-btn--sm"
                style={{ width: 26, padding: 0 }}
                aria-label={t("v2.nav.collapse")}
                title={t("v2.nav.collapse")}
                onClick={() => setRailCollapsed(true)}
              >
                «
              </button>
            ) : null}
          </div>

          <nav className="v2-rail__nav">
            <NavLink to="/" end className={({ isActive }) => `v2-rail__item${isActive ? " is-active" : ""}`} title={t("v2.nav.console")}>
              <span className="v2-rail__label">
                <FontAwesomeIcon icon={faInbox} aria-hidden="true" />
                {!railCollapsed ? <span>{t("v2.nav.console")}</span> : null}
              </span>
            </NavLink>
            <NavLink to="/reviews" className={({ isActive }) => `v2-rail__item${isActive ? " is-active" : ""}`} title={t("v2.nav.reviews")}>
              <span className="v2-rail__label">
                <FontAwesomeIcon icon={faBinoculars} aria-hidden="true" />
                {!railCollapsed ? <span>{t("v2.nav.reviews")}</span> : null}
              </span>
            </NavLink>
            <NavLink to="/tasks" className={({ isActive }) => `v2-rail__item${isActive ? " is-active" : ""}`} title={t("v2.nav.tasks")}>
              <span className="v2-rail__label">
                <FontAwesomeIcon icon={faRectangleList} aria-hidden="true" />
                {!railCollapsed ? <span>{t("v2.nav.tasks")}</span> : null}
              </span>
            </NavLink>

            <div className="v2-rail__divider" />

            <NavLink to="/performers" className={({ isActive }) => `v2-rail__item${isActive ? " is-active" : ""}`} title={t("v2.nav.performers")}>
              <span className="v2-rail__label">
                <FontAwesomeIcon icon={faUsers} aria-hidden="true" />
                {!railCollapsed ? <span>{t("v2.nav.performers")}</span> : null}
              </span>
            </NavLink>
            <NavLink to="/upcoming" className={({ isActive }) => `v2-rail__item${isActive ? " is-active" : ""}`} title={t("v2.nav.upcoming")}>
              <span className="v2-rail__label">
                <FontAwesomeIcon icon={faCalendarDay} aria-hidden="true" />
                {!railCollapsed ? <span>{t("v2.nav.upcoming")}</span> : null}
              </span>
            </NavLink>
            <NavLink to="/discover" className={({ isActive }) => `v2-rail__item${isActive ? " is-active" : ""}`} title={t("v2.nav.discover")}>
              <span className="v2-rail__label">
                <FontAwesomeIcon icon={faCompass} aria-hidden="true" />
                {!railCollapsed ? <span>{t("v2.nav.discover")}</span> : null}
              </span>
            </NavLink>

            <div className="v2-rail__divider" />

            <NavLink
              to="/ops/stats"
              className={() =>
                `v2-rail__item${location.pathname.startsWith("/ops") || location.pathname.startsWith("/stats") ? " is-active" : ""}`
              }
              title={t("v2.nav.stats")}
            >
              <span className="v2-rail__label">
                <FontAwesomeIcon icon={faChartColumn} aria-hidden="true" />
                {!railCollapsed ? <span>{t("v2.nav.stats")}</span> : null}
              </span>
            </NavLink>
          </nav>
        </div>

        <div className="v2-rail__nav" style={{ borderTop: "1px solid var(--v2-rule)" }}>
          {railCollapsed ? (
            <button
              type="button"
              className="v2-rail__item"
              aria-label={t("v2.nav.expand")}
              title={t("v2.nav.expand")}
              onClick={() => setRailCollapsed(false)}
            >
              »
            </button>
          ) : null}
          <NavLink
            to="/settings/indexers"
            className={() =>
              `v2-rail__item${location.pathname.startsWith("/settings") ? " is-active" : ""}`
            }
            title={t("v2.nav.settings")}
          >
            <span className="v2-rail__label">
              <FontAwesomeIcon icon={faGear} aria-hidden="true" />
              {!railCollapsed ? <span>{t("v2.nav.settings")}</span> : null}
            </span>
          </NavLink>
          <button
            type="button"
            className="v2-rail__item"
            title={t("uiVersion.switchToV1")}
            onClick={() => switchUiVersion("v1")}
          >
            <span className="v2-rail__label">
              <FontAwesomeIcon icon={faSliders} aria-hidden="true" />
              {!railCollapsed ? <span>{t("uiVersion.switchToV1")}</span> : null}
            </span>
          </button>
        </div>
      </aside>

      <div className="v2-main-column">
        <header className="v2-topbar">
          <div className="v2-topbar__left">
            <span className="v2-breadcrumb">{breadcrumb}</span>
            <button
              type="button"
              className="v2-cmd-trigger"
              onClick={() => setSearchOpen(true)}
            >
              <span>{t("v2.topBar.commandTrigger")}</span>
              <span className="v2-keycap">⌘K</span>
            </button>
          </div>
          <div className="v2-topbar__right">
            <button
              type="button"
              className={`v2-btn v2-btn--sm${masked ? " v2-btn--active" : ""}`}
              aria-label={t("nsfwMask.label")}
              aria-pressed={masked}
              onClick={toggleNsfw}
            >
              {masked ? t("v2.topBar.nsfwOn") : t("v2.topBar.nsfwOff")}
            </button>
            <button type="button" className="v2-btn v2-btn--sm" onClick={cycleTheme}>
              {themeLabel}
            </button>
          </div>
        </header>

        <div className="v2-workspace">
          <main className="v2-content">
            <Suspense fallback={<div style={{ color: "var(--v2-secondary)" }}>{t("common.loading")}</div>}>
              <Outlet
                context={
                  {
                    pushToast,
                    copyText,
                    openHelp: () => {},
                  } satisfies V2OutletContext
                }
              />
            </Suspense>
          </main>
        </div>
      </div>

      <nav className="v2-mobile-nav" aria-label={t("navigation.label")}>
        <NavLink to="/" end className={({ isActive }) => `v2-mobile-nav__item${isActive ? " is-active" : ""}`}>
          {t("v2.nav.console")}
        </NavLink>
        <NavLink to="/reviews" className={({ isActive }) => `v2-mobile-nav__item${isActive ? " is-active" : ""}`}>
          {t("v2.nav.reviews")}
        </NavLink>
        <NavLink to="/tasks" className={({ isActive }) => `v2-mobile-nav__item${isActive ? " is-active" : ""}`}>
          {t("v2.nav.tasks")}
        </NavLink>
        <NavLink to="/performers" className={({ isActive }) => `v2-mobile-nav__item${isActive ? " is-active" : ""}`}>
          {t("v2.nav.performers")}
        </NavLink>
        <NavLink to="/settings/indexers" className={({ isActive }) => `v2-mobile-nav__item${isActive ? " is-active" : ""}`}>
          {t("v2.nav.settings")}
        </NavLink>
      </nav>

      <V2CommandSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
