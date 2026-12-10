import { LoadingIndicator } from "../components/common/LoadingIndicator";
import { createPortal } from "react-dom";
import { closeReviewParams } from "../components/reviews/reviewLocation";
import { Provider } from "urql";
import { settingsClient } from "../graphql/client";
import { useLocale } from "../i18n/LocaleProvider";
import type { LocalePreference } from "../i18n/locales";
import { useInterfaceSettings } from "../hooks/useInterfaceSettings";
import { lazy, Suspense, useEffect, useState } from "react";
import { Outlet, useLocation, useSearchParams, useNavigate } from "react-router";
import { Drawer } from "../components/layout/Drawer";
import { Header } from "../components/layout/Header";
import { ToastStack } from "../components/layout/ToastStack";
import { useTheme } from "../hooks/useTheme";
import { useToast } from "../hooks/useToast";
import type { HelpTopicId } from "../help/types";
import { useTranslation } from "react-i18next";
import { TaskEventBridge } from "../components/events/TaskEventBridge";

import { readTaskWindow, taskHref, closeTaskHref } from "../components/tasks/taskLocation";
const TaskDetailWindow = lazy(() => import("../components/tasks/TaskDetailWindow").then(module => ({ default: module.TaskDetailWindow })));

const ReleaseReviewWorkbench = lazy(() => import("../components/reviews/ReleaseReviewWorkbench").then(module => ({ default: module.ReleaseReviewWorkbench })));

const PerformanceDrawer = lazy(() => import("../components/drawers/PerformanceDrawer"));

const HelpDrawer = lazy(() => import("../components/drawers/HelpDrawer").then((module) => ({ default: module.HelpDrawer })));

export interface AppOutletContext {
  localeLoadError?: boolean;
  retryLocale?: () => void;
  onTimezoneChange?: (timezone: string) => void;
  onLanguageChange?: (language: LocalePreference) => void;
  onDeveloperModeChange?: (enabled: boolean) => void;
  pushToast: ReturnType<typeof useToast>["pushToast"];
  copyText: ReturnType<typeof useToast>["copyText"];
  openHelp: (topicId?: HelpTopicId) => void;
}

export function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const taskWindow = readTaskWindow(location);
  const closeTask = () => navigate(closeTaskHref(location), { replace: true, preventScrollReset: true });
  const [params, setParams] = useSearchParams();
  const closeReview = () => setParams(current => closeReviewParams(current), { replace: true, preventScrollReset: true });
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const { toasts, pushToast, dismissToast, copyText } = useToast();
  const [helpOpen, setHelpOpen] = useState(false);
  const interfaceSettings = useInterfaceSettings();
  const { setPreference, loadError: localeLoadError, retry: retryLocale } = useLocale();
  useEffect(() => { if (interfaceSettings.language) setPreference(interfaceSettings.language); }, [interfaceSettings.language, setPreference]);
  const [performanceOpen, setPerformanceOpen] = useState(false);
  useEffect(() => { if (!interfaceSettings.developerMode) setPerformanceOpen(false); }, [interfaceSettings.developerMode]);
  const [helpTopicId, setHelpTopicId] = useState<HelpTopicId>("introduction");
  const openHelp = (topicId?: HelpTopicId) => {
    if (topicId) setHelpTopicId(topicId);
    setHelpOpen(true);
  };
  useEffect(() => {
    const path = location.pathname;
    const key = path.startsWith("/tasks") ? "tasks" : path.startsWith("/performers") ? "performers" : path.startsWith("/discover") ? "discover" : path.startsWith("/settings") ? "settings" : path === "/stats" ? "stats" : "home";
    document.title = t(`titles.${key}`);
  }, [i18n.resolvedLanguage, location.pathname, t]);

  return (
    <div className="app-shell">
      <TaskEventBridge />
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
      <div className="ambient ambient-a" />
      <div className="ambient ambient-b" />
      <div className="ambient ambient-c" />
      <Header developerMode={interfaceSettings.developerMode} onOpenPerformance={() => setPerformanceOpen(true)} onOpenHelp={() => setHelpOpen(true)} theme={theme} />
      <main className="content">
        <Suspense fallback={<LoadingIndicator label={t("common.loading")} />}>
          <Outlet context={{ pushToast, copyText, openHelp, onDeveloperModeChange: interfaceSettings.updateDeveloperMode, onLanguageChange: interfaceSettings.updateLanguage, onTimezoneChange: interfaceSettings.updateTimezone, localeLoadError, retryLocale } satisfies AppOutletContext} />
        </Suspense>
      </main>
      {interfaceSettings.developerMode && performanceOpen ? (
        <Drawer visibleDrawer="performance" closing={false} title={t("performance.title")} onClose={() => setPerformanceOpen(false)}>
          <Provider value={settingsClient}><Suspense fallback={<LoadingIndicator label={t("common.loading")} />}><PerformanceDrawer /></Suspense></Provider>
        </Drawer>
      ) : null}
      {helpOpen ? (
        <Drawer visibleDrawer="help" closing={false} title={t("help.title")} onClose={() => setHelpOpen(false)}>
          <Suspense fallback={<LoadingIndicator label={t("common.helpLoading")} />}>
            <HelpDrawer topicId={helpTopicId} onTopicChange={setHelpTopicId} />
          </Suspense>
        </Drawer>
      ) : null}
      {params.get("review") === "1" ? createPortal(<Suspense fallback={<Drawer visibleDrawer="discovery" closing={false} title={t("releaseReview.title")} onClose={closeReview}><LoadingIndicator label={t("common.loading")} /></Drawer>}><ReleaseReviewWorkbench pushToast={pushToast} onClose={closeReview} /></Suspense>, document.body) : null}
      {taskWindow ? <Suspense fallback={createPortal(<Drawer visibleDrawer="task" closing={false} title={t("taskRoute.details")} onClose={closeTask}><LoadingIndicator label={t("common.loading")} /></Drawer>, document.body)}>
        <TaskDetailWindow key={taskWindow.id} {...taskWindow} pushToast={pushToast} copyText={copyText}
          onClose={closeTask} onModeChange={mode => navigate(taskHref(location, taskWindow.id, mode), { replace: true, preventScrollReset: true })} />
      </Suspense> : null}
    </div>
  );
}
