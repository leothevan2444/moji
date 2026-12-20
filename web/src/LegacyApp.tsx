import { RouterProvider } from "react-router/dom";
import { router } from "./app/router";
import { AppProviders } from "./app/AppProviders";
import "./styles.scss";

export default function LegacyApp() {
  return (
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>
  );
}
