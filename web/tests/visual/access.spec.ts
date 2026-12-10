import { expect, type Locator } from "@playwright/test";
import { test, settingsSnapshot } from "./fixtures";

for (const locale of ["en", "zh-CN"] as const) for (const theme of ["light", "dark"] as const) {
  test(`${locale} ${theme} login is accessible and preserves the destination`, async ({ page }, info) => {
    await page.addInitScript(([language, selectedTheme]) => { localStorage.setItem("moji:locale", language); localStorage.setItem("moji:theme", selectedTheme); }, [locale, theme]);
    let authenticated = false;
    await page.route("**/api/auth/session", route => route.fulfill({ json: { required: true, authenticated } }));
    await page.route("**/api/auth/login", route => {
      const input = route.request().postDataJSON();
      authenticated = input.username === "owner" && input.password === "correct-password";
      return route.fulfill({ status: authenticated ? 200 : 429, json: { ok: authenticated } });
    });
    const text = locale === "en" ? { login: "Sign in", username: "Username", password: "Password", show: "Show secret", hide: "Hide secret" } : { login: "登录", username: "用户名", password: "密码", show: "显示密钥", hide: "隐藏密钥" };
    await page.goto("/tasks");
    await expect(page.getByRole("heading", { name: text.login, exact: true })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(page.getByLabel(text.username, { exact: true })).toBeFocused();
    const usernameBox = await page.getByLabel(text.username, { exact: true }).boundingBox();
    const passwordBox = await page.getByLabel(text.password, { exact: true }).boundingBox();
    expect(passwordBox!.y).toBeGreaterThan(usernameBox!.y + usernameBox!.height);
    await page.getByLabel(text.username, { exact: true }).fill("owner");
    await page.getByLabel(text.password, { exact: true }).fill("correct-password");
    const reveal = page.locator(".secret-input__toggle");
    await reveal.click();
    await expect(page.getByLabel(text.password, { exact: true })).toHaveAttribute("type", "text");
    await expect(page.getByLabel(text.password, { exact: true })).toHaveValue("correct-password");
    await reveal.click();
    await expect(page.getByLabel(text.password, { exact: true })).toHaveAttribute("type", "password");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`${locale}-${theme}-login.png`), fullPage: true });
    await page.getByRole("button", { name: text.login, exact: true }).click();
    await expect(page.locator(".masthead")).toBeVisible();
    await expect(page).toHaveURL(/\/tasks$/);
  });
}

async function expectCompactDialog(dialog: Locator) {
  await expect(dialog).toBeVisible();
  const geometry = await dialog.evaluate(panel => {
    const viewport = panel.querySelector<HTMLElement>(".drawer__viewport")!;
    const body = panel.querySelector<HTMLElement>(".drawer-body")!;
    return { height: panel.getBoundingClientRect().height, screen: window.innerHeight,
      blank: viewport.clientHeight - body.getBoundingClientRect().height };
  });
  expect(geometry.height).toBeLessThanOrEqual(geometry.screen - 30);
  expect(geometry.blank).toBeLessThanOrEqual(1);
  return geometry.height;
}

