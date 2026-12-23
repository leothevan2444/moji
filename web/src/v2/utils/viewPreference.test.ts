// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { readStoredViewMode, resolveViewMode, writeStoredViewMode } from "./viewPreference";

describe("viewPreference", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("persists and restores valid view modes with fallback for unknown values", () => {
    expect(readStoredViewMode("moji:test:view", ["list", "grid"] as const, "list")).toBe("list");
    writeStoredViewMode("moji:test:view", "grid");
    expect(readStoredViewMode("moji:test:view", ["list", "grid"] as const, "list")).toBe("grid");
    window.localStorage.setItem("moji:test:view", "invalid");
    expect(readStoredViewMode("moji:test:view", ["list", "grid"] as const, "list")).toBe("list");
  });

  it("prioritizes explicit URL param over stored preference and fallback", () => {
    writeStoredViewMode("moji:test:upcoming", "grid");
    expect(
      resolveViewMode("calendar", "moji:test:upcoming", ["grid", "calendar"] as const, "calendar"),
    ).toBe("calendar");
    expect(
      resolveViewMode(null, "moji:test:upcoming", ["grid", "calendar"] as const, "calendar"),
    ).toBe("grid");
  });
});
