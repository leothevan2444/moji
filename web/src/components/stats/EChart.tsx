import { useEffect, useMemo, useRef, useState } from "react";
import { init, use, type ComposeOption, type ECharts } from "echarts/core";
import {
  BarChart,
  LineChart,
  PieChart,
  type BarSeriesOption,
  type LineSeriesOption,
  type PieSeriesOption,
} from "echarts/charts";
import {
  GridComponent,
  LegendComponent,
  TooltipComponent,
  type GridComponentOption,
  type LegendComponentOption,
  type TooltipComponentOption
} from "echarts/components";
import { SVGRenderer } from "echarts/renderers";

use([BarChart, LineChart, PieChart, GridComponent, LegendComponent, TooltipComponent, SVGRenderer]);

export type StatsChartOption = ComposeOption<
  | BarSeriesOption
  | LineSeriesOption
  | PieSeriesOption
  | GridComponentOption
  | LegendComponentOption
  | TooltipComponentOption
>;

export interface ChartPalette {
  text: string;
  muted: string;
  line: string;
  lineStrong: string;
  surfaceStrong: string;
  bg2: string;
  accent: string;
  accent2: string;
  accent3: string;
  success: string;
  warning: string;
  fontStack: string;
}

const FALLBACK_PALETTE: ChartPalette = {
  text: "#162033",
  muted: "#5f6b7a",
  line: "rgba(15, 23, 42, 0.12)",
  lineStrong: "rgba(15, 23, 42, 0.2)",
  surfaceStrong: "#ffffff",
  bg2: "#eef2f6",
  accent: "#2563eb",
  accent2: "#0f766e",
  accent3: "#475569",
  success: "#0f766e",
  warning: "#a05d18",
  fontStack: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
};

function readPalette(): ChartPalette {
  if (typeof document === "undefined" || typeof getComputedStyle !== "function") {
    return FALLBACK_PALETTE;
  }
  const styles = getComputedStyle(document.documentElement);
  const pick = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback;
  return {
    text: pick("--text", FALLBACK_PALETTE.text),
    muted: pick("--muted", FALLBACK_PALETTE.muted),
    line: pick("--line", FALLBACK_PALETTE.line),
    lineStrong: pick("--line-strong", FALLBACK_PALETTE.lineStrong),
    surfaceStrong: pick("--surface-strong", FALLBACK_PALETTE.surfaceStrong),
    bg2: pick("--bg-2", FALLBACK_PALETTE.bg2),
    accent: pick("--accent", FALLBACK_PALETTE.accent),
    accent2: pick("--accent-2", FALLBACK_PALETTE.accent2),
    accent3: pick("--accent-3", FALLBACK_PALETTE.accent3),
    success: pick("--success", FALLBACK_PALETTE.success),
    warning: pick("--warning", FALLBACK_PALETTE.warning),
    fontStack: pick("--font-stack", FALLBACK_PALETTE.fontStack)
  };
}

export function useChartPalette(): ChartPalette {
  const [palette, setPalette] = useState<ChartPalette>(readPalette);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const sync = () => setPalette(readPalette());
    sync();

    const observer =
      typeof MutationObserver === "function"
        ? new MutationObserver(sync)
        : null;
    observer?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"]
    });

    const mql =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-color-scheme: dark)")
        : null;
    mql?.addEventListener("change", sync);

    return () => {
      observer?.disconnect();
      mql?.removeEventListener("change", sync);
    };
  }, []);

  return palette;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

interface EChartProps {
  option: StatsChartOption;
  height: number;
  ariaLabel: string;
  interactive?: boolean;
  onItemClick?: (dataIndex: number) => void;
}

export function EChart({ option, height, ariaLabel, interactive = false, onItemClick }: EChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<ECharts | null>(null);
  const heightRef = useRef(height);
  const onItemClickRef = useRef(onItemClick);
  heightRef.current = height;
  onItemClickRef.current = onItemClick;

  const mergedOption = useMemo<StatsChartOption>(() => {
    const reduced = prefersReducedMotion();
    return {
      animation: !reduced,
      animationDuration: reduced ? 0 : 240,
      ...option
    };
  }, [option]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const initialWidth = el.clientWidth;
    const chart = init(
      el,
      undefined,
      initialWidth > 0 ? { renderer: "svg" } : { renderer: "svg", width: 640, height: heightRef.current }
    );
    chartRef.current = chart;

    const handleClick = (params: { dataIndex?: number }) => {
      if (typeof params.dataIndex === "number") {
        onItemClickRef.current?.(params.dataIndex);
      }
    };
    chart.on("click", handleClick);

    const resizeObserver =
      typeof ResizeObserver === "function"
        ? new ResizeObserver(() => {
            if (el.clientWidth > 0) {
              chart.resize({ width: el.clientWidth, height: heightRef.current });
            }
          })
        : null;
    resizeObserver?.observe(el);

    return () => {
      chart.off("click", handleClick);
      resizeObserver?.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    const chart = chartRef.current;
    if (!el || !chart) return;
    chart.resize({ width: el.clientWidth > 0 ? el.clientWidth : 640, height });
  }, [height]);

  useEffect(() => {
    chartRef.current?.setOption(mergedOption, { notMerge: true });
  }, [mergedOption]);

  return (
    <div
      ref={containerRef}
      className={`stats-echart${interactive ? " stats-echart--interactive" : ""}`}
      style={{ height }}
      role="img"
      aria-label={ariaLabel}
    />
  );
}
