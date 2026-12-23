import { describe, expect, it } from "vitest";
import { mergeActorLinks } from "./actorDisplay";

describe("mergeActorLinks", () => {
  it("preserves all performers, linking Stash performers and keeping non-Stash performers as plain text", () => {
    const merged = mergeActorLinks(
      ["Alice", "Bob", "Carol"],
      [{ id: "p-bob", name: "Bob" }],
    );
    expect(merged).toEqual([
      { name: "Alice", id: null },
      { name: "Bob", id: "p-bob" },
      { name: "Carol", id: null },
    ]);
  });

  it("matches performer names case-insensitively and deduplicates entries", () => {
    const merged = mergeActorLinks(
      [" alice ", "ALICE", "Bob"],
      [
        { id: "p1", name: "Alice" },
        { id: "p2", name: "Dana" },
      ],
    );
    expect(merged).toEqual([
      { name: "Alice", id: "p1" },
      { name: "Bob", id: null },
      { name: "Dana", id: "p2" },
    ]);
  });

  it("falls back to Stash performers when performerNames is empty or omitted", () => {
    expect(mergeActorLinks([], [{ id: "p1", name: "Alice" }])).toEqual([
      { name: "Alice", id: "p1" },
    ]);
    expect(mergeActorLinks(undefined, [])).toEqual([]);
  });
});
