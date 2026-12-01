// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { faUsers, faHeart, faBookmark } from "@fortawesome/free-solid-svg-icons";
import i18n from "../../i18n/i18n";
import { FilterCountHeading } from "./FilterCountHeading";

beforeEach(async () => { await i18n.changeLanguage("en"); });
afterEach(cleanup);
it("supports keyboard exploration without changing filters, zero counts and unknown counts", async () => {
  const onChange = vi.fn(), user = userEvent.setup();
  render(<FilterCountHeading title="Performers" kind="performers" value="all" onChange={onChange} items={[
    {id:"all",label:"All performers",icon:faUsers,count:12},
    {id:"favorite",label:"Stash favorites",icon:faHeart,count:0},
    {id:"subscribed",label:"Subscribed",icon:faBookmark,count:null},
  ]} />);
  const group = within(screen.getByRole("toolbar", {name:"Filter performers by scope"}));
  const all = group.getByRole("button", {name:"All performers 12"});
  const favorite = group.getByRole("button", {name:"Stash favorites 0"});
  const unknown = group.getByRole("button", {name:"Subscribed —"});
  expect(unknown.title).toBe("Show only Subscribed · Count unavailable");
  expect(favorite.title).toBe("Show only Stash favorites · 0 performers");
  all.focus();
  await user.keyboard("{ArrowRight}");
  expect(document.activeElement).toBe(favorite);
  expect(all.getAttribute("aria-pressed")).toBe("true");
  expect(onChange).not.toHaveBeenCalled();
  await user.keyboard("{Enter}");
  expect(onChange).toHaveBeenCalledExactlyOnceWith("favorite");
  await user.keyboard("{End}");
  expect(document.activeElement).toBe(unknown);
  await user.keyboard("{Home}");
  expect(document.activeElement).toBe(all);
  await user.keyboard(" ");
  expect(onChange).toHaveBeenCalledTimes(1);
});

it("keeps confirmed counts while switching types and applies the next counts silently", () => {
  const items = [{id:"all",label:"All performers",icon:faUsers,count:12}, {id:"favorite",label:"Favorites",icon:faHeart,count:3}];
  const view = render(<FilterCountHeading title="Performers" kind="performers" value="all" items={items} loading silentAfterLoad onChange={() => {}} />);
  const toolbar = screen.getByRole("toolbar");
  expect(toolbar.getAttribute("aria-busy")).toBe("true");
  expect(within(toolbar).getByRole("button", {name:"All performers —"})).toBeTruthy();
  view.rerender(<FilterCountHeading title="Performers" kind="performers" value="all" items={items} silentAfterLoad onChange={() => {}} />);
  view.rerender(<FilterCountHeading title="Performers" kind="performers" value="favorite" items={items.map(item => ({...item,count:undefined}))} loading silentAfterLoad onChange={() => {}} />);
  expect(toolbar.hasAttribute("aria-busy")).toBe(false);
  expect(within(toolbar).getByRole("button", {name:"All performers 12"})).toBeTruthy();
  expect(within(toolbar).getByRole("button", {name:"Favorites 3"}).getAttribute("aria-pressed")).toBe("true");
  view.rerender(<FilterCountHeading title="Performers" kind="performers" value="favorite" items={[items[0], {...items[1],count:0}]} silentAfterLoad onChange={() => {}} />);
  expect(within(toolbar).getByRole("button", {name:"Favorites 0"}).title).toBe("Show only Favorites · 0 performers");
});
