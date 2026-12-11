import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useClickOutside } from "../../hooks/useClickOutside";

interface AnchoredPopoverProps {
  id: string;
  anchor: RefObject<HTMLElement | null>;
  className: string;
  ariaLabel: string;
  onClose: (restoreFocus: boolean) => void;
  children: ReactNode;
}

interface PopoverPosition {
  left: number;
  top: number;
  maxHeight: number;
  maxWidth: number;
}

const FOCUSABLE_SELECTOR = "select:not(:disabled),button:not(:disabled),a";

export function AnchoredPopover({ id, anchor, className, ariaLabel, onClose, children }: AnchoredPopoverProps) {
  const panel = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<PopoverPosition | null>(null);
  useClickOutside([anchor, panel], () => onClose(false), true);

  useLayoutEffect(() => {
    const place = () => {
      if (!panel.current || !anchor.current) return;
      const target = anchor.current.getBoundingClientRect();
      const box = panel.current.getBoundingClientRect();
      const viewport = window.visualViewport;
      const left = viewport?.offsetLeft ?? 0;
      const top = viewport?.offsetTop ?? 0;
      const right = left + (viewport?.width ?? innerWidth);
      const bottom = top + (viewport?.height ?? innerHeight);
      if (target.bottom < top || target.top > bottom || target.right < left || target.left > right) {
        onClose(false);
        return;
      }
      // Keep fractional CSS widths: offsetWidth rounding can oscillate at non-integer zoom.
      const computedWidth = parseFloat(getComputedStyle(panel.current).width);
      const scale = (computedWidth > 0 ? box.width / computedWidth : 1) || 1;
      const desiredLeft = getComputedStyle(anchor.current).direction === "rtl" ? target.left : target.right - box.width;
      const desiredTop = target.bottom + 8 + box.height <= bottom - 8 ? target.bottom + 8 : target.top - box.height - 8;
      setPosition({
        left: Math.max(left + 8, Math.min(desiredLeft, right - box.width - 8)) / scale,
        top: Math.max(top + 8, Math.min(desiredTop, bottom - box.height - 8)) / scale,
        maxHeight: (bottom - top - 16) / scale,
        maxWidth: (right - left - 16) / scale
      });
    };

    place();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    if (panel.current) observer?.observe(panel.current);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    window.visualViewport?.addEventListener("resize", place);
    window.visualViewport?.addEventListener("scroll", place);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      window.visualViewport?.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("scroll", place);
    };
  }, [anchor, onClose]);

  const positioned = position !== null;
  useLayoutEffect(() => {
    if (!positioned) return;
    (panel.current?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR) ?? panel.current)?.focus({ preventScroll: true });
  }, [positioned]);

  const portalTarget = anchor.current?.closest(".drawer") ?? document.body;

  return createPortal(
    <div
      ref={panel}
      id={id}
      className={className}
      tabIndex={-1}
      role="dialog"
      aria-label={ariaLabel}
      style={{
        left: position?.left ?? 0,
        top: position?.top ?? 0,
        maxHeight: position?.maxHeight,
        maxWidth: position?.maxWidth,
        visibility: position ? "visible" : "hidden"
      }}
      onBlur={(event) => {
        const next = event.relatedTarget;
        if (next instanceof Node && !panel.current?.contains(next) && !anchor.current?.contains(next)) {
          onClose(false);
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onClose(true);
        }
        if (event.key === "Tab") {
          const controls = [...(panel.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? [])];
          if (!controls.length) onClose(true);
          else if (event.shiftKey && event.target === controls[0]) {
            event.preventDefault();
            onClose(true);
          } else if (!event.shiftKey && event.target === controls.at(-1)) {
            onClose(true);
          }
        }
      }}
    >
      {children}
    </div>,
    portalTarget
  );
}
