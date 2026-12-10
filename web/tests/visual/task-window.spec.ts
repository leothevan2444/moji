import { expect } from "@playwright/test";
import { test, homeOverview } from "./fixtures";

const actor = { id: "p1", name: "Example performer", aliasList: [], favorite: false, imagePath: null, sceneCount: 0, subscribed: false };
const profile = { performer: actor, disambiguation: null, birthdate: null, ethnicity: null, country: null, eyeColor: null, heightCm: null, rating100: null, urls: [], matchedStashBox: null, totalSceneCount: 0, stashSceneCount: 0, stashBoxSceneCount: 0, dedupedSceneCount: 0, activeTaskCount: 0, sceneStatsComplete: true, sceneStatsStale: false };
const task = { ...homeOverview.attentionTasks[2], id: "window-task", code: "DEMO-010", stashSceneIds: [], stashSceneId: null };
test.use({ graphqlOverrides: {
  tasks: [task],
  stashPerformerProfile: profile,
  stashPerformerDetail: profile,
  stashPerformerScenes: { items: [], page: 1, pageSize: 24, totalCount: 0, totalPages: 1, hasPrevPage: false, hasNextPage: false, stashSceneCount: 0, stashBoxCount: 0, dedupedCount: 0, totalCountExact: true, stashBoxRemoteCount: 0, stashBoxLoadedCount: 0, cacheComplete: true, cacheUpdatedAt: null, cacheStale: false },
  task: () => task,
  taskStashScenes: [],
  restartTaskSourcing: () => ({ ...task, stage: "SOURCING", stageStatus: "PENDING" }),
} });
for (const source of ["/?search=kept", "/tasks?status=failed", "/performers?q=kept", "/performers/p1?sceneQ=kept", "/discover?q=kept"]) {
  test(`same task operations on ${source}`, async ({ page }) => {
    await page.goto(`${source}&task=${task.id}`);
    const window = page.getByRole("dialog", { name: task.code, exact: true });
    await expect(window.locator(".task-detail-actions")).toBeVisible();
    await expect(window.getByRole("button", { name: "Reselect torrent", exact: true })).toBeVisible();
    await expect(window.locator(".task-detail-actions__delete")).toBeVisible();
    await expect(window.getByRole("link", { name: "View in task center" })).toHaveCount(0);
    const original = new URL(`http://moji.invalid${source}`);
    expect(new URL(page.url()).pathname).toBe(original.pathname);
    await window.getByRole("button", { name: "Reselect torrent", exact: true }).click();
    const confirm = page.getByRole("dialog", { name: "Reselect torrent and start over?", exact: true });
    await expect(confirm.getByRole("button", { name: "Delete files and reselect torrent" })).toBeVisible();
    await confirm.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(window).toBeVisible();
    await window.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page).toHaveURL(url => url.pathname === original.pathname && url.search === original.search);
    await expect(page.locator(".task-detail-overview")).toHaveCount(0);
  });
}
test("reselection from a performer window stays on the performer page", async ({ page }) => {
  await page.goto(`/performers/p1?sceneQ=kept&task=${task.id}`);
  const window = page.getByRole("dialog", { name: task.code, exact: true });
  await window.getByRole("button", { name: "Reselect torrent", exact: true }).click();
  await page.getByRole("button", { name: "Delete files and reselect torrent", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Reselect torrent and start over?", exact: true })).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe("/performers/p1");
  expect(new URL(page.url()).searchParams.get("sceneQ")).toBe("kept");
  await expect(window).toBeVisible();
});
