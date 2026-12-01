import { expect } from "@playwright/test";
import { test } from "./fixtures";
const performer = {
  id: "refresh-actor",
  name: "Refresh actor",
  aliasList: [],
  favorite: false,
  imagePath: null,
  sceneCount: 1,
  subscribed: false,
};
const profile = {
  performer,
  disambiguation: null,
  birthdate: null,
  ethnicity: null,
  country: null,
  eyeColor: null,
  heightCm: null,
  rating100: null,
  urls: [],
  matchedStashBox: null,
  totalSceneCount: 1,
  stashSceneCount: 0,
  stashBoxSceneCount: 1,
  dedupedSceneCount: 1,
  activeTaskCount: 0,
  sceneStatsComplete: true,
  sceneStatsStale: false,
};
const scene = {
  key: "refresh-scene",
  primarySource: "STASHBOX",
  sourceSceneId: "scene",
  title: "Retained film",
  code: "REFRESH-123",
  date: "2026-01-01",
  studioName: "Example",
  performerCount: 1,
  tagCount: 0,
  performers: [],
  tags: [],
  imageUrl: null,
  url: null,
  inLibrary: false,
  matchedStashSceneId: null,
  hasStashSource: false,
  hasStashBoxSource: true,
  stashBoxSceneId: "scene",
  stashBoxEndpoint: "https://example.test/graphql",
  sourceLabels: ["StashBox"],
  stashIds: [],
  mojiTask: null,
  upcomingState: null,
  reviewStatus: null,
};
let reads = 0;
let summaryReads = 0;
test.use({
  graphqlOverrides: {
    stashPerformerProfile: profile,
    stashPerformerDetail: () => {
      summaryReads++;
      return profile;
    },
    stashPerformerScenes: ({ input }: { input: { search?: string } }) => ({
      items: input.search ? [] : [scene],
      page: 1,
      pageSize: 24,
      totalCount: input.search ? 0 : 1,
      totalPages: 1,
      hasPrevPage: false,
      hasNextPage: false,
      stashSceneCount: 0,
      stashBoxCount: 1,
      dedupedCount: 1,
      totalCountExact: true,
      stashBoxRemoteCount: 1,
      stashBoxLoadedCount: 1,
      cacheComplete: true,
      cacheStale: reads++ === 0,
    }),
  },
});
test.beforeEach(() => {
  reads = 0;
  summaryReads = 0;
});
test("background cache calibration keeps cards, while changing the search shows loading", async ({
  page,
}) => {
  let hold = false,
    pending = false,
    searchPending = false;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/graphql", async (route) => {
    const body = route.request().postDataJSON();
    if (hold && body.query?.includes("stashPerformerScenes")) {
      pending = true;
      if (body.variables?.input?.search === "new") searchPending = true;
      await gate;
    }
    await route.fallback();
  });
  await page.goto("/performers/refresh-actor");
  const cards = page.locator(".performer-scene-card");
  await expect(cards).toHaveCount(1);
  const original = await cards.elementHandle();
  await expect.poll(() => summaryReads).toBeGreaterThan(0);
  const initialSummaryReads = summaryReads;
  hold = true;
  try {
    await expect.poll(() => pending).toBe(true);
    expect(summaryReads).toBe(initialSummaryReads);
    await expect(cards).toHaveCount(1);
    expect(await original!.evaluate((node) => node.isConnected)).toBe(true);
    await expect(page.getByText("Updating…", { exact: true })).toHaveCount(0);
    await expect(
      page.getByRole("status", { name: "Loading performer information…" }),
    ).toHaveCount(0);
    const search = page.locator(".workspace-toolbar__search:visible").first();
    await search.fill("new");
    await expect.poll(() => searchPending).toBe(true);
    await expect(cards).toHaveCount(0);
    await expect(
      page.getByRole("status", { name: "Loading performer information…" }),
    ).toBeVisible();
  } finally {
    hold = false;
    release();
  }
  await expect(
    page.getByRole("status", { name: "Loading performer information…" }),
  ).toHaveCount(0);
  await expect(
    page.getByText("No matching scenes", { exact: true }),
  ).toBeVisible();
});
