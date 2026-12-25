import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faAnglesLeft,
  faAnglesRight,
  faBinoculars,
  faCalendarDay,
  faChartColumn,
  faCircleExclamation,
  faCircleQuestion,
  faCompass,
  faDatabase,
  faDownload,
  faEllipsis,
  faFileLines,
  faGear,
  faHardDrive,
  faInbox,
  faMagnifyingGlass,
  faRectangleList,
  faRotate,
  faSliders,
  faTerminal,
  faUsers,
} from "@fortawesome/free-solid-svg-icons";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router";
import { useTranslation } from "react-i18next";
import type { AppOutletContext } from "../app/AppLayout";
import { LoadingIndicator } from "../components/common/LoadingIndicator";
import { TaskEventBridge } from "../components/events/TaskEventBridge";
import { Drawer } from "../components/layout/Drawer";
import { ThemeMenu } from "../components/layout/ThemeMenu";
import {
  closeTaskHref,
  readTaskWindow,
  type TaskWindowMode,
} from "../components/tasks/taskLocation";
import {
  getGraphQLConnectionSnapshot,
  subscribeGraphQLConnection,
} from "../graphql/client";
import {
  HomePageDocumentDocument,
  HomeSubscriptionChecksDocument,
  HomeTaskFragmentDoc,
  ReleaseWorkSummaryDocument,
} from "../graphql/generated/graphql";
import { useFragment as readFragment } from "../graphql/generated/fragment-masking";
import { taskSummaryToDashboard } from "../utils/taskSummary";
import { subscribeTaskBatches } from "../graphql/taskRealtime";
import type { HelpTopicId } from "../help/types";
import { useFreshQuery } from "../hooks/useFreshQuery";
import { useInterfaceSettings } from "../hooks/useInterfaceSettings";
import { useNsfwMask } from "../hooks/useNsfwMask";
import { usePerformerSubscriptionEvents } from "../hooks/usePerformerSubscriptionEvents";
import { useSubscriptionCheckPolling } from "../hooks/useSubscriptionCheckPolling";
import { useTaskMutations } from "../hooks/useTaskMutations";
import { useTheme } from "../hooks/useTheme";
import { useToast } from "../hooks/useToast";
import { useLocale } from "../i18n/LocaleProvider";
import { describeQueryError } from "../services/queryError";
import { switchUiVersion } from "../uiVersion";
import { V2CheckHistoryInspector } from "./components/V2CheckHistoryInspector";
import { V2CommandSearch } from "./components/V2CommandSearch";
import { V2LoadingState } from "./components/V2LoadingState";
import { useV2InspectorBreakpoint, V2InspectorOverlay } from "./components/V2MasterDetail";
import { V2ReviewQueueModal } from "./components/V2ReviewQueueModal";
import { V2TaskInspector } from "./components/V2TaskInspector";
import { V2TaskTriageModal } from "./components/V2TaskTriageModal";
import { V2ToastStack } from "./components/V2ToastStack";
import { V2ShellSummaryContext, type V2ShellSummaryValue } from "./V2ShellSummaryContext";
import { mapV2PathToV1 } from "./utils/v2RouteMap";
import { readStoredViewMode } from "./utils/viewPreference";

function commandShortcutLabel(): string {
  if (typeof navigator === "undefined") return "Ctrl+K";
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
    navigator.platform ??
    navigator.userAgent ??
    "";
  return /mac|iphone|ipad|ipod/i.test(platform) ? "⌘K" : "Ctrl+K";
}

const HelpDrawer = lazy(() =>
  import("../components/drawers/HelpDrawer").then((module) => ({
    default: module.HelpDrawer,
  })),
);

export type V2OutletContext = AppOutletContext;

function defaultHelpTopicForPath(pathname: string): HelpTopicId {
  if (pathname.startsWith("/tasks")) return "tasks";
  if (pathname.startsWith("/performers")) return "performers";
  if (pathname.startsWith("/discover")) return "discover";
  if (pathname.startsWith("/settings/system") || pathname.startsWith("/settings/logs")) {
    return "system";
  }
  if (pathname.startsWith("/settings/tasks")) return "tasks-and-subscriptions";
  if (pathname.startsWith("/settings")) return "services-and-delivery";
  if (pathname === "/") return "home";
  return "introduction";
}

