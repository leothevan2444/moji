import { useMemo } from "react";
import type { TaskReviewDay } from "../../graphql/generated/graphql";
import { formatBytes } from "../../utils";
import { EChart, escapeHtml, useChartPalette, type StatsChartOption } from "./EChart";

interface DailyStackedBarsProps {
  days: TaskReviewDay[];
  emptyLabel: string;
  summaryLabel: string;
  dateLabel: string;
  totalLabel: string;
  sourceLabels: {
    subscription: string;
    search: string;
    manual: string;
  };
}

export function DailyStackedBars({
  days,
  emptyLabel,
  summaryLabel,
  dateLabel,
  totalLabel,
  sourceLabels
}: DailyStackedBarsProps) {
  const palette = useChartPalette();
  const totals = useMemo(() => days.map(day => day.subscription + day.search + day.manual), [days]);
  const grandTotal = useMemo(() => totals.reduce((sum, value) => sum + value, 0), [totals]);

  const option = useMemo<StatsChartOption>(() => {
    return {
      textStyle: { fontFamily: palette.fontStack },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        confine: true,
        backgroundColor: palette.surfaceStrong,
        borderColor: palette.lineStrong,
        borderWidth: 1,
        textStyle: { color: palette.text, fontSize: 12 },
        formatter(raw) {
          const items = Array.isArray(raw) ? raw : [raw];
          const dataIndex = items[0]?.dataIndex ?? 0;
          const day = days[dataIndex];
          if (!day) return "";
          const rows = items
            .map(item => {
              const marker = typeof item.marker === "string" ? item.marker : "";
              const name = escapeHtml(String(item.seriesName ?? ""));
              const val = Number(item.value ?? 0);
              return `<div style="display:flex;justify-content:space-between;gap:16px"><span>${marker}${name}</span><strong>${val}</strong></div>`;
            })
            .join("");
          const totalRow = `<div style="display:flex;justify-content:space-between;gap:16px;margin-top:4px;padding-top:4px;border-top:1px solid ${palette.line}"><span>${escapeHtml(totalLabel)}</span><strong>${totals[dataIndex] ?? 0}</strong></div>`;
          const bytesRow =
            day.bytes > 0
              ? `<div style="margin-top:2px;color:${palette.muted}">${escapeHtml(formatBytes(day.bytes))}</div>`
              : "";
          return `<div><div style="font-weight:600;margin-bottom:4px">${escapeHtml(day.date)}</div>${rows}${totalRow}${bytesRow}</div>`;
        }
      },
      legend: {
        top: 0,
        left: 0,
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { color: palette.muted, fontSize: 12 }
      },
      grid: { left: 36, right: 12, top: 34, bottom: 24, containLabel: false },
      xAxis: {
        type: "category",
        data: days.map(day => day.date.slice(5)),
        axisLine: { lineStyle: { color: palette.lineStrong } },
        axisTick: { show: false },
        axisLabel: { color: palette.muted, fontSize: 11 }
      },
      yAxis: {
        type: "value",
        minInterval: 1,
        splitLine: { lineStyle: { color: palette.line, type: "dashed" } },
        axisLabel: { color: palette.muted, fontSize: 11 }
      },
      series: [
        {
          name: sourceLabels.subscription,
          type: "bar",
          stack: "deliveries",
          barMaxWidth: 22,
          itemStyle: { color: palette.accent },
          data: days.map(day => day.subscription)
        },
        {
          name: sourceLabels.search,
          type: "bar",
          stack: "deliveries",
          barMaxWidth: 22,
          itemStyle: { color: palette.accent2 },
          data: days.map(day => day.search)
        },
        {
          name: sourceLabels.manual,
          type: "bar",
          stack: "deliveries",
          barMaxWidth: 22,
          itemStyle: { color: palette.accent3 },
          data: days.map(day => day.manual)
        }
      ]
    };
  }, [days, palette, sourceLabels, totalLabel, totals]);

  if (days.length === 0 || grandTotal === 0) {
    return <p className="stats-empty">{emptyLabel}</p>;
  }

  return (
    <div className="stats-chart">
      <EChart option={option} height={220} ariaLabel={summaryLabel} />

      <table className="sr-only">
        <caption>{summaryLabel}</caption>
        <thead>
          <tr>
            <th>{dateLabel}</th>
            <th>{sourceLabels.subscription}</th>
            <th>{sourceLabels.search}</th>
            <th>{sourceLabels.manual}</th>
            <th>{totalLabel}</th>
          </tr>
        </thead>
        <tbody>
          {days.map((day, index) => (
            <tr key={day.date}>
              <td>{day.date}</td>
              <td>{day.subscription}</td>
              <td>{day.search}</td>
              <td>{day.manual}</td>
              <td>{totals[index]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
