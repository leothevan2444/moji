import { mkdir } from "node:fs/promises";
import { expect } from "@playwright/test";
import { test, homeOverview } from "./fixtures";

const endpoint = "https://metadata.example/graphql";
const films = Array.from({ length: 18 }, (_, i) => ({
  key: `trending-${i}`,
  taskId: i === 2 ? "existing-task" : i === 1 ? "library-task" : null,
  inLibrary: i === 1,
  stashSceneUrl: i === 1 ? "https://stash.example/scenes/local-one" : null,
  upcomingState: i === 3 ? "WAITING" : null,
  reviewStatus: i === 4 ? "PENDING" : null,
  sceneId: `scene-${i}`,
  stashBoxEndpoint: endpoint,
  stashBoxName: "Primary source",
  title: [
    "A quiet afternoon — a film from the current trending list",
    "A new story from a familiar studio",
    "An unexpected meeting in the city",
  ][i % 3],
  code: `DEMO-${101 + i}`,
  date: `2026-11-${String(i + 10).padStart(2, "0")}`,
  studioName: ["North Studio", "Blue Label"][i % 2],
  performerNames: ["Example performer"],
  imageUrl: `/test-trending-${i}.svg`,
  url: "https://example.org/film",
  durationSeconds: 5400,
  derivedQuery: `DEMO-${101 + i}`,
}));
const releases = films.slice(0, 3).map((film, i) => ({
  key: `upcoming-${i}`,
  code: film.code,
  title: film.title,
  date: `2026-12-${20 + i}`,
  imageUrl: film.imageUrl,
  sourceUrl: film.url,
  state: "WAITING",
  decision: "QUEUED",
  errorCode: "",
  metadataCheckedAt: "2026-12-02T00:00:00Z",
  performers: [{ id: "actor", name: "Example performer" }],
}));
const trendingResult = ({ input }: any) => ({
  batchId: input.endpoint || endpoint,
  items: films
    .slice(
      ((input.page ?? 1) - 1) * (input.pageSize ?? 12),
      (input.page ?? 1) * (input.pageSize ?? 12),
    )
    .map((f) => ({ ...f, stashBoxEndpoint: input.endpoint || endpoint })),
  source: {
    name:
      input.endpoint === "https://other.example/graphql"
        ? "Other source"
        : "Primary source",
    endpoint: input.endpoint || endpoint,
  },
  page: input.page ?? 1,
  pageSize: input.pageSize ?? 24,
  totalCount: 18,
  totalPages: 2,
});

test.use({
  graphqlOverrides: {
    discoverScenes: ({ input }: any) => ({
      items:
        input.query === "STATE-TEST"
          ? [
              films[1],
              films[2],
              { ...films[3], upcomingState: "WAITING" },
              { ...films[4], reviewStatus: "PENDING" },
              films[0],
            ]
          : [films[0]],
      usedStashBox: null,
      fallbackCount: 0,
      searchedQuery: "DEMO-101",
    }),
    taskFilmSources: [
      { name: "Primary source", endpoint },
      { name: "Other source", endpoint: "https://other.example/graphql" },
    ],
    trendingScenes: trendingResult,
    taskFilm: ({ sceneId }: any) => {
      const film = films.find((f) => f.sceneId === sceneId)!;
      return {
        endpoint,
        sceneId,
        code: film.code,
        title: film.title,
        date: film.date,
        studio: film.studioName,
        performers: film.performerNames,
        imageUrl: film.imageUrl,
        url: film.url,
        durationSeconds: film.durationSeconds,
        confirmationDigest: "confirmed",
      };
    },
    createFilmTask: { ...homeOverview.activeTasks[0], id: "trending-task" },
    upcomingReleases: ({ input }: any) => ({
      items: releases.filter(
        (f) => !input.search || f.code.includes(input.search),
      ),
      performers: [{ id: "actor", name: "Example performer" }],
      totalCount: 3,
      page: 1,
      pageSize: input.pageSize ?? 24,
      totalPages: 1,
      subscribedCount: 1,
      timezone: "UTC",
      today: "2026-12-02",
    }),
  },
});

