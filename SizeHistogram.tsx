"use client";

import { useCallback } from "react";
import ChartCanvas from "../ChartCanvas";
import { baseOptions, palette } from "@/lib/charts";
import { shares } from "@/lib/format";
import type { Trade } from "@/lib/types";

/** Print-size distribution on log-spaced buckets — sizes span three orders
 *  of magnitude, so linear buckets would collapse everything into the first
 *  bar. Bars are tinted by the buy/sell mix inside each bucket, which shows
 *  whether the large-clip tail leans one way. */
export default function SizeHistogram({
  trades,
  height = 200,
}: {
  trades: Trade[];
  height?: number;
}) {
  const config = useCallback(() => {
    const p = palette();
    if (!trades.length) {
      return { type: "bar" as const, data: { labels: [], datasets: [] }, options: baseOptions() };
    }

    const min = Math.min(...trades.map((t) => t.size));
    const max = Math.max(...trades.map((t) => t.size));
    const nBins = 12;
    const lo = Math.log10(Math.max(min, 1));
    const hi = Math.log10(Math.max(max, 10));
    const step = (hi - lo) / nBins || 1;

    const bins = Array.from({ length: nBins }, (_, i) => ({
      lo: 10 ** (lo + i * step),
      hi: 10 ** (lo + (i + 1) * step),
      count: 0,
      buy: 0,
    }));

    for (const t of trades) {
      const idx = Math.min(Math.floor((Math.log10(Math.max(t.size, 1)) - lo) / step), nBins - 1);
      const b = bins[Math.max(idx, 0)];
      b.count += 1;
      if (t.side_inference === "buy") b.buy += 1;
    }

    return {
      type: "bar" as const,
      data: {
        labels: bins.map((b) => shares(b.lo)),
        datasets: [
          {
            label: "Prints",
            data: bins.map((b) => b.count),
            backgroundColor: bins.map((b) => {
              if (!b.count) return p.grid;
              const buyShare = b.buy / b.count;
              return buyShare > 0.6 ? p.bull : buyShare < 0.4 ? p.bear : p.faint;
            }),
            barPercentage: 0.98,
            categoryPercentage: 0.96,
          },
        ],
      },
      options: {
        ...baseOptions(),
        plugins: {
          ...baseOptions().plugins,
          tooltip: {
            ...baseOptions().plugins!.tooltip,
            callbacks: {
              title: (items: any[]) => {
                const b = bins[items[0].dataIndex];
                return `${shares(b.lo)} – ${shares(b.hi)} sh`;
              },
              label: (item: any) => {
                const b = bins[item.dataIndex];
                if (!b.count) return "No prints";
                return [`${b.count} prints`, `${b.buy} buy · ${b.count - b.buy} sell/neutral`];
              },
            },
          },
        },
        scales: {
          ...baseOptions().scales,
          x: {
            ...baseOptions().scales!.x,
            ticks: {
              ...(baseOptions().scales!.x as any).ticks,
              // Log buckets produce long labels; show every other one.
              callback: (_: any, i: number) => (i % 2 === 0 ? shares(bins[i].lo) : ""),
            },
          },
          y: {
            ...baseOptions().scales!.y,
            ticks: { ...(baseOptions().scales!.y as any).ticks, precision: 0 },
          },
        },
      },
    };
  }, [trades]);

  return <ChartCanvas config={config} height={height} ariaLabel="Distribution of block print sizes" />;
}
