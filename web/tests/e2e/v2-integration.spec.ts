import { expect, test, type Page } from "@playwright/test";

function trackRuntimeErrors(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(String(err)));
  return { consoleErrors, pageErrors };
}

test.describe("Moji v2 real-backend E2E integration", () => {
  test("switches cleanly between v1 and v2 via settings, rail button, and query parameter", async ({ page }) => {
    const { consoleErrors, pageErrors } = trackRuntimeErrors(page);

    // 1. Default loads v1
    await page.goto("/");
    await expect(page.locator(".app-shell")).toBeVisible();
    await expect(page.locator(".v2-shell")).toHaveCount(0);

    // 2. Switch v1 -> v2 from System Settings General panel
    await page.goto("/settings/system");
    const switcher = page.locator("select").filter({ has: page.locator('option[value="v2"]') });
    await expect(switcher).toBeVisible();
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded" }),
      switcher.selectOption("v2"),
    ]);
    await expect(page.locator(".v2-shell")).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("moji:ui-version"))).toBe("v2");

    // 3. Switch v2 -> v1 from left rail footer button
    const backToV1 = page.locator(".v2-rail button").filter({ hasText: /经典|Classic/ });
    await expect(backToV1).toBeVisible();
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded" }),
      backToV1.click(),
    ]);
    await expect(page.locator(".app-shell")).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("moji:ui-version"))).toBe("v1");

    // 4. URL query override ?ui=v2 activates v2 and cleans query parameter
    await page.goto("/?ui=v2");
    await expect(page.locator(".v2-shell")).toBeVisible();
    expect(new URL(page.url()).searchParams.has("ui")).toBe(false);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("global shell controls: ThemeMenu, NSFW mask, HelpDrawer, and Cmd+K search", async ({ page }) => {
    const { consoleErrors, pageErrors } = trackRuntimeErrors(page);
    await page.goto("/?ui=v2");
    await expect(page.locator(".v2-shell")).toBeVisible();

    // ThemeMenu menuitemradio semantics + Escape close
    const themeBtn = page.locator(".theme-menu > button");
    await themeBtn.click();
    const darkOption = page.getByRole("menuitemradio", { name: /深色|Dark/ });
    await expect(darkOption).toBeVisible();
    await darkOption.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    await themeBtn.click();
    await page.keyboard.press("Escape");
    await expect(page.locator(".theme-menu__panel")).toHaveCount(0);

    // Restore light theme
    await themeBtn.click();
    await page.getByRole("menuitemradio", { name: /浅色|Light/ }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    // NSFW mask toggle
    const nsfwBtn = page.locator("header.v2-topbar button[aria-pressed]").first();
    await nsfwBtn.click();
    await expect(nsfwBtn).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("html")).toHaveAttribute("data-nsfw-mask", "true");
    await nsfwBtn.click();
    await expect(nsfwBtn).toHaveAttribute("aria-pressed", "false");

    // HelpDrawer opens from topbar and closes on Escape
    const helpBtn = page.locator("header.v2-topbar button").last();
    await helpBtn.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.locator(".help__layout")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".help__layout")).toHaveCount(0);

    // Command search opens, queries real GraphQL localSearch, and closes on Escape
    await page.locator(".v2-cmd-trigger").click();
    const cmdInput = page.locator('.v2-cmd-dialog input[type="search"]');
    await expect(cmdInput).toBeVisible();
    await cmdInput.fill("TEST-001");
    await page.waitForTimeout(450);
    await expect(page.locator(".v2-cmd-grid")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".v2-cmd-dialog")).toHaveCount(0);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("renders all v2 routes and legacy URL redirects without errors", async ({ page }) => {
    const { consoleErrors, pageErrors } = trackRuntimeErrors(page);
    await page.goto("/?ui=v2");
    await expect(page.locator(".v2-shell")).toBeVisible();

    const routes = [
      "/",
      "/tasks",
      "/tasks/triage",
      "/reviews",
      "/reviews?layout=grid",
      "/performers",
      "/upcoming",
      "/discover",
      "/discover?source=indexers",
      "/ops/stats",
      "/ops/torrents",
      "/ops/logs",
      "/settings/indexers",
      "/settings/tasks?panel=resources",
      "/settings/downloader",
      "/settings/stash",
      "/settings/system",
    ];

    for (const route of routes) {
      await page.goto(route);
      await expect(page.locator(".v2-shell")).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow, `Desktop overflow on ${route}`).toBe(false);
    }

    // Reviews multi-performer filter dropdown opens and closes on Escape
    await page.goto("/reviews");
    await page.locator(".v2-multiselect__trigger").click();
    await expect(page.locator(".v2-multiselect__panel")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".v2-multiselect__panel")).toHaveCount(0);

    // Legacy compatibility redirects
    await page.goto("/?review=1");
    await expect(page).toHaveURL(/\/reviews$/);
    await page.goto("/?upcoming=1");
    await expect(page).toHaveURL(/\/upcoming$/);
    await page.goto("/stats");
    await expect(page).toHaveURL(/\/ops\/stats$/);
    await page.goto("/settings");
    await expect(page).toHaveURL(/\/settings\/indexers$/);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("persists real settings autosave to isolated backend and reveals developer performance tab", async ({ page }) => {
    const { consoleErrors, pageErrors } = trackRuntimeErrors(page);
    await page.goto("/settings/system?ui=v2");
    await expect(page.locator(".v2-shell")).toBeVisible();

    const devSwitch = page.locator('input[role="switch"]').first();
    await expect(devSwitch).toBeVisible();
    const initialChecked = await devSwitch.isChecked();
    await devSwitch.click();
    // Wait for 500ms autosave debounce + real GraphQL patchSettings persistence
    await page.waitForTimeout(1200);

    await page.reload();
    await expect(page.locator(".v2-shell")).toBeVisible();
    const reloadedSwitch = page.locator('input[role="switch"]').first();
    await expect(reloadedSwitch).toBeChecked({ checked: !initialChecked });

    if (!initialChecked) {
      await page.goto("/ops/performance");
      await expect(page.locator(".v2-shell")).toBeVisible();
    }

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("mobile 390px viewport has zero horizontal overflow and functional bottom nav", async ({ page }) => {
    const { consoleErrors, pageErrors } = trackRuntimeErrors(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/?ui=v2");
    await expect(page.locator(".v2-shell")).toBeVisible();
    await expect(page.locator(".v2-mobile-nav")).toBeVisible();

    for (const route of ["/", "/tasks", "/reviews", "/performers", "/settings/indexers"]) {
      await page.goto(route);
      await expect(page.locator(".v2-shell")).toBeVisible();
      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(metrics.scrollWidth, `Mobile overflow on ${route}`).toBeLessThanOrEqual(
        metrics.clientWidth,
      );
    }

    // Navigate via bottom 5-tab bar
    await page.locator('.v2-mobile-nav a[href="/tasks"]').click();
    await expect(page).toHaveURL(/\/tasks$/);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
