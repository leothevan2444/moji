import { expect } from "@playwright/test";
import { test } from "./fixtures";

test("review workspace preserves source context and keeps compact controls reachable", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("moji:locale", "en"));
  await page.goto("/");
  const metric = page.locator('.home-metric[href="/?review=1"]');
  await expect(metric).toContainText("2");
  await metric.click();
  await expect(page.locator(".release-review__item")).toHaveCount(2);
  await expect(page.locator(".pagination")).toHaveCount(2);
  await page.setViewportSize({width:1440,height:1000});
  const typography = await page.locator(".workspace-toolbar__panel.is-active").evaluate(panel => {
    const actor=getComputedStyle(panel.querySelector("button.workspace-multi-filter__trigger")!);
    const reason=getComputedStyle(panel.querySelector("select.workspace-toolbar__filter")!);
    return [actor.fontFamily === reason.fontFamily, actor.fontSize === reason.fontSize, actor.fontWeight === reason.fontWeight];
  });
  expect(typography).toEqual([true,true,true]);
  await page.getByRole("button", {name:"Performer", exact:true}).click();
  await page.getByRole("checkbox", {name:"Example performer",exact:true}).click();
  await expect(page.getByRole("checkbox", {name:"Example performer",exact:true})).toBeChecked();
  await expect(page).toHaveURL(/review.performer=review-actor/);
  await page.getByRole("checkbox", {name:"All performers",exact:true}).click();
  await expect(page.getByRole("checkbox", {name:"All performers",exact:true})).toBeChecked();
  await page.getByRole("checkbox", {name:"All performers",exact:true}).press("Escape");
  await expect(page.getByRole("dialog", {name:"Download review"})).toBeVisible();
  await page.getByRole("button", { name: "Enter selection mode" }).click();
  await page.getByRole("checkbox", { name: "Select ABCVR-123" }).check();
  await page.setViewportSize({width:1440,height:1000});
  const toolbar = page.getByRole("dialog", {name:"Download review"}).locator(".workspace-toolbar__panel.is-active");
  for(const label of ["Select this page", "Clear selection", "Download selected (1)", "Reject selected (1)"]){
    await expect(toolbar.getByRole("button", {name:label,exact:true}).locator(".workspace-toolbar__action-label")).toBeVisible();
  }
  for(const width of [700,393,320,1440]) {
    await page.setViewportSize({width,height:1000});
    await expect(page.getByRole("dialog", {name:"Download review"})).toBeVisible();
    await expect.poll(()=>page.getByRole("dialog", {name:"Download review"}).evaluate(node=>node.scrollWidth<=node.clientWidth)).toBe(true);
  }
  await expect(page.getByRole("button", { name: "Download selected (1)" })).toBeEnabled();
  await page.getByRole("button", { name: "Exit selection mode" }).click();
  await page.getByRole("button", { name: "ABCVR-123", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "ABCVR-123" })).toBeVisible();
  await expect(page).toHaveURL(/review.film=review-1/);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "ABCVR-123" })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("dialog", {name:"Download review"}).getByRole("button", {name:"Close", exact:true}).click();
  await expect(metric).toBeFocused();
  await expect(page).toHaveURL("/");
  await page.goto("/discover");
  const preview = page.getByRole("region", { name: "Download review", exact: true });
  await expect(preview.locator(".review-preview__item")).toHaveCount(2);
  expect(await preview.evaluate(node => node.getBoundingClientRect().height)).toBeLessThan(200);
  await preview.locator(".review-preview__item").first().click();
  await expect(page.getByRole("dialog", { name: "ABCVR-123" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", {name:"ABCVR-123"})).toHaveCount(0);
  await expect(page.getByRole("dialog", {name:"Download review"})).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", {name:"Download review"})).toHaveCount(0);
  await expect(page).toHaveURL("/discover");
  await expect(preview.locator(".review-preview__item").first()).toBeFocused();
});
