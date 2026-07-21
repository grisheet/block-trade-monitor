"use client";

import { useCallback } from "react";
import ChartCanvas from "../ChartCanvas";
import { baseOptions, palette } from "@/lib/charts";
import { dayLabel, notional } from "@/lib/format";
import type { DailyFlow } from "@/lib/types";

/** Five-session persistence view. One strong day is noise; the same side
 *  scoring high across sessions is the case for a real campaign, so this
 *  chart carries more weight than any single intraday panel. */
export default function RollingScoreChart({
  daily,
  height = 200,
}: {
  daily: DailyFlow[];
  height?: number;
}) {
  const config = useCallback(() => {
    const p = palette();
    const labels = daily.map((d) => dayLabel(d.day_offset));

    return {
      type: "bar" as const,
      data: {
        labels,
        datasets: [
          {
            type: "bar" as const,
            label: "Net block flow",
            data: daily.map((d) => d.net_notional),
            backgroundColor: daily.map((d) => (d.net_notional >= 0 ? `${p.bull}44` : `${p.bear}44`)),
            borderColor: daily.map((d) => (d.net_notional >= 0 ? p.bull : p.bear)),
            borderWidth: 1,
            yAxisID: "yFlow",
            barPercentage: 0.6,
            categoryPercentage: 0.8,
            order: 3,
          },
          {
            type: "line" as const,
            label: "Accumulation",
            data: daily.map((d) => d.accumulation_score),
            borderColor: p.bull,
            backgroundColor: "transparent",
            borderWidth: 1.5,
            pointRadius: 2.5,
            pointBackgroundColor: p.bull,
            tension: 0.25,
            yAxisID: "yScore",
            order: 1,
          },
          {
            type: "line" as const,
            label: "Distribution",
            data: daily.map((d) => d.distribution_score),
            borderColor: p.bear,
            backgroundColor: "transparent",
            borderWidth: 1.5,
            borderDash: [3, 2],
            pointRadius: 2.5,
            pointBackgroundColor: p.bear,
            tension: 0.25,
            yAxisID: "yScore",
            order: 2,
          },
        ],
      },
      options: {
        ...baseOptions(),
        plugins: {
          ...baseOptions().plugins,
          tooltip: {
            ...baseOptions().plugins!.tooltip,
            displayColors: true,
            boxWidth: 8,
            boxHeight: 8,
            callbacks: {
              label: (item: any) =>
                item.dataset.yAxisID === "yFlow"
                  ? ` Net flow ${item.parsed.y >= 0 ? "+" : "−"}${notional(Math.abs(item.parsed.y))}`
                  : ` ${item.dataset.label} ${item.parsed.y.toFixed(1)}`,
            },
          },
        },
        scales: {
          x: baseOptions().scales!.x,
          yScore: {
            position: "left" as const,
            min: 0,
            max: 100,
            grid: { color: p.grid, drawTicks: false },
            border: { display: false },
            ticks: { color: p.faint, padding: 6, maxTicksLimit: 5 },
          },
          yFlow: {
            position: "right" as const,
            grid: { display: false },
            border: { display: false },
            ticks: {
              color: p.faint,
              padding: 6,
              maxTicksLimit: 5,
              callback: (v: any) => notional(Number(v), 0),
            },
          },
        },
      },
    };
  }, [daily]);

  return <ChartCanvas config={config} height={height} ariaLabel="Rolling accumulation and distribution scores by session" />;
}