function accessOverrides(locale: string) {
  let username = "owner";
  let origins = ["https://stash.example.com"];
  let keys = [
    { id: "stash", name: "Stash plugin", maskedKey: "moji_abcd…1234", createdAt: "2026-01-10T12:00:00Z", lastUsedAt: "2026-01-15T11:00:00Z" },
    { id: "homepage", name: "Homepage", maskedKey: "moji_efgh…5678", createdAt: "2026-01-11T12:00:00Z", lastUsedAt: null }
  ];
  const settings = () => ({ authenticationEnabled: true, username, allowedOrigins: origins, apiKeys: keys });
  return {
    settings: { ...settingsSnapshot, system: { ...settingsSnapshot.system, language: locale } },
    accessSettings: settings,
    updateAccessOrigins: (input: { origins: string[] }) => { origins = input.origins; return settings(); },
    updateAccountCredentials: (input: { input: { username: string; password?: string } }) => { username = input.input.username; return settings(); },
    createAPIKey: ({ name }: { name: string }) => {
      const apiKey = { id: "new", name, maskedKey: "moji_newk…9999", createdAt: "2026-01-15T12:00:00Z", lastUsedAt: null };
      keys = [...keys, apiKey];
      return { key: "moji_synthetic_key_only_shown_once", apiKey };
    },
    renameAPIKey: ({ id, name }: { id: string; name: string }) => { keys = keys.map(key => key.id === id ? { ...key, name } : key); return keys.find(key => key.id === id); },
    deleteAPIKey: ({ id }: { id: string }) => { keys = keys.filter(key => key.id !== id); return true; }
  };
}
for (const locale of ["en", "zh-CN"] as const) for (const theme of ["light", "dark"] as const) {
  test.describe(`${locale} ${theme} access settings`, () => {
    test.use({ graphqlOverrides: async ({}, use) => { await use(accessOverrides(locale)); } });
    test("account modal and named key lifecycle", async ({ page }, info) => {
      await page.addInitScript(value => localStorage.setItem("moji:theme", value), theme);
      const text = locale === "en" ? {
        configure: "Configure account credentials", username: "Username", password: "Password", save: "Save credentials", cancel: "Cancel", create: "Generate API key", name: "Name", done: "Done", rename: "Rename", remove: "Delete", origins: "Allowed origins"
      } : { configure: "配置账户凭证", username: "用户名", password: "密码", save: "保存账户凭证", cancel: "取消", create: "生成 API Key", name: "名称", done: "完成", rename: "重命名", remove: "删除", origins: "允许跨域访问的来源" };
      await page.goto("/settings/system?panel=access");
      await expect(page.getByRole("button", { name: text.configure, exact: true })).toBeVisible();
      await expect(page.getByLabel(text.username, { exact: true })).toHaveCount(0);
      await expect(page.getByText(locale === "en" ? "Save access settings" : "保存访问设置", { exact: true })).toHaveCount(0);
      await expect(page.getByRole("columnheader")).toHaveCount(5);
      await expect(page.locator(".access-key-table tbody tr")).toHaveCount(2);
      await expect(page.locator(".access-key-table time")).toHaveText(["2026-01-10", "2026-01-15", "2026-01-11", "—"]);
      await expect(page.locator('.access-key-actions button:first-child svg').first()).toHaveAttribute("data-icon", "pen-to-square");
      const sidebar = await page.locator(".settings-sidebar").boundingBox();
      const header = await page.locator(".masthead").boundingBox();
      expect(Math.abs(sidebar!.y - header!.y - header!.height)).toBeLessThanOrEqual(1);
      await page.getByRole("button", { name: text.configure, exact: true }).click();
      let dialog = page.getByRole("dialog");
      await expect(dialog.getByLabel(text.username, { exact: true })).toHaveValue("owner");
      await dialog.getByLabel(text.username, { exact: true }).fill("unsaved-owner");
      await dialog.getByRole("button", { name: text.cancel, exact: true }).click();
      await expect(dialog).toHaveCount(0);
      await expect(page.locator(".access-account strong")).toHaveText("owner");
      await expect(page.getByRole("button", { name: text.configure, exact: true })).toBeFocused();
      await page.getByRole("button", { name: text.configure, exact: true }).click();
      dialog = page.getByRole("dialog");
      await expect(dialog.getByLabel(text.username, { exact: true })).toHaveValue("owner");
      const accountHeight = await expectCompactDialog(dialog);
      await page.screenshot({ path: info.outputPath("account-dialog.png"), fullPage: true });
      await dialog.getByLabel(text.password, { exact: true }).fill("new-password");
      expect(await expectCompactDialog(dialog)).toBeGreaterThan(accountHeight);
      const originalViewport = page.viewportSize()!;
      await page.setViewportSize({ width: originalViewport.width, height: 320 });
      await expectCompactDialog(dialog);
      await expect(dialog.getByRole("button", { name: text.cancel, exact: true })).toBeInViewport();
      await page.setViewportSize(originalViewport);
      await dialog.getByRole("button", { name: text.cancel, exact: true }).click();
      await page.getByRole("button", { name: text.create, exact: true }).click();
      dialog = page.getByRole("dialog");
      expect(await expectCompactDialog(dialog)).toBeLessThan(accountHeight);
      await page.screenshot({ path: info.outputPath("create-key-dialog.png"), fullPage: true });
      await dialog.getByRole("textbox", { name: text.name, exact: true }).fill("Test integration");
      await dialog.getByRole("button", { name: text.create, exact: true }).click();
      await expect(dialog.getByText("moji_synthetic_key_only_shown_once", { exact: true })).toBeVisible();
      await expectCompactDialog(dialog);
      await page.screenshot({ path: info.outputPath("created-key.png"), fullPage: true });
      await dialog.getByRole("button", { name: text.done, exact: true }).click();
      await expect(page.getByText("moji_synthetic_key_only_shown_once", { exact: true })).toHaveCount(0);
      await expect(page.locator(".access-key-table tbody tr")).toHaveCount(3);
      let row = page.locator(".access-key-table tbody tr").filter({ hasText: "Test integration" });
      await row.getByRole("button", { name: locale === "en" ? "Rename Test integration" : "重命名 Test integration", exact: true }).click();
      dialog = page.getByRole("dialog");
      await dialog.getByRole("textbox", { name: text.name, exact: true }).fill("Renamed integration");
      await dialog.getByRole("button", { name: text.rename, exact: true }).click();
      row = page.locator(".access-key-table tbody tr").filter({ hasText: "Renamed integration" });
      await expect(row).toBeVisible();
      await expect(row.locator("code")).toHaveText("moji_newk…9999");
      await row.getByRole("button", { name: locale === "en" ? "Delete Renamed integration" : "删除 Renamed integration", exact: true }).click();
      await page.getByRole("dialog").getByRole("button", { name: text.cancel, exact: true }).click();
      await expect(row).toBeVisible();
      await row.getByRole("button", { name: locale === "en" ? "Delete Renamed integration" : "删除 Renamed integration", exact: true }).click();
      await page.getByRole("dialog").getByRole("button", { name: text.remove, exact: true }).click();
      await expect(page.locator(".access-key-table tbody tr")).toHaveCount(2);
      await expect(page.getByRole("cell", { name: "Stash plugin", exact: true })).toBeVisible();
      await page.getByLabel(text.origins).fill("https://stash.example.com\nhttps://another.example.com");
      await expect(page.locator(".settings-save-status")).toHaveCount(0);
      await page.waitForTimeout(650);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      await page.screenshot({ path: info.outputPath(`${locale}-${theme}-access-settings.png`), fullPage: true });
    });
  });
}