function resolveV2Breadcrumb(
  pathname: string,
  search: string,
  t: (key: string) => string,
): { readonly root: string; readonly detail?: string } {
  const params = new URLSearchParams(search);

  if (pathname === "/" || pathname === "") {
    return { root: t("v2.breadcrumbs.consoleRoot"), detail: t("v2.breadcrumbs.consoleLeaf") };
  }

  if (pathname.startsWith("/reviews")) {
    const view = params.get("view");
    const detail =
      view === "RETRY"
        ? t("v2.breadcrumbs.reviewsRetry")
        : view === "HISTORY"
          ? t("v2.breadcrumbs.reviewsHistory")
          : t("v2.breadcrumbs.reviewsPending");
    return { root: t("v2.breadcrumbs.reviewsRoot"), detail };
  }

  if (pathname.startsWith("/tasks")) {
    if (pathname === "/tasks/triage") {
      return { root: t("v2.breadcrumbs.tasksRoot"), detail: t("v2.breadcrumbs.tasksTriage") };
    }
    if (/^\/tasks\/[^/]+/.test(pathname)) {
      return { root: t("v2.breadcrumbs.tasksRoot"), detail: t("taskRoute.details") };
    }
    const status = params.get("status");
    const completedWithin = params.get("completedWithin");
    const detail =
      completedWithin === "24h"
        ? t("v2.tasks.timeScope24h")
        : status === "running"
          ? t("v2.breadcrumbs.tasksRunning")
          : status === "waiting"
            ? t("v2.breadcrumbs.tasksWaiting")
            : status === "completed"
              ? t("v2.breadcrumbs.tasksCompleted")
              : status === "failed"
                ? t("v2.breadcrumbs.tasksFailed")
                : t("v2.breadcrumbs.tasksAll");
    return { root: t("v2.breadcrumbs.tasksRoot"), detail };
  }

  if (pathname.startsWith("/performers")) {
    if (/^\/performers\/[^/]+/.test(pathname)) {
      return {
        root: t("v2.breadcrumbs.performersRoot"),
        detail: t("v2.breadcrumbs.performersDetail"),
      };
    }
    const filter = params.get("filter");
    const detail =
      filter === "subscribed"
        ? t("performerWorkspace.filters.subscribed")
        : filter === "favorite"
          ? t("performerWorkspace.filters.favorite")
          : filter === "review"
            ? t("performerWorkspace.filters.review")
            : filter === "error"
              ? t("performerWorkspace.filters.error")
              : t("v2.breadcrumbs.performersList");
    return { root: t("v2.breadcrumbs.performersRoot"), detail };
  }

  if (pathname.startsWith("/upcoming")) {
    const viewParam = params.get("view");
    const effectiveView =
      viewParam === "grid" || viewParam === "calendar"
        ? viewParam
        : readStoredViewMode("moji:v2:view:upcoming", ["calendar", "grid"] as const, "calendar");
    return {
      root: t("v2.breadcrumbs.upcomingRoot"),
      detail:
        effectiveView === "grid"
          ? t("v2.breadcrumbs.upcomingGrid")
          : t("v2.breadcrumbs.upcomingCalendar"),
    };
  }

  if (pathname.startsWith("/discover")) {
    const mode = params.get("mode") || params.get("tab");
    const detail =
      mode === "indexers" || mode === "jackett" || mode === "torrents"
        ? t("v2.breadcrumbs.discoverIndexers")
        : t("v2.breadcrumbs.discoverStashbox");
    return { root: t("v2.breadcrumbs.discoverRoot"), detail };
  }

  if (pathname.startsWith("/ops") || pathname.startsWith("/stats")) {
    const detail = pathname.startsWith("/ops/torrents")
      ? t("v2.breadcrumbs.opsTorrents")
      : pathname.startsWith("/ops/logs")
        ? t("v2.breadcrumbs.opsLogs")
        : pathname.startsWith("/ops/performance")
          ? t("v2.breadcrumbs.opsPerformance")
          : t("v2.breadcrumbs.opsStats");
    return { root: t("v2.breadcrumbs.opsRoot"), detail };
  }

  if (pathname.startsWith("/settings")) {
    const section = pathname.split("/")[2] || "indexers";
    const sectionKey = `settings.tabs.${section}`;
    const sectionLabel = t(sectionKey);
    return {
      root: t("v2.breadcrumbs.settingsRoot"),
      detail: sectionLabel !== sectionKey ? sectionLabel : section,
    };
  }

  return { root: t("v2.breadcrumbs.consoleRoot"), detail: t("v2.breadcrumbs.consoleLeaf") };
}

