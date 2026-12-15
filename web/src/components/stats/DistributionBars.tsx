import { useCallback, useMemo } from "react";
import { Link, useNavigate } from "react-router";
import { EChart, escapeHtml, useChartPalette, type ChartPalette, type StatsChartOption } from "./EChart";

export interface DistributionBarItem {
  key: string;
  label: string;
  value: number;
  displayValue: string;
  secondaryValue?: string;
  tone?: "accent" | "success" | "warning" | "muted";
  to?: string;
}

function toneColor(tone: DistributionBarItem["tone"], palette: ChartPalette): string {
  switch (tone) {
    case "success":
      return palette.success;
    case "warning":
      return palette.warning;
    case "muted":
      return palette.accent3;
    default:
      return palette.accent;
  }
}

export function DistributionBars({ items, summaryLabel }: { items: DistributionBarItem[]; summaryLabel: string }) {
  const palette = useChartPalette();
  const navigate = useNavigate();
  const hasLinks = items.some(item => Boolean(item.to));

  const option = useMemo<StatsChartOption>(() => {
    const maxVal = Math.max(1, ...items.map(item => item.value));
    return {
      textStyle: { fontFamily: palette.fontStack },
      tooltip: {
        trigger: "item",
        confine: true,
        backgroundColor: palette.surfaceStrong,
        borderColor: palette.lineStrong,
        borderWidth: 1,
        textStyle: { color: palette.text, fontSize: 12 },
        formatter(raw) {
          const entry = Array.isArray(raw) ? raw[0] : raw;
          const item = typeof entry?.dataIndex === "number" ? items[entry.dataIndex] : undefined;
          if (!item) return "";
          const secondary = item.secondaryValue
            ? `<div style="margin-top:2px;color:${palette.muted}">${escapeHtml(item.secondaryValue)}</div>`
            : "";
          return `<div><div style="font-weight:600;margin-bottom:2px">${escapeHtml(item.label)}</div><strong>${escapeHtml(item.displayValue)}</strong>${secondary}</div>`;
        }
      },
      grid: { left: 144, right: 92, top: 6, bottom: 6, containLabel: false },
      xAxis: { type: "value", show: false, max: maxVal },
      yAxis: {
        type: "category",
        inverse: true,
        data: items.map(item => item.label),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: palette.text,
          fontSize: 12,
          width: 132,
          overflow: "truncate"
        }
      },
      series: [
        {
          type: "bar",
          barWidth: 14,
          showBackground: true,
          backgroundStyle: { color: palette.bg2, borderRadius: 4 },
          label: {
            show: true,
            position: "right",
            color: palette.text,
            fontSize: 12,
            fontWeight: 600,
            formatter: params => items[params.dataIndex]?.displayValue ?? ""
          },
          data: items.map(item => ({
            value: item.value,
            itemStyle: {
              color: toneColor(item.tone, palette),
              borderRadius: [0, 4, 4, 0]
            }
          }))
        }
      ]
    };
  }, [items, palette]);

  const handleClick = useCallback(
    (dataIndex: number) => {
      const target = items[dataIndex]?.to;
      if (target) {
        navigate(target);
      }
    },
    [items, navigate]
  );

  if (items.length === 0) {
    return null;
  }

  const height = Math.max(124, items.length * 42 + 16);

  return (
    <div className="stats-chart">
      <EChart
        option={option}
        height={height}
        ariaLabel={summaryLabel}
        interactive={hasLinks}
        onItemClick={hasLinks ? handleClick : undefined}
      />

      <ul className="sr-only">
        {items.map(item => (
          <li key={item.key}>
            {item.to ? <Link to={item.to}>{item.label}</Link> : <span>{item.label}</span>}
            {`: ${item.displayValue}`}
            {item.secondaryValue ? ` (${item.secondaryValue})` : ""}
          </li>
        ))}
      </ul>
    </div>
  );
}
