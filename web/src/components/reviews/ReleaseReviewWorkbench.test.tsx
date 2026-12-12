// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n/i18n";

const mocks = vi.hoisted(() => ({
  process: vi.fn(),
  refresh: vi.fn(),
  pushToast: vi.fn(),
  empty: false,
}));
vi.mock("../../hooks/usePerformerSubscriptionEvents", () => ({
  usePerformerSubscriptionEvents: () => ({ event: null }),
}));
vi.mock("../../hooks/useTaskEvents", () => ({ useTaskEvents: () => ({}) }));
vi.mock("urql", async (importOriginal) => ({
  ...await importOriginal<typeof import("urql")>(),
  useMutation: () => [{ fetching: false }, mocks.process],
  useQuery: ({
    variables,
  }: {
    variables: {
      input: { page: number; status: string; view: string; key?: string };
    };
  }) => {
    const { page, view, key } = variables.input;
    const status = view === "HISTORY" ? "REJECTED" : view === "RETRY" ? "APPROVED" : "PENDING";
    const ids = key ? [key] : mocks.empty ? [] : page === 1 ? ["one", "two"] : ["three", "four"];
    return [
      {
        fetching: false,
        error: null,
        data: {
          releaseReviews: {
            totalCount: mocks.empty ? 0 : 4,
            pendingCount: mocks.empty ? 0 : 4,
            failedCount: 0,
            historyCount: 2,
            page,
            pageSize: 2,
            totalPages: mocks.empty ? 1 : 2,
            performers: [
              { id: "p1", name: "Actor" },
              { id: "p2", name: "Other actor" },
            ],
            items: ids.map((id) => ({
              key: id,
              code: id,
              title: `Movie ${id}`,
              imageUrl: id === "one" ? "https://example.test/broken.jpg" : null,
              status,
              error: view === "RETRY" ? "admission failed" : null,
              vr: false,
              source: "stash-box:example",
              reasonCode: "group_behavior_review",
              seenAt: "2026-10-23T00:00:00Z",
              performers: [{ id: "p1", name: "Actor" }],
              performerNames: ["Actor"],
              updatedAt: "2026-10-23T00:00:00Z",
            })),
          },
        },
      },
      mocks.refresh,
    ];
  },
}));
import { ReleaseReviewWorkbench } from "./ReleaseReviewWorkbench";

function setup(entry = "/?review=1") {
  const router = createMemoryRouter(
    [
      {
        element: <Outlet context={{ pushToast: mocks.pushToast }} />,
        children: [
          {
            path: "/",
            element: (
              <ReleaseReviewWorkbench
                pushToast={mocks.pushToast}
                onClose={vi.fn()}
              />
            ),
          },
        ],
      },
    ],
    { initialEntries: [entry] },
  );
  return { ...render(<RouterProvider router={router} />), router };
}
beforeEach(async () => {
  vi.clearAllMocks();
  mocks.empty = false;
  await i18n.changeLanguage("en");
});
afterEach(cleanup);

