import { expect, type Locator } from "@playwright/test";
import { test, downloaderSnapshot } from "./fixtures";

type SearchArgs = {
  query: string;
  source: string;
  page: number;
  pageSize: number;
};
const image = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100"><rect width="160" height="100" fill="#49617c"/><text x="80" y="56" fill="white" text-anchor="middle">DEMO</text></svg>')}`;
function search({ query, source, page = 1, pageSize = 12 }: SearchArgs) {
  const items = Array.from(
    { length: query === "Full" ? 60 : 15 },
    (_, index) => ({
      id:
        source === "DOWNLOADS"
          ? index === 0
            ? downloaderSnapshot.torrents[0].hash
            : index.toString(16).padStart(40, "0")
          : `${index + 1}`,
      title:
        query === "Full"
          ? `日本語と中文の作品タイトル ${index + 1}`
          : `${source} · ${query} · ${index + 1}`,
      detail:
        query === "Full"
          ? "演员与下载详情 / 日本語の出演者"
          : source === "TASKS"
            ? "Downloading"
            : "Synthetic search result",
      image: source === "SCENES" || source === "PERFORMERS" ? image : null,
      href:
        source === "TASKS"
          ? "/tasks/MOJI-101"
          : source === "DOWNLOADS"
            ? `/?torrent=${downloaderSnapshot.torrents[0].hash}`
            : source === "PERFORMERS"
              ? "/performers/p1"
              : `https://stash.example/scenes/${index + 1}`,
      external: source === "SCENES",
      state: source === "DOWNLOADS" ? "downloading" : null,
      progress: source === "DOWNLOADS" ? 0.62 : null,
      task:
        source === "TASKS"
          ? {
              id: `task-${index + 1}`,
              version: "00000000000000000001",
              revision: 1,
              stage: "DOWNLOADING",
              stageStatus: "RUNNING",
              sourcingNextCheckAt: null,
              stashIngestPhase: null,
            }
          : null,
    }),
  );
  // Download hashes are unique, just like production snapshots.
  if (source === "DOWNLOADS" && query !== "Full") items.splice(1);
  const sourcePage =
    source === "TASKS"
      ? Math.min(page, Math.max(1, Math.ceil(items.length / pageSize)))
      : page;
  return {
    total: items.length,
    page,
    pageSize,
    items: items.slice((sourcePage - 1) * pageSize, sourcePage * pageSize),
  };
}
async function expectFourColumns(container: Locator) {
  const geometry = await container
    .locator(".search-results")
    .evaluate((element) => {
      const columns = [...element.children].map((child) => {
        const rect = child.getBoundingClientRect();
        return { top: rect.top, left: rect.left, width: rect.width };
      });
      return {
        columns,
        width: element.clientWidth,
        content: element.scrollWidth,
      };
    });
  expect(geometry.columns).toHaveLength(4);
  expect(
    Math.max(...geometry.columns.map((column) => column.top)) -
      Math.min(...geometry.columns.map((column) => column.top)),
  ).toBeLessThan(1);
  for (const index of [0, 1, 3])
    expect(geometry.columns[2].width).toBeGreaterThan(
      geometry.columns[index].width,
    );
  if (geometry.content > geometry.width + 1) {
    const row = container.locator(".search-results");
    await row.evaluate((element) => {
      element.scrollLeft = element.scrollWidth;
    });
    expect(await row.evaluate((element) => element.scrollLeft)).toBeGreaterThan(
      0,
    );
    await row.evaluate((element) => {
      element.scrollLeft = 0;
    });
  }
}

test.use({ graphqlOverrides: { localSearch: search } });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("moji:locale", "en"));
});

