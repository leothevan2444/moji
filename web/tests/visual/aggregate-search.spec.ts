import { expect } from "@playwright/test";
import { test, downloaderSnapshot } from "./fixtures";

type Args = { query: string; source: string; page: number; pageSize: number };
const hash = downloaderSnapshot.torrents[0].hash;
const image = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="150" height="100"><rect width="150" height="100" fill="#49617c"/><text x="75" y="56" fill="white" text-anchor="middle">DEMO</text></svg>')}`;
function search({ query, source, page = 1, pageSize = 8 }: Args) {
  const items = Array.from(
    { length: source === "WORK" ? 19 : source === "DOWNLOADS" ? 2 : 17 },
    (_, i) => {
      const base = {
        id: `${source}:${i}`,
        identities: [],
        performers: [],
        title: `${source} ${query} ${i + 1}`,
        detail: "",
        href: "",
        external: false,
        associationConflict: false,
      };
      const task = {
        id: "MOJI-101",
        version: "00000000000000000001",
        revision: 1,
        stage: "DOWNLOADING",
        stageStatus: "RUNNING",
        sourcingNextCheckAt: null,
        stashIngestPhase: null,
      };
      if (source === "FILMS")
        return {
          ...base,
          identities: [`box:${i}`],
          code: `DEMO-${i + 1}`,
          title: `Film ${query} ${i + 1}`,
          performers: [`Actor ${query}`],
          date: "2026-01-15",
          image,
          taskHref: "/tasks/MOJI-101",
          task,
        };
      if (source === "SCENES")
        return {
          ...base,
          identities: [`stash:${i}`, `box:${i}`],
          title: `Film ${query} ${i + 1}`,
          code: `DEMO-${i + 1}`,
          image,
          stashHref: `https://stash.example/scenes/${i}`,
          href: `https://stash.example/scenes/${i}`,
          external: true,
        };
      if (source === "PERFORMERS")
        return {
          ...base,
          id: String(i),
          title: `Actor ${query} ${i + 1}`,
          image,
          href: "/performers/p1",
          subscribed: i === 0,
        };
      if (source === "WORK") {
        if (i < 17)
          return {
            ...base,
            id: `task:${i}`,
            title: `Task ${query} ${i + 1}`,
            href: "/tasks/MOJI-101",
            taskHref: "/tasks/MOJI-101",
            task,
            ...(i === 0
              ? {
                  torrentHref: `/?torrent=${hash}`,
                  torrentName: `Torrent ${query} 1`,
                  detail: `Torrent ${query} 1`,
                  state: "uploading",
                  progress: 1,
                }
              : {}),
          };
        return {
          ...base,
          id: `torrent:${i}`,
          title: `Torrent ${query} ${i - 15}`,
          href: `/?torrent=orphan-${i}`,
          torrentHref: `/?torrent=orphan-${i}`,
          torrentName: `Torrent ${query} ${i - 15}`,
          state: "pausedDL",
          progress: 0.2,
          associationConflict: i === 18,
        };
      }
      if (source === "TASKS")
        return {
          ...base,
          title: `Task ${query} ${i + 1}`,
          href: "/tasks/MOJI-101",
          taskHref: "/tasks/MOJI-101",
          task,
        };
      return {
        ...base,
        id: i === 0 ? hash : "orphan",
        title: `Torrent ${query} ${i + 1}`,
        detail: i === 0 ? "DEMO-1" : "",
        href: `/?torrent=${i === 0 ? hash : "orphan"}`,
        torrentHref: `/?torrent=${i === 0 ? hash : "orphan"}`,
        state: "uploading",
        progress: 1,
      };
    },
  );
  return {
    total: items.length,
    page,
    pageSize,
    issues: [],
    items: items.slice((page - 1) * pageSize, page * pageSize),
  };
}
test.use({ graphqlOverrides: { localSearch: search } });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("moji:locale", "en"));
});
const dialogName = "Search · Demo";

