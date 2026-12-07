import { describe, expect, it } from "vitest";
import { mergeFilms, type SearchItem } from "./searchResultsModel";
function item(
  id: string,
  identities: string[],
  extra: Partial<SearchItem> = {},
): SearchItem {
  return {
    associationConflict: false,
    id,
    identities,
    title: id,
    detail: "",
    performers: [],
    href: "",
    external: false,
    ...extra,
  };
}
describe("film result identities", () => {
  it("joins known references without conflating titles or codes", () => {
    const rows = mergeFilms([
      item("task", ["box:a"], { code: "ABC-1", taskHref: "/tasks/1" }),
      item("stash", ["stash:1", "box:a"], {
        stashHref: "https://stash/scenes/1",
      }),
      item("different-site", ["other:a"], { code: "ABC-1" }),
    ]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      taskHref: "/tasks/1",
      stashHref: "https://stash/scenes/1",
    });
  });
  it("merges a Stash identity bridging multiple sources, preserving all actions", () => {
    const input = [
      item("a", ["box:a"], { taskHref: "/tasks/1" }),
      item("b", ["other:b"], { reviewKey: "review" }),
      item("stash", ["box:a", "other:b", "stash:1"], {
        stashHref: "https://stash/scenes/1",
        state: "uploading",
        progress: 1,
      }),
    ];
    const rows = mergeFilms(input);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      taskHref: "/tasks/1",
      reviewKey: "review",
      stashHref: "https://stash/scenes/1",
      state: "uploading",
      progress: 1,
    });
    expect(input[0].stashHref).toBeUndefined();
    expect(mergeFilms([...input, ...input])).toHaveLength(1);
  });
});
