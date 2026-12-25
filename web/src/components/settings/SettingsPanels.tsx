import { createContext, useContext, type ReactNode } from "react";
import type { SettingsTab } from "../../types";

export const SETTINGS_PANELS = {
  indexers: ["sites", "definitions", "connection", "cache"],
  downloader: ["connection", "speed", "cleanup"],
  stash: ["connection", "delivery", "metadata"],
  tasks: ["schedule", "releases", "resources", "deletion"],
  system: ["general", "access", "imageCache"],
  about: []
} as const satisfies Record<SettingsTab, readonly string[]>;

export const SettingsPanelContext = createContext<string | null>(null);
export const useSettingsPanel = () => useContext(SettingsPanelContext);

// Keep each form mounted while changing subpages so local edits, errors and
// in-flight autosaves retain their original ownership and lifecycle.
export function SettingsSubpanel({ id, children }: { id: string | string[]; children: ReactNode }) {
  const active = useSettingsPanel();
  const visible = active === null || (Array.isArray(id) ? id.includes(active) : active === id);
  return <div className="settings-subpanel" hidden={!visible}>{children}</div>;
}