test("three columns merge film identities with a shared footer and no tabs", async ({
  page,
}, testInfo) => {
  await page.goto("/?search=Demo");
  const dialog = page.getByRole("dialog", { name: dialogName });
  await expect(dialog.getByRole("tablist")).toHaveCount(0);
  const films = dialog.getByRole("region", { name: "Films", exact: true });
  await expect(films.locator(".search-result")).toHaveCount(6);
  await expect(
    films.getByRole("link", { name: "Open in Stash", exact: true }),
  ).toHaveCount(6);
  await expect(
    films.getByRole("link", { name: "View task", exact: true }),
  ).toHaveCount(6);
  const rects = await dialog
    .locator(".search-results__section")
    .evaluateAll((nodes) =>
      nodes.map((node) => {
        const r = node.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width };
      }),
    );
  expect(rects).toHaveLength(3);
  expect(rects[1].x).toBeGreaterThan(rects[0].x);
  expect(rects[2].x).toBeGreaterThan(rects[1].x);
  expect(rects.every((r) => Math.abs(r.y - rects[0].y) < 1)).toBe(true);
  await expect(
    films.getByRole("link", { name: "Open in Stash", exact: true }).first(),
  ).toHaveAttribute("href", "https://stash.example/scenes/0");
  await expect(
    dialog.getByRole("navigation", { name: "Search results pagination" }),
  ).toHaveCount(1);
  const geometry = await dialog
    .locator(".search-results__footer")
    .evaluate((node) => {
      const pager = node.querySelector("nav")!.getBoundingClientRect(),
        actions = node
          .querySelector(".aggregate-search__remote")!
          .getBoundingClientRect();
      return {
        pagerY: pager.y,
        actionsY: actions.y,
        pagerBottom: pager.bottom,
      };
    });
  if (testInfo.project.name === "desktop")
    expect(Math.abs(geometry.pagerY - geometry.actionsY)).toBeLessThan(10);
  else expect(geometry.actionsY).toBeGreaterThanOrEqual(geometry.pagerBottom);
  expect(
    await dialog.evaluate((node) => node.scrollWidth > node.clientWidth),
  ).toBe(false);
});

test("shared pages advance every column without repeating films or hiding orphan torrents", async ({
  page,
}) => {
  const reads: Args[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/graphql") && request.method() === "POST") {
      const b = request.postDataJSON();
      if (b.operationName === "LocalSearch") reads.push(b.variables);
    }
  });
  await page.goto("/?search=Demo");
  const dialog = page.getByRole("dialog", { name: dialogName });
  const pager = dialog.getByRole("navigation", {
    name: "Search results pagination",
  });
  const films = dialog.getByRole("region", { name: "Films", exact: true });
  const actors = dialog.getByRole("region", {
    name: "Performers",
    exact: true,
  });
  const work = dialog.getByRole("region", {
    name: "Tasks & torrents",
    exact: true,
  });
  await expect(dialog.locator(".search-result")).toHaveCount(26);
  const firstFilms = await films.locator("strong").allTextContents();
  const workFirst = await work.locator("strong").allTextContents();
  await pager.getByRole("button", { name: "Next", exact: true }).click();
  await expect(films.locator(".search-result")).toHaveCount(6);
  await expect(actors.locator(".search-result")).toHaveCount(8);
  await expect(work.locator(".search-result")).toHaveCount(7);
  await expect(actors.getByText("Actor Demo 9", { exact: true })).toBeVisible();
  const secondFilms = await films.locator("strong").allTextContents();
  expect(secondFilms.some((value) => firstFilms.includes(value))).toBe(false);
  const workSecond = await work.locator("strong").allTextContents();
  expect(workFirst).not.toContain("Torrent Demo 2");
  expect(workSecond).toContain("Torrent Demo 2");
  expect(workSecond.some((value) => workFirst.includes(value))).toBe(false);
  expect(
    reads
      .filter((r) => r.page === 2)
      .map((r) => r.source)
      .sort(),
  ).toEqual(["FILMS", "PERFORMERS", "SCENES", "WORK"]);
  for (let p = 3; p <= 3; p++) {
    await pager.getByRole("button", { name: "Next", exact: true }).click();
    await expect(pager).toContainText(`Page ${p}`);
    await expect(pager).toHaveAttribute("aria-busy", "false");
    if (p === 3) {
      await expect(work.getByText("All results in this section have been viewed", { exact: true })).toBeVisible();
    }
  }
  await expect(films.locator(".search-result")).toHaveCount(5);
  await expect(
    actors.getByText("Actor Demo 17", { exact: true }),
  ).toBeVisible();
  await expect(pager).toContainText("Page 3 / 3");
  await expect(
    pager.getByRole("button", { name: "Next", exact: true }),
  ).toBeDisabled();
  await pager.getByRole("button", { name: "Previous", exact: true }).click();
  await expect(films.locator(".search-result")).toHaveCount(6);
});

