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
    await expect(nsfwBtn).toHaveText("NSFW");
    await nsfwBtn.click();
    await expect(page.locator("html")).toHaveAttribute("data-nsfw-mask", "false");
    await expect(nsfwBtn).toHaveText("NSFW");

    // Topbar no longer renders "N 个进行中" pill; command shortcut adapts to non-macOS platform (Ctrl+K)
    await expect(page.locator("header.v2-topbar a.v2-activity-pill")).toHaveCount(0);
    await expect(page.locator("header.v2-topbar .v2-keycap")).toHaveText("Ctrl+K");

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

    // Search standalone torrent: clicking navigates to /ops/torrents?torrent=... (FUN-02) and opens below-table detail panel (O6)
    await cmdInput.fill("STANDALONE");
    const torrentLink = dialog
      .locator(".search-result--work a[data-search-action]")
      .first();
    await expect(torrentLink).toBeVisible({ timeout: 5000 });
    await torrentLink.click();
    await expect(page).toHaveURL(/\/ops\/torrents\?torrent=2222222222222222222222222222222222222222/);
    await expect(page.locator(".v2-torrent-detail")).toBeVisible();
    await page.locator(".v2-torrent-detail button[aria-label]").last().click();
    await expect(page.locator(".v2-torrent-detail")).toHaveCount(0);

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

    // Detailed top-left breadcrumb (G1) & Console tabbed inbox + global triage modal (C1, C2, T3)
    await expect(page.locator(".v2-breadcrumb")).toContainText(/控制台|Console/);
    await expect(page.locator(".v2-breadcrumb__current")).toContainText(/介入中心|Triage/);
    // Subscription schedule cell no longer shows "检查全部" button and entire cell is clickable
    await expect(page.locator(".v2-health-strip button", { hasText: /检查全部|Check all/ })).toHaveCount(0);
    const scheduleCell = page.locator(".v2-health-cell--interactive");
    await expect(scheduleCell).toBeVisible();
    await scheduleCell.click();
    await expect(page.locator(".v2-inspector-overlay .v2-inspector")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".v2-inspector-overlay")).toHaveCount(0);

    const inboxTabs = page.locator('.v2-console-inbox__left [role="tab"]');
    await expect(inboxTabs).toHaveCount(2);
    // Console attention tasks table shares exact Tasks columns minus checkbox (5 cols)
    await expect(page.locator(".v2-table--media thead th")).toHaveCount(5);
    // Switch to pending reviews tab directly inside Console (exact Reviews columns minus checkbox: 4 cols)
    // and MUST NOT display the redundant "前往复核" link button
    await inboxTabs.nth(1).click();
    await expect(page.locator(".v2-table--media thead th")).toHaveCount(4);
    await expect(page.locator(".v2-table--media tbody tr").first()).toBeVisible();
    await expect(page.locator('.v2-console-inbox__right a[href="/reviews"]')).toHaveCount(0);
    // Open Review Streaming Queue directly from Console reviews tab
    const openReviewQueueBtn = page.locator(".v2-console-inbox__right button").first();
    await expect(openReviewQueueBtn).toContainText(/开启处理队列|Open queue/);
    await expect(openReviewQueueBtn.locator("svg")).toHaveCount(0);
    await openReviewQueueBtn.click();
    await expect(page).toHaveURL(/\/\?reviewQueue=1/);
    await expect(page.locator(".v2-review-queue__grid")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".v2-review-queue__grid")).toHaveCount(0);

    await inboxTabs.nth(0).click();
    // Open global streaming triage modal directly from Console without leaving /; button has no icon and says "开启处理队列"
    const openQueueBtn = page.locator(".v2-console-inbox__right button").first();
    await expect(openQueueBtn).toContainText(/开启处理队列|Open queue/);
    await expect(openQueueBtn.locator("svg")).toHaveCount(0);
    await openQueueBtn.click();
    await expect(page).toHaveURL(/\/\?triage=1/);
    await expect(page.locator(".v2-triage-modal")).toBeVisible();
    await expect(page.locator(".v2-triage-focus-card")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".v2-triage-modal")).toHaveCount(0);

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
    // Task inspector header shows BOTH colored stage badge and gray substate badge right beside code
    expect(await consoleModal.locator(".v2-inspector__badges .v2-badge").count()).toBe(2);
    await page.keyboard.press("Escape");
    await expect(consoleModal).toHaveCount(0);

    // Console "全部任务" link goes to ?status=active (BUG-04)
    await page.locator(".v2-console-split a.v2-inline-link").first().click();
    await expect(page).toHaveURL(/\/tasks\?status=active/);

    // Switch to all tasks and inspect seeded rows
    await page.goto("/tasks");
    // 6 columns: checkbox, film & code, release date, progress, health, actions (left-aligned header)
    await expect(page.locator(".v2-table thead th")).toHaveCount(6);
    const taskActionHeaderAlign = await page
      .locator(".v2-table thead th")
      .last()
      .evaluate((el) => getComputedStyle(el).textAlign);
    expect(taskActionHeaderAlign).toBe("left");
    await expect(page.locator(".v2-table tbody tr")).toHaveCount(4);
    // Task performers link to /performers/:id (T5)
    await expect(page.locator('.v2-table tbody a[href="/performers/perf-1"]').first()).toBeVisible();
    // Task list action column buttons fit strictly inside their row bounds, wrap to at most 2 rows, and never stretch row heights
    const actionBounds = await page.locator(".v2-table tbody tr").evaluateAll((rows) =>
      rows.map((row) => {
        const rr = row.getBoundingClientRect();
        const btns = Array.from(row.querySelectorAll("td:last-child button, td:last-child a"));
        const rects = btns.map((b) => b.getBoundingClientRect());
        const allInside = rects.every(
          (b) => b.top >= rr.top - 1 && b.bottom <= rr.bottom + 1 && b.right <= rr.right + 2,
        );
        const lineTops: number[] = [];
        for (const r of rects) {
          if (!lineTops.some((t) => Math.abs(t - r.top) < 4)) lineTops.push(r.top);
        }
        const firstLineCount = rects.length
          ? rects.filter((b) => Math.abs(b.top - rects[0].top) < 4).length
          : 0;
        return {
          count: rects.length,
          allInside,
          lineCount: lineTops.length,
          firstLineCount,
          rowHeight: Math.round(rr.height),
        };
      }),
    );
    expect(actionBounds.every((r) => r.allInside)).toBe(true);
    expect(actionBounds.every((r) => r.lineCount <= 2)).toBe(true);
    expect(actionBounds.filter((r) => r.count >= 2).every((r) => r.firstLineCount >= 2)).toBe(true);
    const taskRowHeights = actionBounds.map((r) => r.rowHeight);
    expect(Math.max(...taskRowHeights) - Math.min(...taskRowHeights)).toBeLessThanOrEqual(2);
    // Film code never wraps even in tight layouts
    const taskCodeNoWrap = await page
      .locator(".v2-table tbody .v2-row-link")
      .first()
      .evaluate((el) => getComputedStyle(el).whiteSpace);
    expect(taskCodeNoWrap).toBe("nowrap");
    // "24h 入库" is NOT in the first-row status tab group
    await expect(page.locator('[role="group"]').first()).not.toContainText("24h");

    // Stage & substate badges sit right beside the code; no "任务详情" text in action column; delete button says "删除"
    const filmCellBadges = await page.locator(".v2-table tbody tr td:nth-child(2)").allInnerTexts();
    expect(filmCellBadges.some((txt) => txt.includes("需处理"))).toBe(true);
    expect(filmCellBadges.some((txt) => txt.includes("进行中"))).toBe(true);
    expect(filmCellBadges.some((txt) => txt.includes("已完成"))).toBe(true);
    expect(filmCellBadges.join("\n")).not.toContain("下载与入库链路已完成");
    const actionsText = (await page.locator(".v2-table tbody tr td:last-child").allInnerTexts()).join("\n");
    expect(actionsText).not.toContain("任务详情");
    expect(actionsText).toContain("删除");

    const badgeFontCheck = await page.evaluate(() => {
      const row = Array.from(document.querySelectorAll(".v2-media-row__head")).find(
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

    // Switch Tasks to Grid view -> persisted in localStorage when revisiting /tasks without ?layout=
    await page.getByRole("button", { name: /网格|Grid/ }).click();
    await expect(page).toHaveURL(/layout=grid/);
    await expect(page.locator(".v2-media-grid .v2-media-card")).toHaveCount(4);
    await page.goto("/tasks");
    await expect(page.locator(".v2-media-grid .v2-media-card")).toHaveCount(4);
    await page.getByRole("button", { name: /列表|List/ }).click();
    await expect(page.locator(".v2-table tbody tr")).toHaveCount(4);

    await page.locator(".v2-table tbody .v2-row-link").first().click();
    await expect(page.locator(".v2-inspector__summary")).toBeVisible();
    await expect(page.locator(".v2-inspector__summary .v2-inspector__actors")).toContainText("Aoi Takahashi");
    await expect(page.locator(".v2-inspector__summary .v2-inspector__cover-img")).toBeVisible();
    // Overview renders the 3 major stages (Sourcing, Download, Ingest)
    await expect(page.locator(".v2-pipeline-rail__node")).toHaveCount(3);
    await expect(page.locator(".v2-stage-card")).toHaveCount(3);
    // Clicking "删除" inside inspector opens standalone Portal Drawer WITHOUT replacing inspector content
    await page.locator(".v2-inspector__actions button.v2-btn--danger").click();
    await expect(page.locator(".drawer--task-delete")).toBeVisible();
    await expect(page.locator(".v2-inspector__summary")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".drawer--task-delete")).toHaveCount(0);
    // Switch to Files tab and verify summary stays mounted outside tabpanel & 3-layer stack renders
    await page.locator('.v2-inspector__tabs [role="tab"]').nth(1).click();
    await expect(page.locator(".v2-inspector__summary")).toBeVisible();
    await expect(page.locator(".v2-files-tab")).toBeVisible();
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

    // Deep link /tasks/:id/resolve opens inspector AND standalone resolve Drawer without replacing inspector
    await page.goto("/tasks/task-blocked-1/resolve");
    await expect(page.locator(".v2-inspector")).toBeVisible();
    await expect(page.locator(".v2-inspector")).toContainText("MOJI-101");
    await expect(page.locator(".drawer")).toBeVisible();
    await page.keyboard.press("Escape");

    // Triage queue deep link opens global standalone modal with previous/next item semantics (T3, UX-07)
    await page.goto("/tasks/triage");
    await expect(page).toHaveURL(/triage=1/);
    const triageDrawer = page.locator(".drawer");
    await expect(triageDrawer).toBeVisible();
    await expect(triageDrawer).toContainText(/上一个|Previous/i);
    const triageText = await triageDrawer.innerText();
    expect(triageText).not.toContain("上一页");
    expect(triageText).not.toContain("下一页");
    await page.keyboard.press("Escape");

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("reviews history clamping, upcoming pagination & stale detail clearing, multi-actor links", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = trackRuntimeErrors(page);
    await page.goto("/?ui=v2", { waitUntil: "networkidle" });
    await expect(page.locator(".v2-shell")).toBeVisible();

    // Reviews pending view at desktop: left-aligned action header (R1), action buttons stay side-by-side without wrapping
    // and detail inspector shows BOTH Stash-linked actors and non-Stash plain-text actors
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/reviews");
    const reviewActionHeaderAlign = await page
      .locator(".v2-table thead th")
      .last()
      .evaluate((el) => getComputedStyle(el).textAlign);
    expect(reviewActionHeaderAlign).toBe("left");
    const reviewCodeNoWrap = await page
      .locator(".v2-table tbody .v2-row-link")
      .first()
      .evaluate((el) => getComputedStyle(el).whiteSpace);
    expect(reviewCodeNoWrap).toBe("nowrap");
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
    // Inspector header holds both status and reason badges right beside code; no duplicate date under code
    expect(await reviewInspector.locator(".v2-inspector__badges .v2-badge").count()).toBe(2);
    // All Stash performers link (including unsubscribed Ren Kobayashi & alias 佐藤遥); non-Stash stays plain text; separated by 、
    await expect(reviewInspector.locator('a[href="/performers/perf-1"]')).toContainText("Aoi Takahashi");
    await expect(reviewInspector.locator('a[href="/performers/perf-2"]')).toContainText("佐藤遥");
    await expect(reviewInspector.locator('a[href="/performers/perf-3"]')).toContainText("Ren Kobayashi");
    await expect(reviewInspector).toContainText("Guest Unlinked Review Actor");
    await expect(reviewInspector.locator(".v2-actor-wrap")).toContainText("、");
    expect(
      await reviewInspector.locator("a", { hasText: "Guest Unlinked Review Actor" }).count(),
    ).toBe(0);

    // Performers adaptive grid: borderless top-right bell, 5-flame activity, no card footer, equal heights, modal check history (P1, P2)
    await page.goto("/performers");
    await expect(page.locator(".v2-portrait-grid .v2-performer-card").first()).toBeVisible();
    const actorCardMetrics = await page.locator(".v2-portrait-grid .v2-performer-card").evaluateAll((els) =>
      els.map((el) => {
        const rect = el.getBoundingClientRect();
        return {
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          hasFooter: Boolean(el.querySelector(".v2-media-card__footer")),
          hasBell: Boolean(el.querySelector(".v2-performer-bell-btn")),
          flames: el.querySelectorAll(".performer-activity-icons svg").length,
        };
      }),
    );
    expect(actorCardMetrics.length).toBeGreaterThan(0);
    expect(actorCardMetrics[0].width).toBeLessThan(190);
    expect(actorCardMetrics.every((m) => !m.hasFooter && m.hasBell && m.flames === 5)).toBe(true);
    const actorHeights = actorCardMetrics.map((m) => m.height);
    expect(Math.max(...actorHeights) - Math.min(...actorHeights)).toBeLessThanOrEqual(2);
    const flameGap = await page
      .locator(".v2-activity-flames .performer-activity-icons")
      .first()
      .evaluate((el) => getComputedStyle(el).gap);
    expect(flameGap).toBe("2px");
    expect(await page.locator('svg[data-icon="bookmark"]').count()).toBe(0);

    // Recent runs opens in a standalone modal overlay (P1)
    await page.getByRole("button", { name: /最近运行记录|Recent runs/ }).click();
    await expect(page.locator(".v2-inspector-overlay .v2-inspector")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".v2-inspector-overlay")).toHaveCount(0);

    // Reviews history at 390px: ultra-long title + 12 actors stays compact (RWD-02) & checkbox sits top-right
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/reviews?view=HISTORY");
    await expect(page.locator(".v2-table tbody tr")).toHaveCount(1);
    const reviewMobileMetrics = await page
      .locator(".v2-table tbody tr")
      .first()
      .evaluate((el) => {
        const rowRect = el.getBoundingClientRect();
        const chk = el.querySelector('input[type="checkbox"]')?.getBoundingClientRect();
        return {
          height: Math.round(rowRect.height),
          chkRightDist: chk ? Math.round(rowRect.right - chk.right) : 999,
          chkTopDist: chk ? Math.round(chk.top - rowRect.top) : 999,
        };
      });
    expect(reviewMobileMetrics.height).toBeLessThan(360);
    expect(reviewMobileMetrics.chkRightDist).toBeLessThan(32);
    expect(reviewMobileMetrics.chkTopDist).toBeLessThan(32);

    // Upcoming defaults to Calendar view; current month disables "回到本月"; day > 2 items shows 2 + expand toggle
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/upcoming");
    await expect(page.locator(".v2-calendar__grid")).toBeVisible();
    await expect(page.getByRole("button", { name: /回到本月|Current month/ })).toBeDisabled();
    const expandBtn = page.locator(".v2-calendar__expand-btn").first();
    await expect(expandBtn).toBeVisible();
    await expect(page.locator(".v2-calendar__event")).toHaveCount(2);
    await expandBtn.click();
    await expect(page.locator(".v2-calendar__event")).toHaveCount(5);
    await expandBtn.click();
    await expect(page.locator(".v2-calendar__event")).toHaveCount(2);

    // Switch Upcoming to Grid view (named "网格") -> persists in localStorage across reload
    await page.getByRole("button", { name: /网格|Grid/ }).click();
    await expect(page).toHaveURL(/view=grid/);
    const firstCard = page.locator(".v2-media-card").first();
    await expect(firstCard).toBeVisible();

    const cardHeights = await page.locator(".v2-media-card").evaluateAll((els) =>
      els.slice(0, 4).map((el) => Math.round(el.getBoundingClientRect().height)),
    );
    expect(Math.max(...cardHeights) - Math.min(...cardHeights)).toBeLessThanOrEqual(2);

    // Open detail for UP-001 -> persisted in URL (?film=) with browser Back/Forward support (U1)
    await firstCard.locator("button").first().click();
    await expect(page).toHaveURL(/film=/);
    const upcomingInspector = page.locator(".v2-inspector");
    await expect(upcomingInspector).toContainText("UP-001");
    await expect(upcomingInspector.locator(".v2-inspector__badges .v2-badge").first()).toBeVisible();
    await expect(upcomingInspector.locator('a[href="/performers/perf-1"]')).toContainText("Aoi Takahashi");
    await expect(upcomingInspector.locator('a[href="/performers/perf-2"]')).toContainText("佐藤遥");
    await expect(upcomingInspector.locator('a[href="/performers/perf-3"]')).toContainText("Ren Kobayashi");
    await expect(upcomingInspector).toContainText("Unlinked Upcoming Actor 8");

    // Browser Back closes detail; Forward reopens it
    await page.goBack();
    await expect(page.locator(".v2-inspector")).toHaveCount(0);
    await page.goForward();
    await expect(page.locator(".v2-inspector")).toContainText("UP-001");

    // Full pagination has page number jump input and next button
    await expect(page.locator(".v2-pagination-host input.pagination__input")).toBeVisible();
    await page.locator('.v2-pagination-host button[aria-label*="下一页"], .v2-pagination-host button[aria-label*="Next"]').first().click();
    await expect(page).toHaveURL(/page=2/);
    // Detail inspector cleared on page change (BUG-07)
    await expect(page.locator(".v2-inspector")).toHaveCount(0);

    // Revisiting /upcoming without ?view= remembers Grid view
    await page.goto("/upcoming");
    await expect(page.locator(".v2-media-card").first()).toBeVisible();
    // Switch back to Calendar view
    await page.getByRole("button", { name: /日历|Calendar/ }).click();
    await expect(page.locator(".v2-calendar__grid")).toBeVisible();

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

    // 390px Upcoming Grid cards render 2 per row (RWD-07)
    await page.goto("/upcoming?view=grid");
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
    await expect(page.locator("main.v2-content")).not.toContainText("没有匹配的影片");

    // Operations: left-rail sub-nav, no horizontal .v2-ops-tabs, 4 pie charts on Stats, sortable columns & below-table detail on Torrents (O1-O6)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/ops/stats");
    await expect(page.locator(".v2-rail a[href='/ops/stats']")).toContainText(/统计回顾|Analytics/);
    await expect(page.locator(".v2-rail a[href='/ops/torrents']")).toBeVisible();
    await expect(page.locator(".v2-rail a[href='/ops/logs']")).toBeVisible();
    await expect(page.locator(".v2-ops-tabs")).toHaveCount(0);
    await expect(page.locator(".v2-breadcrumb__current")).toContainText(/统计回顾|Analytics/);

    await page.goto("/ops/torrents");
    await expect(page.locator(".v2-table--torrents thead th")).toHaveCount(11);
    await page.locator(".v2-table--torrents thead th button.v2-th-sort").first().click();
    await expect(page.locator(".v2-table--torrents thead th button.v2-th-sort.is-active")).toHaveCount(1);

    // Settings: 6 groups only (no logs tab), /settings/logs redirects to /ops/logs (S1)
    await page.goto("/settings/logs");
    await expect(page).toHaveURL(/\/ops\/logs$/);

    // Real settings autosave persists developer_mode on System -> General and displays unified bottom-right indicator
    await page.goto("/settings/system");
    await expect(page.locator(".settings-subpanel:not([hidden]) .v2-srow")).toHaveCount(4);
    await expect(page.locator("main.v2-content")).not.toContainText("自动保存已开启");
    await expect(page.locator(".v2-ssave")).toHaveCount(0);
    const devSwitch = page.locator('input[role="switch"]').first();
    await expect(devSwitch).toBeVisible();
    const initialChecked = await devSwitch.isChecked();
    await devSwitch.click();
    await expect(page.locator(".v2-settings-save-float--saved")).toBeVisible({ timeout: 5000 });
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

  test("settings 18 subpages match Stitch component structures without top non-configurable headers", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = trackRuntimeErrors(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/settings/indexers?ui=v2");
    await expect(page.locator(".v2-shell")).toBeVisible();
    await expect(page.locator(".v2-settings-nav__group")).toHaveCount(6);
    await expect(page.locator(".v2-settings-head")).toHaveCount(0);

    const clickGroup = (idx: number) =>
      page.locator(".v2-settings-nav__group").nth(idx).locator(".v2-settings-nav__item").click();
    const clickSub = (idx: number) =>
      page.locator('.v2-settings-nav .v2-settings-subnav [role="tab"]').nth(idx).click();

    // 1. Indexers (4 subpages)
    await expect(page.locator('.v2-settings-nav .v2-settings-subnav [role="tab"]')).toHaveCount(4);
    await expect(page.locator(".v2-stoolbar")).toBeVisible();
    await expect(page.locator(".v2-stoolbar .v2-sseg")).toBeVisible();
    await clickSub(1);
    await expect(page).toHaveURL(/panel=definitions/);
    await expect(page.locator(".settings-subpanel:not([hidden]) .v2-smetrics--3")).toBeVisible();
    await clickSub(2);
    await expect(page).toHaveURL(/panel=connection/);
    await expect(page.locator(".settings-subpanel:not([hidden]) .v2-scard__guide")).toBeVisible();
    await clickSub(3);
    await expect(page).toHaveURL(/panel=cache/);
    await expect(page.locator(".settings-subpanel:not([hidden]) .v2-smetrics--4")).toBeVisible();

    // 2. Downloader (3 subpages; speed preserves native qBittorrent proxy host)
    await clickGroup(1);
    await expect(page).toHaveURL(/\/settings\/downloader/);
    await expect(page.locator(".settings-subpanel:not([hidden]) .v2-scard")).toHaveCount(2);
    await clickSub(1);
    await expect(page).toHaveURL(/panel=speed/);
    await expect(page.locator(".settings-subpanel:not([hidden]) .v2-qb-proxy-host")).toBeVisible();
    await clickSub(2);
    await expect(page).toHaveURL(/panel=cleanup/);
    await expect(page.locator(".settings-subpanel:not([hidden]) .v2-scard")).toHaveCount(1);

    // 3. Stash (3 subpages)
    await clickGroup(2);
    await expect(page).toHaveURL(/\/settings\/stash/);
    await expect(page.locator(".settings-subpanel:not([hidden]) .v2-scard")).toHaveCount(1);
    await clickSub(1);
    await expect(page).toHaveURL(/panel=delivery/);
    await expect(page.locator(".settings-subpanel:not([hidden]) .v2-spath-pair")).toHaveCount(2);
    await clickSub(2);
    await expect(page).toHaveURL(/panel=metadata/);
    await expect(page.locator(".settings-subpanel:not([hidden]) .v2-smetrics--4")).toBeVisible();

    // 4. Tasks & subscriptions (4 subpages; schedule includes sourcingRetryIntervalHours)
    await clickGroup(3);
    await expect(page).toHaveURL(/\/settings\/tasks/);
    await expect(page.locator(".v2-settings-head")).toHaveCount(0);
    await expect(page.locator(".settings-subpanel:not([hidden]) .v2-sradio")).toHaveCount(3);
    await expect(page.locator("#v2-sourcing-retry-interval")).toBeVisible();
    await clickSub(1);
    await expect(page).toHaveURL(/panel=releases/);
    await expect(page.locator(".settings-subpanel:not([hidden]) .v2-sseg")).toHaveCount(4);
    await expect(page.locator(".settings-subpanel:not([hidden]) .v2-slink-card")).toHaveCount(2);
    await clickSub(2);
    await expect(page).toHaveURL(/panel=resources/);
    await expect(page.locator(".settings-subpanel:not([hidden]) .v2-sresources")).toBeVisible();
    await clickSub(3);
    await expect(page).toHaveURL(/panel=deletion/);
    await expect(page.locator(".settings-subpanel:not([hidden]) .v2-sradio")).toHaveCount(3);

    // 5. System (3 subpages)
    await clickGroup(4);
    await expect(page).toHaveURL(/\/settings\/system/);
    await expect(page.locator(".settings-subpanel:not([hidden]) .v2-srow")).toHaveCount(4);
    await clickSub(1);
    await expect(page).toHaveURL(/panel=access/);
    await expect(page.locator(".v2-saccount-bar")).toBeVisible();
    await clickSub(2);
    await expect(page).toHaveURL(/panel=imageCache/);
    await expect(page.locator(".settings-subpanel:not([hidden]) .v2-smanage-strip")).toBeVisible();

    // 6. About (1 subpage) & verify no subpage shows deprecated "自动保存已开启" copy
    await clickGroup(5);
    await expect(page).toHaveURL(/\/settings\/about/);
    await expect(page.locator(".v2-sentry-card")).toHaveCount(3);
    await expect(page.locator(".v2-settings-head")).toHaveCount(0);
    await expect(page.locator("main.v2-content")).not.toContainText("自动保存已开启");

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
