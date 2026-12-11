// @vitest-environment jsdom
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  toast: vi.fn(), refresh: vi.fn(),
  overview: {} as Record<string, unknown>
}));
vi.mock("urql", async (importOriginal) => ({
  ...await importOriginal<typeof import("urql")>(),
  useQuery: () => [{ data: mocks.overview, fetching: false }, mocks.refresh]
}));
vi.mock("../../hooks/useTaskMutations", () => ({
  useTaskMutations: () => ({})
}));
vi.mock("../../pages/TasksPage", () => ({ TasksPage: () => null }));

import i18n from "../../i18n/i18n";
import { Component } from "./TasksRoute";
import { publishTaskBatch } from "../../graphql/taskRealtime";

beforeEach(async () => {
  vi.clearAllMocks();
  await i18n.changeLanguage("en");
  const task = { id: "task-184", code: "SNOS-184", stage: "SCANNING", stageStatus: "BLOCKED" };
  mocks.overview = { taskSelection:{items:[],sequence:0,streamId:""}, taskPage: {items:[task],page:1,pageSize:24,totalPages:1,totalCount:1,sequence:0,streamId:"",stats:{}}, settingsStatus: { automation: {} }, settings: { system: { taskDeletePolicy: "REMOVE_TORRENT_AND_FILES" } } };
});
afterEach(cleanup);

function renderRoute() {
  const router = createMemoryRouter([{
    element: <Outlet context={{ pushToast: mocks.toast, copyText: vi.fn() }} />,
    children: [{ path: "/tasks", element: <Component /> }]
  }], { initialEntries: ["/tasks?task=task-184"] });
  render(<RouterProvider router={router} />);
  return router;
}

it("silently coalesces membership updates while a task is selected", async () => {
  renderRoute();
  await act(async () => {});
  mocks.refresh.mockClear();
  act(() => {
    for (let sequence = 1; sequence <= 3; sequence++) publishTaskBatch([{ streamId: "route-refresh", sequence, type: "CREATED", taskId: `new-${sequence}`, listChanged: true }]);
  });
  await waitFor(() => expect(mocks.refresh).toHaveBeenCalledOnce());
  expect(mocks.refresh).toHaveBeenCalledWith({ requestPolicy: "network-only" });
});