test.beforeEach(async ({ page }, info) => {
  await page.addInitScript(
    (locale) => localStorage.setItem("moji:locale", locale),
    info.title.includes("Chinese") ? "zh-CN" : "en",
  );
  await page.route("**/test-trending-*.svg", (route) => {
    const i = Number(
        route
          .request()
          .url()
          .match(/trending-(\d+)/)?.[1] ?? 0,
      ),
      colors = [
        "#355566",
        "#665350",
        "#48566d",
        "#566451",
        "#655b77",
        "#3d6664",
      ];
    return route.fulfill({
      contentType: "image/svg+xml",
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="${colors[i % colors.length]}"/><circle cx="470" cy="110" r="95" fill="#fff" opacity=".12"/><path d="M0 360L280 40L510 360" fill="#fff" opacity=".08"/><text x="32" y="306" fill="#fff" font-family="sans-serif" font-size="24" letter-spacing="8">SCENE ${101 + i}</text></svg>`,
    });
  });
});

async function expectTwoRows(page: any) {
  await expect(page.locator(".trending-card").first()).toBeVisible();
  const columns = Number(
    await page.locator(".trending-grid").getAttribute("data-columns"),
  );
  await expect(page.locator(".trending-card")).toHaveCount(columns * 2);
}

async function preview(page: any, name: string, project: string) {
  const directory = new URL(
    "../../../.storage/runtime-refresh/discovery-preview/",
    import.meta.url,
  ).pathname;
  await mkdir(directory, { recursive: true });
  await page.screenshot({
    path: `${directory}/${name}-${project}.png`,
    fullPage: name === "discovery" || name.startsWith("zh-discovery"),
  });
}

test("discovery focuses on trending and carries film identity into creation", async ({
  page,
}, info) => {
  const requests: any[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/graphql") && request.method() === "POST")
      requests.push(request.postDataJSON());
  });
  await page.goto("/discover");
  await expectTwoRows(page);
  await expect(page.locator(".upcoming-card, .review-preview")).toHaveCount(0);
  await expect(
    page
      .locator(".trending-card")
      .nth(1)
      .getByRole("button", { name: "In library", exact: true }),
  ).toBeVisible();
  await expect(
    page.locator('.trending-card__action[href*="task=library-task"]'),
  ).toHaveCount(0);
  expect(
    requests.some((r) =>
      ["UpcomingReleases", "ReleaseReviews"].includes(r.operationName),
    ),
  ).toBe(false);
  await expect(
    page.locator('.trending-card__action[href*="task=existing-task"]'),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await preview(page, "discovery", info.project.name);
  const card = page.locator(".trending-card").first();
  await card.locator(".trending-card__art").click();
  await card.locator(".trending-card__title").click();
  await card.locator(".trending-card__cast").click();
  await expect(
    page.getByRole("dialog", { name: "Create task", exact: true }),
  ).toHaveCount(0);
  expect(requests.some((r) => r.operationName === "TaskFilm")).toBe(false);
  await expect(page.locator(".trending-card__state").first()).toHaveText("");
  await card.getByRole("button", { name: "Download", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Create task", exact: true });
  await expect(dialog.getByRole("heading", { name: /DEMO-101/ })).toBeVisible();
  await expect(dialog.getByRole("checkbox")).toHaveCount(0);
  expect(requests.some((r) => r.operationName === "TaskFilmCandidates")).toBe(
    false,
  );
  await preview(page, "film-confirmation", info.project.name);
  await dialog
    .getByRole("button", { name: "Create task", exact: true })
    .click();
  await expect(page).toHaveURL(/[?&]task=trending-task(?:&|$)/);
  const creation = requests.find((r) => r.operationName === "CreateFilmTask")
    .variables.input;
  expect(creation).toMatchObject({
    endpoint,
    sceneId: "scene-0",
    confirmationDigest: "confirmed",
  });
  expect(creation).not.toHaveProperty("resourceUrl");
});

test("source selection is explicit and the header accepts resource links only", async ({
  page,
}) => {
  await page.goto("/discover");
  await expectTwoRows(page);
  await page
    .getByRole("combobox", { name: "Trending source" })
    .selectOption("https://other.example/graphql");
  await expect(page).toHaveURL(/trendingSource=/);
  await expectTwoRows(page);
  await page
    .getByRole("button", { name: "Create from resource link", exact: true })
    .first()
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Create from resource link",
    exact: true,
  });
  await expect(dialog.getByRole("tab")).toHaveCount(0);
  await expect(dialog.getByLabel("Film keywords", { exact: true })).toHaveCount(
    0,
  );
  await expect(dialog.getByLabel(/Magnet or torrent URL/)).toBeVisible();
  await expect(
    dialog.getByText(
      "Paste a magnet or torrent download link, then match and confirm the film.",
      { exact: true },
    ),
  ).toBeVisible();
});

test("the home card opens the independent upcoming browser and restores focus", async ({
  page,
}, info) => {
  await page.goto("/");
  const entry = page.locator('.home-metric[href="/?upcoming=1"]');
  await entry.click();
  const dialog = page.getByRole("dialog", {
    name: "Upcoming releases",
    exact: true,
  });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(".upcoming-card")).toHaveCount(3);
  await expect(dialog.locator(".pagination")).toHaveCount(2);
  await expect
    .poll(() => dialog.evaluate((node) => node.scrollWidth <= node.clientWidth))
    .toBe(true);
  await preview(page, "upcoming", info.project.name);
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page).toHaveURL("/");
  await expect(entry).toBeFocused();
});

test("Chinese discovery fits both themes", async ({ page }, info) => {
  await page.goto("/discover");
  for (const theme of ["light", "dark"]) {
    await page.evaluate((theme) => {
      localStorage.setItem("moji:locale", "zh-CN");
      localStorage.setItem("moji:theme", theme);
    }, theme);
    await page.reload();
    await expect(page.getByRole("heading", { name: "近期热门" })).toBeVisible();
    await expectTwoRows(page);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await preview(page, `zh-discovery-${theme}`, info.project.name);
  }
});

test("a failed trending source is explicit and can be changed without losing search", async ({
  page,
}) => {
  await page.route("**/graphql", async (route) => {
    const request = route.request().postDataJSON();
    if (
      request.operationName === "TrendingScenes" &&
      request.variables.input.endpoint === "https://other.example/graphql"
    )
      return route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          data: null,
          errors: [{ message: "TRENDING_UNAVAILABLE" }],
        }),
      });
    await route.fallback();
  });
  await page.goto("/discover");
  await expectTwoRows(page);
  await page
    .getByRole("combobox", { name: "Trending source" })
    .selectOption("https://other.example/graphql");
  await expect(page.getByRole("alert")).toContainText(
    "Trending scenes could not be loaded.",
  );
  await expect(page.locator(".trending-card")).toHaveCount(0);
  await expect(page.locator(".discovery-shell input")).toBeVisible();
  await page
    .getByRole("combobox", { name: "Trending source" })
    .selectOption(endpoint);
  await expectTwoRows(page);
});

test("a searched film uses the same confirmation without creating early", async ({
  page,
}) => {
  const mutations: string[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/graphql") && r.method() === "POST") {
      const body = r.postDataJSON();
      if (body.query?.includes("mutation")) mutations.push(body.operationName);
    }
  });
  await page.goto("/discover?q=DEMO-101");
  await page
    .locator(".discovery-film")
    .getByRole("button", { name: "Create task", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Create task", exact: true });
  await expect(dialog.getByRole("heading", { name: /DEMO-101/ })).toBeVisible();
  expect(mutations).toEqual([]);
  await dialog
    .getByRole("button", { name: "Create task", exact: true })
    .click();
  await expect(page).toHaveURL(/[?&]task=trending-task(?:&|$)/);
  expect(mutations).toEqual(["CreateFilmTask"]);
});

test("trending sizes cards before changing columns and keeps exactly two rows", async ({
  page,
}) => {
  const requests: any[] = [];
  page.on("request", (r) => {
    if (
      r.url().endsWith("/graphql") &&
      r.method() === "POST" &&
      r.postDataJSON().operationName === "TrendingScenes"
    )
      requests.push(r.postDataJSON());
  });
  await page.goto("/discover");
  await expectTwoRows(page);
  const section = page.locator(".trending");
  await expect(
    section.locator(".pagination, h2 svg, .trending-card__rank"),
  ).toHaveCount(0);
  const requestCount = requests.length;
  for (const width of [
    1920, 1440, 1280, 1024, 768, 390, 360, 320, 360, 390, 768, 1024, 1280, 1440,
    1920,
  ]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect
      .poll(async () =>
        section.evaluate((node) => {
          const grid = node.querySelector<HTMLElement>(".trending-grid")!;
          const cards = [
            ...grid.querySelectorAll<HTMLElement>(".trending-card"),
          ];
          const columns = Number(grid.dataset.columns);
          const rect = cards[0].getBoundingClientRect();
          const sectionBounds = node.getBoundingClientRect();
          const rightEdge = cards[columns - 1].getBoundingClientRect().right;
          const rows = new Set(
            cards.map((card) => Math.round(card.getBoundingClientRect().top)),
          ).size;
          return (
            rows === 2 &&
            cards.length === columns * 2 &&
            rect.width >= 131.5 &&
            rect.width <= 236.5 &&
            cards.every((card) => {
              const image = card.querySelector<HTMLImageElement>(
                ".trending-card__art img",
              );
              if (!image?.naturalWidth) return false;
              const box = image.getBoundingClientRect();
              const bounds = card.getBoundingClientRect();
              const action = card
                .querySelector<HTMLElement>(
                  ".trending-card__state, .trending-card__action:not(.scene-library-action__play)",
                )!
                .getBoundingClientRect();
              return (
                Math.abs(
                  box.height -
                    (box.width * image.naturalHeight) / image.naturalWidth,
                ) < 0.5 &&
                action.top - bounds.top >= 4 &&
                action.top - bounds.top <= 6 &&
                bounds.right - action.right >= 4 &&
                bounds.right - action.right <= 6
              );
            }) &&
            Math.abs(rect.left - sectionBounds.left) < 0.5 &&
            Math.abs(rightEdge - sectionBounds.right) < 0.5 &&
            document.documentElement.scrollWidth <= innerWidth
          );
        }),
      )
      .toBe(true);
    if (width <= 390)
      await expect(section.locator(".trending-grid")).toHaveAttribute(
        "data-columns",
        "2",
      );
    if (width >= 1280)
      await expect(section.locator(".trending-grid")).toHaveAttribute(
        "data-columns",
        "6",
      );
  }
  expect(requests).toHaveLength(requestCount);
  expect(requests[0].variables.input).toMatchObject({ page: 1, pageSize: 12 });
  // Boundaries apply to the content box, independently of viewport breakpoints.
  await section.evaluate((node) => {
    (node as HTMLElement).style.cssText =
      "box-sizing:content-box;width:940px;max-width:none";
  });
  await expect(section.locator(".trending-grid")).toHaveAttribute(
    "data-columns",
    "6",
  );
  // Six cards shrink to 132px before losing a column (6*132+5*12=852).
  for (const [width, columns] of [
    [853, 6],
    [851, 5],
    [1227, 5],
    [1229, 6],
  ]) {
    await section.evaluate((node, width) => {
      (node as HTMLElement).style.width = `${width}px`;
    }, width);
    await expect(section.locator(".trending-grid")).toHaveAttribute(
      "data-columns",
      String(columns),
    );
  }
});

test("the down arrow reveals cached cards then appends the next page without duplicates", async ({
  page,
}) => {
  const requests: any[] = [];
  page.on("request", (r) => {
    if (
      r.url().endsWith("/graphql") &&
      r.method() === "POST" &&
      r.postDataJSON().operationName === "TrendingScenes"
    )
      requests.push(r.postDataJSON().variables.input);
  });
  await page.goto("/discover");
  await expectTwoRows(page);
  const section = page.locator(".trending");
  const columns = Number(
    await section.locator(".trending-grid").getAttribute("data-columns"),
  );
  const more = section.getByRole("button", {
    name: "Load more films",
    exact: true,
  });
  for (let count = columns * 2; count < 18;) {
    await more.click();
    count = Math.min(18, count + columns * 2);
    await expect(section.locator(".trending-card")).toHaveCount(count);
  }
  await expect(more).toHaveCount(0);
  expect(
    await section.locator(".trending-card__identity strong").allTextContents(),
  ).toEqual(films.map((film) => film.code));
  expect(requests.map((input) => input.page)).toEqual([1, 2]);
  await section
    .getByRole("combobox", { name: "Trending source" })
    .selectOption("https://other.example/graphql");
  await expectTwoRows(page);
});

test("load-more failures preserve cards and retry the same page", async ({
  page,
}) => {
  let fail = true;
  const pages: number[] = [];
  await page.route("**/graphql", async (route) => {
    const body = route.request().postDataJSON();
    if (
      body.operationName === "TrendingScenes" &&
      body.variables.input.page === 2
    ) {
      pages.push(2);
      if (fail) {
        fail = false;
        return route.fulfill({
          contentType: "application/json",
          body: JSON.stringify({
            data: null,
            errors: [{ message: "TRENDING_UNAVAILABLE" }],
          }),
        });
      }
    }
    return route.fallback();
  });
  await page.goto("/discover");
  await expectTwoRows(page);
  const section = page.locator(".trending");
  while ((await section.locator(".trending-card").count()) < 12) {
    const before = await section.locator(".trending-card").count();
    await section
      .getByRole("button", { name: "Load more films", exact: true })
      .click();
    await expect
      .poll(() => section.locator(".trending-card").count())
      .toBeGreaterThan(before);
  }
  await section
    .getByRole("button", { name: "Load more films", exact: true })
    .click();
  await expect(section.getByRole("alert")).toHaveText(
    "More films could not be loaded. Please retry.",
  );
  await expect(section.locator(".trending-card")).toHaveCount(12);
  await section.getByRole("button", { name: "Retry", exact: true }).click();
  await expect
    .poll(() => section.locator(".trending-card").count())
    .toBeGreaterThan(12);
  expect(pages).toEqual([2, 2]);
});

test("a new ranking batch restarts from page one instead of appending to old cards", async ({
  page,
}) => {
  let batch = "old-ranking";
  const pages: number[] = [];
  await page.route("**/graphql", async (route) => {
    const body = route.request().postDataJSON();
    if (body.operationName !== "TrendingScenes") return route.fallback();
    const input = body.variables.input;
    pages.push(input.page);
    if (input.page === 2) batch = "new-ranking";
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        data: {
          trendingScenes: {
            __typename: "TrendingSceneConnection",
            batchId: batch,
            page: input.page,
            totalPages: 2,
            totalCount: 18,
            source: {
              __typename: "MatchedStashBox",
              name: "Primary source",
              endpoint,
            },
            items: films
              .slice((input.page - 1) * 12, input.page * 12)
              .map((f) => ({
                ...f,
                __typename: "DiscoveredScene",
                code: batch === "new-ranking" ? `NEW-${f.code}` : f.code,
              })),
          },
        },
      }),
    });
  });
  await page.goto("/discover");
  await expectTwoRows(page);
  const section = page.locator(".trending");
  const more = section.getByRole("button", {
    name: "Load more films",
    exact: true,
  });
  while ((await section.locator(".trending-card").count()) < 12) {
    const before = await section.locator(".trending-card").count();
    await more.click();
    await expect
      .poll(() => section.locator(".trending-card").count())
      .toBeGreaterThan(before);
  }
  await more.click();
  await expect(
    section.locator(".trending-card__identity strong").first(),
  ).toHaveText("NEW-DEMO-101");
  await expectTwoRows(page);
  expect(pages).toEqual([1, 2, 1]);
  while ((await section.locator(".trending-card").count()) < 18) {
    const before = await section.locator(".trending-card").count();
    await more.click();
    await expect
      .poll(() => section.locator(".trending-card").count())
      .toBeGreaterThan(before);
  }
  expect(pages).toEqual([1, 2, 1, 2]);
  await expect(more).toHaveCount(0);
});

test("covers keep their own aspect ratios and actions stay at the upper right", async ({
  page,
}) => {
  const sizes = [
    [600, 400],
    [640, 360],
    [300, 450],
    [400, 400],
  ];
  await page.route("**/test-trending-*.svg", (route) => {
    const index = Number(
      route
        .request()
        .url()
        .match(/trending-(\d+)/)?.[1] ?? 0,
    );
    const [width, height] = sizes[index % sizes.length];
    return route.fulfill({
      contentType: "image/svg+xml",
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#456"/><rect x="1" y="1" width="${width - 2}" height="${height - 2}" fill="none" stroke="#fff"/></svg>`,
    });
  });
  await page.goto("/discover");
  await expectTwoRows(page);
  for (const width of [1440, 390, 320, 768]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect
      .poll(() =>
        page.locator(".trending-card").evaluateAll((cards) =>
          cards.every((card) => {
            const image = card.querySelector<HTMLImageElement>(
              ".trending-card__art img",
            );
            if (!image?.naturalWidth) return false;
            const rect = image.getBoundingClientRect();
            const bounds = card.getBoundingClientRect();
            const action = card
              .querySelector<HTMLElement>(
                ".trending-card__state, .trending-card__action:not(.scene-library-action__play)",
              )!
              .getBoundingClientRect();
            return (
              Math.abs(
                rect.height -
                  (rect.width * image.naturalHeight) / image.naturalWidth,
              ) < 0.5 &&
              action.top - bounds.top >= 4 &&
              action.top - bounds.top <= 6 &&
              bounds.right - action.right >= 4 &&
              bounds.right - action.right <= 6 &&
              card.scrollWidth <= card.clientWidth
            );
          }),
        ),
      )
      .toBe(true);
  }
  await expect(page.locator(".trending-card__footer")).toHaveCount(0);
});

