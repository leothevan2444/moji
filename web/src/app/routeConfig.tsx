import type { RouteObject } from "react-router";
import { Navigate } from "react-router";
import { NotFoundPage } from "./NotFoundPage";
import { RouteErrorPage } from "./RouteErrorPage";
import { AppLayout } from "./AppLayout";

export const appRoutes: RouteObject[] = [
  { path: "/settings", element: <Navigate replace to="/settings/indexers" /> },
  { path: "/stats", element: <Navigate replace to="/ops/stats" /> },
  {
    element: <AppLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, lazy: () => import("./routes/ConsoleRoute") },
      { path: "/tasks", lazy: () => import("./routes/TasksRoute") },
      { path: "/tasks/triage", lazy: () => import("./routes/TriageRoute") },
      { path: "/tasks/:taskId", lazy: () => import("./routes/TasksRoute") },
      { path: "/tasks/:taskId/resolve", lazy: () => import("./routes/TasksRoute") },
      { path: "/reviews", lazy: () => import("./routes/ReviewsRoute") },
      { path: "/performers", lazy: () => import("./routes/PerformersRoute") },
      { path: "/performers/:performerId", lazy: () => import("./routes/PerformersRoute") },
      { path: "/upcoming", lazy: () => import("./routes/UpcomingRoute") },
      { path: "/discover", lazy: () => import("./routes/DiscoverRoute") },
      { path: "/ops/stats", lazy: () => import("./routes/OpsRoute") },
      { path: "/ops/torrents", lazy: () => import("./routes/OpsRoute") },
      { path: "/ops/logs", lazy: () => import("./routes/OpsRoute") },
      { path: "/ops/performance", lazy: () => import("./routes/OpsRoute") },
      { path: "/settings/:section", lazy: () => import("./routes/SettingsRoute") },
    ],
  },
  { path: "*", element: <NotFoundPage /> },
];
