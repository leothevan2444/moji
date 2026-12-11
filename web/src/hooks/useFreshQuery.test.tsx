// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useFreshQuery } from "./useFreshQuery";
const state = vi.hoisted(() => ({
  result: { fetching: false, stale: true, data: { value: "cached" } } as {
    fetching: boolean;
    stale: boolean;
    data?: { value: string };
    error?: Error;
  },
  execute: vi.fn(),
}));
vi.mock("urql", async (importOriginal) => ({
  ...await importOriginal<typeof import("urql")>(),
  useQuery: () => [state.result, state.execute]
}));
afterEach(cleanup);
it("marks cached results awaiting a network update as loading without discarding data or changing execution", () => {
  const hook = renderHook(() => useFreshQuery({ query: "query { value }" }));
  expect(hook.result.current[0].fetching).toBe(true);
  expect(hook.result.current[0].data).toEqual({ value: "cached" });
  expect(typeof hook.result.current[1]).toBe("function");
  state.result = { fetching: false, stale: false, data: { value: "fresh" } };
  hook.rerender();
  expect(hook.result.current[0].fetching).toBe(false);
  expect(hook.result.current[0].data).toEqual({ value: "fresh" });
});

it("retains an accepted snapshot during background reads but loads again when the scope changes", () => {
  state.result = { fetching: false, stale: false, data: { value: "accepted" } };
  const hook = renderHook(
    ({ id, page }) =>
      useFreshQuery({
        query: "query Item($id: ID!, $page: Int!) { value }",
        variables: { id, page },
      }),
    { initialProps: { id: "a", page: 1 } },
  );
  state.result = { fetching: false, stale: true, data: { value: "accepted" } };
  hook.rerender({ id: "a", page: 1 });
  expect(hook.result.current[0].loading).toBe(false);
  expect(hook.result.current[0].pending).toBe(true);
  expect(hook.result.current[0].fetching).toBe(false);
  hook.rerender({ id: "a", page: 2 });
  expect(hook.result.current[0].loading).toBe(true);
  expect(hook.result.current[0].fetching).toBe(true);
  hook.rerender({ id: "b", page: 1 });
  expect(hook.result.current[0].loading).toBe(true);
  hook.rerender({ id: "a", page: 1 });
  expect(hook.result.current[0].loading).toBe(true);
});

it("shows manual same-query refresh immediately, but keeps polling silent and strips the UI-only flag", () => {
  state.execute.mockClear();
  state.result = { fetching: false, stale: false, data: { value: "accepted" } };
  const hook = renderHook(() => useFreshQuery({ query: "query { value }" }));
  act(() =>
    hook.result.current[1]({ requestPolicy: "network-only", silent: true }),
  );
  expect(state.execute).toHaveBeenLastCalledWith({
    requestPolicy: "network-only",
  });
  state.result = { fetching: true, stale: false, data: { value: "accepted" } };
  hook.rerender();
  expect(hook.result.current[0].pending).toBe(true);
  expect(hook.result.current[0].loading).toBe(false);
  act(() => hook.result.current[1]({ requestPolicy: "network-only" }));
  expect(hook.result.current[0].loading).toBe(true);
  state.result = { fetching: false, stale: false, data: { value: "new" } };
  hook.rerender();
  expect(hook.result.current[0].loading).toBe(false);
  act(() => hook.result.current[1]({ requestPolicy: "network-only" }));
  expect(hook.result.current[0].loading).toBe(true);
  state.result = { fetching: true, stale: false, data: { value: "new" } };
  hook.rerender();
  expect(hook.result.current[0].loading).toBe(true);
  state.result = { fetching: false, stale: false, data: { value: "last" } };
  hook.rerender();
  expect(hook.result.current[0].loading).toBe(false);
});

it("keeps a failed read visible while automatically retrying, then shows loading on explicit retry", () => {
  const error = new Error("offline");
  state.result = { fetching: false, stale: false, error };
  const hook = renderHook(() => useFreshQuery({ query: "query { value }" }));
  act(() =>
    hook.result.current[1]({ requestPolicy: "network-only", silent: true }),
  );
  state.result = { fetching: true, stale: false };
  hook.rerender();
  expect(hook.result.current[0].loading).toBe(false);
  expect(hook.result.current[0].error).toBe(error);
  act(() => hook.result.current[1]({ requestPolicy: "network-only" }));
  expect(hook.result.current[0].loading).toBe(true);
  expect(hook.result.current[0].error).toBeUndefined();
  state.result = { fetching: false, stale: false, data: { value: "online" } };
  hook.rerender();
  expect(hook.result.current[0].error).toBeUndefined();
  expect(hook.result.current[0].loading).toBe(false);
});
