import type { RouteObject } from "react-router";
import { Navigate } from "react-router";
import { NotFoundPage } from "../app/NotFoundPage";
import { RouteErrorPage } from "../app/RouteErrorPage";
import { V2AppLayout } from "./V2AppLayout";

export const v2Routes: RouteObject[] = [
  { path: "/settings", element: <Navigate replace to="/settings/indexers" /> },
  { path: "/stats", element: <Navigate replace to="/ops/stats" /> },
  {
    element: <V2AppLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, lazy: () => import("./routes/V2ConsoleRoute") },
      { path: "/tasks", lazy: () => import("./routes/V2TasksRoute") },
      { path: "/tasks/triage", lazy: () => import("./routes/V2TriageRoute") },
      { path: "/tasks/:taskId", lazy: () => import("./routes/V2TasksRoute") },
      { path: "/tasks/:taskId/resolve", lazy: () => import("./routes/V2TasksRoute") },
      { path: "/reviews", lazy: () => import("./routes/V2ReviewsRoute") },
      { path: "/performers", lazy: () => import("./routes/V2PerformersRoute") },
      { path: "/performers/:performerId", lazy: () => import("./routes/V2PerformersRoute") },
      { path: "/upcoming", lazy: () => import("./routes/V2UpcomingRoute") },
      { path: "/discover", lazy: () => import("./routes/V2DiscoverRoute") },
      { path: "/ops/stats", lazy: () => import("./routes/V2OpsRoute") },
      { path: "/ops/torrents", lazy: () => import("./routes/V2OpsRoute") },
      { path: "/ops/logs", lazy: () => import("./routes/V2OpsRoute") },
      { path: "/ops/performance", lazy: () => import("./routes/V2OpsRoute") },
      { path: "/settings/:section", lazy: () => import("./routes/V2SettingsRoute") },
    ],
  },
  { path: "*", element: <NotFoundPage /> },
];
