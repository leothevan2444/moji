import { useMemo } from "react";
import { EChart, escapeHtml, useChartPalette, type StatsChartOption } from "./EChart";

interface LineSeriesPoint {
  date: string;
  value: number;
}

interface LineSeriesProps {
  points: LineSeriesPoint[];
  emptyLabel: string;
  summaryLabel: string;
  dateLabel: string;
  valueLabel: string;
  formatValue?: (value: number) => string;
}

export function LineSeries({
  points,
  emptyLabel,
  summaryLabel,
  dateLabel,
  valueLabel,
  formatValue = value => String(value)
}: LineSeriesProps) {
  const palette = useChartPalette();

  const option = useMemo<StatsChartOption>(() => {
    const values = points.map(point => point.value);
    const minVal = values.length > 0 ? Math.min(...values) : 0;
    const maxVal = values.length > 0 ? Math.max(...values) : 0;
    const lo = minVal === maxVal ? Math.max(0, minVal - 1) : minVal;
    const hi = minVal === maxVal ? maxVal + 1 : maxVal;

    return {
      textStyle: { fontFamily: palette.fontStack },
      tooltip: {
        trigger: "axis",
        confine: true,
        backgroundColor: palette.surfaceStrong,
        borderColor: palette.lineStrong,
        borderWidth: 1,
        textStyle: { color: palette.text, fontSize: 12 },
        formatter(raw) {
          const items = Array.isArray(raw) ? raw : [raw];
          const dataIndex = items[0]?.dataIndex ?? 0;
          const point = points[dataIndex];
          if (!point) return "";
          return `<div><div style="font-weight:600;margin-bottom:4px">${escapeHtml(point.date)}</div><div style="display:flex;justify-content:space-between;gap:16px"><span>${escapeHtml(valueLabel)}</span><strong>${escapeHtml(formatValue(point.value))}</strong></div></div>`;
        }
      },
      grid: { left: 52, right: 16, top: 16, bottom: 26, containLabel: false },
      xAxis: {
        type: "category",
        boundaryGap: points.length === 1,
        data: points.map(point => point.date),
        axisLine: { lineStyle: { color: palette.lineStrong } },
        axisTick: { show: false },
        axisLabel: { color: palette.muted, fontSize: 11 }
      },
      yAxis: {
        type: "value",
        min: lo,
        max: hi,
        minInterval: 1,
        splitLine: { lineStyle: { color: palette.line, type: "dashed" } },
        axisLabel: {
          color: palette.muted,
          fontSize: 11,
          formatter: (val: number) => formatValue(Math.round(val))
        }
      },
      series: [
        {
          name: valueLabel,
          type: "line",
          data: values,
          symbol: "circle",
          showSymbol: points.length <= 31,
          symbolSize: points.length > 20 ? 5 : 7,
          itemStyle: {
            color: palette.accent,
            borderColor: palette.surfaceStrong,
            borderWidth: 1.5
          },
          lineStyle: { color: palette.accent, width: 2 },
          areaStyle: { color: palette.accent, opacity: 0.14 }
        }
      ]
    };
  }, [formatValue, palette, points, valueLabel]);

  if (points.length === 0) {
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
            <th>{valueLabel}</th>
          </tr>
        </thead>
        <tbody>
          {points.map(point => (
            <tr key={point.date}>
              <td>{point.date}</td>
              <td>{formatValue(point.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
