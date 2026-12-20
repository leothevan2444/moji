// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  UI_VERSION_STORAGE_KEY,
  applyUiVersionAttribute,
  readStoredUiVersion,
  resolveBootUiVersion,
  writeStoredUiVersion,
} from "./uiVersion";

describe("uiVersion", () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete document.documentElement.dataset.ui;
    window.history.replaceState(null, "", "/tasks?status=failed");
  });

  it("defaults to v1 when unset or invalid", () => {
    expect(readStoredUiVersion()).toBe("v1");
    window.localStorage.setItem(UI_VERSION_STORAGE_KEY, "invalid");
    expect(readStoredUiVersion()).toBe("v1");
  });

  it("persists and reads v2 preference", () => {
    writeStoredUiVersion("v2");
    expect(readStoredUiVersion()).toBe("v2");
    applyUiVersionAttribute("v2");
    expect(document.documentElement.dataset.ui).toBe("v2");
  });

  it("honors ?ui=v2 query override, persists it, and cleans the URL parameter", () => {
    window.history.replaceState(null, "", "/tasks?status=failed&ui=v2#top");
    expect(resolveBootUiVersion()).toBe("v2");
    expect(window.localStorage.getItem(UI_VERSION_STORAGE_KEY)).toBe("v2");
    expect(window.location.pathname).toBe("/tasks");
    expect(window.location.search).toBe("?status=failed");
    expect(window.location.hash).toBe("#top");
  });

  it("ignores unknown ?ui values and falls back to stored preference", () => {
    writeStoredUiVersion("v2");
    window.history.replaceState(null, "", "/performers?ui=v99");
    expect(resolveBootUiVersion()).toBe("v2");
    expect(window.location.search).toBe("?ui=v99");
  });
});
