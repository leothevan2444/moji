import { useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { switchUiVersion } from "../../uiVersion";

function mapToClassicTarget(pathname: string, search: string): string {
  if (pathname === "/reviews") return `/?review=1`;
  if (pathname === "/upcoming") return `/?upcoming=1`;
  if (pathname === "/ops/stats") return `/stats${search}`;
  return `${pathname}${search}`;
}

export function Component() {
  const { t } = useTranslation();
  const location = useLocation();
  const target = mapToClassicTarget(location.pathname, location.search);

  return (
    <section className="v2-panel" style={{ maxWidth: 640, padding: 24, display: "flex", flexDirection: "column", gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{t("v2.migrationBridge.title")}</h2>
      <p style={{ margin: 0, color: "var(--v2-secondary)", lineHeight: 1.55 }}>
        {t("v2.migrationBridge.detail")}
      </p>
      <div style={{ display: "flex", gap: 10, paddingTop: 4 }}>
        <button
          type="button"
          className="v2-btn v2-btn--primary"
          onClick={() => switchUiVersion("v1", target)}
        >
          {t("uiVersion.openInV1")}
        </button>
      </div>
    </section>
  );
}
