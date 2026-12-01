import { expect, type Locator } from "@playwright/test";
import { test } from "./fixtures";

async function filtersFillTheirContainers(row: Locator) {
 return row.evaluate(row => [...row.children].filter(node => (node as HTMLElement).dataset.kind === "filter" && node.getBoundingClientRect().width > 0).every(slot => {
  const bounds=slot.getBoundingClientRect();
  const controls=[...slot.querySelectorAll("select,button")].map(node=>node.getBoundingClientRect()).filter(box=>box.width>0);
  if(!controls.length)return false;
  const left=Math.min(...controls.map(box=>box.left)),right=Math.max(...controls.map(box=>box.right));
  const gaps=controls.slice(1).map((box,index)=>Math.abs(box.left-controls[index].right));
  return Math.abs(bounds.left-left)<=1 && Math.abs(bounds.right-right)<=1 && gaps.every(gap=>gap<=5);
 }));
}

for(const locale of ["zh-CN","en"] as const){
 test(`${locale} review filter containers do not reserve blank space at intermediate widths`,async({page})=>{
  test.setTimeout(60000);
  await page.addInitScript(locale=>localStorage.setItem("moji:locale",locale),locale);
  const widths=Array.from({length:13},(_,index)=>700+index*25);
  for(const selected of [false,true]){
   await page.goto(`/?review=1${selected?'&review.performer=review-actor':''}`);
   await expect(page.locator(".release-review__item")).toHaveCount(2);
   await page.evaluate(()=>document.fonts.ready);
   const row=page.locator(".release-review .workspace-toolbar__panel.is-active > .workspace-toolbar__row");
   for(const width of [...widths,...[...widths].reverse()]){
    await page.setViewportSize({width,height:1000});
    await expect.poll(()=>filtersFillTheirContainers(row)).toBe(true);
   }
  }
 });
}

test("review toolbar stays on one line across narrowing and widening",async({page})=>{
 test.setTimeout(60000);
 await page.addInitScript(()=>localStorage.setItem("moji:locale","en"));
 await page.goto("/?review=1");
 await expect(page.locator(".release-review__item")).toHaveCount(2);
 const toolbar=page.locator(".release-review .workspace-toolbar");
 const widths=[1440,1200,1100,1000,900,800,700,600,500,420,380,360,320];
 for(const selecting of [false,true]){
  if(selecting)await toolbar.getByRole("button",{name:"Enter selection mode"}).click();
  for(const width of [...widths,...[...widths].reverse()]){
   await page.setViewportSize({width,height:1000});
   await expect.poll(()=>toolbar.locator(".workspace-toolbar__panel.is-active > .workspace-toolbar__row").evaluate(row=>{
    const bounds=row.getBoundingClientRect();
    const boxes=[...row.children].map(node=>node.getBoundingClientRect()).filter(box=>box.width>0&&box.height>0);
    const centers=boxes.map(box=>(box.top+box.bottom)/2);
    const gaps=boxes.slice(1).map((box,index)=>box.left-boxes[index].right);
    return row.scrollWidth<=row.clientWidth+1 && boxes.every(box=>box.left>=bounds.left-1 && box.right<=bounds.right+1)
      && Math.max(...centers)-Math.min(...centers)<1.1 && gaps.every(gap=>gap<=9 && gap>=-1);
   })).toBe(true);
  }
 }
 await toolbar.getByRole("button",{name:"Exit selection mode"}).click();
 await page.setViewportSize({width:320,height:1000});
 const more=toolbar.locator(".workspace-toolbar__panel.is-active button.workspace-toolbar__more");
 await more.click();
 const menu=page.getByRole("dialog",{name:"More actions and filters"});
 await expect(menu.getByRole("button",{name:"Performer"})).toBeVisible();
 await menu.getByRole("button",{name:"Performer"}).click();
 await expect(menu.getByRole("checkbox",{name:"Example performer",exact:true})).toBeVisible();
 await menu.getByRole("checkbox",{name:"Example performer",exact:true}).press("Escape");
 await expect(menu).toBeVisible();
 await menu.press("Escape");
 await expect(more).toBeFocused();
});