test("edited keywords submit on blur, Enter or Search, never while typing", async ({
  page,
}) => {
  const reads: Args[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/graphql") && request.method() === "POST") {
      const b = request.postDataJSON();
      if (b.operationName === "LocalSearch") reads.push(b.variables);
    }
  });
  await page.goto("/?search=Demo");
  let dialog = page.getByRole("dialog", { name: dialogName });
  await expect(dialog.locator(".search-result")).toHaveCount(26);
  await dialog
    .getByRole("navigation", { name: "Search results pagination" })
    .getByRole("button", { name: "Next", exact: true })
    .click();
  await expect(
    dialog
      .getByRole("region", { name: "Performers", exact: true })
      .getByText("Actor Demo 9", { exact: true }),
  ).toBeVisible();
  const input = dialog.getByRole("textbox", { name: "Search keywords" });
  await input.fill("Changed");
  await page.waitForTimeout(400);
  expect(reads.filter((r) => r.query === "Changed")).toHaveLength(0);
  await input.press("Tab");
  dialog = page.getByRole("dialog", { name: "Search · Changed" });
  await expect(dialog.getByText(/Film Changed 1$/)).toBeVisible();
  expect(reads.filter((r) => r.query === "Changed")).toHaveLength(4);
  expect(
    reads.filter((r) => r.query === "Changed").every((r) => r.page === 1),
  ).toBe(true);
  await dialog
    .getByRole("textbox", { name: "Search keywords" })
    .fill("Clicked");
  await dialog.getByRole("button", { name: "Search", exact: true }).click();
  dialog = page.getByRole("dialog", { name: "Search · Clicked" });
  await expect(dialog.getByText(/Film Clicked 1$/)).toBeVisible();
  expect(reads.filter((r) => r.query === "Clicked")).toHaveLength(4);
  await dialog
    .getByRole("textbox", { name: "Search keywords" })
    .fill("Entered");
  await dialog.getByRole("textbox", { name: "Search keywords" }).press("Enter");
  await expect(
    page
      .getByRole("dialog", { name: "Search · Entered" })
      .getByText(/Film Entered 1$/),
  ).toBeVisible();
});

test("live results have a gap and mask, support arrow navigation and close without a page jump", async ({
  page,
}) => {
  await page.goto("/");
  const input = page.getByRole("textbox", { name: "Search everything" });
  await input.fill("Demo");
  const popup = page.getByRole("region", { name: "Live search results" });
  await expect(popup.locator(".search-result")).toHaveCount(6);
  const boxes = await input.evaluate((node) => {
    const form = node.closest("form")!.getBoundingClientRect();
    const popup = document
      .querySelector(".aggregate-search__popup")!
      .getBoundingClientRect();
    return { bottom: form.bottom, top: popup.top };
  });
  expect(boxes.top - boxes.bottom).toBeGreaterThanOrEqual(7);
  await expect(page.locator(".aggregate-search__backdrop")).toBeVisible();
  await input.press("ArrowDown");
  await expect(popup.locator("[data-search-action]").first()).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(popup.locator("[data-search-action]").nth(1)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(popup).toHaveCount(0);
  await expect(input).toBeFocused();
});

test("late old results cannot replace a new query", async ({ page }) => {
  await page.route("**/graphql", async (route) => {
    const request = route.request().postDataJSON();
    if (
      request.operationName !== "LocalSearch" ||
      request.variables.query !== "Old"
    )
      return route.fallback();
    await new Promise((resolve) => setTimeout(resolve, 600));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: { localSearch: search(request.variables) },
      }),
    });
  });
  await page.goto("/");
  const input = page.getByRole("textbox", { name: "Search everything" });
  await input.fill("Old");
  await page.waitForRequest(
    (r) =>
      r.url().endsWith("/graphql") &&
      r.postDataJSON()?.variables?.query === "Old",
  );
  await input.fill("New");
  const popup = page.getByRole("region", { name: "Live search results" });
  await expect(popup.getByText(/Film New 1$/)).toBeVisible();
  await page.waitForTimeout(700);
  await expect(popup.getByText(/Film Old 1$/)).toHaveCount(0);
});

