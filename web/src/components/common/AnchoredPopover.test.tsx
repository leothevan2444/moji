// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AnchoredPopover } from "./AnchoredPopover";

afterEach(cleanup);

function Harness({ inDrawer = false, onClose }: { inDrawer?: boolean; onClose: (restoreFocus: boolean) => void }) {
  const anchor = useRef<HTMLButtonElement>(null);
  const content = (
    <>
      <button ref={anchor} type="button">Trigger</button>
      <AnchoredPopover id="test-popover" anchor={anchor} className="test-popover" ariaLabel="Popover options" onClose={onClose}>
        <button type="button">First action</button>
        <button type="button">Last action</button>
      </AnchoredPopover>
    </>
  );
  return (
    <div>
      <button type="button">Outside</button>
      {inDrawer ? <div className="drawer" data-testid="drawer-host">{content}</div> : content}
    </div>
  );
}

describe("AnchoredPopover", () => {
  it("focuses first control and closes with Escape or outside click", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<Harness onClose={onClose} />);

    const dialog = screen.getByRole("dialog", { name: "Popover options" });
    expect(dialog.parentElement).toBe(document.body);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "First action" }));

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenNthCalledWith(1, true);

    await user.click(screen.getByRole("button", { name: "Outside" }));
    expect(onClose).toHaveBeenNthCalledWith(2, false);
  });

  it("portals inside nearest .drawer container when anchored inside a drawer", () => {
    const onClose = vi.fn();
    render(<Harness inDrawer onClose={onClose} />);
    const dialog = screen.getByRole("dialog", { name: "Popover options" });
    expect(dialog.parentElement).toBe(screen.getByTestId("drawer-host"));
  });
});
