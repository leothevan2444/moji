const prefix = "review.";
type Location = { pathname: string; search: string };
export function reviewHref(
  location: Location,
  filters: Record<string, string | string[]> = {},
) {
  const params = new URLSearchParams(location.search);
  params.set("review", "1");
  for (const [key, value] of Object.entries(filters)) {
    params.delete(prefix + key);
    for (const item of Array.isArray(value) ? value : [value])
      if (item) params.append(prefix + key, item);
  }
  return `${location.pathname}?${params}`;
}
