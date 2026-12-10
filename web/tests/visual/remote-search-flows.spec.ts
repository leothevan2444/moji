import { expect } from "@playwright/test";
import { test, homeOverview } from "./fixtures";
const endpoint = "https://metadata.example/graphql";
const film = {
  endpoint,
  sceneId: "scene-0",
  code: "DEMO-101",
  title: "Synthetic confirmation film",
  date: "2026-01-01",
  studio: "Synthetic studio",
  performers: ["Synthetic actor"],
  imageUrl: "",
  url: "",
  durationSeconds: 7200,
  confirmationDigest: "confirmed",
};
const scenes = Array.from({ length: 5 }, (_, i) => ({
  key: `stashbox-search:scene-${i}`,
  sceneId: `scene-${i}`,
  stashBoxEndpoint: endpoint,
  stashBoxName: "Primary",
  title: `Synthetic remote film ${i}`,
  code: `DEMO-${101 + i}`,
  date: "2026-01-01",
  studioName: "Synthetic studio",
  performerNames: ["Synthetic actor"],
  imageUrl: null,
  url: "https://example.test/scene",
  durationSeconds: 7200,
  derivedQuery: `DEMO-${101 + i}`,
  taskId: i === 1 ? "MOJI-101" : null,
  inLibrary: i === 2,
  stashSceneUrl: i === 2 ? "https://stash.example/scenes/1" : null,
  upcomingState: i === 3 ? "WAITING" : null,
  reviewStatus: i === 4 ? "PENDING" : null,
}));
test.use({
  graphqlOverrides: {
    discoverScenes: ({ input }: { input: { query: string } }) => ({
      items: scenes,
      usedStashBox: null,
      fallbackCount: 0,
      searchedQuery: input.query,
    }),
    taskFilmSources: [{ name: "Primary", endpoint }],
    taskFilmCandidates: [film],
    taskFilm: film,
    createFilmTask: () => ({
      id: "confirmed-task",
      code: film.code,
      stage: "DOWNLOADING",
      stageStatus: "PENDING",
    }),
    task: ({ id }: { id: string }) => ({
      ...homeOverview.activeTasks[0],
      id,
      code: id === "confirmed-task" ? film.code : id,
      film,
    }),
  },
});
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("moji:locale", "en"));
});
const home =
  "/?search=Local&search.remote.source=stashbox&search.remote.q=Remote";
for (const [name, url] of [
  ["Home", home],
  ["Discover", "/discover?q=Remote"],
]) {
  test(`${name} reuses the same film states and confirmation window`, async ({
    page,
  }) => {
    await page.goto(url);
    const remote = page.getByRole("dialog", {
      name: "StashBox search results",
      exact: true,
    });
    await expect(remote.locator(".discovery-film")).toHaveCount(5);
    await expect(
      remote
        .locator(".discovery-film")
        .nth(1)
        .getByRole("link", { name: "View task" }),
    ).toBeVisible();
    await expect(
      remote
        .locator(".discovery-film")
        .nth(2)
        .getByRole("link", { name: "Open in Stash" }),
    ).toHaveAttribute("href", "https://stash.example/scenes/1");
    await expect(
      remote
        .locator(".discovery-film")
        .nth(3)
        .getByRole("button", { name: "Create task" }),
    ).toHaveCount(0);
    await remote
      .locator(".discovery-film")
      .first()
      .getByRole("button", { name: "Create task" })
      .click();
    const confirm = page.getByRole("dialog", {
      name: "Create task",
      exact: true,
    });
    await expect(confirm).toBeVisible();
    await expect(
      confirm.getByRole("heading", { name: /Synthetic confirmation film/ }),
    ).toBeVisible();
    await expect(remote).toHaveAttribute("inert", "");
    expect(new URL(page.url()).pathname).toBe(
      name === "Home" ? "/" : "/discover",
    );
    if (name === "Home") {
      let creations = 0;
      page.on("request", (request) => {
        if (
          request.url().endsWith("/graphql") &&
          request.method() === "POST" &&
          request.postDataJSON().operationName === "CreateFilmTask"
        )
          creations++;
      });
      await confirm
        .getByRole("button", { name: "Create task", exact: true })
        .click();
      await expect(page).toHaveURL(/[?&]task=confirmed-task(?:&|$)/);
      expect(creations).toBe(1);
      await page
        .getByRole("dialog", { name: film.code, exact: true })
        .getByRole("button", { name: "Close", exact: true })
        .click();
      await expect(page).toHaveURL(
        (url) =>
          url.pathname === "/" &&
          url.searchParams.get("search.remote.q") === "Remote",
      );
      await expect(
        page.getByRole("dialog", {
          name: "StashBox search results",
          exact: true,
        }),
      ).toBeVisible();
    } else {
      await page.keyboard.press("Escape");
      await expect(confirm).toHaveCount(0);
      await expect(remote).not.toHaveAttribute("inert", "");
    }
  });
}
test("Home review actions open above both search windows and close back to the remote results", async ({
  page,
}) => {
  await page.goto(home);
  const remote = page.getByRole("dialog", {
    name: "StashBox search results",
    exact: true,
  });
  await remote
    .locator(".discovery-film")
    .nth(4)
    .getByRole("link")
    .first()
    .click();
  const review = page.locator(".drawer--review-workbench");
  await expect(review).toBeVisible();
  await expect(remote).toHaveAttribute("inert", "");
  await page.keyboard.press("Escape");
  await expect(page.locator(".drawer--review-film")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(review).toHaveCount(0);
  await expect(remote).not.toHaveAttribute("inert", "");
  expect(new URL(page.url()).pathname).toBe("/");
  expect(new URL(page.url()).searchParams.get("search.remote.q")).toBe(
    "Remote",
  );
});
test("an existing task in remote results returns to the same Home overlay", async ({
  page,
}) => {
  await page.goto(home);
  const remote = page.getByRole("dialog", {
    name: "StashBox search results",
    exact: true,
  });
  await remote
    .locator(".discovery-film")
    .nth(1)
    .getByRole("link", { name: "View task" })
    .click();
  await expect(page).toHaveURL(/[?&]task=MOJI-101(?:&|$)/);
  const task = page.getByRole("dialog", { name: "MOJI-101", exact: true });
  await task.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === "/" &&
      url.searchParams.get("search.remote.q") === "Remote",
  );
  await expect(
    page.getByRole("dialog", { name: "StashBox search results", exact: true }),
  ).toBeVisible();
});
test("an indexer extension uses the draft and opens resource confirmation without leaving Home", async ({
  page,
}) => {
  const keywords: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/graphql") && request.method() === "POST") {
      const body = request.postDataJSON();
      if (body.operationName === "StartTorrentSearch")
        keywords.push(body.variables.input.keywords);
    }
  });
  await page.goto("/?search=Local");
  const local = page.getByRole("dialog", { name: "Search · Local" });
  await local
    .getByRole("textbox", { name: "Search keywords" })
    .fill("Resource draft");
  await local.getByRole("button", { name: "Search in indexers" }).click();
  const remote = page.getByRole("dialog", {
    name: "Resource search results",
    exact: true,
  });
  await expect(remote).toBeVisible();
  expect(keywords).toEqual(["Resource draft"]);
  await remote
    .getByRole("button", { name: "Create task", exact: true })
    .click();
  const confirm = page.getByRole("dialog", {
    name: "Create task",
    exact: true,
  });
  await expect(confirm).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/");
  await page.keyboard.press("Escape");
  await expect(confirm).toHaveCount(0);
  await expect(remote).not.toHaveAttribute("inert", "");
});