test("a failed Stash read leaves local films usable and can retry alone", async ({
  page,
}) => {
  let fail = true;
  await page.route("**/graphql", async (route) => {
    const body = route.request().postDataJSON();
    if (
      body.operationName !== "LocalSearch" ||
      body.variables.source !== "SCENES" ||
      !fail
    )
      return route.fallback();
    fail = false;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: { localSearch: null },
        errors: [
          {
            message: "Unavailable",
            extensions: { code: "LOCAL_SEARCH_UNAVAILABLE" },
          },
        ],
      }),
    });
  });
  await page.goto("/?search=Demo");
  const films = page.getByRole("region", { name: "Films", exact: true });
  await expect(films.getByText(/Film Demo 1$/)).toBeVisible();
  await expect(films.getByRole("alert")).toBeVisible();
  await expect(
    films.getByRole("link", { name: "View task", exact: true }),
  ).toHaveCount(6);
  await films.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(films.getByRole("alert")).toHaveCount(0);
  await expect(
    films.getByRole("link", { name: "Open in Stash", exact: true }),
  ).toHaveCount(6);
});

test("task and torrent links open existing detail surfaces and return to search", async ({
  page,
}) => {
  await page.goto("/?search=Demo");
  let dialog = page.getByRole("dialog", { name: dialogName });
  const work = dialog.getByRole("region", {
    name: "Tasks & torrents",
    exact: true,
  });
  await expect(
    work.getByRole("link", { name: "View torrent", exact: true }),
  ).toHaveAttribute("title", "Torrent Demo 1");
  await expect(work.locator(".search-result").filter({ has: page.getByRole("link", { name: "View torrent", exact: true }) })).toHaveCount(1);
  await work.locator(".search-result__main").first().click();
  const task = page.getByRole("dialog", { name: "MOJI-101", exact: true });
  await expect(task).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/");
  expect(new URL(page.url()).searchParams.get("search")).toBe("Demo");
  expect(new URL(page.url()).searchParams.get("task")).toBe("MOJI-101");
  await task.getByRole("button", { name: "Close", exact: true }).click();
  dialog = page.getByRole("dialog", { name: dialogName });
  await expect(dialog.locator(".search-result")).toHaveCount(26);
  await dialog
    .getByRole("region", { name: "Tasks & torrents", exact: true })
    .getByRole("link", { name: "View torrent", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Torrent list", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("navigation", { name: "Search results pagination" }),
  ).toBeVisible();
});

test("extension searches use the draft and keep the source page", async ({
  page,
}) => {
  await page.goto("/?search=Demo");
  const dialog = page.getByRole("dialog", { name: dialogName });
  await dialog
    .getByRole("textbox", { name: "Search keywords" })
    .fill("Remote draft");
  await dialog
    .getByRole("button", { name: "Search in StashBox", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "StashBox search results", exact: true }),
  ).toBeVisible();
  expect(new URL(page.url()).searchParams.get("search")).toBe("Demo");
  expect(new URL(page.url()).pathname).toBe("/");
  await page.keyboard.press("Escape");
  await expect(
    dialog.getByRole("textbox", { name: "Search keywords" }),
  ).toHaveValue("Remote draft");
});

for (const theme of ["light", "dark"]) {
  test(`${theme} search surfaces`, async ({ page }) => {
    await page.addInitScript(
      (theme) => localStorage.setItem("moji:theme", theme),
      theme,
    );
    await page.goto("/");
    await page.getByRole("textbox", { name: "Search everything" }).fill("Demo");
    const popup = page.getByRole("region", { name: "Live search results" });
    await expect(popup.locator(".search-result")).toHaveCount(6);
    await expect(page).toHaveScreenshot(`aggregate-search-live-${theme}.png`, {
      fullPage: true,
    });
    await page
      .getByRole("textbox", { name: "Search everything" })
      .press("Enter");
    const dialog = page.getByRole("dialog", { name: dialogName });
    await expect(dialog.locator(".search-result")).toHaveCount(26);
    await expect(dialog).toHaveScreenshot(`aggregate-search-${theme}.png`);
  });
}

test("late library enrichment preserves the focused film row", async ({
  page,
}) => {
  await page.route("**/graphql", async (route) => {
    const body = route.request().postDataJSON();
    if (
      body.operationName !== "LocalSearch" ||
      body.variables.source !== "SCENES"
    )
      return route.fallback();
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.fallback();
  });
  await page.goto("/?search=Demo");
  const films = page.getByRole("region", { name: "Films", exact: true });
  const first = films.locator(".search-result__main").first();
  await expect(first).toBeVisible();
  await first.focus();
  await expect(
    films.getByRole("link", { name: "Open in Stash", exact: true }),
  ).toHaveCount(6);
  await expect(first).toBeFocused();
});

