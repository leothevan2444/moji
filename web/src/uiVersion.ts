export type UiVersion = "v1" | "v2";

export const UI_VERSION_STORAGE_KEY = "moji:ui-version";

function parseUiVersion(value: string | null | undefined): UiVersion | null {
  if (value === "v1" || value === "v2") return value;
  return null;
}

export function readStoredUiVersion(): UiVersion {
  if (typeof window === "undefined") return "v1";
  try {
    return parseUiVersion(window.localStorage.getItem(UI_VERSION_STORAGE_KEY)) ?? "v1";
  } catch {
    return "v1";
  }
}

export function writeStoredUiVersion(version: UiVersion): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(UI_VERSION_STORAGE_KEY, version);
  } catch {
    // Ignore storage failures in private browsing or restricted contexts.
  }
}

/**
 * Resolve the active UI version on boot. A `?ui=v1|v2` query parameter takes
 * precedence, persists to browser storage, and strips the transient query flag
 * so shared URLs stay clean.
 */
export function resolveBootUiVersion(): UiVersion {
  if (typeof window === "undefined") return "v1";
  try {
    const url = new URL(window.location.href);
    const param = parseUiVersion(url.searchParams.get("ui"));
    if (param) {
      writeStoredUiVersion(param);
      url.searchParams.delete("ui");
      const next = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState(window.history.state, "", next);
      return param;
    }
  } catch {
    // Fall back to stored preference if URL manipulation fails.
  }
  return readStoredUiVersion();
}

export function applyUiVersionAttribute(version: UiVersion): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.ui = version;
}

/**
 * Switch UI version and reload so only the target version's root stylesheet
 * and router bundle are mounted, preventing cross-version CSS leakage.
 */
export function switchUiVersion(version: UiVersion, targetPath?: string): void {
  writeStoredUiVersion(version);
  applyUiVersionAttribute(version);
  if (typeof window === "undefined") return;
  if (targetPath) {
    window.location.assign(targetPath);
    return;
  }
  window.location.reload();
}