test("typing searches only local sources and Enter opens the same grouped results", async ({
  page,
}) => {
  const operations: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/graphql") && request.method() === "POST")
      operations.push(request.postDataJSON().operationName);
  });
  await page.goto("/");
  const input = page.getByRole("textbox", { name: "Search everything" });
  await input.fill("Demo");
  const live = page.getByRole("region", { name: "Live search results" });
  await expect(
    live.getByRole("link", { name: "TASKS · Demo · 1", exact: false }),
  ).toBeVisible();
  const destinations = await live
    .locator(".search-result")
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  await expect(
    live
      .getByRole("region", { name: "Stash scenes", exact: true })
      .getByText("SCENES · Demo · 1", { exact: true }),
  ).toBeVisible();
  await expect(
    live
      .getByRole("region", { name: "Stash performers", exact: true })
      .getByText("PERFORMERS · Demo · 1", { exact: true }),
  ).toBeAttached();
  expect(operations).not.toContain("StartTorrentSearch");
  expect(operations.some((name) => /DiscoverScenes|Trending/.test(name))).toBe(
    false,
  );
  await input.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Search · Demo" });
  await expect(dialog).toBeVisible();
  await expect(live).toHaveCount(0);
  for (const source of [
    "Moji tasks",
    "qB downloads",
    "Stash scenes",
    "Stash performers",
  ]) {
    await expect(
      dialog
        .getByRole("region", { name: source, exact: true })
        .locator(".search-result")
        .first(),
    ).toBeVisible();
  }
  expect(destinations).toContain("/tasks/MOJI-101");
  await expect(
    dialog
      .getByRole("region", { name: "Moji tasks", exact: true })
      .getByRole("link")
      .first(),
  ).toHaveAttribute("href", "/tasks/MOJI-101");
  await expect(
    dialog
      .getByRole("region", { name: "Stash scenes", exact: true })
      .getByRole("link")
      .first(),
  ).toHaveAttribute("target", "_blank");
  await expect(
    dialog.getByRole("button", { name: "Search in StashBox" }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Search in indexers" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(input).toHaveValue("Demo");
});

test("shared pagination advances unequal pages and hides exhausted clamped sources", async ({
  page,
}) => {
  await page.goto("/?search=Demo");
  const dialog = page.getByRole("dialog", { name: "Search · Demo" });
  const pager = dialog.getByRole("navigation", {
    name: "Search results pagination",
  });
  const tasks = dialog.getByRole("region", { name: "Moji tasks", exact: true });
  const scenes = dialog.getByRole("region", {
    name: "Stash scenes",
    exact: true,
  });
  const actors = dialog.getByRole("region", {
    name: "Stash performers",
    exact: true,
  });
  const downloads = dialog.getByRole("region", {
    name: "qB downloads",
    exact: true,
  });
  await expect(tasks.locator(".search-result")).toHaveCount(8);
  await expect(scenes.locator(".search-result")).toHaveCount(7);
  await expect(actors.locator(".search-result")).toHaveCount(8);
  await expect(dialog.getByRole("navigation")).toHaveCount(1);
  await pager.getByRole("button", { name: "Next", exact: true }).click();
  await expect(
    tasks.getByText("TASKS · Demo · 9", { exact: true }),
  ).toBeVisible();
  await expect(
    scenes.getByText("SCENES · Demo · 8", { exact: true }),
  ).toBeVisible();
  await expect(
    actors.getByText("PERFORMERS · Demo · 9", { exact: true }),
  ).toBeVisible();
  await expect(
    downloads.getByText("All results in this section have been viewed"),
  ).toBeVisible();
  await pager.getByRole("button", { name: "Next", exact: true }).click();
  await expect(scenes.locator(".search-result")).toHaveCount(1);
  await expect(tasks.locator(".search-result")).toHaveCount(0);
  await expect(actors.locator(".search-result")).toHaveCount(0);
  await expect(pager.getByText("Page 3 / 3")).toBeVisible();
  await expect(
    pager.getByRole("button", { name: "Next", exact: true }),
  ).toBeDisabled();
  await pager.getByRole("button", { name: "Previous", exact: true }).click();
  await tasks.getByRole("link").first().click();
  await expect(page).toHaveURL(/tasks\/MOJI-101/);
  await page
    .getByRole("dialog", { name: "MOJI-101", exact: true })
    .getByRole("button", { name: "Close", exact: true })
    .click();
  await expect(page).toHaveURL(/search=Demo/);
  await expect(
    page.getByRole("dialog", { name: "Search · Demo" }),
  ).toBeVisible();
});

