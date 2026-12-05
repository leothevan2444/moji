import { expect, type Locator } from "@playwright/test";
import { test, homeOverview } from "./fixtures";
const film = {
  endpoint: "https://metadata.example/graphql",
  sceneId: "scroll-film",
  code: "DEMO-101",
  title: "Synthetic film for drawer scrolling",
  date: "2026-01-01",
  studio: "Demo",
  performers: Array.from(
    { length: 65 },
    (_, i) => `Synthetic performer ${i + 1}`,
  ),
  imageUrl: "",
  url: "",
  confirmationDigest: "confirmed",
};
const release = {
  key: "upcoming-scroll",
  code: film.code,
  title: film.title,
  date: "2026-12-20",
  imageUrl: "",
  sourceUrl: "",
  state: "WAITING",
  decision: "QUEUED",
  errorCode: "",
  metadataCheckedAt: "2026-12-01T00:00:00Z",
  performers: [],
};
test.use({
  graphqlOverrides: {
    taskFilmSources: [{ name: "Primary", endpoint: film.endpoint }],
    taskFilmCandidates: [film],
    taskFilm: film,
    upcomingReleases: {
      items: [release],
      performers: [],
      totalCount: 1,
      page: 1,
      pageSize: 24,
      totalPages: 1,
      subscribedCount: 1,
      timezone: "UTC",
      today: "2026-12-05",
    },
  },
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("moji:locale", "en"));
});
async function shellScrolls(dialog: Locator) {
  const viewport = dialog.locator(":scope > .drawer__viewport"),
    body = viewport.locator(":scope > .drawer-body"),
    head = dialog.locator(":scope > .drawer__head"),
    footer = dialog.locator(":scope > .drawer__footer");
  // A deterministic large child tests the real shared shell independently of catalog size.
  await body.evaluate((node) => {
    const fixture = document.createElement("div");
    fixture.style.height = "1800px";
    fixture.style.paddingTop = "1740px";
    const end = document.createElement("button");
    end.textContent = "Scroll end control";
    fixture.append(end);
    node.append(fixture);
  });
  await expect
    .poll(() =>
      viewport.evaluate((node) => node.scrollHeight > node.clientHeight),
    )
    .toBe(true);
  const frame = await dialog.boundingBox(),
    scroll = await viewport.boundingBox();
  expect(
    Math.abs(frame!.x + frame!.width - (scroll!.x + scroll!.width)),
  ).toBeLessThanOrEqual(2);
  expect(scroll!.x - frame!.x).toBeLessThanOrEqual(2);
  await expect(body).toHaveCSS("overflow-y", "visible");
  const headBefore = await head.boundingBox(),
    footerBefore = (await footer.count()) ? await footer.boundingBox() : null;
  await viewport.hover();
  await dialog.page().mouse.wheel(0, 500);
  await expect
    .poll(() => viewport.evaluate((node) => node.scrollTop))
    .toBeGreaterThan(100);
  expect(await body.evaluate((node) => node.scrollTop)).toBe(0);
  expect(Math.abs((await head.boundingBox())!.y - headBefore!.y)).toBeLessThan(
    1,
  );
  if (footerBefore)
    expect(
      Math.abs((await footer.boundingBox())!.y - footerBefore.y),
    ).toBeLessThan(1);
  await body
    .getByRole("button", { name: "Scroll end control", exact: true })
    .focus();
  await expect(
    body.getByRole("button", { name: "Scroll end control", exact: true }),
  ).toBeInViewport();
  expect(
    await dialog.evaluate((node) => node.scrollHeight <= node.clientHeight + 1),
  ).toBe(true);
}
for (const theme of ["light", "dark"] as const) {
  for (const variant of ["modal", "task", "confirm", "media"] as const) {
    test(`${variant} uses the shared edge scrollport in ${theme}`, async ({
      page,
    }, info) => {
      await page.addInitScript(
        (theme) => localStorage.setItem("moji:theme", theme),
        theme,
      );
      let dialog: Locator;
      if (variant === "modal") {
        await page.goto("/");
        await page
          .locator(".masthead")
          .getByRole("button", { name: "Help", exact: true })
          .click();
        dialog = page.locator(".drawer--modal");
      } else if (variant === "task") {
        await page.goto(`/tasks/${homeOverview.activeTasks[0].id}`);
        dialog = page.locator(".drawer--task");
      } else if (variant === "confirm") {
        await page.goto("/discover");
        await page
          .getByRole("button", {
            name: "Create from resource link",
            exact: true,
          })
          .click();
        dialog = page.locator(".drawer--confirm");
        await dialog
          .getByLabel(/Magnet or torrent URL/)
          .fill(
            "magnet:?xt=urn:btih:0123456789012345678901234567890123456789&dn=DEMO-101",
          );
        await dialog
          .getByRole("button", { name: "Match film", exact: true })
          .click();
        await dialog
          .getByRole("button", { name: /DEMO-101 · Synthetic film/ })
          .click();
        await expect(dialog.locator(".drawer__footer")).toBeVisible();
      } else {
        await page.goto("/?upcoming=1");
        await page.locator(".upcoming-card__open").click();
        dialog = page.locator(".drawer--media");
      }
      await expect(dialog).toBeVisible();
      if (theme === "dark")
        await page.evaluate(() => (document.documentElement.dir = "rtl"));
      await shellScrolls(dialog);
      await expect(dialog.locator(":scope > .drawer__viewport")).toHaveCSS(
        "direction",
        "ltr",
      );
      if (theme === "dark")
        await expect(dialog.locator(".drawer-body")).toHaveCSS(
          "direction",
          "rtl",
        );
      await dialog.screenshot({
        path: info.outputPath(`drawer-${variant}-${theme}.png`),
      });
    });
  }
}
