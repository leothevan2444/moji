import { expect } from "@playwright/test";
import { test, torrentSearchSnapshot, searchCandidate } from "./fixtures";
const film = {
  endpoint: "https://metadata.example/graphql",
  sceneId: "demo-film",
  code: "DEMO-101",
  title: "Synthetic preview film",
  date: "2026-01-01",
  studio: "Demo",
  performers: [],
  imageUrl: "",
  url: "",
  confirmationDigest: "confirmed",
};
const names = ["Alpha", "Beta", "Gamma"];
const rows = Array.from({ length: 24 }, (_, i) => ({
  ...searchCandidate,
  id: `candidate-${i}`,
  instanceId: names[i % 3],
  instanceName: names[i % 3],
  title: `DEMO-101 resource ${i}`,
}));
test.use({
  graphqlOverrides: {
    taskFilmSources: [{ name: "Primary", endpoint: film.endpoint }],
    taskFilmCandidates: [film],
    taskFilm: film,
    torrentSearch: ({
      id,
      offset = 0,
      limit = 10,
      instanceIds = [],
    }: {
      id: string;
      offset: number;
      limit: number;
      instanceIds: string[];
    }) => {
      const filtered = rows.filter(
        (row) => !instanceIds.length || instanceIds.includes(row.instanceId),
      );
      return {
        ...torrentSearchSnapshot,
        id,
        offset,
        limit,
        filterInstanceIds: [...instanceIds].sort(),
        total: filtered.length,
        candidates: filtered.slice(offset, offset + limit),
        sites: names.map((name) => ({
          ...torrentSearchSnapshot.sites[0],
          instanceId: name,
          name,
          candidateCount: 8,
          results: 8,
        })),
      };
    },
    previewTorrentSelection: ({
      input,
    }: {
      input: {
        searchId: string;
        offset: number;
        limit: number;
        instanceIds?: string[];
      };
    }) => {
      const filtered = rows.filter(
        (row, index) =>
          index % 2 === 0 &&
          (!input.instanceIds?.length ||
            input.instanceIds.includes(row.instanceId)),
      );
      return {
        searchId: input.searchId,
        searchRevision: 1,
        partial: false,
        total: filtered.length,
        offset: input.offset,
        limit: input.limit,
        candidates: filtered.slice(input.offset, input.offset + input.limit),
        evaluations: [],
      };
    },
  },
});
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("moji:locale", "en"));
});

test("multi-site filtering preserves the run, filters before paging and combines with preview", async ({
  page,
}) => {
  const starts: string[] = [];
  page.on("request", (request) => {
    if (
      request.url().endsWith("/graphql") &&
      request.method() === "POST" &&
      request.postDataJSON().operationName === "StartTorrentSearch"
    )
      starts.push("start");
  });
  await page.goto("/discover?source=indexers&q=DEMO-101&run=search-one");
  const cards = page.locator(".discovery-resource");
  await expect(cards).toHaveCount(10);
  const trigger = page.getByRole("button", {
    name: "Indexer filters",
    exact: true,
  });
  await trigger.click();
  const menu = page.getByRole("group", {
    name: "Indexer filters",
    exact: true,
  });
  await menu.getByRole("checkbox", { name: /^Alpha/ }).click();
  await expect(menu.getByRole("checkbox", { name: /^Alpha/ })).toBeChecked();
  await menu.getByRole("checkbox", { name: /^Gamma/ }).click();
  await expect(menu.getByRole("checkbox", { name: /^Gamma/ })).toBeChecked();
  await expect(page.locator(".discovery-toolbar__page-summary")).toContainText(
    "16",
  );
  await expect(cards).toHaveCount(10);
  await expect(page).toHaveURL(/run=search-one/);
  expect(
    await cards.evaluateAll((nodes) =>
      nodes.every((node) => !node.textContent?.includes("Beta")),
    ),
  ).toBe(true);
  await page.locator(".discovery-toolbar__page-btn").last().click();
  await expect(cards).toHaveCount(6);
  await page.getByRole("button", { name: "Choose film", exact: true }).click();
  const picker = page.getByRole("dialog", {
    name: "Choose preview film",
    exact: true,
  });
  await picker
    .getByRole("button", { name: "Search films", exact: true })
    .click();
  await picker
    .getByRole("button", { name: /DEMO-101 · Synthetic preview film/ })
    .click();
  const toggle = page.getByRole("button", {
    name: "Rule preview",
    exact: true,
  });
  await toggle.scrollIntoViewIfNeeded();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(toggle).toHaveClass(/is-active/);
  await expect(cards).toHaveCount(8);
  await trigger.scrollIntoViewIfNeeded();await trigger.click();
  await menu.getByRole("checkbox",{name:/^Beta/}).click();
  await expect(menu.getByRole("checkbox",{name:/^Beta/})).toBeChecked();
  await expect(toggle).toHaveAttribute("aria-pressed","true");
  await expect(page.locator(".discovery-toolbar__page-summary")).toContainText("12");
  await toggle.scrollIntoViewIfNeeded();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(cards).toHaveCount(10);
  await trigger.scrollIntoViewIfNeeded();
  await trigger.click();
  await menu.getByRole("checkbox", { name: "All sites", exact: true }).click();
  await expect(page.locator(".discovery-toolbar__page-summary")).toContainText(
    "24",
  );
  await expect(cards).toHaveCount(10);
  expect(starts).toEqual([]);
  const filters = await trigger.boundingBox(),
    preview = await toggle.boundingBox();
  expect(
    Math.abs(
      filters!.y + filters!.height / 2 - (preview!.y + preview!.height / 2),
    ),
  ).toBeLessThan(2);
});

test("resource confirmation displays the provided URL and requires no checkbox", async ({
  page,
}, info) => {
  await page.goto("/discover");
  await page
    .getByRole("button", { name: "Create from resource link", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Create from resource link",
    exact: true,
  });
  const link =
    "magnet:?xt=urn:btih:0123456789012345678901234567890123456789&dn=DEMO-101";
  await dialog.getByLabel(/Magnet or torrent URL/).fill(link);
  await dialog.getByRole("button", { name: "Match film", exact: true }).click();
  await dialog
    .getByRole("button", { name: /DEMO-101 · Synthetic preview film/ })
    .click();
  await expect(
    dialog.locator(".film-confirmation__provided-link code"),
  ).toHaveText(link);
  await expect(dialog.getByRole("checkbox")).toHaveCount(0);
  await expect(
    dialog.getByRole("button", { name: "Create task", exact: true }),
  ).toBeEnabled();
  await expect(dialog.locator(".film-confirmation__resource")).toHaveCount(0);
  expect(
    await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth),
  ).toBe(true);
  await dialog.screenshot({
    path: info.outputPath("resource-link-confirmation.png"),
  });
});