test("qB results open the same download details above the search and return on close", async ({
  page,
}) => {
  await page.goto("/?search=Demo");
  const searchDialog = page.getByRole("dialog", { name: "Search · Demo" });
  await searchDialog
    .getByRole("region", { name: "qB downloads", exact: true })
    .getByRole("link")
    .click();
  await expect(page).toHaveURL(/search=Demo&torrent=a{40}/);
  const downloadDialog = page
    .getByRole("dialog")
    .filter({ has: page.locator(".download-manager") });
  await expect(downloadDialog.locator(".torrent-details")).toBeVisible();
  await expect(
    downloadDialog.getByText("/downloads/MOJI-301", { exact: true }),
  ).toBeVisible();
  await expect(searchDialog).toHaveAttribute("inert", "");
  await page.keyboard.press("Escape");
  await expect(downloadDialog).toHaveCount(0);
  await expect(searchDialog).not.toHaveAttribute("inert", "");
  await expect(page).toHaveURL(/search=Demo$/);
});

test("remote searches stay over Home, close independently, and restore runs without resubmission", async ({
  page,
}) => {
  let starts = 0;
  page.on("request", (request) => {
    if (
      request.url().endsWith("/graphql") &&
      request.method() === "POST" &&
      request.postDataJSON().operationName === "StartTorrentSearch"
    )
      starts++;
  });
  await page.goto("/?search=Demo");
  const local = page.getByRole("dialog", { name: "Search · Demo" });
  await local.getByRole("button", { name: "Search in indexers" }).click();
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === "/" &&
      url.searchParams.get("search") === "Demo" &&
      url.searchParams.get("search.remote.run") === "search-one",
  );
  const indexers = page.getByRole("dialog", {
    name: "Resource search results",
    exact: true,
  });
  await expect(indexers).toBeVisible();
  await expect(local).toHaveAttribute("inert", "");
  expect(starts).toBe(1);
  await page.goBack();
  await expect(indexers).toHaveCount(0);
  await expect(local).not.toHaveAttribute("inert", "");
  await page.goForward();
  await expect(indexers).toBeVisible();
  expect(starts).toBe(1);
  await indexers.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page).toHaveURL(/search=Demo$/);
  await local.getByRole("button", { name: "Search in StashBox" }).click();
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === "/" &&
      url.searchParams.get("search.remote.source") === "stashbox",
  );
  const stashbox = page.getByRole("dialog", {
    name: "StashBox search results",
    exact: true,
  });
  await expect(stashbox).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(stashbox).toHaveCount(0);
  await expect(local).not.toHaveAttribute("inert", "");
  await expect(page).toHaveURL(/search=Demo$/);
  expect(starts).toBe(1);
});

test("window keywords are drafts until submission, reset the page and can be resubmitted", async ({
  page,
}) => {
  const requests: Array<{ query: string; page: number }> = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/graphql") && request.method() === "POST") {
      const body = request.postDataJSON();
      if (body.operationName === "LocalSearch") requests.push(body.variables);
    }
  });
  await page.goto("/?search=Demo");
  const dialog = page.getByRole("dialog", { name: "Search · Demo" });
  const pager = dialog.getByRole("navigation", {
    name: "Search results pagination",
  });
  await expect(dialog.locator(".search-result")).toHaveCount(24);
  await pager.getByRole("button", { name: "Next", exact: true }).click();
  await expect(pager.getByText("Page 2 / 3")).toBeVisible();
  const input = dialog.getByRole("textbox", { name: "Search keywords" });
  await input.fill("Changed");
  await expect(page).toHaveURL(/search=Demo$/);
  expect(
    requests.filter((request) => request.query === "Changed"),
  ).toHaveLength(0);
  await expect(
    dialog.getByText("TASKS · Demo · 9", { exact: true }),
  ).toBeVisible();
  await input.press("Enter");
  const updated = page.getByRole("dialog", { name: "Search · Changed" });
  await expect(
    updated.getByText("TASKS · Changed · 1", { exact: true }),
  ).toBeVisible();
  await expect(
    updated.getByRole("navigation").getByText("Page 1 / 3"),
  ).toBeVisible();
  expect(
    requests
      .filter((request) => request.query === "Changed")
      .every((request) => request.page === 1),
  ).toBe(true);
  const count = requests.filter(
    (request) => request.query === "Changed",
  ).length;
  await updated.getByRole("button", { name: "Search", exact: true }).click();
  await expect
    .poll(
      () => requests.filter((request) => request.query === "Changed").length,
    )
    .toBeGreaterThan(count);
  await updated.getByRole("textbox", { name: "Search keywords" }).fill("   ");
  await expect(
    updated.getByRole("button", { name: "Search", exact: true }),
  ).toBeDisabled();
  await expect(
    updated.getByRole("button", { name: "Search in StashBox" }),
  ).toBeDisabled();
  await expect(
    updated.getByRole("button", { name: "Search in indexers" }),
  ).toBeDisabled();
});

