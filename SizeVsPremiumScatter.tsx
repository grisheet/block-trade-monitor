"use client";

import { useCallback } from "react";
import ChartCanvas from "../ChartCanvas";
import { baseOptions, palette } from "@/lib/charts";
import { hm, notional, shares } from "@/lib/format";
import type { Trade } from "@/lib/types";

/** Size against execution level relative to VWAP. The quadrant that matters:
 *  large prints at or below VWAP on the buy side means someone is being
 *  patient with size — the signature of a worked parent order rather than
 *  an urgent taker. */
export default function SizeVsPremiumScatter({
  trades,
  height = 220,
}: {
  trades: Trade[];
  height?: number;
}) {
  const config = useCallback(() => {
    const p = palette();
    const pts = (side: "buy" | "sell") =>
      trades
        .filter((t) => t.side_inference === side)
        .map((t) => ({ x: t.premium_discount_to_vwap, y: t.size, trade: t }));

    return {
      type: "scatter" as const,
      data: {
        datasets: [
          {
            label: "Buy",
            data: pts("buy"),
            borderColor: p.bull,
            backgroundColor: "transparent",
            borderWidth: 1.25,
            pointRadius: 3.5,
            pointHoverRadius: 6,
          },
          {
            label: "Sell",
            data: pts("sell"),
            borderColor: p.bear,
            backgroundColor: "transparent",
            borderWidth: 1.25,
            pointRadius: 3.5,
            pointHoverRadius: 6,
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
                return `${hm(t.timestamp)} · ${t.exchange}${t.is_dark_pool ? " (dark)" : ""}`;
              },
              label: (item: any) => {
                const t = item.raw.trade as Trade;
                return [
                  `${shares(t.size)} sh · ${notional(t.notional_value)}`,
                  `${t.premium_discount_to_vwap >= 0 ? "+" : "−"}${Math.abs(
                    t.premium_discount_to_vwap
                  ).toFixed(2)}% vs VWAP`,
                  `${t.rel_size.toFixed(1)}× median · ${t.trade_at_bid_ask_mid.toUpperCase()}`,
                ];
              },
            },
          },
        },
        scales: {
          x: {
            ...baseOptions().scales!.x,
            title: { display: true, text: "% vs VWAP", color: p.faint, font: { size: 9 } },
            ticks: {
              ...(baseOptions().scales!.x as any).ticks,
              callback: (v: any) => `${Number(v) >= 0 ? "+" : "−"}${Math.abs(Number(v)).toFixed(2)}`,
            },
          },
          y: {
            ...baseOptions().scales!.y,
            type: "logarithmic" as const,
            title: { display: true, text: "Size", color: p.faint, font: { size: 9 } },
            ticks: {
              ...(baseOptions().scales!.y as any).ticks,
              callback: (v: any) => shares(Number(v)),
            },
          },
        },
      },
    };
  }, [trades]);

  return <ChartCanvas config={config} height={height} ariaLabel="Trade size versus premium or discount to VWAP" />;
}
