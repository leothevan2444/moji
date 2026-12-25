import type { IconDefinition } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

const DENSITIES = ["inline", "stacked", "selected", "icons"] as const;
type Density = (typeof DENSITIES)[number];

interface FilterLayout {
  readonly density: Density;
  readonly widths: number[];
}

interface WindowRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface V2StatusFilterItem {
  readonly id: string;
  readonly label: string;
  readonly icon: IconDefinition;
  readonly count?: number | null;
}

export interface V2StatusFilterGroupProps {
  readonly kind: "tasks" | "performers" | "reviews";
  readonly value: string;
  readonly items: readonly V2StatusFilterItem[];
  readonly loading?: boolean;
  readonly silentAfterLoad?: boolean;
  readonly onChange: (value: string) => void;
}

/**
 * V2 segmented status filter button group modeled on v1 FilterCountHeading's
 * 4-tier responsive density measurement, smooth sliding indicator, and keyboard
 * toolbar navigation, styled natively in V2 editorial flat tokens.
 */
export function V2StatusFilterGroup({
  kind,
  value,
  items,
  loading = false,
  silentAfterLoad = false,
  onChange,
}: Readonly<V2StatusFilterGroupProps>) {
  const { t } = useTranslation();
  const [confirmedCounts, setConfirmedCounts] = useState<
    Record<string, number | null | undefined> | null
  >(null);

  useLayoutEffect(() => {
    if (silentAfterLoad && !loading) {
      setConfirmedCounts(Object.fromEntries(items.map((item) => [item.id, item.count])));
    }
  }, [items, loading, silentAfterLoad]);

  const showLoading = loading && !(silentAfterLoad && confirmedCounts);

  const rootRef = useRef<HTMLDivElement>(null);
  const groupRef = useRef<HTMLDivElement>(null);
  const probesRef = useRef<Partial<Record<Density, HTMLDivElement>>>({});
  const [windowReady, setWindowReady] = useState(false);
  const [layout, setLayout] = useState<FilterLayout>({ density: "inline", widths: [] });

  const motionRef = useRef<{
    value: string;
    current: WindowRect | null;
    from: WindowRect | null;
    clock: Animation | null;
    layout: FilterLayout | null;
  }>({ value, current: null, from: null, clock: null, layout: null });

  useLayoutEffect(() => () => {
    motionRef.current.clock?.cancel();
  }, []);

  useLayoutEffect(() => {
    const measure = () => {
      const root = rootRef.current;
      if (!root || DENSITIES.some((mode) => !probesRef.current[mode])) return;
      const available = Math.max(0, root.clientWidth - 2);
      const density =
        DENSITIES.find((mode) => probesRef.current[mode]!.scrollWidth <= available) ?? "icons";
      const widths = [...probesRef.current[density]!.children].map(
        (node) => parseFloat(getComputedStyle(node).width) || 0,
      );
      setLayout((old) =>
        old.density === density &&
        old.widths.length === widths.length &&
        old.widths.every((w, i) => Math.abs(w - widths[i]) < 0.01)
          ? old
          : { density, widths },
      );
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    if (rootRef.current) observer.observe(rootRef.current);
    for (const node of Object.values(probesRef.current)) {
      if (node) observer.observe(node);
    }
    return () => observer.disconnect();
  }, [items, value]);

  useLayoutEffect(() => {
    const node = groupRef.current;
    const selected = node?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]');
    if (!node || !selected) {
      motionRef.current.clock?.cancel();
      motionRef.current.clock = null;
      setWindowReady(false);
      return;
    }

    const state = motionRef.current;
    const buttons = [...node.querySelectorAll("button")];
    const reduced =
      typeof matchMedia === "undefined" ? null : matchMedia("(prefers-reduced-motion: reduce)");

    if (state.value !== value || (state.clock && state.layout !== layout)) {
      state.clock?.cancel();
      state.clock = null;
      state.value = value;
      state.from = state.current;
      const style = getComputedStyle(selected);
      const durationText = style.transitionDuration.split(",")[0].trim();
      const duration = parseFloat(durationText) * (durationText.endsWith("ms") ? 1 : 1000);
      const easing = style.transitionTimingFunction.split(/,(?![^(]*\))/)[0].trim();
      if (
        state.from &&
        duration > 0 &&
        !reduced?.matches &&
        typeof Animation !== "undefined" &&
        typeof KeyframeEffect !== "undefined"
      ) {
        state.clock = new Animation(
          new KeyframeEffect(null, [], { duration, easing, fill: "both" }),
          document.timeline,
        );
        state.clock.play();
        state.clock.startTime = document.timeline.currentTime;
      }
    }
    state.layout = layout;

    let frameId = 0;
    const update = () => {
      if (frameId) cancelAnimationFrame(frameId);
      frameId = 0;
      if (reduced?.matches) {
        state.clock?.cancel();
        state.clock = null;
      }
      const frame = node.getBoundingClientRect();
      const target = selected.getBoundingClientRect();
      const style = getComputedStyle(node);
      const scale = frame.width / (parseFloat(style.width) || node.offsetWidth || 1) || 1;
      const actual: WindowRect = {
        x: (target.left - frame.left) / scale - node.clientLeft,
        y: (target.top - frame.top) / scale - node.clientTop,
        width: target.width / scale,
        height: target.height / scale,
      };
      const progress = state.clock ? Number(state.clock.effect?.getComputedTiming().progress ?? 0) : 1;
      const from = state.from;
      const finalWidth = layout.widths[items.findIndex((item) => item.id === value)] || actual.width;
      const rect =
        from && progress < 1
          ? {
              x: from.x + (actual.x - from.x) * progress,
              y: from.y + (actual.y - from.y) * progress,
              width: from.width + (finalWidth - from.width) * progress,
              height: from.height + (actual.height - from.height) * progress,
            }
          : actual;

      node.style.setProperty("--v2-fg-x", `${rect.x}px`);
      node.style.setProperty("--v2-fg-y", `${rect.y}px`);
      node.style.setProperty("--v2-fg-w", `${rect.width}px`);
      node.style.setProperty("--v2-fg-h", `${rect.height}px`);
      state.current = rect;
      setWindowReady(selected.offsetWidth > 0 && selected.offsetHeight > 0);
      if (progress >= 1) {
        state.clock?.cancel();
        state.clock = null;
        state.from = null;
      }
      const resizing = buttons.some((button) =>
        (button.getAnimations?.() ?? []).some(
          (anim) =>
            "transitionProperty" in anim &&
            anim.transitionProperty === "width" &&
            (anim.playState === "running" || anim.pending),
        ),
      );
      if (state.clock || resizing) frameId = requestAnimationFrame(update);
    };

    update();
    reduced?.addEventListener("change", update);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(node);
    buttons.forEach((button) => observer?.observe(button));
    return () => {
      if (frameId) cancelAnimationFrame(frameId);
      observer?.disconnect();
      reduced?.removeEventListener("change", update);
    };
  }, [value, items, layout]);

  const renderItems = (measuring = false) =>
    items.map((item, index) => {
      const confirmed =
        loading && silentAfterLoad && confirmedCounts ? confirmedCounts[item.id] : item.count;
      const known = !showLoading && confirmed !== undefined && confirmed !== null;
      const countText = known ? String(confirmed) : "—";
      const ariaName = `${item.label} ${countText}`;
      const tooltip = `${t("filterCount.showOnly", { label: item.label })} · ${
        known ? t(`filterCount.${kind}Count`, { count: confirmed }) : t("filterCount.unknown")
      }`;
      const active = item.id === value;
      const className = `v2-filter-group__item${active ? " is-active" : ""}`;
      const content = (
        <>
          <span className="v2-filter-group__identity">
            <FontAwesomeIcon icon={item.icon} className="v2-filter-group__icon" aria-hidden="true" />
            <span className="v2-filter-group__label">{item.label}</span>
          </span>
          <span className={`v2-filter-group__count v2-mono${showLoading ? " is-loading" : ""}`}>
            {countText}
          </span>
        </>
      );

      if (measuring) {
        return (
          <span key={item.id} className={className}>
            {content}
          </span>
        );
      }

      return (
        <button
          key={item.id}
          type="button"
          className={className}
          style={layout.widths[index] > 0 ? { width: layout.widths[index] } : undefined}
          aria-label={ariaName}
          title={tooltip}
          aria-pressed={active}
          tabIndex={active ? 0 : -1}
          onClick={() => {
            if (item.id !== value) onChange(item.id);
          }}
        >
          {content}
        </button>
      );
    });

  return (
    <div ref={rootRef} className="v2-filter-group">
      <div
        ref={groupRef}
        data-window-ready={windowReady || undefined}
        data-density={layout.density}
        className={`v2-filter-group__items is-${layout.density}`}
        role="toolbar"
        aria-label={t(`filterCount.${kind}Label`)}
        aria-busy={showLoading || undefined}
        onKeyDown={(event) => {
          const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
          if (!keys.includes(event.key)) return;
          const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button")];
          const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
          const dir = getComputedStyle(event.currentTarget).direction === "rtl" ? -1 : 1;
          const next =
            event.key === "Home"
              ? 0
              : event.key === "End"
                ? buttons.length - 1
                : (index + (event.key === "ArrowRight" ? dir : -dir) + buttons.length) %
                  buttons.length;
          event.preventDefault();
          buttons[next]?.focus();
        }}
      >
        {renderItems(false)}
      </div>

      <div className="v2-filter-group__measurement" aria-hidden="true" inert>
        {DENSITIES.map((mode) => (
          <div
            key={mode}
            ref={(node) => {
              if (node) probesRef.current[mode] = node;
              else delete probesRef.current[mode];
            }}
            className={`v2-filter-group__items is-${mode}`}
            data-density={mode}
          >
            {renderItems(true)}
          </div>
        ))}
      </div>
    </div>
  );
}