test("edited window keywords submit on blur once and reset the page", async ({
  page,
}) => {
  const requests: Array<{ query: string; page: number }> = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/graphql") && request.method() === "POST") {
      const body = request.postDataJSON();
      if (body.operationName === "LocalSearch") requests.push(body.variables);
    }
  });
  await page.goto("/?search=Demo");
  const dialog = page.getByRole("dialog", { name: "Search · Demo" });
  await expect(dialog.locator(".search-result")).toHaveCount(24);
  await dialog.getByRole("button", { name: "Next", exact: true }).click();
  await expect(dialog.getByText("Page 2 / 3")).toBeVisible();
  const input = dialog.getByRole("textbox", { name: "Search keywords" });
  await input.fill("Blurred");
  await page.waitForTimeout(400);
  expect(
    requests.filter((request) => request.query === "Blurred"),
  ).toHaveLength(0);
  await input.press("Tab");
  const updated = page.getByRole("dialog", { name: "Search · Blurred" });
  await expect(
    updated.getByText("TASKS · Blurred · 1", { exact: true }),
  ).toBeVisible();
  await expect(updated.getByText("Page 1 / 3")).toBeVisible();
  expect(
    requests.filter((request) => request.query === "Blurred"),
  ).toHaveLength(4);
  expect(
    requests
      .filter((request) => request.query === "Blurred")
      .every((request) => request.page === 1),
  ).toBe(true);
  await updated.getByRole("textbox", { name: "Search keywords" }).focus();
  await updated.getByRole("textbox", { name: "Search keywords" }).blur();
  expect(
    requests.filter((request) => request.query === "Blurred"),
  ).toHaveLength(4);

  await updated
    .getByRole("textbox", { name: "Search keywords" })
    .fill("Clicked");
  await updated.getByRole("button", { name: "Search", exact: true }).click();
  await expect(
    page
      .getByRole("dialog", { name: "Search · Clicked" })
      .getByText("TASKS · Clicked · 1", { exact: true }),
  ).toBeVisible();
  expect(
    requests.filter((request) => request.query === "Clicked"),
  ).toHaveLength(4);
  await page.getByRole("textbox", { name: "Search keywords" }).fill("Closed");
  await page
    .getByRole("dialog", { name: "Search · Clicked" })
    .getByRole("button", { name: "Close", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(requests.filter((request) => request.query === "Closed")).toHaveLength(
    0,
  );
});

test("extension entries use the edited draft without submitting a local search", async ({
  page,
}) => {
  const localQueries: string[] = [];
  const remoteQueries: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/graphql") && request.method() === "POST") {
      const body = request.postDataJSON();
      if (body.operationName === "LocalSearch")
        localQueries.push(body.variables.query);
      if (body.operationName === "DiscoverScenesDocument")
        remoteQueries.push(body.variables.input.query);
    }
  });
  await page.goto("/?search=Demo");
  const local = page.getByRole("dialog", { name: "Search · Demo" });
  await local
    .getByRole("textbox", { name: "Search keywords" })
    .fill("Remote draft");
  await local.getByRole("button", { name: "Search in StashBox" }).click();
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === "/" &&
      url.searchParams.get("search") === "Demo" &&
      url.searchParams.get("search.remote.q") === "Remote draft",
  );
  await expect(
    page.getByRole("dialog", { name: "StashBox search results", exact: true }),
  ).toBeVisible();
  await expect.poll(() => remoteQueries.includes("Remote draft")).toBe(true);
  expect(localQueries).not.toContain("Remote draft");
  await page.keyboard.press("Escape");
  await expect(
    local.getByRole("textbox", { name: "Search keywords" }),
  ).toHaveValue("Remote draft");
  await expect(
    local.getByText("TASKS · Demo · 1", { exact: true }),
  ).toBeVisible();
});

