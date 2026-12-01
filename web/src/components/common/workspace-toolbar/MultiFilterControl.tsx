import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronDown } from "@fortawesome/free-solid-svg-icons";
import type { ToolbarFilter } from "./types";

type MultiFilter = Extract<ToolbarFilter, { multiple: true }>;
export function MultiFilterControl({
  filter,
  measuring,
}: {
  filter: MultiFilter;
  measuring: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ left: 0, top: 0, maxHeight: 240 });
  const root = useRef<HTMLDivElement>(null),
    button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const caption = !filter.value.length
    ? filter.allLabel
    : filter.value.length === 1
      ? (filter.options.find((option) => option.value === filter.value[0])
          ?.label ?? filter.selectedLabel)
      : filter.selectedLabel;
  useEffect(() => {
    if (!open) return;
    const outside = (event: MouseEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target))
        setOpen(false);
    };
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, [open]);
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const box = button.current!.getBoundingClientRect(),
        viewport = window.visualViewport;
      const left = viewport?.offsetLeft ?? 0,
        top = viewport?.offsetTop ?? 0;
      const right = left + (viewport?.width ?? innerWidth),
        bottom = top + (viewport?.height ?? innerHeight);
      const below = bottom - box.bottom - 12,
        above = box.top - top - 12;
      const height = Math.min(240, Math.max(below, above));
      setPosition({
        left: Math.max(left + 8, Math.min(box.left, right - 288)),
        top:
          below >= height
            ? box.bottom + 4
            : Math.max(top + 8, box.top - height - 4),
        maxHeight: Math.max(80, height),
      });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    window.visualViewport?.addEventListener("resize", place);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      window.visualViewport?.removeEventListener("resize", place);
    };
  }, [open]);
  if (measuring)
    return (
      <span className="workspace-toolbar__filter workspace-multi-filter__trigger">
        {caption}
        <FontAwesomeIcon icon={faChevronDown} />
      </span>
    );
  return (
    <div
      ref={root}
      className="workspace-multi-filter"
      onBlur={(event) => {
        if (
          event.relatedTarget instanceof Node &&
          !root.current?.contains(event.relatedTarget)
        )
          setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          button.current?.focus();
        }
      }}
    >
      <button
        ref={button}
        type="button"
        className="workspace-toolbar__filter workspace-multi-filter__trigger"
        aria-label={filter.label}
        title={caption}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
      >
        <span>{caption}</span>
        <FontAwesomeIcon icon={faChevronDown} />
      </button>
      {open ? (
        <div
          id={id}
          className="workspace-multi-filter__options"
          role="group"
          aria-label={filter.label}
          style={position}
        >
          <label>
            <input
              type="checkbox"
              checked={!filter.value.length}
              onChange={() => filter.onChange([])}
            />
            <span>{filter.allLabel}</span>
          </label>
          {filter.options.map((option) => (
            <label key={option.value}>
              <input
                type="checkbox"
                value={option.value}
                checked={filter.value.includes(option.value)}
                onChange={(event) =>
                  filter.onChange(
                    event.target.checked
                      ? [...filter.value, option.value]
                      : filter.value.filter((value) => value !== option.value),
                  )
                }
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
      ) : null}
    </div>
  );
}
