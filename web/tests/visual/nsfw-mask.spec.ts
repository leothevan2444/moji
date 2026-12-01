import { expect } from "@playwright/test";
import { test } from "./fixtures";

const artwork =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#234567"/><circle cx="320" cy="180" r="100" fill="#d9a234"/></svg>',
  );

test.use({
  graphqlOverrides: {
    releaseReviews: {
      totalCount: 1,
      pendingCount: 1,
      failedCount: 0,
      historyCount: 0,
      page: 1,
      pageSize: 24,
      totalPages: 1,
      performers: [],
      items: [
        {
          key: "mask-test",
          code: "TEST-123",
          title: "Example release",
          date: "2026-01-12",
          url: null,
          imageUrl: artwork,
          source: "example",
          vr: false,
          status: "PENDING",
          reasonCode: "group_behavior_review",
          error: null,
          taskId: null,
          seenAt: "2026-01-15T12:00:00Z",
          updatedAt: "2026-01-15T12:00:00Z",
          performerNames: [],
          performers: [],
        },
      ],
    },
  },
});

test("masks media immediately, keeps functional images readable and restores after reload", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/?__locale=en&review=1");
  const toggle = page.getByRole("button", {
    name: "NSFW image masking",
    exact: true,
  });
  const image = page.locator("img[data-nsfw]").first();
  await expect(image).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(toggle).toHaveText("NSFW");
  await expect(image).toHaveCSS("filter", "none");
  await page
    .getByRole("dialog", { name: "Download review" })
    .getByRole("button", { name: "Close", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Download review" }),
  ).toHaveCount(0);
  await toggle.focus();
  await page.keyboard.press("Space");
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(toggle).toHaveText("NSFW");
  await page.locator('.home-metric[href*="review=1"]').click();
  await expect(image).toHaveCSS(
    "filter",
    /blur\(12px\) saturate\(0\.45\) contrast\(0\.85\) brightness\((1\.12|0\.65)\)/,
  );
  // Unmarked functional images, such as verification challenges, stay readable.
  await page.evaluate((src) => {
    const image = document.createElement("img");
    image.src = src;
    image.id = "functional-image";
    document.querySelector("main")!.append(image);
  }, artwork);
  await expect(page.locator("#functional-image")).toHaveCSS("filter", "none");
  await page.reload();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(image).toHaveCSS(
    "filter",
    /blur\(12px\) saturate\(0\.45\) contrast\(0\.85\) brightness\((1\.12|0\.65)\)/,
  );
  await page.screenshot({
    path: info.outputPath("masked-media.png"),
    fullPage: true,
  });
  await page
    .getByRole("dialog", { name: "Download review" })
    .getByRole("button", { name: "Close", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Download review" }),
  ).toHaveCount(0);
  await page.locator('.masthead__tools a[href="/stats"]').click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await toggle.click();
  expect(
    await page.evaluate(() => localStorage.getItem("moji:nsfw-mask")),
  ).toBe("false");
  expect(errors).toEqual([]);
});

for (const theme of ["light", "dark"] as const) {
  test(`${theme} masking follows explicit and automatic themes`, async ({
    page,
  }) => {
    const tone = { light: "1.12", dark: "0.65" };
    const filter = (value: "light" | "dark") =>
      `blur(12px) saturate(0.45) contrast(0.85) brightness(${tone[value]})`;
    await page.addInitScript((theme) => {
      localStorage.setItem("moji:nsfw-mask", "true");
      localStorage.setItem("moji:theme", theme);
    }, theme);
    await page.goto("/?__locale=en&review=1&review.film=mask-test");
    const dialog = page.getByRole("dialog", { name: "TEST-123", exact: true });
    const image = dialog.locator("img[data-nsfw]");
    await expect(image).toHaveCSS("filter", filter(theme));
    await expect
      .poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth))
      .toBe(640);
    await page.evaluate(() => document.fonts.ready);
    await expect(dialog).toHaveScreenshot(`nsfw-${theme}.png`);
    const opposite = theme === "light" ? "dark" : "light";
    await page.emulateMedia({ colorScheme: opposite });
    await expect(image).toHaveCSS("filter", filter(theme));
    // Clearing the explicit choice uses the same CSS path as automatic theme mode.
    await page.evaluate(() =>
      document.documentElement.removeAttribute("data-theme"),
    );
    await expect(image).toHaveCSS("filter", filter(opposite));
    await page.emulateMedia({ colorScheme: theme });
    await expect(image).toHaveCSS("filter", filter(theme));
    // Restoring the original image must remove all masking color adjustments too.
    await page.evaluate(() =>
      document.documentElement.removeAttribute("data-nsfw-mask"),
    );
    await expect(image).toHaveCSS("filter", "none");
  });
}

for (const theme of ["light", "dark"] as const) {
  test(`${theme} active button blurs only its text and reveals it on interaction`, async ({
    page,
    isMobile,
  }) => {
    await page.addInitScript((theme) => {
      localStorage.setItem("moji:nsfw-mask", "true");
      localStorage.setItem("moji:theme", theme);
    }, theme);
    await page.goto("/?__locale=en");
    const button = page.getByRole("button", {
      name: "NSFW image masking",
      exact: true,
    });
    const label = button.locator(".nsfw-mask-toggle__label");
    await expect(label).toHaveCSS("filter", "blur(0.8px)");
    await expect(button).toHaveCSS("filter", "none");
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator(".masthead__tools")).toHaveScreenshot(
      `nsfw-button-${theme}.png`,
    );
    if (!isMobile) {
      await button.hover();
      await expect(label).toHaveCSS("filter", "none");
      await page.mouse.move(0, 0);
      await expect(label).toHaveCSS("filter", "blur(0.8px)");
      await page.keyboard.press("Tab");
      await button.focus();
      await expect(button).toBeFocused();
      await expect(label).toHaveCSS("filter", "none");
    }
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await expect(label).toHaveCSS("filter", "none");
  });
}