test("new input hides old rows immediately and ignores delayed results", async ({
  page,
}) => {
  let release: (() => void) | undefined;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/graphql", async (route) => {
    const request = route.request().postDataJSON();
    if (
      request.operationName !== "LocalSearch" ||
      request.variables.query !== "Old"
    )
      return route.fallback();
    await hold;
    await route
      .fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          data: { localSearch: search(request.variables) },
        }),
      })
      .catch(() => {});
  });
  await page.goto("/");
  const input = page.getByRole("textbox", { name: "Search everything" });
  const oldStarted = page.waitForRequest(
    (request) =>
      request.url().endsWith("/graphql") &&
      request.postDataJSON()?.variables?.query === "Old",
  );
  await input.fill("Old");
  await oldStarted;
  await input.fill("New");
  const live = page.getByRole("region", { name: "Live search results" });
  await expect(
    live.getByText("TASKS · New · 1", { exact: true }),
  ).toBeVisible();
  release?.();
  await expect(live.getByText(/· Old ·/)).toHaveCount(0);
  await input.fill("Newest");
  await expect(live.getByText(/· New ·/)).toHaveCount(0);
  await expect(
    live.getByText("TASKS · Newest · 1", { exact: true }),
  ).toBeVisible();
  await input.press("ArrowDown");
  await page.keyboard.press("Escape");
  await expect(live).toHaveCount(0);
  await expect(input).toBeFocused();
});

test("a source failure leaves other groups usable and supports an isolated retry", async ({
  page,
}) => {
  let fail = true;
  await page.route("**/graphql", async (route) => {
    const request = route.request().postDataJSON();
    if (
      request.operationName !== "LocalSearch" ||
      request.variables.source !== "SCENES" ||
      !fail
    )
      return route.fallback();
    fail = false;
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        data: { localSearch: null },
        errors: [
          {
            message: "request failed",
            extensions: { code: "LOCAL_SEARCH_UNAVAILABLE" },
          },
        ],
      }),
    });
  });
  await page.goto("/?search=Demo");
  const dialog = page.getByRole("dialog", { name: "Search · Demo" });
  const scenes = dialog.getByRole("region", {
    name: "Stash scenes",
    exact: true,
  });
  await expect(scenes.getByRole("alert")).toContainText(
    "This source could not be searched",
  );
  await expect(
    dialog
      .getByRole("region", { name: "Moji tasks", exact: true })
      .locator(".search-result"),
  ).toHaveCount(8);
  const pager = dialog.getByRole("navigation", {
    name: "Search results pagination",
  });
  await expect(pager.getByText("Page 1 (2 known pages)")).toBeVisible();
  await scenes.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(scenes.locator(".search-result")).toHaveCount(7);
  await expect(scenes.getByRole("alert")).toHaveCount(0);
  await expect(pager.getByText("Page 1 / 3")).toBeVisible();
});

test("closing the search while indexer admission is pending prevents a late redirect", async ({
  page,
}) => {
  let release: (() => void) | undefined;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/graphql", async (route) => {
    if (route.request().postDataJSON().operationName !== "StartTorrentSearch")
      return route.fallback();
    await hold;
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        data: {
          startTorrentSearch: {
            __typename: "TorrentSearch",
            id: "late-search",
            state: "QUEUED",
          },
        },
      }),
    });
  });
  await page.goto("/?search=Demo");
  const admitted = page.waitForRequest(
    (request) =>
      request.url().endsWith("/graphql") &&
      request.postDataJSON()?.operationName === "StartTorrentSearch",
  );
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Search in indexers" })
    .click();
  await admitted;
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const completed = page.waitForResponse(
    (response) =>
      response.url().endsWith("/graphql") &&
      response.request().postDataJSON()?.operationName === "StartTorrentSearch",
  );
  release?.();
  await completed;
  await expect(page).toHaveURL("/");
});

test("the live result dropdown remains usable with keyboard and narrow layouts", async ({
  page,
}) => {
  await page.goto("/");
  const input = page.getByRole("textbox", { name: "Search everything" });
  await input.fill("Demo");
  const live = page.getByRole("region", { name: "Live search results" });
  await expect(live.locator(".search-result")).toHaveCount(10);
  const geometry = await live.evaluate((element) => ({
    width: element.clientWidth,
    content: element.scrollWidth,
  }));
  expect(geometry.content).toBeLessThanOrEqual(geometry.width + 1);
  await expectFourColumns(live);
  await expect(live).toHaveScreenshot("aggregate-search-live.png");
  await input.press("ArrowDown");
  await page.keyboard.press("Escape");
  await expect(live).toHaveCount(0);
  await expect(input).toBeFocused();
});

