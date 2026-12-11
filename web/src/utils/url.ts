export function safeHttpUrl(raw?: string | null): string | null {
  try {
    const url = new URL(raw ?? "");
    return (url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}

// Only use the URLs supplied by the indexer. Never derive a details URL from
// a download URL, which may carry a private tracker passkey or Jackett API key.
export function safeCandidateUrl(value: string | null | undefined, magnet = false): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  try {
    const url = new URL(trimmed);
    if (url.username || url.password) return undefined;
    return (magnet ? url.protocol === "magnet:" : url.protocol === "http:" || url.protocol === "https:") ? trimmed : undefined;
  } catch {
    return undefined;
  }
}
