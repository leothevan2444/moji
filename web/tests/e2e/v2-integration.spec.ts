import { expect, test, type Page } from "@playwright/test";

function trackRuntimeErrors(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(String(err)));
  return { consoleErrors, pageErrors };
}

test.describe("Moji v2 real-backend E2E integration (seeded, zero mocks)", () => {
  test("switches cleanly between v1 and v2 including v2-only routes (BUG-11)", async ({ page }) => {
    const { consoleErrors, pageErrors } = trackRuntimeErrors(page);

    // 1. Default loads v1
    await page.goto("/");
    await expect(page.locator(".app-shell")).toBeVisible();
    await expect(page.locator(".v2-shell")).toHaveCount(0);

    // 2. Switch v1 -> v2 from System Settings General panel
    await page.goto("/settings/system");
    const switcher = page.locator("select").filter({ has: page.locator('option[value="v2"]') });
    await expect(switcher).toBeVisible();
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded" }),
      switcher.selectOption("v2"),
    ]);
    await expect(page.locator(".v2-shell")).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("moji:ui-version"))).toBe("v2");

    // 3. Switch v2 -> v1 from /reviews maps cleanly back to v1 review drawer (no 404)
    await page.goto("/reviews");
    await expect(page.locator(".v2-shell")).toBeVisible();
    const backToV1 = page.locator(".v2-rail button").filter({ hasText: /经典|Classic/ });
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded" }),
      backToV1.click(),
    ]);
    await expect(page.locator(".app-shell")).toBeVisible();
    expect(new URL(page.url()).searchParams.get("review")).toBe("1");

    // 4. Switch v2 -> v1 from /ops/stats maps cleanly back to /stats
    await page.goto("/ops/stats?ui=v2");
    await expect(page.locator(".v2-shell")).toBeVisible();
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded" }),
      page.locator(".v2-rail button").filter({ hasText: /经典|Classic/ }).click(),
    ]);
    await expect(page.locator(".app-shell")).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/stats");

    // 5. URL query override ?ui=v2 activates v2 and cleans query parameter
    await page.goto("/?ui=v2", { waitUntil: "networkidle" });
    await expect(page.locator(".v2-shell")).toBeVisible();
    await expect(page.locator(".v2-shell")).toBeVisible();
    expect(new URL(page.url()).searchParams.has("ui")).toBe(false);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("command search: focus trap, Stash-only link, standalone torrent link, remote buttons, and 320px fit", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = trackRuntimeErrors(page);
    await page.goto("/?ui=v2", { waitUntil: "networkidle" });
    await expect(page.locator(".v2-shell")).toBeVisible();
    await expect(page.locator(".v2-shell")).toBeVisible();

    // ThemeMenu + NSFW + HelpDrawer
    const themeBtn = page.locator(".theme-menu > button");
    await themeBtn.click();
    await page.getByRole("menuitemradio", { name: /深色|Dark/ }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await themeBtn.click();
    await page.getByRole("menuitemradio", { name: /浅色|Light/ }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    const nsfwBtn = page.locator("header.v2-topbar button[aria-pressed]").first();
    await nsfwBtn.click();
    await expect(page.locator("html")).toHaveAttribute("data-nsfw-mask", "true");
    await nsfwBtn.click();
    await expect(page.locator("html")).toHaveAttribute("data-nsfw-mask", "false");

    await page.locator("header.v2-topbar button").last().click();
    await expect(page.locator(".help__layout")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".help__layout")).toHaveCount(0);

    // Open Cmd+K Command Search
    await page.locator(".v2-cmd-trigger").click();
    const dialog = page.locator(".v2-cmd-dialog");
    await expect(dialog).toBeVisible();

    // Verify Tab focus trap stays strictly inside dialog (BUG-12)
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press("Tab");
      const inside = await page.evaluate(() => {
        const dlg = document.querySelector(".v2-cmd-dialog");
        return Boolean(dlg && dlg.contains(document.activeElement));
      });
      expect(inside, `Tab #${i + 1} escaped command search dialog`).toBe(true);
    }

    // Search Stash-only film: verifies BUG-05 (external Stash link, NOT /discover) & FUN-07 (2 remote buttons)
    const cmdInput = dialog.locator('input[type="search"]');
    await cmdInput.fill("STASHONLY");
    await expect(dialog.locator(".v2-search-host .search-results")).toBeVisible();
    const stashLink = dialog.locator('a[data-result-action="stash"]').first();
    await expect(stashLink).toBeVisible({ timeout: 5000 });
    await expect(stashLink).toHaveAttribute("target", "_blank");
    const stashHref = await stashLink.getAttribute("href");
    expect(stashHref).toContain("/stash/scenes/stash-scene-only-1");

    await expect(dialog.locator(".v2-search-remote__buttons button")).toHaveCount(2);

    // Search standalone torrent: clicking navigates to /ops/torrents?torrent=... (FUN-02)
    await cmdInput.fill("STANDALONE");
    const torrentLink = dialog
      .locator(".search-result--work a[data-search-action]")
      .first();
    await expect(torrentLink).toBeVisible({ timeout: 5000 });
    await torrentLink.click();
    await expect(page).toHaveURL(/\/ops\/torrents\?torrent=2222222222222222222222222222222222222222/);
    await expect(page.locator(".v2-inspector")).toBeVisible();
    await page.locator(".v2-inspector__header button").click();
    await expect(page.locator(".v2-inspector")).toHaveCount(0);

    // 320px narrow viewport close button stays inside viewport (RWD-06)
    await page.setViewportSize({ width: 320, height: 640 });
    await page.locator(".v2-cmd-trigger").click();
    await expect(dialog).toBeVisible();
    const fits = await page.evaluate(() => {
      const close = document.querySelector(".v2-cmd-header__close")?.getBoundingClientRect();
      return Boolean(close && close.right <= window.innerWidth);
    });
    expect(fits).toBe(true);
    await page.keyboard.press("Escape");

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("tasks workflow: active pill filter, IME space, history, batch eligibility, deep link, triage semantics", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = trackRuntimeErrors(page);
    await page.goto("/?ui=v2", { waitUntil: "networkidle" });
    await expect(page.locator(".v2-shell")).toBeVisible();
    await expect(page.locator(".v2-shell")).toBeVisible();

    // Active task pill in topbar goes to ?status=active (BUG-04)
    const activePill = page.locator("header.v2-topbar a.v2-activity-pill").first();
    await expect(activePill).toBeVisible();

    // Console left rail stays locked to viewport height (sticky), topbar search is centered, and Active/Recent 24h rows show covers
    const shellGeometry = await page.evaluate(() => {
      const rail = document.querySelector(".v2-rail");
      const topbar = document.querySelector(".v2-topbar");
      const trigger = document.querySelector(".v2-cmd-trigger");
      if (!rail || !topbar || !trigger) return null;
      const cs = getComputedStyle(rail);
      const railRect = rail.getBoundingClientRect();
      const topRect = topbar.getBoundingClientRect();
      const trigRect = trigger.getBoundingClientRect();
      return {
        position: cs.position,
        height: Math.round(railRect.height),
        innerHeight: window.innerHeight,
        searchCenterDelta: Math.abs(
          (trigRect.left + trigRect.right) / 2 - (topRect.left + topRect.right) / 2,
        ),
      };
    });
    expect(shellGeometry?.position).toBe("sticky");
    expect(shellGeometry?.height).toBe(shellGeometry?.innerHeight);
    expect(shellGeometry?.searchCenterDelta ?? 999).toBeLessThan(12);
    await expect(page.locator(".v2-console-split img")).toHaveCount(2);

    // Opening a task from Console opens in-place centered modal WITHOUT navigating to /tasks
    await page.locator(".v2-console-split .v2-row-link").first().click();
    await expect(page).toHaveURL(/\/\?task=/);
    const consoleModal = page.locator(".v2-inspector-overlay--modal .v2-inspector-sheet");
    await expect(consoleModal).toBeVisible();
    await expect(consoleModal).toContainText("MOJI-102");
    await page.keyboard.press("Escape");
    await expect(consoleModal).toHaveCount(0);

    await activePill.click();
    await expect(page).toHaveURL(/\/tasks\?status=active/);

    // Switch to all tasks and inspect seeded rows
    await page.goto("/tasks");
    await expect(page.locator(".v2-table thead th")).toHaveCount(5);
    await expect(page.locator(".v2-table tbody tr")).toHaveCount(4);

    // Stage & substate badges are merged into the Film & Code column right after release date, with matching font families
    const filmCellBadges = await page.locator(".v2-table tbody tr td:nth-child(2)").allInnerTexts();
    expect(filmCellBadges.some((txt) => txt.includes("需处理"))).toBe(true);
    expect(filmCellBadges.some((txt) => txt.includes("进行中"))).toBe(true);
    expect(filmCellBadges.some((txt) => txt.includes("已完成"))).toBe(true);
    expect(filmCellBadges.join("\n")).not.toContain("下载与入库链路已完成");

    const badgeFontCheck = await page.evaluate(() => {
      const row = Array.from(document.querySelectorAll(".v2-task-meta-line")).find(
        (el) => el.querySelectorAll(".v2-badge").length >= 2,
      );
      if (!row) return null;
      const [stage, sub] = Array.from(row.querySelectorAll(".v2-badge"));
      return {
        stageFont: getComputedStyle(stage).fontFamily,
        subFont: getComputedStyle(sub).fontFamily,
      };
    });
    expect(badgeFontCheck).not.toBeNull();
    expect(badgeFontCheck?.subFont).toBe(badgeFontCheck?.stageFont);

    // Switch Tasks to Grid view and back to List view
    await page.getByRole("button", { name: /网格|Grid/ }).click();
    await expect(page).toHaveURL(/layout=grid/);
    await expect(page.locator(".v2-media-grid .v2-media-card")).toHaveCount(4);
    await page.getByRole("button", { name: /列表|List/ }).click();
    await expect(page.locator(".v2-table tbody tr")).toHaveCount(4);

    await page.locator(".v2-table tbody .v2-row-link").first().click();
    await expect(page.locator(".v2-inspector__summary")).toBeVisible();
    await expect(page.locator(".v2-inspector__summary .v2-inspector__actors")).toContainText("Aoi Takahashi");
    await expect(page.locator(".v2-inspector__summary .v2-inspector__cover-img")).toBeVisible();
    // Switch to Files tab and verify summary stays mounted outside tabpanel
    await page.locator('.v2-inspector__tabs [role="tab"]').nth(1).click();
    await expect(page.locator(".v2-inspector__summary")).toBeVisible();
    await page.locator(".v2-inspector__header button").last().click();

    // Verify no raw BLOCKED/RUNNING/DONE internal tokens in table body (UI-03)
    const bodyText = await page.locator(".v2-table tbody").innerText();
    expect(bodyText).not.toMatch(/\b(BLOCKED|RUNNING|DONE)\b/);

    // Search input preserves spaces (BUG-06) and does not pollute history (UX-01)
    const historyBefore = await page.evaluate(() => window.history.length);
    const searchInput = page.locator(".workspace-toolbar__search");
    await searchInput.fill("MOJI 101");
    await expect(searchInput).toHaveValue("MOJI 101");
    await page.waitForTimeout(300);
    const historyAfter = await page.evaluate(() => window.history.length);
    expect(historyAfter).toBe(historyBefore);
    await searchInput.fill("");
    await expect(page.locator(".v2-table tbody tr")).toHaveCount(4);

    // Select BLOCKED + DONE tasks -> batch retry only counts 1 eligible task (UX-02), batch delete exists (FUN-03)
    const checkboxes = page.locator('.v2-table tbody input[type="checkbox"]');
    await checkboxes.nth(0).check(); // MOJI-101 BLOCKED
    await checkboxes.nth(2).check(); // MOJI-103 DONE
    const batchBar = page.locator(".v2-batch-bar");
    await expect(batchBar).toBeVisible();
    await expect(batchBar.locator("button.v2-btn--danger")).toBeVisible();
    const retryBtnText = await batchBar.locator("button").nth(1).innerText();
    expect(retryBtnText).toContain("1");

    // Switching status filter clears batch selection (BUG-02)
    await page.getByRole("button", { name: /进行中|Running|Active/ }).first().click();
    await expect(page.locator(".v2-batch-bar")).toHaveCount(0);

    // Deep link /tasks/:id/resolve opens inspector in resolve mode (BUG-10)
    await page.goto("/tasks/task-blocked-1/resolve");
    await expect(page.locator(".v2-inspector")).toBeVisible();
    await expect(page.locator(".v2-inspector")).toContainText("MOJI-101");

    // Triage queue uses previous/next item semantics (UX-07)
    await page.goto("/tasks/triage");
    await expect(page.locator("main.v2-content")).toContainText(/上一个|Previous/i);
    const triageText = await page.locator("main.v2-content").innerText();
    expect(triageText).not.toContain("上一页");
    expect(triageText).not.toContain("下一页");

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("reviews history clamping, upcoming pagination & stale detail clearing, multi-actor links", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = trackRuntimeErrors(page);
    await page.goto("/?ui=v2", { waitUntil: "networkidle" });
    await expect(page.locator(".v2-shell")).toBeVisible();

    // Reviews pending view at desktop: action buttons stay side-by-side without wrapping
    // and detail inspector shows BOTH Stash-linked actors and non-Stash plain-text actors
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/reviews");
    const reviewBtns = page.locator(".v2-table tbody tr").first().locator("td:last-child button");
    await expect(reviewBtns).toHaveCount(2);
    const sameLine = await reviewBtns.evaluateAll((els) => {
      const a = els[0].getBoundingClientRect();
      const b = els[1].getBoundingClientRect();
      return Math.abs(a.top - b.top) < 2 && b.left >= a.right - 1;
    });
    expect(sameLine).toBe(true);

    await page.locator(".v2-table tbody .v2-row-link").first().click();
    const reviewInspector = page.locator(".v2-inspector");
    await expect(reviewInspector).toBeVisible();
    await expect(reviewInspector.locator('a[href="/performers/perf-1"]')).toContainText("Aoi Takahashi");
    await expect(reviewInspector).toContainText("Guest Unlinked Review Actor");
    expect(
      await reviewInspector.locator("a", { hasText: "Guest Unlinked Review Actor" }).count(),
    ).toBe(0);

    // Performers adaptive grid keeps portrait cards compact (< 190px wide at 1440px) and uses bell icons for subscriptions
    await page.goto("/performers");
    const actorCardWidth = await page
      .locator(".v2-portrait-grid .v2-media-card")
      .first()
      .evaluate((el) => Math.round(el.getBoundingClientRect().width));
    expect(actorCardWidth).toBeLessThan(190);
    expect(await page.locator('svg[data-icon="bell"]').count()).toBeGreaterThan(0);
    expect(await page.locator('svg[data-icon="bookmark"]').count()).toBe(0);

    // Reviews history at 390px: ultra-long title + 12 actors stays compact (RWD-02)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/reviews?view=HISTORY");
    await expect(page.locator(".v2-table tbody tr")).toHaveCount(1);
    const rowHeight = await page
      .locator(".v2-table tbody tr")
      .first()
      .evaluate((el) => Math.round(el.getBoundingClientRect().height));
    expect(rowHeight).toBeLessThan(360);

    // Upcoming at desktop: uniform single-line actor cards, full linked + unlinked actors in detail, Calendar view, Pagination (BUG-07)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/upcoming");
    const firstCard = page.locator(".v2-media-card").first();
    await expect(firstCard).toBeVisible();

    const cardHeights = await page.locator(".v2-media-card").evaluateAll((els) =>
      els.slice(0, 4).map((el) => Math.round(el.getBoundingClientRect().height)),
    );
    expect(Math.max(...cardHeights) - Math.min(...cardHeights)).toBeLessThanOrEqual(2);

    // Open detail for UP-001 -> all 8 actors visible (6 linked + 2 plain-text unlinked)
    await firstCard.locator("button").first().click();
    const upcomingInspector = page.locator(".v2-inspector");
    await expect(upcomingInspector).toContainText("UP-001");
    expect(await upcomingInspector.locator('a[href^="/performers/"]').count()).toBe(6);
    await expect(upcomingInspector).toContainText("Unlinked Upcoming Actor 7");
    await expect(upcomingInspector).toContainText("Unlinked Upcoming Actor 8");

    // Full pagination has page number jump input and next button
    await expect(page.locator(".v2-pagination-host input.pagination__input")).toBeVisible();
    await page.locator('.v2-pagination-host button[aria-label*="下一页"], .v2-pagination-host button[aria-label*="Next"]').first().click();
    await expect(page).toHaveURL(/page=2/);
    // Detail inspector cleared on page change (BUG-07)
    await expect(page.locator(".v2-inspector")).toHaveCount(0);

    // Switch Upcoming to Calendar view and open UP-001 directly from the calendar cell
    await page.getByRole("button", { name: /日历|Calendar/ }).click();
    await expect(page).toHaveURL(/view=calendar/);
    await expect(page.locator(".v2-calendar__grid")).toBeVisible();
    const calendarChip = page.locator(".v2-calendar__event", { hasText: "UP-001" }).first();
    await expect(calendarChip).toBeVisible();
    await calendarChip.click();
    await expect(page.locator(".v2-inspector")).toContainText("UP-001");

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("responsive 1024px overlay, 390px full-screen detail with back bar, 2-col cards, and mobile More nav", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = trackRuntimeErrors(page);
    await page.goto("/?ui=v2", { waitUntil: "networkidle" });
    await expect(page.locator(".v2-shell")).toBeVisible();

    // 1024px medium width: rail auto-collapses, inspector renders as a centered standalone modal (< 1024px, > 600px) while master table stays >= 650px
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto("/tasks");
    await expect(page.locator(".v2-table tbody tr")).toHaveCount(4);
    await page.locator(".v2-table tbody .v2-row-link").first().click();
    await expect(page.locator(".v2-inspector-overlay--modal .v2-inspector-sheet")).toBeVisible();
    const layout1024 = await page.evaluate(() => {
      const sheet = document.querySelector(".v2-inspector-sheet")?.getBoundingClientRect();
      return {
        railWidth: Math.round(document.querySelector(".v2-rail")?.getBoundingClientRect().width ?? 0),
        tableWidth: Math.round(document.querySelector(".v2-table")?.getBoundingClientRect().width ?? 0),
        sheetWidth: Math.round(sheet?.width ?? 0),
        centerDelta: sheet ? Math.abs((sheet.left + sheet.right) / 2 - window.innerWidth / 2) : 999,
      };
    });
    expect(layout1024.railWidth).toBeLessThanOrEqual(64);
    expect(layout1024.tableWidth).toBeGreaterThanOrEqual(650);
    expect(layout1024.sheetWidth).toBeGreaterThanOrEqual(700);
    expect(layout1024.sheetWidth).toBeLessThan(1024);
    expect(layout1024.centerDelta).toBeLessThanOrEqual(4);
    await page.keyboard.press("Escape");

    // 390px mobile: zero horizontal overflow, full-screen detail at top=0 with back button (RWD-01, RWD-04, UX-06)
    await page.setViewportSize({ width: 390, height: 844 });
    for (const route of ["/", "/tasks", "/reviews", "/upcoming", "/upcoming?view=calendar", "/ops/torrents", "/performers", "/settings/indexers"]) {
      await page.goto(route);
      await expect(page.locator(".v2-shell")).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow, `Mobile overflow on ${route}`).toBe(false);
    }

    // 390px Console task click opens full-screen detail overlay in-place without leaving /
    await page.goto("/");
    await page.locator(".v2-console-split .v2-row-link").first().click();
    await expect(page).toHaveURL(/\/\?task=/);
    await expect(page.locator(".v2-inspector-overlay--full .v2-inspector-sheet")).toBeVisible();
    await page.locator(".v2-inspector-sheet__backbar button").click();
    await expect(page.locator(".v2-inspector-sheet")).toHaveCount(0);

    await page.goto("/tasks");
    await page.locator(".v2-table tbody .v2-row-link").first().click();
    const sheet = page.locator(".v2-inspector-sheet");
    await expect(sheet).toBeVisible();
    const sheetTop = await sheet.evaluate((el) => Math.round(el.getBoundingClientRect().top));
    expect(sheetTop).toBe(0);
    await sheet.locator(".v2-inspector-sheet__backbar button").click();
    await expect(sheet).toHaveCount(0);

    // 390px Upcoming cards render 2 per row (RWD-07)
    await page.goto("/upcoming");
    await expect(page.locator(".v2-media-card").first()).toBeVisible();
    const cardsRow = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll(".v2-media-card"));
      if (cards.length < 2) return 0;
      return Math.abs(cards[0].getBoundingClientRect().top - cards[1].getBoundingClientRect().top) < 5 ? 2 : 1;
    });
    expect(cardsRow).toBe(2);

    // Mobile "More" bottom sheet provides direct access to Upcoming, Discover, Ops, Settings (FUN-06)
    await page.locator(".v2-mobile-nav__btn").click();
    const moreSheet = page.locator("#v2-mobile-more-sheet");
    await expect(moreSheet).toBeVisible();
    await expect(moreSheet.locator('a[href="/upcoming"]')).toBeVisible();
    await expect(moreSheet.locator('a[href="/discover"]')).toBeVisible();
    await expect(moreSheet.locator('a[href="/ops/stats"]')).toBeVisible();
    await moreSheet.locator('a[href="/discover"]').click();
    await expect(page).toHaveURL(/\/discover$/);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("GraphQL deduplication (PERF-05/01), performer empty state copy (UI-04), and real settings autosave", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = trackRuntimeErrors(page);

    // Count GraphQL operations on initial Console load (PERF-05)
    const ops: string[] = [];
    page.on("request", (req) => {
      if (req.url().includes("/graphql") && req.method() === "POST") {
        try {
          const body = JSON.parse(req.postData() || "{}");
          if (body.operationName) ops.push(body.operationName);
        } catch {}
      }
    });

    await page.goto("/?ui=v2", { waitUntil: "networkidle" });
    await page.waitForTimeout(400);
    const counts = ops.reduce<Record<string, number>>((acc, op) => {
      acc[op] = (acc[op] ?? 0) + 1;
      return acc;
    }, {});
    expect(counts.HomePageDocument ?? 0).toBeLessThanOrEqual(1);
    expect(counts.ReleaseWorkSummary ?? 0).toBeLessThanOrEqual(1);
    expect(counts.HomeSubscriptionChecks ?? 0).toBeLessThanOrEqual(1);

    // Performers list -> detail does NOT refetch PerformerWorkspace (PERF-01/04)
    await page.goto("/performers", { waitUntil: "networkidle" });
    ops.length = 0;
    await page.locator('.v2-media-card a[href^="/performers/"]').first().click();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(300);
    expect(ops.filter((op) => op === "PerformerWorkspace")).toHaveLength(0);

    // Performers empty state copy does NOT say "no matching films" (UI-04)
    await page.goto("/performers?q=NO_SUCH_PERFORMER_XYZ");
    await expect(page.locator(".v2-panel")).not.toContainText("没有匹配的影片");

    // Settings merges sub-tabs into the left sidebar navigation (no top-right segmented tablist)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/settings/indexers");
    await expect(page.locator('.v2-settings-nav .v2-settings-subnav [role="tab"]')).toHaveCount(4);
    await expect(page.locator(".v2-settings-host .v2-segmented")).toHaveCount(0);
    await page.locator('.v2-settings-subnav [role="tab"]').nth(1).click();
    await expect(page).toHaveURL(/panel=/);

    // Real settings autosave persists developer_mode
    await page.goto("/settings/system");
    const devSwitch = page.locator('input[role="switch"]').first();
    await expect(devSwitch).toBeVisible();
    const initialChecked = await devSwitch.isChecked();
    await devSwitch.click();
    await page.waitForTimeout(1200);
    await page.reload();
    await expect(page.locator('input[role="switch"]').first()).toBeChecked({
      checked: !initialChecked,
    });
    if (!initialChecked) {
      await page.goto("/ops/performance");
      await expect(page.locator(".v2-shell")).toBeVisible();
    }

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