test("sources keep their order and the first source is selected before requesting the ranking", async ({
  page,
}) => {
  const requests: any[] = [];
  let release!: () => void;
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  page.on("request", (request) => {
    if (request.url().endsWith("/graphql") && request.method() === "POST")
      requests.push(request.postDataJSON());
  });
  await page.route("**/graphql", async (route) => {
    if (route.request().postDataJSON().operationName === "TaskFilmSources")
      await ready;
    return route.fallback();
  });
  await page.goto("/discover");
  const section = page.locator(".trending");
  await expect(section.locator(".loading-indicator")).toBeVisible();
  expect(
    requests.some((request) => request.operationName === "TrendingScenes"),
  ).toBe(false);
  release();
  await expectTwoRows(page);
  const source = section.getByRole("combobox", { name: "Trending source" });
  await expect(source).toHaveValue(endpoint);
  await expect(source.locator("option")).toHaveText([
    "Primary source",
    "Other source",
  ]);
  expect(
    requests
      .filter((request) => request.operationName === "TrendingScenes")
      .map((request) => request.variables.input.endpoint),
  ).toEqual([endpoint]);
  await expect(
    section.getByRole("button", { name: "Refresh", exact: true }),
  ).toHaveCount(0);
  expect(
    await section
      .locator(".trending-card__corner")
      .first()
      .evaluate((node) => {
        const style = getComputedStyle(node);
        return (
          style.backgroundColor === "rgba(0, 0, 0, 0)" &&
          style.boxShadow === "none"
        );
      }),
  ).toBe(true);
  const action = section.locator("button.trending-card__action").first();
  await action.hover();
  expect(
    await action.evaluate((node) => {
      const s = getComputedStyle(node);
      return (
        s.backgroundColor === "rgba(0, 0, 0, 0)" &&
        s.borderTopWidth === "0px" &&
        s.boxShadow === "none"
      );
    }),
  ).toBe(true);
});

