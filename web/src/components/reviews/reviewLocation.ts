import { useSearchParams } from "react-router";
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
export function closeReviewParams(params: URLSearchParams) {
  const next = new URLSearchParams(params);
  for (const key of [...next.keys()])
    if (key === "review" || key.startsWith(prefix)) next.delete(key);
  return next;
}
export function useReviewSearchParams() {
  const [params, setParams] = useSearchParams();
  const extract = (raw: URLSearchParams) =>
    new URLSearchParams(
      [...raw]
        .filter(([key]) => key.startsWith(prefix))
        .map(([key, value]) => [key.slice(prefix.length), value]),
    );
  return [
    extract(params),
    (update: (current: URLSearchParams) => URLSearchParams) =>
      setParams(
        (current) => {
          const review = update(extract(current));
          const next = closeReviewParams(current);
          next.set("review", "1");
          for (const [key, value] of review) next.append(prefix + key, value);
          return next;
        },
        { replace: true, preventScrollReset: true },
      ),
  ] as const;
}
