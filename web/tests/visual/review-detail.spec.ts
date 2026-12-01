import { expect } from "@playwright/test";
import { test } from "./fixtures";

const image =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="640"><rect width="480" height="640" fill="#22344c"/><rect x="36" y="36" width="408" height="568" rx="12" fill="#355573"/><circle cx="240" cy="255" r="105" fill="#88a4b5"/><path d="M100 560Q240 300 380 560" fill="#b8cbd1"/></svg>',
  );
const film = {
  key: "detail-film",
  code: "DETAIL-123",
  title: "A film awaiting a download decision with complete metadata",
  date: "2026-01-01",
  url: "https://example.test/film",
  imageUrl: image,
  source: "stash-box:https://example.test/graphql",
  vr: true,
  status: "PENDING",
  reasonCode: "group_behavior_review",
  error: null,
  failureCode: null,
  taskId: null,
  seenAt: "2026-01-02T10:00:00Z",
  updatedAt: "2026-01-03T11:00:00Z",
  performerNames: [
    "First performer",
    "Second performer",
    "Third performer",
    "Fourth performer",
  ],
  performers: [],
};
const connection = (item: typeof film | Record<string, unknown>) => ({
  totalCount: 1,
  pendingCount: 1,
  failedCount: 0,
  historyCount: 0,
  page: 1,
  pageSize: 24,
  totalPages: 1,
  performers: [],
  items: [item],
});

test.describe("review film information", () => {
  test.use({ graphqlOverrides: { releaseReviews: () => connection(film) } });
  for (const locale of ["zh-CN", "en"] as const) {
    for (const theme of ["light", "dark"] as const) {
      test(`${locale} ${theme} review film detail`, async ({ page }) => {
        await page.addInitScript(
          ({ locale, theme }) => {
            localStorage.setItem("moji:locale", locale);
            localStorage.setItem("moji:theme", theme);
          },
          { locale, theme },
        );
        await page.goto("/?review=1&review.film=detail-film");
        const dialog = page.getByRole("dialog", {
          name: film.code,
          exact: true,
        });
        await expect(dialog).toBeVisible();
        await expect(
          dialog.getByRole("heading", { name: film.title }),
        ).toBeVisible();
        const footer = dialog.locator(".drawer__footer");
        await expect(
          footer.getByRole("button", {
            name: locale === "zh-CN" ? "下载此片" : "Download release",
            exact: true,
          }),
        ).toBeVisible();
        expect(
          await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth),
        ).toBe(true);
        await page.evaluate(() => document.fonts.ready);
        const title = dialog.locator(".review-detail__title");
        const poster = dialog.locator(".review-detail__poster");
        const content = dialog.locator(".review-detail__content");
        const titleBox = (await title.boundingBox())!;
        const posterBox = (await poster.boundingBox())!;
        const contentBox = (await content.boundingBox())!;
        expect(titleBox.y + titleBox.height).toBeLessThanOrEqual(posterBox.y);
        expect(posterBox.x + posterBox.width).toBeLessThan(contentBox.x);
        expect(Math.abs(posterBox.y - contentBox.y)).toBeLessThan(1);
        const metadataBox = (await dialog
          .locator(".review-detail__metadata")
          .boundingBox())!;
        const decisionBox = (await dialog
          .locator(".review-detail__decision")
          .boundingBox())!;
        const stateBox = (await dialog
          .locator(".review-detail__state")
          .boundingBox())!;
        const reasonBox = (await dialog
          .locator(".review-detail__reason")
          .boundingBox())!;
        expect(decisionBox.y + decisionBox.height).toBeLessThanOrEqual(
          metadataBox.y,
        );
        expect(stateBox.x + stateBox.width).toBeLessThanOrEqual(
          reasonBox.x + 1,
        );
        expect(
          Math.abs(reasonBox.x - (decisionBox.x + decisionBox.width / 2)),
        ).toBeLessThan(1);
        await expect(dialog.locator(".status-chip")).toHaveCount(0);
        await expect(title).toHaveAttribute("title", film.title);
        expect(
          await title.evaluate(
            (node) =>
              node.clientHeight <=
              parseFloat(getComputedStyle(node).lineHeight) * 2 + 1,
          ),
        ).toBe(true);
        const artwork = poster.locator("img");
        await expect(artwork).toBeVisible();
        expect(
          await artwork.evaluate((node: HTMLImageElement) =>
            Math.abs(
              node.clientWidth / node.clientHeight -
                node.naturalWidth / node.naturalHeight,
            ),
          ),
        ).toBeLessThan(0.02);
        await expect(dialog).toHaveScreenshot(
          `review-film-${locale}-${theme}.png`,
        );
        const before = (await footer.boundingBox())!;
        await dialog
          .locator(".drawer-body")
          .evaluate((node) => (node.scrollTop = node.scrollHeight));
        expect(
          Math.abs((await footer.boundingBox())!.y - before.y),
        ).toBeLessThan(1);
        const bottom = (await footer.boundingBox())!;
        expect(bottom.y + bottom.height).toBeLessThanOrEqual(
          (page.viewportSize()?.height ?? 0) + 1,
        );
        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
        await expect(
          page.getByRole("dialog", {
            name: locale === "zh-CN" ? "下载复核" : "Download review",
            exact: true,
          }),
        ).toBeVisible();
      });
    }
  }
});

test.describe("failed review admission", () => {
  test.use({
    graphqlOverrides: {
      releaseReviews: () =>
        connection({
          ...film,
          status: "APPROVED",
          imageUrl: null,
          error:
            "Upstream metadata service did not respond. Request details available for diagnosis.",
          failureCode: "UPSTREAM_TEMPORARY",
        }),
    },
  });
  test("retains approval and makes the task creation failure readable", async ({
    page,
  }) => {
    await page.addInitScript(() =>
      localStorage.setItem("moji:locale", "zh-CN"),
    );
    await page.goto("/?review=1&review.film=detail-film");
    const dialog = page.getByRole("dialog", { name: film.code, exact: true });
    await expect(dialog.getByText("已确认下载", { exact: true })).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "重试创建任务", exact: true }),
    ).toBeVisible();
    const diagnosis = dialog.getByText("来源或网络暂时不可用，可重试。", {
      exact: true,
    });
    await diagnosis.scrollIntoViewIfNeeded();
    await expect(diagnosis).toBeVisible();
    const details = dialog.locator(".review-detail__failure details");
    await expect(details).not.toHaveAttribute("open");
    await details.locator("summary").click();
    await expect(
      details.getByText("UPSTREAM_TEMPORARY", { exact: true }),
    ).toBeVisible();
    expect(
      await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth),
    ).toBe(true);
  });
});
