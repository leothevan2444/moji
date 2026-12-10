import { useEffect, useRef, useState } from "react";
import type { ToolbarContent } from "./types";

export function ToolbarSearch({ label, value, onChange }: NonNullable<ToolbarContent["search"]>) {
  const [draft, setDraft] = useState(value);
  const composing = useRef(false);
  const published = useRef(value);

  useEffect(() => {
    if (composing.current) return;
    published.current = value;
    // URL-backed searches trim whitespace. Preserve spaces being typed while
    // still accepting external changes such as clearing filters or navigation.
    setDraft(current => current.trim() === value ? current : value);
  }, [value]);

  const publish = (next: string) => {
    if (next === published.current) return;
    published.current = next;
    onChange(next);
  };
  return <input type="search" data-kind="search" className="workspace-toolbar__search"
    aria-label={label} placeholder={label} value={draft}
    onCompositionStart={() => { composing.current = true; }}
    onCompositionEnd={event => {
      composing.current = false;
      setDraft(event.currentTarget.value);
      publish(event.currentTarget.value);
    }}
    onChange={event => {
      setDraft(event.currentTarget.value);
      if (!composing.current && !(event.nativeEvent as InputEvent).isComposing) publish(event.currentTarget.value);
    }}
    onKeyDown={event => {
      if (event.key === "Enter" && (composing.current || event.nativeEvent.isComposing || event.keyCode === 229)) event.preventDefault();
    }} />;
}
