import { expect } from "@playwright/test";
import { test, settingsSnapshot } from "./fixtures";

test.use({graphqlOverrides:{patchSettings:()=>({...settingsSnapshot,system:{...settingsSnapshot.system,language:"auto"}})}});

for (const locale of ["zh-CN", "en"] as const) {
  test(`${locale} release policy fits the viewport and explains manual review`, async ({ page }, testInfo) => {
    await page.addInitScript((value) => localStorage.setItem("moji:locale", value), locale);
    await page.goto("/settings/automation");
    await page.getByRole("tab", {name:locale === "zh-CN" ? "发行策略" : "Release policy",exact:true}).click();
    const vr = page.getByRole("combobox", { name: /VR/ });
    await expect(vr).toHaveValue("REVIEW");
    await expect(vr.locator("option")).toHaveText(locale === "zh-CN"
      ? ["下载", "人工复核", "跳过"]
      : ["Download", "Manual review", "Skip"]);
    await expect(page.getByText(locale === "zh-CN"
      ? "在主页、发现页或演员页打开“下载复核”处理待复核影片。修改策略不会重新处理已有决定。"
      : "Open Download review from Home, Discover or Performers. Policy changes do not reprocess existing decisions.")).toBeVisible();
    const outOfRange = page.getByRole("switch", {name:locale === "zh-CN" ? "超出自动下载日期范围时进入下载复核" : "Review releases outside the automatic download date range",exact:true});
    await expect(outOfRange).toBeChecked();
    await expect(outOfRange).toBeDisabled();
    await page.getByRole("combobox",{name:locale === "zh-CN" ? "自动下载的发行日期范围" : "Release date range for automatic downloads"}).selectOption("ONE_YEAR");
    await expect(outOfRange).toBeEnabled();
    const saved = page.waitForRequest(request=>{
      if(!request.url().endsWith("/graphql") || request.method() !== "POST")return false;
      const body=request.postDataJSON();
      return body.operationName === "PatchSettings" && body.variables.input.tasks?.subscription_release_policy?.review_out_of_range === false;
    });
    await outOfRange.uncheck();
    await saved;
    await expect(outOfRange).not.toBeChecked();
    await page.evaluate(() => document.fonts.ready);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`${locale}-release-policy.png`), fullPage: true });
  });
}
