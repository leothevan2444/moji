import { type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { AnchoredPopover } from "../AnchoredPopover";
import { ActionControl, FilterControl } from "./ToolbarControls";
import type { ToolbarAction, ToolbarFilter } from "./types";

export function ToolbarOverflow({ id, anchor, filters, actions, onClose }: {
  id: string;
  anchor: RefObject<HTMLButtonElement | null>;
  filters: readonly ToolbarFilter[];
  actions: readonly ToolbarAction[];
  onClose: (restoreFocus: boolean) => void;
}) {
  const { t } = useTranslation();

  return (
    <AnchoredPopover
      id={id}
      anchor={anchor}
      className="workspace-toolbar-menu"
      ariaLabel={t("workspaceToolbar.more")}
      onClose={onClose}
    >
      {filters.map((filter) => (
        <FilterControl key={filter.id} filter={filter} />
      ))}
      {actions.map((action) => (
        <span
          key={action.id}
          onClick={(event) => {
            if (!action.disabled && event.target instanceof Element && event.target.closest("button,a")) {
              onClose(true);
            }
          }}
        >
          <ActionControl action={action} menu />
        </span>
      ))}
    </AnchoredPopover>
  );
}
