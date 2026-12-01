// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LoadingContent } from "./LoadingContent";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: () => "Loading" }),
}));
afterEach(cleanup);
it("hides and disables access to stale detail controls without discarding a local draft", () => {
  const view = (loading: boolean) => (
    <LoadingContent loading={loading} preserve>
      <input aria-label="Draft" defaultValue="saved" />
    </LoadingContent>
  );
  const result = render(view(false));
  const input = screen.getByRole("textbox") as HTMLInputElement;
  fireEvent.change(input, { target: { value: "unsaved edit" } });
  result.rerender(view(true));
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.getByRole("status")).toBeTruthy();
  result.rerender(view(false));
  expect(screen.getByRole("textbox")).toBe(input);
  expect(input.value).toBe("unsaved edit");
});