export function V2AppLayout() {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const theme = useTheme();
  const { masked, toggle: toggleNsfw } = useNsfwMask();
  const { toasts, pushToast, dismissToast, pauseToast, resumeToast, copyText } = useToast();
  const connection = useSyncExternalStore(
    subscribeGraphQLConnection,
    getGraphQLConnectionSnapshot,
    getGraphQLConnectionSnapshot,
  );
  const [connectionInterrupted, setConnectionInterrupted] = useState(
    () => connection.status === "disconnected" || connection.status === "error",
  );
  useEffect(() => {
    if (connection.status === "connected") setConnectionInterrupted(false);
    else if (connection.status === "disconnected" || connection.status === "error") {
      setConnectionInterrupted(true);
    }
  }, [connection.status]);
  const interfaceSettings = useInterfaceSettings();
  const { setPreference, loadError: localeLoadError, retry: retryLocale } = useLocale();
  const [railCollapsed, setRailCollapsed] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(min-width: 768px) and (max-width: 1279px)").matches
      : false,
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [initialSearch, setInitialSearch] = useState<string | undefined>(undefined);
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpTopicId, setHelpTopicId] = useState<HelpTopicId>("introduction");
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [pendingTaskRetry, setPendingTaskRetry] = useState<string | null>(null);
  const [checkHistoryOpen, setCheckHistoryOpen] = useState(false);
  const [activeCheckRunId, setActiveCheckRunId] = useState<string | null>(null);
  const inspectorBp = useV2InspectorBreakpoint();
  const { retryTask } = useTaskMutations();

  const openCheckHistory = useCallback((runId?: string | null) => {
    setActiveCheckRunId(runId ?? null);
    setCheckHistoryOpen(true);
  }, []);

  const triageOpen = params.get("triage") === "1";
  const reviewQueueOpen = params.get("reviewQueue") === "1";

  const closeTriageModal = useCallback(() => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete("triage");
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  }, [setParams]);

  const openTriageModal = useCallback(() => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete("reviewQueue");
        next.set("triage", "1");
        return next;
      },
      { preventScrollReset: true },
    );
  }, [setParams]);

  const closeReviewQueue = useCallback(() => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete("reviewQueue");
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  }, [setParams]);

  const openReviewQueue = useCallback(() => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete("triage");
        next.set("reviewQueue", "1");
        return next;
      },
      { preventScrollReset: true },
    );
  }, [setParams]);

  useEffect(() => {
    setMobileMoreOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!mobileMoreOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileMoreOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMoreOpen]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia("(min-width: 768px) and (max-width: 1279px)");
    const onChange = (event: MediaQueryListEvent) => setRailCollapsed(event.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  const [{ data: homeData, error: homeError, fetching: homeFetching }, refreshHome] = useFreshQuery({
    query: HomePageDocumentDocument,
    requestPolicy: "cache-and-network",
  });
  const [{ data: releaseData }, refreshRelease] = useFreshQuery({
    query: ReleaseWorkSummaryDocument,
    requestPolicy: "cache-and-network",
  });
  const [{ data: checksData }, refreshChecks] = useFreshQuery({
    query: HomeSubscriptionChecksDocument,
    requestPolicy: "cache-and-network",
  });

  const shellSummary = useMemo<V2ShellSummaryValue>(
    () => ({
      homeData,
      homeError,
      homeFetching,
      refreshHome,
      releaseData,
      refreshRelease,
      checksData,
      refreshChecks,
      openCheckHistory,
      openTriageModal,
      openReviewQueue,
    }),
    [
      homeData,
      homeError,
      homeFetching,
      refreshHome,
      releaseData,
      refreshRelease,
      checksData,
      refreshChecks,
      openCheckHistory,
      openTriageModal,
      openReviewQueue,
    ],
  );

  const refreshTimer = useRef<number | null>(null);
  const scheduleShellRefresh = useCallback(() => {
    if (refreshTimer.current !== null) return;
    refreshTimer.current = window.setTimeout(() => {
      refreshTimer.current = null;
      refreshHome({ requestPolicy: "network-only", silent: true });
      refreshRelease({ requestPolicy: "network-only", silent: true });
    }, 800);
  }, [refreshHome, refreshRelease]);

  useEffect(
    () =>
      subscribeTaskBatches((events) => {
        if (events.some((event) => event.listChanged)) scheduleShellRefresh();
      }),
    [scheduleShellRefresh],
  );

  useEffect(
    () => () => {
      if (refreshTimer.current !== null) window.clearTimeout(refreshTimer.current);
    },
    [],
  );

  usePerformerSubscriptionEvents({
    enabled: true,
    onRefresh: () => {
      refreshRelease({ requestPolicy: "network-only", silent: true });
      refreshChecks({ requestPolicy: "network-only", silent: true });
    },
  });

  const activeChecks = checksData?.homeSubscriptionChecks.activeCount ?? 0;
  useSubscriptionCheckPolling(
    true,
    activeChecks > 0,
    useCallback(
      () => refreshChecks({ requestPolicy: "network-only", silent: true }),
      [refreshChecks],
    ),
  );

  useEffect(() => {
    if (interfaceSettings.language) {
      setPreference(interfaceSettings.language);
    }
  }, [interfaceSettings.language, setPreference]);

  // Legacy URL compatibility redirects (?review=1, ?upcoming=1, /?search=...)
  useEffect(() => {
    if (params.get("review") === "1" && location.pathname !== "/reviews") {
      const next = new URLSearchParams();
      for (const [key, value] of params.entries()) {
        if (key.startsWith("review.")) next.append(key.slice("review.".length), value);
      }
      const query = next.toString();
      navigate(query ? `/reviews?${query}` : "/reviews", { replace: true });
      return;
    }
    if (params.get("upcoming") === "1" && location.pathname !== "/upcoming") {
      const next = new URLSearchParams();
      const q = params.get("upcomingSearch");
      if (q) next.set("q", q);
      const performer = params.get("upcomingPerformer");
      if (performer) next.set("performer", performer);
      const days = params.get("upcomingDays");
      if (days) next.set("days", days);
      const sort = params.get("upcomingSort");
      if (sort) next.set("sort", sort);
      const direction = params.get("upcomingDirection");
      if (direction) next.set("direction", direction);
      const query = next.toString();
      navigate(query ? `/upcoming?${query}` : "/upcoming", { replace: true });
      return;
    }
    const torrentHash = params.get("torrent");
    if (torrentHash && location.pathname !== "/ops/torrents") {
      navigate(`/ops/torrents?torrent=${encodeURIComponent(torrentHash)}`, { replace: true });
      return;
    }
    const legacySearch = params.get("search");
    if (location.pathname === "/" && legacySearch) {
      setInitialSearch(legacySearch);
      setSearchOpen(true);
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.delete("search");
          return next;
        },
        { replace: true },
      );
    }
  }, [location.pathname, navigate, params, setParams]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setInitialSearch(undefined);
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

  const openHelp = useCallback(
    (topicId?: HelpTopicId) => {
      setHelpTopicId(topicId ?? defaultHelpTopicForPath(location.pathname));
      setHelpOpen(true);
    },
    [location.pathname],
  );

  const breadcrumb = useMemo(
    () => resolveV2Breadcrumb(location.pathname, location.search, t),
    [location.pathname, location.search, t],
  );

  const attentionCount = homeData?.homeOverview.attention ?? 0;
  const pendingReviewCount = releaseData?.releaseWorkSummary.pendingCount ?? 0;
  const upcomingCount = releaseData?.releaseWorkSummary.upcomingCount ?? 0;
  const shortcutLabel = useMemo(() => commandShortcutLabel(), []);

  // Outside /tasks (list & /tasks/:id routes), open task details in-place over the current page
  // using the responsive modal (non-narrow) or full-screen subpage (narrow) strategy.
  const isTasksWorkspaceRoute =
    location.pathname === "/tasks" ||
    (/^\/tasks\/[^/]+(\/resolve)?$/.test(location.pathname) && location.pathname !== "/tasks/triage");

  const globalTaskWindow = useMemo<{ id: string; mode: TaskWindowMode } | null>(() => {
    if (isTasksWorkspaceRoute) return null;
    if (location.pathname === "/tasks/triage") {
      const searchParams = new URLSearchParams(location.search);
      const id = searchParams.get("task");
      if (!id) return null;
      const mode: TaskWindowMode = searchParams.get("files") === "1"
        ? "files"
        : searchParams.get("upload") === "1"
          ? "upload"
          : searchParams.get("resolve") === "1"
            ? "resolve"
            : "details";
      return { id, mode };
    }
    return readTaskWindow(location);
  }, [isTasksWorkspaceRoute, location]);

  const closeGlobalTask = useCallback(() => {
    navigate(closeTaskHref(location), { replace: true, preventScrollReset: true });
  }, [location, navigate]);

  const globalInitialTask = useMemo(() => {
    if (!globalTaskWindow || !homeData?.homeOverview) return null;
    const all = [
      ...homeData.homeOverview.attentionTasks,
      ...homeData.homeOverview.activeTasks,
      ...homeData.homeOverview.recentTasks,
    ];
    for (const masked of all) {
      const dashboard = taskSummaryToDashboard(readFragment(HomeTaskFragmentDoc, masked));
      if (dashboard.id === globalTaskWindow.id) {
        return dashboard;
      }
    }
    return null;
  }, [globalTaskWindow, homeData?.homeOverview]);

  const handleGlobalTaskRetry = useCallback(
    async (id: string) => {
      setPendingTaskRetry(id);
      try {
        const result = await retryTask({ id });
        if (result.error) {
          pushToast("tone-danger", describeQueryError(result.error));
        } else if (!result.data?.retryTask?.id) {
          pushToast("tone-danger", t("taskRoute.retryNoResult"));
        } else {
          pushToast("tone-success", t("taskRoute.retried", { task: id }));
          refreshHome({ requestPolicy: "network-only", silent: true });
        }
      } finally {
        setPendingTaskRetry(null);
      }
    },
    [pushToast, refreshHome, retryTask, t],
  );

  const handleReconnectRetry = useCallback(() => {
    refreshHome({ requestPolicy: "network-only" });
    refreshRelease({ requestPolicy: "network-only" });
    refreshChecks({ requestPolicy: "network-only" });
  }, [refreshChecks, refreshHome, refreshRelease]);

  return (
    <div className="v2-shell">
      <TaskEventBridge />
      <V2ToastStack
        toasts={toasts}
        onDismiss={dismissToast}
        onPause={pauseToast}
        onResume={resumeToast}
      />

      <aside className={`v2-rail${railCollapsed ? " v2-rail--collapsed" : ""}`} aria-label={t("navigation.label")}>
        <div className="v2-rail__top">
          <div className="v2-rail__brand">
            <Link to="/" className="v2-brand-link" aria-label={`Moji · ${t("v2.nav.console")}`}>
              <span className="v2-brand-mark">M</span>
              {!railCollapsed ? <span>Moji</span> : null}
            </Link>
            {!railCollapsed ? (
              <button
                type="button"
                className="v2-btn v2-btn--ghost v2-btn--sm v2-btn--icon"
                aria-label={t("v2.nav.collapse")}
                title={t("v2.nav.collapse")}
                onClick={() => setRailCollapsed(true)}
              >
                <FontAwesomeIcon icon={faAnglesLeft} aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <nav className="v2-rail__nav v2-rail__scroll">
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
              {!railCollapsed && pendingReviewCount > 0 ? (
                <span className="v2-rail__badge">{pendingReviewCount}</span>
              ) : null}
            </NavLink>
            <NavLink to="/tasks" className={({ isActive }) => `v2-rail__item${isActive ? " is-active" : ""}`} title={t("v2.nav.tasks")}>
              <span className="v2-rail__label">
                <FontAwesomeIcon icon={faRectangleList} aria-hidden="true" />
                {!railCollapsed ? <span>{t("v2.nav.tasks")}</span> : null}
              </span>
              {!railCollapsed && attentionCount > 0 ? (
                <span className="v2-rail__badge v2-rail__badge--danger">{attentionCount}</span>
              ) : null}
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
              {!railCollapsed && upcomingCount > 0 ? (
                <span className="v2-rail__badge">{upcomingCount}</span>
              ) : null}
            </NavLink>
            <NavLink to="/discover" className={({ isActive }) => `v2-rail__item${isActive ? " is-active" : ""}`} title={t("v2.nav.discover")}>
              <span className="v2-rail__label">
                <FontAwesomeIcon icon={faCompass} aria-hidden="true" />
                {!railCollapsed ? <span>{t("v2.nav.discover")}</span> : null}
              </span>
            </NavLink>

            <div className="v2-rail__divider" />
            {!railCollapsed ? (
              <div className="v2-rail__section-title">{t("v2.breadcrumbs.opsRoot")}</div>
            ) : null}

            <NavLink
              to="/ops/stats"
              className={({ isActive }) =>
                `v2-rail__item${isActive || location.pathname.startsWith("/stats") ? " is-active" : ""}`
              }
              title={t("v2.ops.statsTab")}
            >
              <span className="v2-rail__label">
                <FontAwesomeIcon icon={faChartColumn} aria-hidden="true" />
                {!railCollapsed ? <span>{t("v2.ops.statsTab")}</span> : null}
              </span>
            </NavLink>
            <NavLink
              to="/ops/torrents"
              className={({ isActive }) => `v2-rail__item${isActive ? " is-active" : ""}`}
              title={t("downloader.torrentList")}
            >
              <span className="v2-rail__label">
                <FontAwesomeIcon icon={faHardDrive} aria-hidden="true" />
                {!railCollapsed ? <span>{t("downloader.torrentList")}</span> : null}
              </span>
            </NavLink>
            <NavLink
              to="/ops/logs"
              className={({ isActive }) => `v2-rail__item${isActive ? " is-active" : ""}`}
              title={t("v2.breadcrumbs.opsLogs")}
            >
              <span className="v2-rail__label">
                <FontAwesomeIcon icon={faTerminal} aria-hidden="true" />
                {!railCollapsed ? <span>{t("v2.breadcrumbs.opsLogs")}</span> : null}
              </span>
            </NavLink>
            {interfaceSettings.developerMode ? (
              <NavLink
                to="/ops/performance"
                className={({ isActive }) => `v2-rail__item${isActive ? " is-active" : ""}`}
                title={t("v2.ops.performance")}
              >
                <span className="v2-rail__label">
                  <FontAwesomeIcon icon={faDatabase} aria-hidden="true" />
                  {!railCollapsed ? <span>{t("v2.ops.performance")}</span> : null}
                </span>
              </NavLink>
            ) : null}
          </nav>
        </div>

        <div className="v2-rail__nav v2-rail__footer">
          {connectionInterrupted ? (
            railCollapsed ? (
              <button
                type="button"
                className="v2-rail-offline is-collapsed"
                role="status"
                aria-label={`${t("workbench.offline")} · ${t("common.retry")}`}
                title={`${t("workbench.offline")} · ${t("common.retry")}`}
                disabled={homeFetching}
                onClick={handleReconnectRetry}
              >
                <FontAwesomeIcon icon={faCircleExclamation} aria-hidden="true" />
              </button>
            ) : (
              <div className="v2-rail-offline" role="status">
                <div className="v2-rail-offline__head">
                  <FontAwesomeIcon icon={faCircleExclamation} aria-hidden="true" />
                  <span>{t("workbench.offline")}</span>
                </div>
                <button
                  type="button"
                  className="v2-btn v2-btn--sm v2-rail-offline__retry"
                  disabled={homeFetching}
                  onClick={handleReconnectRetry}
                >
                  <FontAwesomeIcon icon={faRotate} aria-hidden="true" />
                  <span>{t("common.retry")}</span>
                </button>
              </div>
            )
          ) : null}
          {railCollapsed ? (
            <button
              type="button"
              className="v2-rail__item"
              aria-label={t("v2.nav.expand")}
              title={t("v2.nav.expand")}
              onClick={() => setRailCollapsed(false)}
            >
              <FontAwesomeIcon icon={faAnglesRight} aria-hidden="true" />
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
            onClick={() => switchUiVersion("v1", mapV2PathToV1(location))}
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
            <nav className="v2-breadcrumb" aria-label={t("navigation.label")}>
              <span className="v2-breadcrumb__root">{breadcrumb.root}</span>
              {breadcrumb.detail ? (
                <>
                  <span className="v2-breadcrumb__sep" aria-hidden="true">/</span>
                  <span className="v2-breadcrumb__current">{breadcrumb.detail}</span>
                </>
              ) : null}
            </nav>
          </div>
          <div className="v2-topbar__center">
            <button
              type="button"
              className="v2-cmd-trigger"
              title={`${t("v2.topBar.commandTrigger")} (${shortcutLabel})`}
              onClick={() => {
                setInitialSearch(undefined);
                setSearchOpen(true);
              }}
            >
              <span className="v2-cmd-trigger__text">
                <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden="true" />
                <span>{t("v2.topBar.commandTrigger")}</span>
              </span>
              <span className="v2-keycap">{shortcutLabel}</span>
            </button>
          </div>
          <div className="v2-topbar__right">
            {activeChecks > 0 ? (
              <button
                type="button"
                className="v2-activity-pill"
                aria-busy="true"
                title={t("v2.console.openCheckHistory")}
                onClick={() => openCheckHistory(null)}
              >
                <FontAwesomeIcon icon={faBinoculars} aria-hidden="true" />
                <span>{t("v2.console.checkingAll")}</span>
                <span className="v2-mono">{activeChecks}</span>
              </button>
            ) : null}
            <button
              type="button"
              className={`v2-btn v2-btn--sm${masked ? " v2-btn--active" : ""}`}
              aria-label={t("nsfwMask.label")}
              title={t("nsfwMask.label")}
              aria-pressed={masked}
              onClick={toggleNsfw}
            >
              {t("v2.topBar.nsfwOff")}
            </button>
            <ThemeMenu {...theme} />
            <button
              type="button"
              className="v2-btn v2-btn--sm v2-btn--icon"
              aria-label={t("help.title")}
              title={t("help.title")}
              onClick={() => openHelp()}
            >
              <FontAwesomeIcon icon={faCircleQuestion} aria-hidden="true" />
            </button>
          </div>
        </header>

        {connectionInterrupted ? (
          <div className="v2-topbar-offline" role="status">
            <div className="v2-topbar-offline__main">
              <FontAwesomeIcon icon={faCircleExclamation} aria-hidden="true" />
              <span>{t("workbench.offline")}</span>
            </div>
            <button
              type="button"
              className="v2-btn v2-btn--sm"
              disabled={homeFetching}
              onClick={handleReconnectRetry}
            >
              {t("common.retry")}
            </button>
          </div>
        ) : null}

        <div className="v2-workspace">
          <main className="v2-content">
            <V2ShellSummaryContext.Provider value={shellSummary}>
              <Suspense fallback={<V2LoadingState />}>
                <Outlet
                  context={
                    {
                      pushToast,
                      copyText,
                      openHelp,
                      onDeveloperModeChange: interfaceSettings.updateDeveloperMode,
                      onLanguageChange: interfaceSettings.updateLanguage,
                      onTimezoneChange: interfaceSettings.updateTimezone,
                      localeLoadError,
                      retryLocale,
                    } satisfies V2OutletContext
                  }
                />
              </Suspense>
            </V2ShellSummaryContext.Provider>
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
        <button
          type="button"
          className={`v2-mobile-nav__item v2-mobile-nav__btn${
            mobileMoreOpen ||
            location.pathname.startsWith("/upcoming") ||
            location.pathname.startsWith("/discover") ||
            location.pathname.startsWith("/ops") ||
            location.pathname.startsWith("/stats") ||
            location.pathname.startsWith("/settings")
              ? " is-active"
              : ""
          }`}
          aria-expanded={mobileMoreOpen}
          aria-controls="v2-mobile-more-sheet"
          onClick={() => setMobileMoreOpen((prev) => !prev)}
        >
          <FontAwesomeIcon icon={faEllipsis} aria-hidden="true" />
          <span>{t("v2.nav.more")}</span>
        </button>
      </nav>

      {mobileMoreOpen ? (
        <div className="v2-mobile-more-scrim" onClick={() => setMobileMoreOpen(false)}>
          <div
            id="v2-mobile-more-sheet"
            className="v2-mobile-more-sheet"
            role="dialog"
            aria-modal="true"
            aria-label={t("v2.nav.more")}
            onClick={(event) => event.stopPropagation()}
          >
            <NavLink to="/upcoming" className={({ isActive }) => `v2-mobile-more-item${isActive ? " is-active" : ""}`}>
              <span className="v2-rail__label">
                <FontAwesomeIcon icon={faCalendarDay} aria-hidden="true" />
                <span>{t("v2.nav.upcoming")}</span>
              </span>
              {upcomingCount > 0 ? <span className="v2-rail__badge">{upcomingCount}</span> : null}
            </NavLink>
            <NavLink to="/discover" className={({ isActive }) => `v2-mobile-more-item${isActive ? " is-active" : ""}`}>
              <span className="v2-rail__label">
                <FontAwesomeIcon icon={faCompass} aria-hidden="true" />
                <span>{t("v2.nav.discover")}</span>
              </span>
            </NavLink>
            <NavLink to="/ops/stats" className={({ isActive }) => `v2-mobile-more-item${isActive ? " is-active" : ""}`}>
              <span className="v2-rail__label">
                <FontAwesomeIcon icon={faChartColumn} aria-hidden="true" />
                <span>{t("v2.ops.statsTab")}</span>
              </span>
            </NavLink>
            <NavLink to="/ops/torrents" className={({ isActive }) => `v2-mobile-more-item${isActive ? " is-active" : ""}`}>
              <span className="v2-rail__label">
                <FontAwesomeIcon icon={faDownload} aria-hidden="true" />
                <span>{t("downloader.torrentList")}</span>
              </span>
            </NavLink>
            <NavLink to="/ops/logs" className={({ isActive }) => `v2-mobile-more-item${isActive ? " is-active" : ""}`}>
              <span className="v2-rail__label">
                <FontAwesomeIcon icon={faFileLines} aria-hidden="true" />
                <span>{t("v2.breadcrumbs.opsLogs")}</span>
              </span>
            </NavLink>
            {interfaceSettings.developerMode ? (
              <NavLink to="/ops/performance" className={({ isActive }) => `v2-mobile-more-item${isActive ? " is-active" : ""}`}>
                <span className="v2-rail__label">
                  <FontAwesomeIcon icon={faDatabase} aria-hidden="true" />
                  <span>{t("v2.ops.performance")}</span>
                </span>
              </NavLink>
            ) : null}
            <NavLink
              to="/settings/indexers"
              className={() => `v2-mobile-more-item${location.pathname.startsWith("/settings") ? " is-active" : ""}`}
            >
              <span className="v2-rail__label">
                <FontAwesomeIcon icon={faGear} aria-hidden="true" />
                <span>{t("v2.nav.settings")}</span>
              </span>
            </NavLink>
            <div className="v2-rail__divider" style={{ margin: "4px 0" }} />
            <button
              type="button"
              className="v2-mobile-more-item"
              onClick={() => switchUiVersion("v1", mapV2PathToV1(location))}
            >
              <span className="v2-rail__label">
                <FontAwesomeIcon icon={faSliders} aria-hidden="true" />
                <span>{t("uiVersion.switchToV1")}</span>
              </span>
            </button>
          </div>
        </div>
      ) : null}

      <V2CommandSearch
        open={searchOpen}
        initialQuery={initialSearch}
        onClose={() => {
          setSearchOpen(false);
          setInitialSearch(undefined);
        }}
      />

      <V2InspectorOverlay
        open={Boolean(globalTaskWindow)}
        fullScreen={inspectorBp.fullScreen}
        onClose={closeGlobalTask}
      >
        {globalTaskWindow ? (
          <V2TaskInspector
            taskId={globalTaskWindow.id}
            initialTask={globalInitialTask}
            initialMode={globalTaskWindow.mode}
            onClose={closeGlobalTask}
            onRetry={(id) => void handleGlobalTaskRetry(id)}
            retrying={pendingTaskRetry === globalTaskWindow.id}
            onDeleted={() => refreshHome({ requestPolicy: "network-only", silent: true })}
            onUpdated={() => refreshHome({ requestPolicy: "network-only", silent: true })}
            pushToast={pushToast}
            copyText={copyText}
          />
        ) : null}
      </V2InspectorOverlay>

      <V2InspectorOverlay
        open={checkHistoryOpen}
        fullScreen={inspectorBp.fullScreen}
        onClose={() => {
          setCheckHistoryOpen(false);
          setActiveCheckRunId(null);
        }}
      >
        {checkHistoryOpen ? (
          <V2CheckHistoryInspector
            activeRunId={activeCheckRunId}
            onSelectRun={setActiveCheckRunId}
            onClose={() => {
              setCheckHistoryOpen(false);
              setActiveCheckRunId(null);
            }}
          />
        ) : null}
      </V2InspectorOverlay>

      <V2TaskTriageModal
        open={triageOpen}
        onClose={closeTriageModal}
        onCopy={copyText}
        onNotify={pushToast}
        onAnyResolved={() => refreshHome({ requestPolicy: "network-only", silent: true })}
      />

      <V2ReviewQueueModal
        open={reviewQueueOpen}
        onClose={closeReviewQueue}
        onNotify={pushToast}
        onAnyProcessed={() => {
          refreshRelease({ requestPolicy: "network-only", silent: true });
          refreshHome({ requestPolicy: "network-only", silent: true });
        }}
      />

      {helpOpen ? (
        <Drawer
          visibleDrawer="help"
          closing={false}
          title={t("help.title")}
          onClose={() => setHelpOpen(false)}
        >
          <Suspense fallback={<LoadingIndicator label={t("common.helpLoading")} />}>
            <HelpDrawer topicId={helpTopicId} onTopicChange={setHelpTopicId} />
          </Suspense>
        </Drawer>
      ) : null}
    </div>
  );
}
