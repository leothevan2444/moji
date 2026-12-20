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
      { path: "/tasks/:taskId", lazy: () => import("./routes/V2TasksRoute") },
      { path: "/tasks/:taskId/resolve", lazy: () => import("./routes/V2TasksRoute") },
      { path: "/reviews", lazy: () => import("./routes/V2MigrationBridgeRoute") },
      { path: "/performers", lazy: () => import("./routes/V2MigrationBridgeRoute") },
      { path: "/performers/:performerId", lazy: () => import("./routes/V2MigrationBridgeRoute") },
      { path: "/upcoming", lazy: () => import("./routes/V2MigrationBridgeRoute") },
      { path: "/discover", lazy: () => import("./routes/V2MigrationBridgeRoute") },
      { path: "/ops/stats", lazy: () => import("./routes/V2MigrationBridgeRoute") },
      { path: "/settings/:section", lazy: () => import("./routes/V2MigrationBridgeRoute") },
    ],
  },
  { path: "*", element: <NotFoundPage /> },
];
