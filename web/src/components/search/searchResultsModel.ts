import type { LocalSearchQuery } from "../../graphql/generated/graphql";
export type SearchItem = NonNullable<
  LocalSearchQuery["localSearch"]
>["items"][number];
export type SearchCategory = "films" | "performers" | "work";
// Merge only explicit identities. An incoming Stash row may bridge multiple
// catalog identities, so joining only the first matching row is insufficient.
export function mergeFilms(rows: SearchItem[]): SearchItem[] {
  const groups: Array<{ item: SearchItem; keys: Set<string> }> = [];
  for (const row of rows) {
    const keys = new Set(row.identities.length ? row.identities : [row.id]);
    const matched = groups.filter((group) =>
      [...keys].some((key) => group.keys.has(key)),
    );
    const item = {
      ...row,
      identities: [...keys],
      performers: [...row.performers],
    };
    for (const group of matched) {
      for (const key of group.keys) keys.add(key);
      Object.assign(item, combineFilm(group.item, item));
    }
    if (matched.length) {
      const first = groups.indexOf(matched[0]);
      for (const group of matched) groups.splice(groups.indexOf(group), 1);
      groups.splice(first, 0, {
        item: { ...item, identities: [...keys] },
        keys,
      });
    } else groups.push({ item, keys });
  }
  return groups.map(({ item }) => item);
}
function combineFilm(a: SearchItem, b: SearchItem): SearchItem {
  return {
    ...a,
    title: b.stashHref ? b.title : a.title || b.title,
    image: b.stashHref ? b.image || a.image : a.image || b.image,
    code: a.code || b.code,
    date: a.date || b.date,
    performers: [...new Set([...a.performers, ...b.performers])],
    stashHref: a.stashHref || b.stashHref,
    taskHref: a.taskHref || b.taskHref,
    torrentHref: a.torrentHref || b.torrentHref,
    task: a.task || b.task,
    state: a.state || b.state,
    progress: a.progress ?? b.progress,
    reviewKey: a.reviewKey || b.reviewKey,
    reviewStatus: a.reviewStatus || b.reviewStatus,
    upcomingKey: a.upcomingKey || b.upcomingKey,
    upcomingState: a.upcomingState || b.upcomingState,
  };
}
