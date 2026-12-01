import { expect } from "@playwright/test";
import { test, homeOverview, serviceStatusSnapshot } from "./fixtures";

test.use({ graphqlOverrides: {
  tasks: homeOverview.activeTasks,
  performerWorkspace: {
    filterCounts: {total:1,subscribed:0,favorite:0,review:0,error:0}, activities: [], subscribedPerformers: [],
    performers: { items: [{id:"loading-actor", name:"Example actor", aliasList:[], favorite:false, imagePath:null, sceneCount:3, subscribed:false}], page:1, pageSize:24, totalCount:1, totalPages:1, hasPrevPage:false, hasNextPage:false },
  },
} });

for (const scenario of [
  { name: "tasks", url: "/tasks", field: "taskPage", cards: ".task-card" },
  {
    name: "performers",
    url: "/performers",
    field: "performerWorkspace",
    cards: ".profile-card",
  },
  {
    name: "download reviews",
    url: "/?review=1",
    field: "releaseReviews",
    cards: ".release-review__item",
  },
]) {
  test(`${scenario.name} replaces previous results during a pending search`, async ({
    page,
  }) => {
    let hold = false;
    let pending = false;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/graphql", async (route) => {
      const body = route.request().postDataJSON();
      if (hold && body.query?.includes(scenario.field)) {
        pending = true;
        await gate;
      }
      await route.fallback();
    });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto(scenario.url);
    await expect(page.locator(scenario.cards).first()).toBeVisible();
    hold = true;
    const search = page.locator(".workspace-toolbar__search:visible").first();
    try {
      await search.fill("new search");
      await expect.poll(() => pending).toBe(true);
      await expect(page.locator(scenario.cards)).toHaveCount(0);
      await expect(
        page.getByRole("status", { name: /Loading/ }).first(),
      ).toBeVisible();
      await expect(page.getByRole("status", { name: /Loading/ }).first().locator("svg.fa-spin[data-icon=spinner]")).toBeVisible();
      await expect(page.getByRole("status", { name: /Loading/ }).first().locator("svg.fa-spin")).toHaveCSS("animation-name", "fa-spin");
      await expect(page.getByRole("status", {name:/Loading/}).first().locator("svg.fa-spin")).toHaveCSS("font-size", "56px");
      await expect(page.getByRole("status", {name:/Loading/}).first().locator(".loading-indicator__label-hidden")).toHaveCSS("clip-path", "inset(50%)");
      await expect(search).toHaveValue("new search");
    } finally {
      hold = false;
      release();
    }
    await expect(page.getByRole("status", { name: /Loading/ })).toHaveCount(0);
    await expect(search).toHaveValue("new search");
  });
}

for (const scenario of [
  {name:"tasks",url:"/tasks",field:"taskPage",cards:".task-card",heading:".filter-count-heading--tasks"},
  {name:"performers",url:"/performers",field:"performerWorkspace",cards:".profile-card",heading:".filter-count-heading--performers"},
]) {
  test(`${scenario.name} type filters keep counts while results load`, async ({page}) => {
    let hold = false, waiting = false;
    let release!: () => void;
    const gate = new Promise<void>(resolve => {release = resolve;});
    await page.route("**/graphql", async route => {
      if (hold && route.request().postDataJSON().query?.includes(scenario.field)) {
        waiting = true;
        await gate;
      }
      await route.fallback();
    });
    await page.goto(scenario.url);
    await expect(page.locator(scenario.cards).first()).toBeVisible();
    const group = page.locator(`${scenario.heading} [role=toolbar]`);
    const counts = await group.locator(".filter-count__number").allTextContents();
    hold = true;
    try {
      await group.getByRole("button").nth(1).click();
      await expect.poll(() => waiting).toBe(true);
      await expect(group).not.toHaveAttribute("aria-busy", "true");
      await expect(group.locator(".filter-count__number")).toHaveText(counts);
      await expect(group.getByRole("button").nth(1)).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator(".performer-workspace > .loading-indicator:has(~ .workspace-toolbar)")).toHaveCount(0);
      await expect(page.getByRole("status", {name:/Loading/}).first().locator("svg[data-icon=spinner]")).toBeVisible();
    } finally {hold = false; release();}
    await expect(page.getByRole("status", {name:/Loading/})).toHaveCount(0);
  });
}


test("Home panels use shimmer instead of spinners and respect reduced motion", async ({page}) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => {release = resolve;});
  await page.route("**/graphql", async route => {
    if (route.request().postDataJSON().query?.includes("query HomePageDocument")) await gate;
    await route.fallback();
  });
  await page.emulateMedia({reducedMotion:"no-preference"});
  try {
    await page.goto("/");
    const loading = page.locator(".home-panel .loading-indicator--shimmer").first();
    await expect(loading).toBeVisible();
    await expect(page.locator(".home-panel svg[data-icon=spinner]")).toHaveCount(0);
    const sheen = loading.locator(".data-loading");
    await expect.poll(() => sheen.evaluate(node => getComputedStyle(node,"::after").animationName)).toBe("loading-sheen");
    await page.emulateMedia({reducedMotion:"reduce"});
    await expect.poll(() => sheen.evaluate(node => getComputedStyle(node,"::after").animationName)).toBe("none");
  } finally {release();}
  await expect(page.locator(".home-panel .loading-indicator--shimmer")).toHaveCount(0);
});


test("discovery search uses a flowing button without a small spinner", async ({page}) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => {release = resolve;});
  await page.route("**/graphql", async route => {
    if (route.request().postDataJSON().query?.includes("query DiscoverScenesDocument")) await gate;
    await route.fallback();
  });
  await page.emulateMedia({reducedMotion:"no-preference"});
  try {
    await page.goto("/discover");
    await page.locator(".discovery-shell input").fill("TEST-123");
    await page.locator(".discovery-shell__submit").click();
    const button = page.locator(".discovery-shell__submit");
    await expect(button).toHaveAttribute("aria-busy", "true");
    await expect(button.locator("svg")).toBeVisible();
    await expect(page.locator(".discovery-shell__submit-spinner")).toHaveCount(0);
    await expect.poll(() => button.evaluate(node => getComputedStyle(node,"::after").animationName)).toBe("loading-sheen");
  } finally {release();}
  await expect(page.locator(".discovery-shell__submit")).toHaveAttribute("aria-busy", "false");
});

test.describe("metadata source initial loading", () => {
  test.use({graphqlOverrides:{settingsStatus:{...serviceStatusSnapshot,stashBox:{...serviceStatusSnapshot.stashBox,stashBoxesLoaded:false}}}});
  test("uses a compact section shimmer with an accessible label", async ({page}) => {
    await page.goto("/settings/stash?panel=metadata");
    const loading = page.locator(".stashbox-source .loading-indicator");
    await expect(loading).toBeVisible();
    await expect(loading).toHaveAttribute("aria-label", /Loading/);
    await expect(loading).toHaveCSS("min-height", "64px");
    await expect(loading.locator(".loading-indicator__shimmer")).toBeVisible();
    await expect(page.locator(".stashbox-source__spinner, .stashbox-source svg[data-icon=spinner]")).toHaveCount(0);
    await expect(loading.locator(".loading-indicator__label-hidden")).toHaveCSS("clip-path", "inset(50%)");
  });
});
