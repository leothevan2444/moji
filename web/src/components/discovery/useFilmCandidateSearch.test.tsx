// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  sourcesData: {
    taskFilmSources: [
      { name: "StashDB", endpoint: "https://stashdb.org/graphql" },
      { name: "", endpoint: "https://fansdb.cc/graphql" }
    ]
  },
  sourcesFetching: false,
  sourcesError: undefined as unknown,
  retrySources: vi.fn(),
  query: vi.fn()
}));

vi.mock("urql", () => ({
  useClient: () => ({ query: state.query })
}));

vi.mock("../../hooks/useFreshQuery", () => ({
  useFreshQuery: () => [
    { data: state.sourcesData, fetching: state.sourcesFetching, error: state.sourcesError },
    state.retrySources
  ]
}));

import { formatFilmSourceLabel, useFilmCandidateSearch } from "./useFilmCandidateSearch";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => { resolve = res; });
  return { promise, resolve };
}

function makeFilm(code: string, sceneId: string) {
  return {
    endpoint: "https://stashdb.org/graphql",
    sceneId,
    code,
    title: `Title ${code}`,
    date: "2026-01-01",
    studio: "Studio",
    performers: ["Actor"],
    imageUrl: null,
    url: null,
    durationSeconds: null,
    confirmationDigest: `digest-${sceneId}`
  };
}

describe("useFilmCandidateSearch", () => {
  beforeEach(() => {
    state.query.mockReset();
    state.retrySources.mockReset();
  });
  afterEach(cleanup);

  it("formats source label from configured name or endpoint host", () => {
    const sources = state.sourcesData.taskFilmSources;
    expect(formatFilmSourceLabel("https://stashdb.org/graphql", sources)).toBe("StashDB");
    expect(formatFilmSourceLabel("https://fansdb.cc/graphql", sources)).toBe("fansdb.cc");
    expect(formatFilmSourceLabel("not-a-url", sources)).toBe("not-a-url");
  });

  it("ignores stale candidate responses when a newer search finishes first", async () => {
    const first = deferred<{ data?: { taskFilmCandidates: ReturnType<typeof makeFilm>[] }; error?: Error }>();
    const second = deferred<{ data?: { taskFilmCandidates: ReturnType<typeof makeFilm>[] }; error?: Error }>();
    state.query
      .mockReturnValueOnce({ toPromise: () => first.promise })
      .mockReturnValueOnce({ toPromise: () => second.promise });

    const { result } = renderHook(() => useFilmCandidateSearch());
    expect(result.current.endpoint).toBe("https://stashdb.org/graphql");

    let p1!: Promise<void>;
    let p2!: Promise<void>;
    act(() => {
      p1 = result.current.searchCandidates({ keywords: "OLD", endpoint: result.current.endpoint });
      p2 = result.current.searchCandidates({ keywords: "NEW", endpoint: result.current.endpoint });
    });

    await act(async () => {
      second.resolve({ data: { taskFilmCandidates: [makeFilm("NEW-001", "2")] } });
      await p2;
    });
    expect(result.current.items.map((item) => item.code)).toEqual(["NEW-001"]);
    expect(result.current.busy).toBe(false);

    await act(async () => {
      first.resolve({ data: { taskFilmCandidates: [makeFilm("OLD-001", "1")] } });
      await p1;
    });
    expect(result.current.items.map((item) => item.code)).toEqual(["NEW-001"]);
  });

  it("discards in-flight responses after cancelPending", async () => {
    const pending = deferred<{ data?: { taskFilmCandidates: ReturnType<typeof makeFilm>[] } }>();
    state.query.mockReturnValueOnce({ toPromise: () => pending.promise });

    const { result } = renderHook(() => useFilmCandidateSearch());
    let req!: Promise<void>;
    act(() => {
      req = result.current.searchCandidates({ keywords: "ABC", endpoint: result.current.endpoint });
    });
    act(() => {
      result.current.cancelPending();
    });
    expect(result.current.busy).toBe(false);

    await act(async () => {
      pending.resolve({ data: { taskFilmCandidates: [makeFilm("ABC-001", "1")] } });
      await req;
    });
    expect(result.current.items).toEqual([]);
  });
});
