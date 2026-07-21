"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge, EmptyState } from "./ui";
import { clock, downloadCsv, notional, price, shares, toCsv } from "@/lib/format";
import type { Trade } from "@/lib/types";

type SortKey = "timestamp" | "size" | "notional_value" | "unusual_score" | "rel_size";
type VenueFilter = "all" | "dark" | "lit" | "off";
type SideFilter = "all" | "buy" | "sell";

const CSV_COLUMNS = [
  "ticker",
  "timestamp",
  "price",
  "size",
  "notional_value",
  "exchange",
  "is_dark_pool",
  "is_off_exchange",
  "side_inference",
  "trade_at_bid_ask_mid",
  "premium_discount_to_vwap",
  "rel_size",
  "unusual_score",
  "cluster_id",
];

export default function TradeTable({
  trades,
  showTicker = false,
  maxHeight = 340,
  filename = "block-prints.csv",
}: {
  trades: Trade[];
  showTicker?: boolean;
  maxHeight?: number;
  filename?: string;
}) {
  const [sort, setSort] = useState<SortKey>("timestamp");
  const [dir, setDir] = useState<1 | -1>(-1);
  const [venue, setVenue] = useState<VenueFilter>("all");
  const [side, setSide] = useState<SideFilter>("all");
  const [minSize, setMinSize] = useState(0);

  const rows = useMemo(() => {
    let r = trades;
    if (venue === "dark") r = r.filter((t) => t.is_dark_pool);
    else if (venue === "off") r = r.filter((t) => t.is_off_exchange && !t.is_dark_pool);
    else if (venue === "lit") r = r.filter((t) => !t.is_off_exchange);
    if (side !== "all") r = r.filter((t) => t.side_inference === side);
    if (minSize > 0) r = r.filter((t) => t.size >= minSize);
    return [...r].sort((a, b) => (a[sort] - b[sort]) * dir);
  }, [trades, sort, dir, venue, side, minSize]);

  function header(key: SortKey, label: string, align: "l" | "r" = "r") {
    const active = sort === key;
    return (
      <th
        className={`sortable ${align === "r" ? "r" : ""}`}
        onClick={() => {
          if (active) setDir((d) => (d === 1 ? -1 : 1));
          else {
            setSort(key);
            setDir(-1);
          }
        }}
        aria-sort={active ? (dir === 1 ? "ascending" : "descending") : "none"}
        scope="col"
      >
        {label}
        <span className={`ml-1 ${active ? "text-accent" : "opacity-0"}`} aria-hidden>
          {dir === 1 ? "▲" : "▼"}
        </span>
      </th>
    );
  }

  return (
    <div className="flex flex-col min-h-0">
      <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 border-b border-line shrink-0">
        <div className="seg" role="group" aria-label="Venue filter">
          {(["all", "dark", "off", "lit"] as VenueFilter[]).map((v) => (
            <button key={v} aria-pressed={venue === v} onClick={() => setVenue(v)}>
              {v === "all" ? "All" : v === "dark" ? "Dark" : v === "off" ? "Off-exch" : "Lit"}
            </button>
          ))}
        </div>
        <div className="seg" role="group" aria-label="Side filter">
          {(["all", "buy", "sell"] as SideFilter[]).map((s) => (
            <button key={s} aria-pressed={side === s} onClick={() => setSide(s)}>
              {s === "all" ? "Both" : s === "buy" ? "Buy" : "Sell"}
            </button>
          ))}
        </div>
        <select
          className="ctl"
          value={minSize}
          onChange={(e) => setMinSize(Number(e.target.value))}
          aria-label="Minimum print size"
        >
          <option value={0}>Any size</option>
          <option value={10_000}>≥ 10K</option>
          <option value={25_000}>≥ 25K</option>
          <option value={50_000}>≥ 50K</option>
          <option value={100_000}>≥ 100K</option>
        </select>
        <span className="num text-[11px] text-ink-faint ml-1">{rows.length} prints</span>
        <div className="flex-1" />
        <button
          className="btn"
          onClick={() => downloadCsv(filename, toCsv(rows as any, CSV_COLUMNS))}
          disabled={!rows.length}
        >
          Export CSV
        </button>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="No prints match these filters"
          hint="Widen the venue, side, or size filter to bring results back."
        />
      ) : (
        <div className="overflow-auto scroll-thin" style={{ maxHeight }}>
          <table className="tbl">
            <thead>
              <tr>
                {header("timestamp", "Time", "l")}
                {showTicker && (
                  <th scope="col" className="!text-left">
                    Sym
                  </th>
                )}
                <th scope="col" className="r">
                  Price
                </th>
                {header("size", "Size")}
                {header("notional_value", "Notional")}
                {header("rel_size", "Rel")}
                <th scope="col">Venue</th>
                <th scope="col">Side</th>
                <th scope="col" className="r">
                  vs VWAP
                </th>
                {header("unusual_score", "Unusual")}
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id}>
                  <td className="num text-ink-muted">{clock(t.timestamp)}</td>
                  {showTicker && (
                    <td>
                      <Link
                        href={`/ticker/${t.ticker}`}
                        className="num font-semibold text-ink hover:text-accent"
                      >
                        {t.ticker}
                      </Link>
                    </td>
                  )}
                  <td className="num r">{price(t.price)}</td>
                  <td className="num r">{shares(t.size)}</td>
                  <td className="num r">{notional(t.notional_value)}</td>
                  <td
                    className={`num r ${t.rel_size >= 3 ? "text-accent font-semibold" : t.rel_size >= 1.8 ? "text-ink" : "text-ink-faint"}`}
                  >
                    {t.rel_size.toFixed(1)}×
                  </td>
                  <td>
                    <span className="num text-[11px] text-ink-muted">{t.exchange}</span>
                    {t.is_dark_pool && <span className="ml-1.5 text-[9px] text-accent">DARK</span>}
                  </td>
                  <td>
                    <span
                      className={
                        t.side_inference === "buy"
                          ? "text-bull"
                          : t.side_inference === "sell"
                          ? "text-bear"
                          : "text-ink-faint"
                      }
                    >
                      {t.side_inference === "neutral" ? "—" : t.side_inference.toUpperCase()}
                    </span>
                    <span className="ml-1 text-[10px] text-ink-faint uppercase">
                      {t.trade_at_bid_ask_mid}
                    </span>
                  </td>
                  <td
                    className={`num r ${t.premium_discount_to_vwap > 0 ? "text-bull" : t.premium_discount_to_vwap < 0 ? "text-bear" : "text-ink-faint"}`}
                  >
                    {t.premium_discount_to_vwap >= 0 ? "+" : "−"}
                    {Math.abs(t.premium_discount_to_vwap).toFixed(2)}%
                  </td>
                  <td className="r">
                    <span className="num">{t.unusual_score.toFixed(0)}</span>
                    {t.cluster_id !== null && (
                      <span className="ml-1.5">
                        <Badge tone="accent">C{t.cluster_id}</Badge>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
