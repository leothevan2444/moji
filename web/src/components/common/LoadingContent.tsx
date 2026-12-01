import { LoadingIndicator } from "./LoadingIndicator";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

/** Keep controls outside this boundary; preserve drafts inside detail forms when needed. */
export function LoadingContent({
  loading,
  children,
  preserve = false,
  label,
  variant,
}: {
  loading: boolean;
  children: ReactNode;
  preserve?: boolean;
  label?: string;
  variant?: "page" | "section";
}) {
  const { t } = useTranslation();
  const indicator = (
    <LoadingIndicator label={label ?? t("common.loading")} variant={variant} />
  );
  if (preserve)
    return (
      <>
        {loading ? indicator : null}
        <div
          hidden={loading}
          inert={loading}
          style={loading ? undefined : { display: "contents" }}
        >
          {children}
        </div>
      </>
    );
  return loading ? indicator : <>{children}</>;
}
