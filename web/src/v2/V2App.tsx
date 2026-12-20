import { createBrowserRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { AppProviders } from "../app/AppProviders";
import { v2Routes } from "./v2RouteConfig";
import "./styles/v2.scss";

const v2Router = createBrowserRouter(v2Routes);

export default function V2App() {
  return (
    <AppProviders>
      <RouterProvider router={v2Router} />
    </AppProviders>
  );
}
