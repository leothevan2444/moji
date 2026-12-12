import { expect } from "@playwright/test";
import { test } from "./fixtures";

const title = "A very long release title with many words that should stay on a single line even as the review window gets narrower. ".repeat(4);
const actors = Array.from({length:25},(_,index)=>`Performer ${index + 1}`).join("、");
const film = {key:"long-film",code:"LONG-123",title,date:"2026-01-01",url:null,imageUrl:null,source:"stash-box:https://example.test/graphql",vr:false,status:"PENDING",reasonCode:"group_behavior_review",error:null,taskId:null,seenAt:"2026-01-15T00:00:00Z",updatedAt:"2026-01-15T00:00:00Z",performerNames:actors.split("、"),performers:[]};
test.use({graphqlOverrides:{
 releaseReviews:()=>({totalCount:1,pendingCount:1,failedCount:0,historyCount:0,page:1,pageSize:24,totalPages:1,performers:[],items:[film]}),
 processReleaseReviews:()=>({succeededCount:1,skippedCount:0,failedCount:0,results:[{key:film.key,outcome:"SUCCEEDED",reasonCode:"UPDATED",release:null}]}),
}});

test("review cards clamp text and keep compact decisions beside the code",async({page})=>{
 await page.addInitScript(()=>localStorage.setItem("moji:locale","en"));
 await page.goto("/?review=1");
 const card=page.locator(".release-review__item");
 await expect(card).toHaveCount(1);
 await expect(card.locator(".release-review__title")).toHaveAttribute("title",title);
 await expect(card.locator(".release-review__actors")).toHaveAttribute("title",actors);
 for(const width of [1440,700,520,393,320,1440]){
  await page.setViewportSize({width,height:1000});
  const dimensions=await card.evaluate(node=>{
   const title=node.querySelector<HTMLElement>(".release-review__title")!,actors=node.querySelector<HTMLElement>(".release-review__actors")!;
   const cover=node.querySelector<HTMLElement>(".release-review__cover")!.getBoundingClientRect();
   const box=node.getBoundingClientRect(),buttons=node.querySelector(".release-review__actions")!.getBoundingClientRect(),code=node.querySelector("h3")!.getBoundingClientRect();
   const firstBtn=node.querySelector<HTMLElement>(".release-review__decision")!.getBoundingClientRect();
   return {title:title.clientHeight,titleLine:parseFloat(getComputedStyle(title).lineHeight),actors:actors.clientHeight,actorLine:parseFloat(getComputedStyle(actors).lineHeight),coverWidth:cover.width,coverHeight:cover.height,btnWidth:firstBtn.width,btnHeight:firstBtn.height,top:buttons.top-box.top,right:box.right-buttons.right,aligned:buttons.top<=code.bottom&&buttons.bottom>=code.top,spacing:title.getBoundingClientRect().top-code.bottom,overflow:node.scrollWidth>node.clientWidth};
  });
  expect(dimensions.title).toBeLessThanOrEqual(dimensions.titleLine*2+1);
  expect(dimensions.actors).toBeLessThanOrEqual(dimensions.actorLine*2+1);
  expect(dimensions.coverWidth).toBeGreaterThan(dimensions.coverHeight);
  expect(dimensions.btnWidth).toBeGreaterThanOrEqual(38);
  expect(dimensions.btnHeight).toBeGreaterThanOrEqual(38);
  expect(dimensions.overflow).toBe(false);
  expect(dimensions.top).toBeLessThanOrEqual(17);expect(dimensions.right).toBeLessThanOrEqual(17);expect(dimensions.aligned).toBe(true);
  expect(dimensions.spacing).toBeLessThanOrEqual(18);
  for(const label of ["Download release","Do not download"]){
    const button=card.getByRole("button",{name:label,exact:true});
    await expect(button).toHaveAttribute("title",label);
    await expect(button).toHaveCSS("border-top-width","0px");
    await expect(button.locator(".release-review__decision-label")).toBeHidden();
    await expect(button.locator("svg")).toBeVisible();
  }
  expect(await card.getByRole("button",{name:"Download release",exact:true}).evaluate(node=>getComputedStyle(node).color)).not.toBe(await card.getByRole("button",{name:"Do not download",exact:true}).evaluate(node=>getComputedStyle(node).color));
 }
});

test("review action summaries disappear with the shared toast",async({page})=>{
 await page.addInitScript(()=>localStorage.setItem("moji:locale","en"));
 await page.goto("/?review=1");
 await expect(page.locator(".release-review__item")).toHaveCount(1);
 await page.clock.install();
 await page.getByRole("button",{name:"Do not download",exact:true}).click();
 const toast=page.locator(".toast-card").filter({hasText:"1 succeeded, 0 unchanged, 0 failed."});
 await expect(toast).toBeVisible();
 await page.clock.fastForward(10500);
 await expect(toast).toHaveCount(0);
 await expect(page.locator(".release-review__results")).toHaveCount(0);
});
