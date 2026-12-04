import { expect } from "@playwright/test";
import { test } from "./fixtures";

test("upcoming controls use the full drawer width regardless of stylesheet load order", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem("moji:locale", "en"));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/?upcoming=1");
  const toolbar = page.locator(".upcoming-browser__toolbar");
  const row = toolbar.locator(":scope > .workspace-toolbar__row");
  await expect(row.getByRole("searchbox")).toBeVisible();
  // Lazy production chunks can load the shared toolbar CSS after this drawer.
  // Reorder the actual shared stylesheet rather than mocking its layout rules.
  await page.evaluate(() => {
    const shared = [
      ...document.querySelectorAll<HTMLStyleElement>("style[data-vite-dev-id]"),
    ].find((style) =>
      style.dataset.viteDevId?.endsWith("/styles/workspace-toolbar.scss"),
    );
    if (!shared) throw new Error("Shared toolbar stylesheet not found");
    document.head.append(shared);
  });
  await expect
    .poll(() =>
      toolbar.evaluate((node) => {
        const row = node.querySelector<HTMLElement>(
          ":scope > .workspace-toolbar__row",
        )!;
        return row.clientWidth / node.clientWidth;
      }),
    )
    .toBeGreaterThan(0.9);
  await expect(row.getByRole("combobox")).toHaveCount(3);
  for (const field of await row.getByRole("combobox").all())
    await expect(field).toBeVisible();
  await expect(row.locator(".workspace-toolbar__more")).toHaveCount(0);

  for (const width of [1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect
      .poll(() =>
        row.evaluate((node) => {
          const bounds = node.getBoundingClientRect();
          return [...node.children]
            .filter((child) => (child as HTMLElement).offsetParent !== null)
            .every((child) => {
              const rect = child.getBoundingClientRect();
              return (
                rect.left >= bounds.left - 1 &&
                rect.right <= bounds.right + 1 &&
                rect.top >= bounds.top - 1 &&
                rect.bottom <= bounds.bottom + 1
              );
            });
        }),
      )
      .toBe(true);
    await expect(row.getByRole("searchbox")).toBeVisible();
  }
  await row.locator(".workspace-toolbar__more").click();
  const menu = page.locator(".workspace-toolbar-menu");
  await expect(menu).toBeVisible();
  await menu
    .getByRole("combobox", { name: "Release window", exact: true })
    .selectOption("7");
  await expect(page).toHaveURL(/upcomingDays=7/);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect(menu).toHaveCount(0);
  for (const field of await row.getByRole("combobox").all())
    await expect(field).toBeVisible();
  await expect(
    row.getByRole("combobox", { name: "Release window", exact: true }),
  ).toHaveValue("7");
  await expect(row.locator(".workspace-toolbar__more")).toHaveCount(0);
});
