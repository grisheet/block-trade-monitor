"use client";

import { useCallback } from "react";
import ChartCanvas from "../ChartCanvas";
import { baseOptions, palette } from "@/lib/charts";
import { hm, notional } from "@/lib/format";
import type { Trade } from "@/lib/types";

const BUCKET_MIN = 30;

/** Where the volume executed, bucketed into half-hours: lit exchanges vs
 *  dark pools vs other off-exchange reporting. The dark share rising through
 *  the session is the visual tell for stealth execution. */
export default function VenueSplitChart({
  trades,
  height = 200,
}: {
  trades: Trade[];
  height?: number;
}) {
  const config = useCallback(() => {
    const p = palette();
    const bucketMs = BUCKET_MIN * 60;
    const buckets = new Map<number, { lit: number; dark: number; off: number }>();

    for (const t of trades) {
      const b = Math.floor(t.timestamp / bucketMs) * bucketMs;
      const cur = buckets.get(b) ?? { lit: 0, dark: 0, off: 0 };
      if (t.is_dark_pool) cur.dark += t.notional_value;
      else if (t.is_off_exchange) cur.off += t.notional_value;
      else cur.lit += t.notional_value;
      buckets.set(b, cur);
    }

    const keys = [...buckets.keys()].sort((a, b) => a - b);

    return {
      type: "bar" as const,
      data: {
        labels: keys.map(hm),
        datasets: [
          {
            label: "Lit",
            data: keys.map((k) => buckets.get(k)!.lit),
            backgroundColor: p.faint,
            stack: "v",
            barPercentage: 0.92,
            categoryPercentage: 0.86,
          },
          {
            label: "Off-exchange",
            data: keys.map((k) => buckets.get(k)!.off),
            backgroundColor: p.accentDim,
            stack: "v",
            barPercentage: 0.92,
            categoryPercentage: 0.86,
          },
          {
            label: "Dark pool",
            data: keys.map((k) => buckets.get(k)!.dark),
            backgroundColor: p.accent,
            stack: "v",
            barPercentage: 0.92,
            categoryPercentage: 0.86,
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
              label: (item: any) => ` ${item.dataset.label}  ${notional(item.parsed.y)}`,
              footer: (items: any[]) => {
                const total = items.reduce((s, i) => s + i.parsed.y, 0);
                const dark = items.find((i) => i.dataset.label === "Dark pool")?.parsed.y ?? 0;
                return `Total ${notional(total)} · dark ${((dark / (total || 1)) * 100).toFixed(0)}%`;
              },
            },
          },
        },
        scales: {
          x: { ...baseOptions().scales!.x, stacked: true },
          y: {
            ...baseOptions().scales!.y,
            stacked: true,
            ticks: {
              ...(baseOptions().scales!.y as any).ticks,
              callback: (v: any) => notional(Number(v), 0),
            },
          },
        },
      },
    };
  }, [trades]);

  return <ChartCanvas config={config} height={height} ariaLabel="Lit versus dark and off-exchange volume by half hour" />;
}