test("fixed per-source sizes fill equal-height columns and extension buttons share styling", async ({
  page,
}) => {
  await page.goto("/?search=Full");
  const dialog = page.getByRole("dialog", { name: "Search · Full" });
  await expect(dialog.locator(".search-result")).toHaveCount(29);
  const measurements = await dialog
    .locator(".search-results__section")
    .evaluateAll((sections) =>
      sections.map((section) => ({
        icons: section.querySelectorAll("header svg").length,
        height: section
          .querySelector(".search-results__body")!
          .getBoundingClientRect().height,
        count: section.querySelectorAll("li").length,
        rows: [...section.querySelectorAll<HTMLElement>(".search-result")].map(
          (row) => ({
            height: row.getBoundingClientRect().height,
            content: row.scrollHeight,
          }),
        ),
      })),
    );
  expect(measurements.map((row) => row.count)).toEqual([8, 6, 7, 8]);
  expect(measurements.map((row) => row.height)).toEqual([456, 456, 456, 456]);
  for (const section of measurements) {
    expect(section.icons).toBe(0);
    for (const row of section.rows)
      expect(row.content).toBeLessThanOrEqual(Math.ceil(row.height));
  }
  const styles = await dialog
    .locator(".aggregate-search__remote > *")
    .evaluateAll((elements) =>
      elements.map((element) => {
        const style = getComputedStyle(element);
        return {
          height: element.getBoundingClientRect().height,
          font: style.font,
          padding: style.padding,
          border: style.border,
          background: style.backgroundColor,
        };
      }),
    );
  expect(styles[0]).toEqual(styles[1]);
});

test("closing live results does not restart the page entrance animation", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const input = page.getByRole("textbox", { name: "Search everything" });
  await input.fill("Demo");
  await expect(
    page.locator(".aggregate-search__popup .search-result"),
  ).toHaveCount(10);
  const workspace = page.locator(".home-workspace");
  const before = await page.locator(".home-metrics").boundingBox();
  await workspace.evaluate((element) => {
    element.setAttribute("data-entrance-restarts", "0");
    element.addEventListener("animationstart", (event) => {
      if (
        event.target === element &&
        (event as AnimationEvent).animationName === "home-appear"
      )
        element.setAttribute(
          "data-entrance-restarts",
          String(Number(element.getAttribute("data-entrance-restarts")) + 1),
        );
    });
  });
  await input.press("Escape");
  await expect(page.locator(".aggregate-search__backdrop")).toHaveCount(0);
  const after = await workspace.evaluate(
    (element) =>
      new Promise<{
        transform: string;
        opacity: string;
        restarts: string | null;
      }>((resolve) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            const style = getComputedStyle(element);
            resolve({
              transform: style.transform,
              opacity: style.opacity,
              restarts: element.getAttribute("data-entrance-restarts"),
            });
          }),
        ),
      ),
  );
  expect(after).toEqual({ transform: "none", opacity: "1", restarts: "0" });
  const final = await page.locator(".home-metrics").boundingBox();
  expect(final!.y).toBeCloseTo(before!.y, 1);
});

test("footer keeps both extension entries together and wraps only when space is insufficient", async ({
  page,
}) => {
  await page.goto("/?search=Demo");
  const dialog = page.getByRole("dialog", { name: "Search · Demo" });
  await expect(dialog.locator(".search-result")).toHaveCount(24);
  for (const width of [960, 560, 480, 384]) {
    await page.setViewportSize({ width, height: 900 });
    const geometry = await dialog
      .locator(".search-results__footer")
      .evaluate((footer) => {
        const pager = footer
          .querySelector(".search-results__pages")!
          .getBoundingClientRect();
        const actions = footer
          .querySelector(".aggregate-search__remote")!
          .getBoundingClientRect();
        const buttons = [
          ...footer.querySelectorAll(".aggregate-search__remote > *"),
        ].map((element) => element.getBoundingClientRect());
        return {
          width: footer.clientWidth,
          content: footer.scrollWidth,
          pager: {
            top: pager.top,
            bottom: pager.bottom,
            center: pager.top + pager.height / 2,
          },
          actions: {
            top: actions.top,
            center: actions.top + actions.height / 2,
          },
          centers: buttons.map((button) => button.top + button.height / 2),
        };
      });
    expect(geometry.content).toBeLessThanOrEqual(geometry.width + 1);
    expect(geometry.centers[0]).toBeCloseTo(geometry.centers[1], 1);
    if (width >= 560)
      expect(geometry.pager.center).toBeCloseTo(geometry.actions.center, 1);
    if (width <= 480)
      expect(geometry.pager.bottom).toBeLessThan(geometry.actions.top);
  }
});