test.describe("no configured trending sources", () => {
  test.use({ graphqlOverrides: { taskFilmSources: [] } });
  test("an empty source list does not request a ranking", async ({ page }) => {
    const operations: string[] = [];
    page.on("request", (request) => {
      if (request.url().endsWith("/graphql") && request.method() === "POST")
        operations.push(request.postDataJSON().operationName);
    });
    await page.goto("/discover");
    const section = page.locator(".trending");
    await expect(
      section.getByText("No sources are available.", { exact: true }),
    ).toBeVisible();
    await expect(section.getByRole("combobox")).toHaveCount(0);
    expect(operations).not.toContain("TrendingScenes");
  });
});

test("library actions expand left to the actual Stash scene on hover, focus and tap", async ({
  page,
}, info) => {
  await page.goto("/discover");
  const card = page.locator(".trending-card").nth(1);
  const toggle = card.getByRole("button", { name: "In library", exact: true });
  const play = card.locator(".scene-library-action__play");
  const original = await toggle.boundingBox();
  await expect(play).toHaveAttribute(
    "href",
    "https://stash.example/scenes/local-one",
  );
  await expect(play).toBeHidden();
  if (info.project.name === "mobile") await toggle.tap();
  else await toggle.hover();
  await expect
    .poll(async () => (await play.boundingBox())?.width ?? 0)
    .toBe(28);
  const bounds = await toggle.boundingBox();
  const linkBounds = await play.boundingBox();
  expect(Math.abs(linkBounds!.x - original!.x)).toBeLessThan(1);
  expect(Math.abs(bounds!.x - (original!.x - 16))).toBeLessThan(1);
  await expect(toggle).toHaveCSS("opacity", "0");
  await expect(play.locator("svg")).toHaveAttribute("data-icon", "circle-play");
  await page.mouse.move(0, 0);
  await toggle.focus();
  await expect
    .poll(async () => (await play.boundingBox())?.width ?? 0)
    .toBe(28);
  await expect(
    card.getByRole("button", { name: "Download", exact: true }),
  ).toHaveCount(0);
});