test.describe("films with persisted decisions", () => {
  test.use({
    graphqlOverrides: {
      localSearch: (args: Args) => {
        if (args.source !== "FILMS")
          return {
            total: 0,
            page: args.page,
            pageSize: args.pageSize,
            issues: [],
            items: [],
          };
        return {
          total: 2,
          page: args.page,
          pageSize: args.pageSize,
          issues: [],
          items: [
            {
              id: "review",
              identities: ["box:review"],
              performers: ["Actor"],
              code: "ABCVR-123",
              title: "Review film",
              detail: "",
              href: "",
              external: false,
              associationConflict: false,
              reviewKey: "review-1",
              reviewStatus: "PENDING",
            },
            {
              id: "future",
              identities: ["box:future"],
              performers: ["Actor"],
              code: "DEMO-2030",
              title: "Future film",
              date: "2030-01-01",
              detail: "",
              href: "",
              external: false,
              associationConflict: false,
              upcomingKey: "future",
              upcomingState: "WAITING",
            },
          ],
        };
      },
    },
  });
  test("review and upcoming actions open over search without creating a task", async ({
    page,
  }) => {
    const operations: string[] = [];
    page.on("request", (request) => {
      if (request.url().endsWith("/graphql") && request.method() === "POST")
        operations.push(request.postDataJSON().operationName);
    });
    await page.goto("/?search=Demo");
    const local = page.getByRole("dialog", { name: dialogName });
    await expect(
      local.getByRole("link", { name: "Upcoming releases", exact: true }),
    ).toBeVisible();
    await local
      .getByRole("link", { name: "Upcoming releases", exact: true })
      .click();
    const upcoming = page.getByRole("dialog", {
      name: "Upcoming releases",
      exact: true,
    });
    await expect(upcoming).toBeVisible();
    await expect(local).toHaveAttribute("inert", "");
    await upcoming.getByRole("button", { name: "Close", exact: true }).click();
    await expect(local).not.toHaveAttribute("inert", "");
    await local
      .getByRole("link", { name: "Download review", exact: true })
      .click();
    await expect(page.locator(".drawer--review-workbench")).toBeVisible();
    await expect(local).toHaveAttribute("inert", "");
    expect(operations).not.toContain("CreateFilmTask");
    expect(new URL(page.url()).pathname).toBe("/");
  });
});

test.describe("a shorter film column", () => {
  test.use({
    graphqlOverrides: {
      localSearch: (args: Args) => {
        const result = search(args);
        if (args.source === "FILMS" || args.source === "SCENES")
          return { ...result, total: 2, items: result.items.slice(0, 2) };
        return result;
      },
    },
  });
  test("shows exhaustion while the other columns continue", async ({
    page,
  }) => {
    await page.goto("/?search=Demo");
    const dialog = page.getByRole("dialog", { name: dialogName });
    const pager = dialog.getByRole("navigation", {
      name: "Search results pagination",
    });
    await expect(pager).toContainText("Page 1 / 3");
    await pager.getByRole("button", { name: "Next", exact: true }).click();
    await expect(
      dialog
        .getByRole("region", { name: "Films", exact: true })
        .getByText("All results in this section have been viewed", {
          exact: true,
        }),
    ).toBeVisible();
    await expect(
      dialog
        .getByRole("region", { name: "Performers", exact: true })
        .getByText("Actor Demo 9", { exact: true }),
    ).toBeVisible();
  });
});


