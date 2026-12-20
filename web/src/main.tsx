import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { applyUiVersionAttribute, resolveBootUiVersion } from "./uiVersion";

const activeUiVersion = resolveBootUiVersion();
applyUiVersionAttribute(activeUiVersion);

// Dynamic entry split ensures legacy styles.scss and v2 styles never coexist in the DOM.
const ActiveApp =
  activeUiVersion === "v2"
    ? lazy(() => import("./v2/V2App"))
    : lazy(() => import("./LegacyApp"));

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <Suspense fallback={null}>
      <ActiveApp />
    </Suspense>
  </StrictMode>
);
