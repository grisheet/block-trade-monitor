"use client";

import { useCallback } from "react";
import ChartCanvas from "../ChartCanvas";
import { baseOptions, palette } from "@/lib/charts";
import { hm, notional, price as fmtPrice, shares } from "@/lib/format";
import type { Bar, Trade } from "@/lib/types";

/** Intraday price line with VWAP reference and block prints overlaid as
 *  bubbles sized by notional. Buy-side prints sit above the line, sell-side
 *  below, so direction reads without touching the legend. */
export default function PriceBlockChart({
  bars,
  trades,
  height = 260,
}: {
  bars: Bar[];
  trades: Trade[];
  height?: number;
}) {
  const config = useCallback(() => {
    const p = palette();
    const labels = bars.map((b) => hm(b.t));
    const t0 = bars[0]?.t ?? 0;
    const toIndex = (ts: number) => Math.min(Math.max(Math.round((ts - t0) / 60), 0), bars.length - 1);

    const maxNotional = Math.max(...trades.map((t) => t.notional_value), 1);
    const radius = (t: Trade) => 2.5 + Math.sqrt(t.notional_value / maxNotional) * 7;

    const points = (side: "buy" | "sell") =>
      trades
        .filter((t) => t.side_inference === side)
        .map((t) => ({ x: toIndex(t.timestamp), y: t.price, trade: t }));

    return {
      type: "line" as const,
      data: {
        labels,
        datasets: [
          {
            label: "Price",
            data: bars.map((b) => b.c),
            borderColor: p.ink,
            borderWidth: 1.25,
            pointRadius: 0,
            tension: 0.08,
            order: 3,
          },
          {
            label: "VWAP",
            data: bars.map((b) => b.vwap),
            borderColor: p.accent,
            borderWidth: 1,
            borderDash: [3, 3],
            pointRadius: 0,
            tension: 0,
            order: 4,
          },
          {
            type: "scatter" as const,
            label: "Buy prints",
            data: points("buy"),
            backgroundColor: "transparent",
            borderColor: p.bull,
            borderWidth: 1.25,
            pointRadius: (ctx: any) => radius(ctx.raw.trade),
            pointHoverRadius: (ctx: any) => radius(ctx.raw.trade) + 2,
            order: 1,
          },
          {
            type: "scatter" as const,
            label: "Sell prints",
            data: points("sell"),
            backgroundColor: "transparent",
            borderColor: p.bear,
            borderWidth: 1.25,
            pointRadius: (ctx: any) => radius(ctx.raw.trade),
            pointHoverRadius: (ctx: any) => radius(ctx.raw.trade) + 2,
            order: 2,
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
                const t = items[0]?.raw?.trade as Trade | undefined;
                return t ? `${t.ticker} · ${hm(t.timestamp)}` : items[0]?.label ?? "";
              },
              label: (item: any) => {
                const t = item.raw?.trade as Trade | undefined;
                if (!t) return `${item.dataset.label}  ${fmtPrice(item.parsed.y)}`;
                return [
                  `${shares(t.size)} sh @ ${fmtPrice(t.price)}`,
                  `${notional(t.notional_value)} · ${t.exchange}${t.is_dark_pool ? " (dark)" : ""}`,
                  `${t.rel_size.toFixed(1)}× median · ${t.trade_at_bid_ask_mid.toUpperCase()}`,
                  `vs VWAP ${t.premium_discount_to_vwap >= 0 ? "+" : "−"}${Math.abs(
                    t.premium_discount_to_vwap
                  ).toFixed(2)}% · unusual ${t.unusual_score.toFixed(0)}`,
                ];
              },
            },
          },
        },
        scales: {
          ...baseOptions().scales,
          x: { ...baseOptions().scales!.x, type: "category" as const },
          y: {
            ...baseOptions().scales!.y,
            ticks: {
              ...(baseOptions().scales!.y as any).ticks,
              callback: (v: any) => Number(v).toFixed(2),
            },
          },
        },
      },
    };
  }, [bars, trades]);

  return (
    <ChartCanvas
      config={config}
      height={height}
      ariaLabel="Intraday price with block trade markers"
    />
  );
}