describe("release review actions", () => {
  it("keeps a visible artwork fallback when the source image fails", async () => {
    const view = setup();
    const image = view.container.querySelector(".release-review__cover img")!;
    expect(image).toBeTruthy();
    fireEvent.error(image);
    expect(
      view.container.querySelector(".release-review__cover img"),
    ).toBeNull();
    expect(
      view.container.querySelectorAll(
        ".release-review__cover .performer-scene-card__image-placeholder",
      ),
    ).toHaveLength(2);
  });

  it("submits the full cross-page selection and retains failed items", async () => {
    mocks.process.mockResolvedValue({
      data: {
        processReleaseReviews: {
          succeededCount: 1,
          skippedCount: 0,
          failedCount: 1,
          results: [
            {
              key: "one",
              outcome: "SUCCEEDED",
              reasonCode: "UPDATED",
              release: { status: "APPROVED", taskId: "task-1" },
            },
            {
              key: "three",
              outcome: "FAILED",
              reasonCode: "TASK_CREATION_FAILED",
              release: { status: "APPROVED", taskId: null },
            },
          ],
        },
      },
    });
    setup();
    fireEvent.click(
      screen.getByRole("button", { name: "Enter selection mode" }),
    );
    fireEvent.click(
      await screen.findByRole("checkbox", { name: "Select one" }),
    );
    fireEvent.click(screen.getAllByRole("button", { name: "Next" })[0]);
    fireEvent.click(
      await screen.findByRole("checkbox", { name: "Select three" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Download selected (2)" }),
    );
    await waitFor(() =>
      expect(mocks.process).toHaveBeenCalledWith({
        input: { keys: ["one", "three"], action: "DOWNLOAD" },
      }),
    );
    await waitFor(() =>
      expect(
        screen.getAllByText("1 selected").length,
      ).toBeGreaterThan(0),
    );
    expect(
      (
        screen.getByRole("checkbox", {
          name: "Select three",
        }) as HTMLInputElement
      ).checked,
    ).toBe(true);
    expect(mocks.pushToast).toHaveBeenCalledWith("tone-danger", "1 succeeded, 0 unchanged, 1 failed.");
    expect(screen.queryByText("1 succeeded, 0 unchanged, 1 failed.")).toBeNull();
  });

  it("opens the exact film without losing the list page or return context", async () => {
    const { router } = setup("/?page=7&review=1&review.page=2");
    fireEvent.click(await screen.findByRole("button", { name: "three" }));
    await screen.findByRole("dialog", { name: "three" });
    expect(
      new URLSearchParams(router.state.location.search).get("review.page"),
    ).toBe("2");
    fireEvent.click(screen.getAllByRole("button", { name: "Close" }).at(-1)!);
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "three" })).toBeNull(),
    );
    expect(
      new URLSearchParams(router.state.location.search).get("review.page"),
    ).toBe("2");
    expect(new URLSearchParams(router.state.location.search).get("page")).toBe(
      "7",
    );
  });

  it.each(["PENDING", "RETRY", "HISTORY"])("limits batch decisions to the %s view", async view => {
    setup(`/?review=1&review.view=${view}`);
    fireEvent.click(screen.getByRole("button", {name:"Enter selection mode"}));
    fireEvent.click(screen.getByRole("checkbox", {name:"Select one"}));
    if(view === "HISTORY") {
      const reconsider = screen.getByRole("button", {name:"Reconsider selected (1)"});
      expect(reconsider.querySelector("svg")?.getAttribute("data-icon")).toBe("arrow-rotate-left");
      expect(screen.queryByRole("button", {name:/Download selected/})).toBeNull();
      expect(screen.queryByRole("button", {name:/Reject selected/})).toBeNull();
    } else {
      expect(screen.getByRole("button", {name:"Download selected (1)"})).toBeTruthy();
      expect(screen.getByRole("button", {name:"Reject selected (1)"})).toBeTruthy();
      expect(screen.queryByRole("button", {name:/Reconsider selected/})).toBeNull();
    }
  });

  it("keeps multiple performer filters in its own URL namespace", async () => {
    const { router } = setup("/?review=1&q=background");
    fireEvent.click(screen.getByRole("button", { name: "Performer" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Actor" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Other actor" }));
    const params = new URLSearchParams(router.state.location.search);
    expect(params.getAll("review.performer")).toEqual(["p1", "p2"]);
    expect(params.get("q")).toBe("background");
    fireEvent.keyDown(screen.getByRole("checkbox", { name: "Actor" }), {
      key: "Escape",
    });
    expect(screen.queryByRole("checkbox", { name: "Actor" })).toBeNull();
    expect(
      screen.getByRole("dialog", { name: "Download review" }),
    ).toBeTruthy();
  });

  it("rejects without navigating to tasks and restores historical decisions explicitly", async () => {
    mocks.process.mockResolvedValue({
      data: {
        processReleaseReviews: {
          succeededCount: 1,
          skippedCount: 0,
          failedCount: 0,
          results: [
            {
              key: "one",
              outcome: "SUCCEEDED",
              reasonCode: "UPDATED",
              release: { status: "REJECTED", taskId: null },
            },
          ],
        },
      },
    });
    setup();
    fireEvent.click(
      (await screen.findAllByRole("button", { name: "Do not download" }))[0],
    );
    await waitFor(() =>
      expect(mocks.process).toHaveBeenLastCalledWith({
        input: { keys: ["one"], action: "REJECT" },
      }),
    );
    expect(screen.queryByRole("link", { name: "View task" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /History/ }));
    fireEvent.click(
      (await screen.findAllByRole("button", { name: "Reconsider" }))[0],
    );
    await waitFor(() =>
      expect(mocks.process).toHaveBeenLastCalledWith({
        input: { keys: ["one"], action: "RECONSIDER" },
      }),
    );
  });

  it("removes an item immediately on single-card decision and keeps sibling nodes mounted with silent refresh", async () => {
    mocks.process.mockResolvedValue({
      data: {
        processReleaseReviews: {
          succeededCount: 1,
          skippedCount: 0,
          failedCount: 0,
          results: [
            {
              key: "one",
              outcome: "SUCCEEDED",
              reasonCode: "UPDATED",
              release: { key: "one", status: "REJECTED", error: null, taskId: null },
            },
          ],
        },
      },
    });
    const view = setup();
    const cardsBefore = view.container.querySelectorAll(".release-review__item");
    expect(cardsBefore).toHaveLength(2);
    const secondCardNode = cardsBefore[1];

    fireEvent.click(
      (await screen.findAllByRole("button", { name: "Do not download" }))[0],
    );

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "one" })).toBeNull(),
    );
    const cardsAfter = view.container.querySelectorAll(".release-review__item");
    expect(cardsAfter).toHaveLength(1);
    expect(cardsAfter[0]).toBe(secondCardNode);
    expect(screen.queryByRole("status", { name: "Loading page" })).toBeNull();
    expect(mocks.refresh).toHaveBeenCalledWith({
      requestPolicy: "network-only",
    });
  });

  it("allows clicking the next card while a previous single-card decision is still in flight", async () => {
    let resolveFirst!: (value: unknown) => void;
    let resolveSecond!: (value: unknown) => void;
    mocks.process
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSecond = resolve;
          }),
      );

    const view = setup();
    const rejectButtons = await screen.findAllByRole("button", {
      name: "Do not download",
    });
    fireEvent.click(rejectButtons[0]);

    const cards = view.container.querySelectorAll(".release-review__item");
    expect(cards[0].classList.contains("is-pending")).toBe(true);
    expect((rejectButtons[0] as HTMLButtonElement).disabled).toBe(true);
    expect(cards[1].classList.contains("is-pending")).toBe(false);
    expect((rejectButtons[1] as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(rejectButtons[1]);
    expect(mocks.process).toHaveBeenCalledTimes(2);
    expect(mocks.refresh).not.toHaveBeenCalled();

    resolveFirst({
      data: {
        processReleaseReviews: {
          succeededCount: 1,
          skippedCount: 0,
          failedCount: 0,
          results: [
            {
              key: "one",
              outcome: "SUCCEEDED",
              reasonCode: "UPDATED",
              release: { key: "one", status: "REJECTED", error: null, taskId: null },
            },
          ],
        },
      },
    });
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "one" })).toBeNull(),
    );
    expect(mocks.refresh).not.toHaveBeenCalled();

    resolveSecond({
      data: {
        processReleaseReviews: {
          succeededCount: 1,
          skippedCount: 0,
          failedCount: 0,
          results: [
            {
              key: "two",
              outcome: "SUCCEEDED",
              reasonCode: "UPDATED",
              release: { key: "two", status: "REJECTED", error: null, taskId: null },
            },
          ],
        },
      },
    });
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "two" })).toBeNull(),
    );
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(mocks.refresh).toHaveBeenCalledWith({
      requestPolicy: "network-only",
    });
  });

  it("retains failed single-card download item in place with inline error", async () => {
    mocks.process.mockResolvedValue({
      data: {
        processReleaseReviews: {
          succeededCount: 0,
          skippedCount: 0,
          failedCount: 1,
          results: [
            {
              key: "one",
              outcome: "FAILED",
              reasonCode: "TASK_CREATION_FAILED",
              release: {
                key: "one",
                status: "APPROVED",
                error: "admission failed",
                taskId: null,
              },
            },
          ],
        },
      },
    });
    setup();
    fireEvent.click(
      (await screen.findAllByRole("button", { name: "Download release" }))[0],
    );

    await waitFor(() =>
      expect(
        screen.getByText("Task creation failed. Selection retained."),
      ).toBeTruthy(),
    );
    expect(screen.getByRole("button", { name: "one" })).toBeTruthy();
  });

  it("shows Clear filters in empty state only when filters are active", async () => {
    mocks.empty = true;
    const first = setup("/?review=1");
    expect(
      await screen.findByText("No releases match these filters"),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
    first.unmount();

    setup("/?review=1&review.q=abc");
    expect(
      await screen.findByRole("button", { name: "Clear filters" }),
    ).toBeTruthy();
  });
});