for (const theme of ["light", "dark"]) {
  test(`live search mask and anchored popup in ${theme}`, async ({ page }) => {
    await page.addInitScript(
      (theme) => localStorage.setItem("moji:theme", theme),
      theme,
    );
    await page.goto("/");
    const input = page.getByRole("textbox", { name: "Search everything" });
    await input.fill("Demo");
    const live = page.getByRole("region", { name: "Live search results" });
    await expect(live.locator(".search-result")).toHaveCount(10);
    const backdrop = page.locator(".aggregate-search__backdrop");
    await expect(backdrop).toBeVisible();
    const geometry = await page
      .locator(".aggregate-search")
      .evaluate((root) => {
        const form = root.querySelector("form")!.getBoundingClientRect();
        const popup = root
          .querySelector(".aggregate-search__popup")!
          .getBoundingClientRect();
        const mask = root
          .querySelector(".aggregate-search__backdrop")!
          .getBoundingClientRect();
        const input = root.querySelector("input")!;
        const field = input.getBoundingClientRect();
        const result = root
          .querySelector(".search-result")!
          .getBoundingClientRect();
        const header = document
          .querySelector(".masthead")!
          .getBoundingClientRect();
        return {
          gap: popup.top - form.bottom,
          mask: {
            left: mask.left,
            top: mask.top,
            width: mask.width,
            height: mask.height,
          },
          viewport: { width: innerWidth, height: innerHeight },
          inputAvailable:
            document.elementFromPoint(
              field.left + field.width / 2,
              field.top + field.height / 2,
            ) === input,
          resultAvailable: Boolean(
            document
              .elementFromPoint(
                result.left + result.width / 2,
                result.top + result.height / 2,
              )
              ?.closest(".aggregate-search__popup"),
          ),
          headerMasked: Boolean(
            document
              .elementFromPoint(
                header.left + header.width / 2,
                header.top + header.height / 2,
              )
              ?.closest(".aggregate-search__backdrop"),
          ),
        };
      });
    expect(geometry.gap).toBeCloseTo(8, 0);
    expect(geometry.mask).toEqual({ left: 0, top: 0, ...geometry.viewport });
    expect(geometry.inputAvailable).toBe(true);
    expect(geometry.resultAvailable).toBe(true);
    expect(geometry.headerMasked).toBe(true);
    await expect(page).toHaveScreenshot(
      `aggregate-search-live-mask-${theme}.png`,
    );
    const navigation = await page
      .locator('.masthead a[href="/performers"]')
      .boundingBox();
    expect(navigation).not.toBeNull();
    await page.mouse.click(
      navigation!.x + navigation!.width / 2,
      navigation!.y + navigation!.height / 2,
    );
    await expect(backdrop).toHaveCount(0);
    await expect(live).toHaveCount(0);
    await expect(page).toHaveURL("/");
    await expect(input).toBeFocused();
    await input.fill("Next");
    await expect(backdrop).toBeVisible();
    await input.press("Enter");
    await expect(
      page.getByRole("dialog", { name: "Search · Next" }),
    ).toBeVisible();
    await expect(backdrop).toHaveCount(0);
  });
}

for (const theme of ["light", "dark"]) {
  test(`aggregate search layout in ${theme}`, async ({ page }) => {
    await page.addInitScript(
      (theme) => localStorage.setItem("moji:theme", theme),
      theme,
    );
    await page.goto("/?search=Demo");
    const dialog = page.getByRole("dialog", { name: "Search · Demo" });
    await expect(dialog.locator(".search-result")).toHaveCount(24);
    await expectFourColumns(dialog);
    await expect(dialog).toHaveScreenshot(`aggregate-search-${theme}.png`);
  });
}
