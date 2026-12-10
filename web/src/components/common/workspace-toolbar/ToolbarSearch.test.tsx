// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToolbarSearch } from "./ToolbarSearch";

afterEach(cleanup);
describe("toolbar search composition", () => {
  it("publishes only the committed composition and ignores a duplicate final input", () => {
    const change = vi.fn();
    render(<ToolbarSearch label="Search" value="" onChange={change} />);
    const input = screen.getByRole("searchbox") as HTMLInputElement;
    fireEvent.compositionStart(input);
    fireEvent.change(input, { target: { value: "zhong " } });
    expect(input.value).toBe("zhong ");
    expect(change).not.toHaveBeenCalled();
    expect(fireEvent.keyDown(input, { key: "Enter", isComposing: true })).toBe(false);
    fireEvent.change(input, { target: { value: "\u4e2d\u6587" } });
    fireEvent.compositionEnd(input, { data: "\u4e2d\u6587" });
    fireEvent.change(input, { target: { value: "\u4e2d\u6587" } });
    expect(change.mock.calls).toEqual([["\u4e2d\u6587"]]);
  });
  it("preserves typed spaces when URL state trims the published value", () => {
    function Search() {
      const [value, setValue] = useState("");
      return <ToolbarSearch label="Search" value={value} onChange={next => setValue(next.trim())} />;
    }
    render(<Search />);
    const input = screen.getByRole("searchbox") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "first " } });
    expect(input.value).toBe("first ");
    fireEvent.change(input, { target: { value: "first second" } });
    expect(input.value).toBe("first second");
  });
  it("accepts external clearing and continues normal live searches", () => {
    const change = vi.fn();
    const view = render(<ToolbarSearch label="Search" value="previous" onChange={change} />);
    view.rerender(<ToolbarSearch label="Search" value="" onChange={change} />);
    const input = screen.getByRole("searchbox") as HTMLInputElement;
    expect(input.value).toBe("");
    fireEvent.change(input, { target: { value: "next" } });
    expect(change).toHaveBeenLastCalledWith("next");
    expect(fireEvent.keyDown(input, { key: "Enter" })).toBe(true);
  });
});