test("inline film icons and task drawers preserve the search page", async ({ page }) => {
  await page.goto("/?search=Demo");
  const dialog = page.getByRole("dialog", { name: dialogName });
  const films = dialog.getByRole("region", { name: "Films", exact: true });
  const work = dialog.getByRole("region", { name: "Tasks & torrents", exact: true });
  await expect(films.locator(".search-result")).toHaveCount(6);
  await expect(work.locator(".search-result__main > svg")).toHaveCount(0);
  const row = films.locator(".search-result").first();
  const icon = row.getByRole("link", { name: "View task", exact: true });
  await expect(icon).toHaveAttribute("title", "View task");
  await expect(icon).toHaveText("");
  const boxes = await row.evaluate(node => {
    const main = node.querySelector(".search-result__main")!.getBoundingClientRect();
    const actions = node.querySelector(".search-result__actions")!.getBoundingClientRect();
    return { mainTop: main.top, mainBottom: main.bottom, actionsTop: actions.top, actionsBottom: actions.bottom };
  });
  expect(boxes.actionsTop).toBeLessThan(boxes.mainBottom);
  expect(boxes.actionsBottom).toBeGreaterThan(boxes.mainTop);
  const heights = await dialog.locator(".search-results__body ul").evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().height));
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1);
  const pager = dialog.getByRole("navigation", { name: "Search results pagination" });
  await pager.getByRole("button", { name: "Next", exact: true }).click();
  await expect(pager).toContainText("Page 2");
  await films.getByRole("link", { name: "View task", exact: true }).first().click();
  expect(new URL(page.url()).pathname).toBe("/");
  const task = page.getByRole("dialog", { name: "MOJI-101", exact: true });
  await expect(task).toBeVisible();
  await task.getByRole("button", { name: "Close", exact: true }).click();
  await expect(pager).toContainText("Page 2");
});


test("fixed film actions and torrent actions expose availability and primary feedback", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/?search=Demo");
  const dialog = page.getByRole("dialog", { name: dialogName });
  const films = dialog.getByRole("region", { name: "Films", exact: true });
  const row = films.locator(".search-result").first();
  await expect(row.locator("[data-result-action]")).toHaveCount(5);
  await expect(row.getByRole("button", { name: "View torrent", exact: true })).toBeDisabled();
  await expect(row.getByRole("button", { name: "Download review", exact: true })).toBeDisabled();
  await expect(row.getByRole("button", { name: "Upcoming releases", exact: true })).toBeDisabled();
  await expect(row.locator("a a, a button")).toHaveCount(0);
  const geometry = await row.evaluate(node => {
    const surface = node.querySelector(".search-result__surface")!.getBoundingClientRect();
    const actions = node.querySelector(".search-result__actions")!.getBoundingClientRect();
    return { right: surface.right - actions.right, bottom: surface.bottom - actions.bottom, height: node.getBoundingClientRect().height };
  });
  expect(geometry.right).toBeCloseTo(6, 0);
  expect(geometry.bottom).toBeCloseTo(0, 0);
  expect(geometry.height).toBeLessThan(100);
  const main = row.locator(".search-result__main");
  const primaryIcon = row.locator('[data-result-action="stash"]');
  await main.hover();
  expect(await primaryIcon.evaluate(node => node.getAnimations().some(animation => animation.effect?.getTiming().duration === 420))).toBe(true);
  await primaryIcon.evaluate(node => node.getAnimations().forEach(animation => animation.cancel()));
  await main.focus();
  expect(await primaryIcon.evaluate(node => node.getAnimations().some(animation => animation.effect?.getTiming().duration === 420))).toBe(true);
  await main.dispatchEvent("pointerdown", { button: 0 });
  const feedback = await row.locator('[data-result-action="stash"]').evaluate(node => node.getAnimations().length);
  expect(feedback).toBeGreaterThan(0);
  const work = dialog.getByRole("region", { name: "Tasks & torrents", exact: true });
  await expect(work.locator(".search-result__torrent-link")).toHaveCount(12);
  await expect(work.getByRole("button", { name: "View torrent", exact: true })).toHaveCount(11);
  await expect(work.getByRole("button", { name: "View torrent", exact: true }).first()).toBeDisabled();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await row.locator('[data-result-action="stash"]').evaluate(node => node.getAnimations().forEach(a => a.cancel()));
  await main.dispatchEvent("pointerdown", { button: 0 });
  expect(await row.locator('[data-result-action="stash"]').evaluate(node => node.getAnimations().length)).toBe(0);
});

