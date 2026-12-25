import { createBrowserRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { AppProviders } from "./app/AppProviders";
import { appRoutes } from "./app/routeConfig";
import "./styles.scss";

const appRouter = createBrowserRouter(appRoutes);

export default function App() {
  return (
    <AppProviders>
      <RouterProvider router={appRouter} />
    </AppProviders>
  );
}
