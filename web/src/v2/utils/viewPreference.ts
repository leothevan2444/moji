export function readStoredViewMode<T extends string>(
  storageKey: string,
  allowed: readonly T[],
  fallback: T,
): T {
  try {
    if (typeof window === "undefined" || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(storageKey);
    if (raw && (allowed as readonly string[]).includes(raw)) {
      return raw as T;
    }
  } catch {
    // Ignore storage read failures in restricted contexts.
  }
  return fallback;
}

export function writeStoredViewMode(storageKey: string, value: string): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    window.localStorage.setItem(storageKey, value);
  } catch {
    // Ignore storage write failures in restricted contexts.
  }
}

/**
 * Resolves the effective view mode for multi-view pages:
 * explicit URL param takes precedence, otherwise the user's saved preference,
 * falling back to the page default.
 */
export function resolveViewMode<T extends string>(
  urlValue: string | null,
  storageKey: string,
  allowed: readonly T[],
  fallback: T,
): T {
  if (urlValue && (allowed as readonly string[]).includes(urlValue)) {
    return urlValue as T;
  }
  return readStoredViewMode(storageKey, allowed, fallback);
}