test("StashBox search actions reflect library, task, release and review state", async ({
  page,
}) => {
  await page.goto("/discover?q=STATE-TEST");
  const cards = page.locator(".discovery-film");
  await expect(cards).toHaveCount(5);
  await expect(
    cards.nth(0).getByText("In library", { exact: true }),
  ).toBeVisible();
  await expect(
    cards.nth(1).getByRole("link", { name: "View task", exact: true }),
  ).toHaveAttribute("href", "/discover?q=STATE-TEST&task=existing-task");
  await expect(
    cards.nth(2).getByRole("button", { name: "Download", exact: true }),
  ).toHaveCount(0);
  await expect(cards.nth(3).locator('a[href*="review=1"]')).toBeVisible();
  await expect(
    cards.nth(4).getByRole("button", { name: "Create task", exact: true }),
  ).toBeVisible();
});

test("Chinese search cards use labelled actions and fit light and dark layouts", async ({
  page,
}, info) => {
  for (const theme of ["light", "dark"]) {
    await page.addInitScript((theme) => {
      localStorage.setItem("moji:theme", theme);
      localStorage.setItem("moji:locale", "zh-CN");
    }, theme);
    await page.goto("/discover?q=STATE-TEST");
    const dialog = page.getByRole("dialog");
    await expect(dialog.locator(".discovery-film")).toHaveCount(5);
    await expect(
      dialog
        .locator(".discovery-film")
        .last()
        .getByRole("button", { name: "创建任务", exact: true }),
    ).toBeVisible();
    await expect(dialog.locator(".trending-card__action")).toHaveCount(0);
    expect(
      await dialog.evaluate(
        (element) => element.scrollWidth <= element.clientWidth,
      ),
    ).toBe(true);
    await preview(page, `stashbox-${theme}`, info.project.name);
  }
});

test("Chinese resource entry uses a wider form and keeps resource-only boundaries", async ({
  page,
}, info) => {
  await page.goto("/discover");
  await page
    .getByRole("button", { name: "从资源链接创建任务", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "从资源链接创建任务",
    exact: true,
  });
  await expect(
    dialog.getByLabel("磁力或种子链接", { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "匹配影片", exact: true }),
  ).toBeDisabled();
  await expect(dialog.getByLabel("影片关键词", { exact: true })).toHaveCount(0);
  const bounds = await dialog.boundingBox();
  expect(bounds!.width).toBeGreaterThan(
    info.project.name === "desktop" ? 600 : 300,
  );
  expect(
    await dialog.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
  await preview(page, "resource-entry", info.project.name);
});
