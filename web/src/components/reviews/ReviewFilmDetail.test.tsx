// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n/i18n";
import {
  ReleaseReviewAction,
  ReleaseReviewStatus,
} from "../../graphql/generated/graphql";
import type { ReviewFilm } from "./reviewActions";
import { ReviewFilmDetail } from "./ReviewFilmDetail";

const film: ReviewFilm = {
  key: "film",
  code: "ABC-123",
  title: "Full film title",
  date: "2026-01-01",
  url: "https://example.test/film",
  imageUrl: null,
  source: "stash-box:https://example.test/graphql",
  vr: true,
  status: ReleaseReviewStatus.Pending,
  reasonCode: "group_behavior_review",
  error: null,
  failureCode: null,
  taskId: null,
  seenAt: "2026-01-02T00:00:00Z",
  updatedAt: "2026-01-03T00:00:00Z",
  performerNames: ["First performer", "Second performer"],
  performers: [],
  performerLinks: [],
};
function setup(
  overrides: Partial<ReviewFilm> = {},
  error: string | null = null,
) {
  const callbacks = {
    onClose: vi.fn(),
    onRefresh: vi.fn(),
    onAction: vi.fn(),
    onOpenTask: vi.fn(),
  };
  const view = render(
    <ReviewFilmDetail
      film={{ ...film, ...overrides }}
      busy={false}
      loading={false}
      error={error}
      {...callbacks}
    />,
  );
  return { ...view, ...callbacks };
}
beforeEach(async () => {
  await i18n.changeLanguage("en");
});
afterEach(cleanup);
describe("review film detail", () => {
  it("shows complete metadata and the review reason with decisions in the footer", () => {
    const view = setup();
    expect(screen.getByRole("dialog", { name: "ABC-123" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: film.title })).toBeTruthy();
    expect(screen.getByText("First performer、Second performer")).toBeTruthy();
    expect(
      screen.getByText("Multiple-performer releases require review"),
    ).toBeTruthy();
    expect(
      view.container.querySelector(
        ".review-detail__poster .performer-scene-card__image-placeholder",
      ),
    ).toBeTruthy();
    const button = screen.getByRole("button", { name: "Download release" });
    expect(button.closest(".drawer__footer")).toBeTruthy();
    fireEvent.click(button);
    expect(view.onAction).toHaveBeenCalledWith(ReleaseReviewAction.Download);
    expect(
      screen.getByRole("link", { name: "View source" }).getAttribute("rel"),
    ).toBe("noreferrer");
  });
  it("hides retained metadata and decisions until the detail query completes", () => {
    render(<ReviewFilmDetail film={film} loading busy={false} onClose={vi.fn()} onRefresh={vi.fn()} onAction={vi.fn()} onOpenTask={vi.fn()} />);
    expect(screen.queryByRole("heading", { name: film.title })).toBeNull();
    expect(screen.queryByRole("button", { name: "Download release" })).toBeNull();
    expect(screen.getByRole("status", { name: "Loading page" })).toBeTruthy();
  });

  it("keeps approval visible and folds raw errors below a readable failure summary", () => {
    const view = setup({
      status: ReleaseReviewStatus.Approved,
      error: "Raw upstream failure",
      failureCode: "UPSTREAM_TEMPORARY",
    });
    expect(screen.getByText("Confirmed for download")).toBeTruthy();
    expect(
      screen.getByText(
        "The source or network is temporarily unavailable. Retry when available.",
      ),
    ).toBeTruthy();
    expect(
      view.container
        .querySelector(".review-detail__failure details")
        ?.hasAttribute("open"),
    ).toBe(false);
    fireEvent.click(
      screen.getByRole("button", { name: "Retry task creation" }),
    );
    expect(view.onAction).toHaveBeenCalledWith(ReleaseReviewAction.Download);
  });
  it("offers the linked task instead of duplicate download decisions", () => {
    const view = setup({
      status: ReleaseReviewStatus.Approved,
      taskId: "task-1",
    });
    expect(
      screen.queryByRole("button", { name: "Download release" }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Do not download" }),
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "View task" }));
    expect(view.onOpenTask).toHaveBeenCalledOnce();
  });
  it.each(["javascript:alert(1)", "https://user:pass@example.test/film", null])(
    "omits an unavailable or unsafe source URL (%s)",
    (url) => {
      setup({ url, date: null, performerNames: [] });
      expect(screen.queryByRole("link", { name: "View source" })).toBeNull();
      expect(screen.getByText("Unknown release date")).toBeTruthy();
      expect(
        screen.getByText("Performer information unavailable"),
      ).toBeTruthy();
    },
  );
  it("allows retrying a detail request while retaining the local film snapshot", () => {
    const view = setup({}, "Details unavailable");
    expect(screen.getByRole("alert").textContent).toContain(
      "Details unavailable",
    );
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(view.onRefresh).toHaveBeenCalledOnce();
  });
});