test.describe("primary action associations", () => {
  test.use({ graphqlOverrides: { localSearch: (args: Args) => {
    const items = args.source === "FILMS" ? [
      { id: "task-film", title: "Task film", taskHref: "/tasks/MOJI-101", reviewKey: "review", upcomingKey: "upcoming" },
      { id: "review-film", title: "Review film", reviewKey: "review", upcomingKey: "upcoming" },
      { id: "upcoming-film", title: "Upcoming film", upcomingKey: "upcoming" },
      { id: "unlinked-film", title: "Unlinked film" },
    ].map(item => ({ ...item, identities: [item.id], performers: [], href: "", detail: "", external: false, associationConflict: false })) : [];
    return { items, total: items.length, issues: [], page: args.page, pageSize: args.pageSize };
  } } });

test("task, review and upcoming primary actions map to their own fixed icons", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/?search=Demo");
  const rows = page.getByRole("region", { name: "Films", exact: true }).locator(".search-result");
  await expect(rows).toHaveCount(4);
  for (const [i, action] of ["task", "review", "upcoming"].entries()) {
    const row = rows.nth(i);
    await expect(row.locator("[data-result-action]")).toHaveCount(5);
    await expect(row.locator(".search-result__surface")).toHaveAttribute("data-primary-action", action);
    await row.locator(".search-result__main").dispatchEvent("pointerdown", { button: 0 });
    expect(await row.locator(`[data-result-action="${action}"]`).evaluate(node => node.getAnimations().length)).toBeGreaterThan(0);
  }
  await expect(rows.first().locator('[data-result-action="review"]')).toHaveAttribute("href", /review/);
  await expect(rows.first().locator('[data-result-action="upcoming"]')).toHaveAttribute("href", /upcoming/);
  await expect(rows.last().getByRole("button", { disabled: true })).toHaveCount(5);
  await expect(rows.last().getByRole("link")).toHaveCount(0);
});

});


test.describe("partial search enrichment", () => {
  test.use({ graphqlOverrides: { localSearch: (args: Args) => ({
    ...search(args), issues: ["PERFORMERS", "FILMS", "TASKS", "SCENES", "DOWNLOADS"],
  }) } });
  test("keeps results without partial-enrichment notices", async ({ page }) => {
    await page.goto("/?search=Demo");
    const dialog = page.getByRole("dialog", { name: dialogName });
    await expect(dialog.locator(".search-result")).toHaveCount(26);
    await expect(dialog.getByRole("alert")).toHaveCount(0);
    await expect(dialog.getByText(/Unable to supplement|暂时无法从/)).toHaveCount(0);
    // Incomplete source coverage must still avoid claiming an exact total.
    await expect(dialog.getByRole("navigation", { name: "Search results pagination" })).toContainText("Page 1");
    await expect(dialog.getByRole("navigation", { name: "Search results pagination" })).not.toContainText("/");
  });
});

test.describe("balanced search rows", () => {
  test.use({ graphqlOverrides: { localSearch: (args: Args) => {
    const result = search(args);
    return { ...result, items: result.items.map(item => ({
      ...item,
      title: `${item.title} ${"long synthetic title ".repeat(20)}`,
      detail: args.source === "PERFORMERS" ? "Alias ".repeat(40) : item.detail,
      subscribed: args.source === "PERFORMERS",
      associationConflict: args.source === "WORK",
    })) };
  } } });
  test("long content keeps equal column heights and compact task spacing", async ({ page }, testInfo) => {
    await page.goto("/?search=Demo");
    const dialog = page.getByRole("dialog", { name: dialogName });
    await expect(dialog.locator(".search-result")).toHaveCount(26);
    const measured = await dialog.locator(".search-results__section").evaluateAll(sections => sections.map(section => ({
      total: section.querySelector("ul")!.getBoundingClientRect().height,
      rows: [...section.querySelectorAll(".search-result")].map(row => {
        const bounds = row.getBoundingClientRect();
        const surface = row.querySelector(".search-result__surface")!.getBoundingClientRect();
        const copy = row.querySelector(".search-result__copy")!.getBoundingClientRect();
        return { height: bounds.height, gapBelowContent: bounds.bottom - copy.bottom, contentFits: copy.top >= surface.top && copy.bottom <= surface.bottom };
      }),
    })));
    for (const [index, height] of [96, 72, 48].entries()) {
      expect(measured[index].total).toBe(576);
      expect(measured[index].rows.every(row => row.height === height && row.contentFits)).toBe(true);
    }
    expect(measured[2].rows.every(row => row.gapBelowContent <= 8)).toBe(true);
    const styles = await dialog.locator('.search-result--films .search-result__action, .search-result--work .search-result__action').evaluateAll(nodes => nodes.map(node => {
      const css = getComputedStyle(node);
      return { width: css.width, height: css.height, font: css.fontSize, border: css.borderRadius };
    }));
    expect(new Set(styles.map(style => JSON.stringify(style))).size).toBe(1);
    expect(styles[0].width).toBe("28px");
    await testInfo.attach("row-geometry", { body: JSON.stringify(measured), contentType: "application/json" });
  });
});


