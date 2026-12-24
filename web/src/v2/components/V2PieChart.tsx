import { useMemo } from "react";
import { Link } from "react-router";
import {
  EChart,
  escapeHtml,
  useChartPalette,
  type StatsChartOption,
} from "../../components/stats/EChart";

export type V2PieTone = "accent" | "success" | "warning" | "danger" | "muted" | "info";

export interface V2PieItem {
  readonly key: string;
  readonly label: string;
  readonly value: number;
  readonly displayValue: string;
  readonly secondaryValue?: string;
  readonly tone?: V2PieTone;
  readonly to?: string;
}

export interface V2PieChartProps {
  readonly items: readonly V2PieItem[];
  readonly summaryLabel: string;
  readonly emptyLabel?: string;
}

const SLICE_PALETTE_LIGHT = [
  "#2D5278",
  "#1E6F43",
  "#9A5B0C",
  "#5A7D9A",
  "#B4232C",
  "#78746C",
  "#6B4E71",
  "#357A7B",
];

const SLICE_PALETTE_DARK = [
  "#74A2CC",
  "#52C48A",
  "#E5B24A",
  "#8FB5D8",
  "#EC7077",
  "#9B978E",
  "#B892C2",
  "#64B8B8",
];

function isDarkTheme(): boolean {
  if (typeof document === "undefined") return false;
  const attr = document.documentElement.getAttribute("data-theme");
  if (attr === "dark") return true;
  if (attr === "light") return false;
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
}

/**
 * Theme-aware ECharts Pie chart paired with a structured tabular legend for
 * Operations statistics review cards (stage durations, blocked reasons,
 * subscription decisions, waiting buckets).
 */
export function V2PieChart({
  items,
  summaryLabel,
  emptyLabel,
}: Readonly<V2PieChartProps>) {
  const palette = useChartPalette();
  const nonZero = useMemo(() => items.filter((item) => item.value > 0), [items]);
  const total = useMemo(
    () => nonZero.reduce((sum, item) => sum + item.value, 0),
    [nonZero],
  );

  const colors = useMemo(() => {
    const dark = isDarkTheme();
    const fallback = dark ? SLICE_PALETTE_DARK : SLICE_PALETTE_LIGHT;
    const toneColor: Record<V2PieTone, string> = {
      accent: palette.accent,
      success: palette.success,
      warning: palette.warning,
      danger: dark ? "#EC7077" : "#B4232C",
      info: palette.accent2,
      muted: palette.accent3,
    };
    const seenTone = new Map<string, number>();
    return items.map((item, idx) => {
      if (item.tone) {
        const count = seenTone.get(item.tone) ?? 0;
        seenTone.set(item.tone, count + 1);
        if (count === 0) return toneColor[item.tone];
      }
      return fallback[idx % fallback.length];
    });
  }, [items, palette]);

  const option = useMemo<StatsChartOption>(() => {
    const data = items
      .map((item, idx) => ({
        name: item.label,
        value: item.value,
        displayValue: item.displayValue,
        secondaryValue: item.secondaryValue,
        itemStyle: {
          color: colors[idx],
          borderColor: palette.surfaceStrong,
          borderWidth: 1.5,
        },
      }))
      .filter((entry) => entry.value > 0);

    return {
      tooltip: {
        trigger: "item",
        confine: true,
        backgroundColor: palette.surfaceStrong,
        borderColor: palette.lineStrong,
        borderWidth: 1,
        textStyle: {
          color: palette.text,
          fontFamily: palette.fontStack,
          fontSize: 12,
        },
        formatter: (params: unknown) => {
          const entry = params as {
            name?: string;
            percent?: number;
            data?: { displayValue?: string; secondaryValue?: string };
          };
          const name = escapeHtml(entry.name ?? "");
          const val = escapeHtml(entry.data?.displayValue ?? "");
          const sec = entry.data?.secondaryValue
            ? `<div style="margin-top:2px;opacity:0.75">${escapeHtml(entry.data.secondaryValue)}</div>`
            : "";
          const pct = entry.percent != null ? ` (${entry.percent.toFixed(1)}%)` : "";
          return `<div style="font-weight:600;margin-bottom:2px">${name}</div><div>${val}${pct}</div>${sec}`;
        },
      },
      series: [
        {
          type: "pie",
          radius: ["44%", "78%"],
          center: ["50%", "50%"],
          avoidLabelOverlap: true,
          label: { show: false },
          labelLine: { show: false },
          emphasis: {
            scale: true,
            scaleSize: 4,
          },
          data,
        },
      ],
    };
  }, [colors, items, palette]);

  if (nonZero.length === 0) {
    return (
      <div style={{ color: "var(--v2-secondary)", fontSize: 12 }}>
        {emptyLabel || "—"}
      </div>
    );
  }

  return (
    <div className="v2-pie-layout">
      <div className="v2-pie-canvas">
        <EChart option={option} height={190} ariaLabel={summaryLabel} />
      </div>
      <ul className="v2-pie-legend">
        {items.map((item, idx) => {
          const pct = total > 0 ? (item.value / total) * 100 : 0;
          const content = (
            <>
              <span className="v2-pie-legend__left">
                <span
                  className="v2-pie-legend__swatch"
                  style={{ backgroundColor: colors[idx] }}
                  aria-hidden="true"
                />
                <span className="v2-pie-legend__label" title={item.label}>
                  {item.label}
                </span>
              </span>
              <span className="v2-pie-legend__right v2-mono">
                <span>{item.displayValue}</span>
                <span className="v2-pie-legend__pct">
                  {item.value > 0 ? `${pct.toFixed(0)}%` : "0%"}
                </span>
              </span>
            </>
          );
          return (
            <li key={item.key} className="v2-pie-legend__item">
              {item.to ? (
                <Link to={item.to} className="v2-pie-legend__row v2-pie-legend__row--link">
                  {content}
                </Link>
              ) : (
                <div className="v2-pie-legend__row">{content}</div>
              )}
              {item.secondaryValue ? (
                <div className="v2-pie-legend__sub v2-mono">{item.secondaryValue}</div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