test("shared search windows keep the same layout from either entry", async ({
  page,
}, testInfo) => {
  const layouts = [];
  for (const [host, url] of [
    ["home", home],
    ["discover", "/discover?q=Remote"],
  ]) {
    await page.goto(url);
    const dialog = page.getByRole("dialog", {
      name: "StashBox search results",
      exact: true,
    });
    await expect(dialog.locator(".discovery-film")).toHaveCount(5);
    layouts.push(
      await dialog.evaluate((element) => {
        const read = (selector: string) => {
          const node = element.querySelector(selector)!;
          const style = getComputedStyle(node);
          const rect = node.getBoundingClientRect();
          return {
            width: rect.width,
            height: rect.height,
            fontSize: style.fontSize,
            display: style.display,
            padding: style.padding,
            gap: style.gap,
          };
        };
        return [
          read(".discovery-toolbar"),
          read(".discovery-films"),
          read(".discovery-film"),
          read(".discovery-film__title"),
          read(".discovery-film__footer"),
        ];
      }),
    );
    await dialog.screenshot({
      path: testInfo.outputPath(`${host}-remote.png`),
    });
  }
  expect(layouts[0]).toEqual(layouts[1]);
});

test("indexer search layout is independent of its entry page", async ({
  page,
}, testInfo) => {
  const layouts = [];
  for (const [host, url] of [
    [
      "home",
      "/?search=Local&search.remote.source=indexers&search.remote.q=Remote&search.remote.run=search-one",
    ],
    ["discover", "/discover?source=indexers&q=Remote&run=search-one"],
  ]) {
    await page.goto(url);
    const dialog = page.getByRole("dialog", {
      name: "Resource search results",
      exact: true,
    });
    await expect(dialog.locator(".discovery-resource")).toHaveCount(1);
    layouts.push(
      await dialog.evaluate((element) => {
        return [
          ".discovery-search-controls",
          ".discovery-toolbar",
          ".discovery-resource",
          ".sourcing-candidate__copy",
        ].map((selector) => {
          const node = element.querySelector(selector)!;
          const style = getComputedStyle(node);
          const rect = node.getBoundingClientRect();
          return {
            width: rect.width,
            height: rect.height,
            fontSize: style.fontSize,
            display: style.display,
            padding: style.padding,
            gap: style.gap,
          };
        });
      }),
    );
    await dialog.screenshot({
      path: testInfo.outputPath(`${host}-indexers.png`),
    });
  }
  expect(layouts[0]).toEqual(layouts[1]);
});