test("pulse end matches the button hover and focus appearance", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/?search=Demo");
  const row = page.getByRole("region", { name: "Films", exact: true }).locator(".search-result").first();
  const main = row.locator(".search-result__main");
  const button = row.locator('[data-result-action="stash"]');
  for (const trigger of ["hover", "focus"] as const) {
    if (trigger === "hover") await main.hover();
    else await main.focus();
    const frames = await button.evaluate(async node => {
      const pulse = node.getAnimations().find(animation => animation.id === "search-result-pulse")!;
      pulse.pause();
      await Promise.all(node.getAnimations().filter(animation => animation !== pulse).map(animation => animation.finished.catch(() => {})));
      const snapshot = () => {
        const css = getComputedStyle(node);
        return { background: css.backgroundColor, shadow: css.boxShadow, transform: css.transform, scale: css.scale };
      };
      pulse.currentTime = 419.99;
      const before = snapshot();
      pulse.finish();
      await new Promise(requestAnimationFrame);
      const after = snapshot();
      return { before, after };
    });
    expect(frames.before.background).toBe(frames.after.background);
    expect(frames.before.shadow).toBe(frames.after.shadow);
    expect(frames.before.transform).toBe(frames.after.transform);
    expect(parseFloat(frames.before.scale)).toBeCloseTo(1, 4);
    expect(["none", "1"]).toContain(frames.after.scale);
  }
  await main.dispatchEvent("pointerdown", { button: 0 });
  const scaleBefore = await button.evaluate(node => {
    const pulse = node.getAnimations().find(animation => animation.id === "search-result-pulse")!;
    pulse.pause();
    pulse.currentTime = 100;
    return parseFloat(getComputedStyle(node).scale);
  });
  await main.dispatchEvent("pointerdown", { button: 0 });
  const scaleAfter = await button.evaluate(node => parseFloat(getComputedStyle(node).scale));
  expect(scaleAfter).toBeCloseTo(scaleBefore, 2);
  expect(await button.evaluate(node => node.getAnimations().filter(animation => animation.id === "search-result-pulse").length)).toBe(1);
});


test.describe("shared downloader list from search", () => {
  test.use({ graphqlOverrides: { localSearch: search, downloader: ({ search = "", attentionOnly = false }: { search?: string; attentionOnly?: boolean }) => {
    const torrents = downloaderSnapshot.torrents.filter(torrent =>
      (!search || `${torrent.hash} ${torrent.name}`.toLowerCase().includes(search.toLowerCase())) &&
      (!attentionOnly || torrent.needsAttention),
    );
    return { ...downloaderSnapshot, torrents, total: torrents.length };
  } } });
  test("prefills and expands the target while retaining normal list filters", async ({ page }) => {
    await page.goto("/?search=Demo");
    const results = page.getByRole("dialog", { name: dialogName });
    const openTorrent = () => results.getByRole("region", { name: "Tasks & torrents", exact: true })
      .getByRole("link", { name: "View torrent", exact: true }).click();
    await openTorrent();
    const list = page.getByRole("dialog", { name: "Torrent list", exact: true });
    const searchBox = list.getByRole("searchbox");
    await expect(searchBox).toHaveValue(hash);
    await expect(list.locator(".torrent-expanded-row")).toHaveCount(1);
    await expect(list.getByRole("button", { name: downloaderSnapshot.torrents[0].name, exact: true })).toBeVisible();
    await expect(list.getByRole("button", { name: downloaderSnapshot.torrents[1].name, exact: true })).toHaveCount(0);
    await searchBox.fill("");
    await expect(list.getByRole("button", { name: downloaderSnapshot.torrents[1].name, exact: true })).toBeVisible();
    await searchBox.fill("independently");
    await expect(list.getByRole("button", { name: downloaderSnapshot.torrents[0].name, exact: true })).toHaveCount(0);
    await expect(list.getByRole("button", { name: downloaderSnapshot.torrents[1].name, exact: true })).toBeVisible();
    await list.getByRole("checkbox").check();
    await expect(list.locator(".torrent-table")).toHaveCount(0);
    await list.getByRole("checkbox").uncheck();
    await expect(list.getByRole("button", { name: downloaderSnapshot.torrents[1].name, exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(results).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/");
    expect(new URL(page.url()).searchParams.get("search")).toBe("Demo");
    await openTorrent();
    await expect(searchBox).toHaveValue(hash);
    await expect(list.locator(".torrent-expanded-row")).toHaveCount(1);
  });
});
