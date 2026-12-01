import type { IconDefinition } from "@fortawesome/free-solid-svg-icons";

export interface ToolbarAction {
  id: string;
  label: string;
  title?: string;
  icon: IconDefinition;
  onClick?: () => void;
  href?: string;
  pressed?: boolean;
  disabled?: boolean;
  busy?: boolean;
  spinning?: boolean;
  primary?: boolean;
  danger?: boolean;
  showLabel?: boolean;
}
interface FilterBase {
  accessory?: ToolbarAction;
  id: string;
  label: string;
  options: readonly { value: string; label: string }[];
}
export type ToolbarFilter = FilterBase & (
  | { multiple?: false; value: string; onChange: (value: string) => void }
  | { multiple: true; value: string[]; allLabel: string; selectedLabel: string; onChange: (value: string[]) => void }
);
export interface ToolbarContent {
  search?: { label: string; value: string; onChange: (value: string) => void };
  filters?: readonly ToolbarFilter[];
  actions: readonly ToolbarAction[];
  summary?: string;
}
