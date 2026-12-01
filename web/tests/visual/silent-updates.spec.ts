import { expect } from "@playwright/test";
import { test } from "./fixtures";

test.use({ graphqlOverrides: { taskFilmSources: [] } });

test("downloader polling stays invisible while an explicit refresh shows loading", async ({
  page,
}) => {
  let hold = false,
    waiting = false;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/graphql", async (route) => {
    const body = route.request().postDataJSON();
    if (hold && body.query?.includes("query DownloaderSummary")) {
      waiting = true;
      await gate;
    }
    await route.fallback();
  });
  await page.goto("/");
  const panel = page.locator(".home-downloader");
  const metrics = panel.locator(".home-downloader-metrics");
  await expect(metrics).toBeVisible();
  const original = await metrics.elementHandle();
  hold = true;
  try {
    await expect.poll(() => waiting).toBe(true);
    await expect(metrics).toBeVisible();
    expect(await original!.evaluate((node) => node.isConnected)).toBe(true);
    await expect(
      panel.getByRole("status", { name: "Loading page" }),
    ).toHaveCount(0);
    const refresh = panel.getByRole("button", { name: "Refresh qB status" });
    await expect(refresh).toBeEnabled();
    await refresh.click();
    await expect(
      panel.getByRole("status", { name: "Loading page" }),
    ).toBeVisible();
  } finally {
    hold = false;
    release();
  }
  await expect(metrics).toBeVisible();
  await expect(panel.getByRole("status", { name: "Loading page" })).toHaveCount(
    0,
  );
});

test("review visibility refresh is silent but the toolbar refresh is explicit", async ({
  page,
}) => {
  let hold = false,
    waiting = false;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/graphql", async (route) => {
    const body = route.request().postDataJSON();
    if (hold && body.query?.includes("query ReleaseReviews")) {
      waiting = true;
      await gate;
    }
    await route.fallback();
  });
  await page.goto("/?review=1");
  const dialog = page.getByRole("dialog", {
    name: "Download review",
    exact: true,
  });
  const cards = dialog.locator(".release-review__item");
  await expect(cards.first()).toBeVisible();
  const original = await cards.first().elementHandle();
  hold = true;
  try {
    await page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    await expect.poll(() => waiting).toBe(true);
    expect(await original!.evaluate((node) => node.isConnected)).toBe(true);
    await expect(
      dialog.getByRole("status", { name: "Loading page" }),
    ).toHaveCount(0);
    let refresh = dialog.getByRole("button", { name: "Refresh", exact: true });
    if (!(await refresh.isVisible())) {
      await dialog.locator(".workspace-toolbar__more:visible").click();
      refresh = page.getByRole("button", { name: "Refresh", exact: true });
    }
    await refresh.click();
    await expect(
      dialog.getByRole("status", { name: "Loading page" }),
    ).toBeVisible();
    await expect(cards).toHaveCount(0);
  } finally {
    hold = false;
    release();
  }
  await expect(cards.first()).toBeVisible();
});

test("opening film confirmation explicitly loads its source list", async ({
  page,
}) => {
  let waiting = false;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/graphql", async (route) => {
    const body = route.request().postDataJSON();
    if (body.query?.includes("query TaskFilmSources")) {
      waiting = true;
      await gate;
    }
    await route.fallback();
  });
  await page.goto("/discover");
  await page
    .getByRole("button", {
      name: "Create from a film or resource",
      exact: true,
    })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Confirm film",
    exact: true,
  });
  try {
    await expect.poll(() => waiting).toBe(true);
    await expect(
      dialog.getByRole("status", { name: "Loading film…", exact: true }),
    ).toBeVisible();
    await expect(dialog.getByRole("combobox")).toBeDisabled();
  } finally {
    release();
  }
  await expect(dialog.getByRole("status", { name: "Loading film…", exact: true })).toHaveCount(
    0,
  );
  await expect(dialog.getByRole("combobox")).toBeEnabled();
});
