"use client";

import { useCallback } from "react";
import ChartCanvas from "../ChartCanvas";
import { baseOptions, palette } from "@/lib/charts";
import { hm, notional } from "@/lib/format";
import type { Trade } from "@/lib/types";

/** Market-wide unusual print tape plotted through the session: x is time,
 *  y is the print's unusual score, bubble size is notional. Vertical stacks
 *  are simultaneous prints across names — often the clearest sign that a
 *  basket or sector is being worked at once. */
export default function IntradayTimeline({
  trades,
  height = 190,
}: {
  trades: Trade[];
  height?: number;
}) {
  const config = useCallback(() => {
    const p = palette();
    if (!trades.length) {
      return { type: "scatter" as const, data: { datasets: [] }, options: baseOptions() };
    }

    const maxNotional = Math.max(...trades.map((t) => t.notional_value), 1);
    const r = (t: Trade) => 2.5 + Math.sqrt(t.notional_value / maxNotional) * 8;

    const pts = (pred: (t: Trade) => boolean) =>
      trades.filter(pred).map((t) => ({ x: t.timestamp * 1000, y: t.unusual_score, trade: t }));

    return {
      type: "scatter" as const,
      data: {
        datasets: [
          {
            label: "Dark",
            data: pts((t) => t.is_dark_pool),
            borderColor: p.accent,
            backgroundColor: `${p.accent}22`,
            borderWidth: 1.25,
            pointRadius: (c: any) => r(c.raw.trade),
            pointHoverRadius: (c: any) => r(c.raw.trade) + 2,
          },
          {
            label: "Lit / other",
            data: pts((t) => !t.is_dark_pool),
            borderColor: p.faint,
            backgroundColor: "transparent",
            borderWidth: 1.25,
            pointRadius: (c: any) => r(c.raw.trade),
            pointHoverRadius: (c: any) => r(c.raw.trade) + 2,
          },
        ],
      },
      options: {
        ...baseOptions(),
        interaction: { mode: "nearest" as const, intersect: true },
        plugins: {
          ...baseOptions().plugins,
          tooltip: {
            ...baseOptions().plugins!.tooltip,
            callbacks: {
              title: (items: any[]) => {
                const t = items[0].raw.trade as Trade;
                return `${t.ticker} · ${hm(t.timestamp)}`;
              },
              label: (item: any) => {
                const t = item.raw.trade as Trade;
                return [
                  `${notional(t.notional_value)} · ${t.exchange}${t.is_dark_pool ? " (dark)" : ""}`,
                  `${t.rel_size.toFixed(1)}× median · ${t.side_inference.toUpperCase()}`,
                  `Unusual ${t.unusual_score.toFixed(0)}`,
                ];
              },
            },
          },
        },
        scales: {
          x: {
            ...baseOptions().scales!.x,
            type: "linear" as const,
            ticks: {
              ...(baseOptions().scales!.x as any).ticks,
              callback: (v: any) => hm(Number(v) / 1000),
            },
          },
          y: {
            ...baseOptions().scales!.y,
            min: 0,
            max: 100,
            title: { display: true, text: "Unusual", color: p.faint, font: { size: 9 } },
          },
        },
      },
    };
  }, [trades]);

  return <ChartCanvas config={config} height={height} ariaLabel="Intraday timeline of unusual block prints" />;
}
