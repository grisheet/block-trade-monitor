"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Confidence, ScoreBar } from "./ui";
import { notional, pct, shares, zScore } from "@/lib/format";
import type { Snapshot } from "@/lib/types";

type SortKey = "signal" | "dark_pool_ratio" | "relative_volume" | "cluster_score" | "block_volume";

/** Ranked view of names with abnormal institutional activity. The dominant
 *  side is shown as its own score bar, so the ranking and its justification
 *  occupy the same row. */
export default function HotList({ rows }: { rows: Snapshot[] }) {
  const [sort, setSort] = useState<SortKey>("signal");
  const [dir, setDir] = useState<1 | -1>(-1);

  const sorted = useMemo(() => {
    const val = (s: Snapshot) => {
      switch (sort) {
        case "signal":
          return Math.max(s.accumulation.score, s.distribution.score);
        case "dark_pool_ratio":
          return s.dark_pool_ratio;
        case "relative_volume":
          return s.relative_volume;
        case "cluster_score":
          return s.cluster_score;
        case "block_volume":
          return s.block_volume;
      }
    };
    return [...rows].sort((a, b) => (val(a) - val(b)) * dir);
  }, [rows, sort, dir]);

  function th(key: SortKey, label: string) {
    const active = sort === key;
    return (
      <th
        scope="col"
        className="sortable r"
        aria-sort={active ? (dir === 1 ? "ascending" : "descending") : "none"}
        onClick={() => {
          if (active) setDir((d) => (d === 1 ? -1 : 1));
          else {
            setSort(key);
            setDir(-1);
          }
        }}
      >
        {label}
        <span className={`ml-1 ${active ? "text-accent" : "opacity-0"}`} aria-hidden>
          {dir === 1 ? "▲" : "▼"}
        </span>
      </th>
    );
  }

  return (
    <div className="overflow-auto scroll-thin max-h-[420px]">
      <table className="tbl">
        <thead>
          <tr>
            <th scope="col">Sym</th>
            <th scope="col" className="r">
              Last
            </th>
            <th scope="col" className="r">
              Chg
            </th>
            {th("relative_volume", "RVol")}
            {th("dark_pool_ratio", "Dark")}
            <th scope="col" className="r">
              Dark z
            </th>
            {th("cluster_score", "Clust")}
            <th scope="col" className="w-[172px]">
              Dominant signal
            </th>
            <th scope="col" className="r">
              Conf
            </th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((s) => {
            const acc = s.accumulation.score >= s.distribution.score;
            const sig = acc ? s.accumulation : s.distribution;
            return (
              <tr key={s.ticker}>
                <td>
                  <Link href={`/ticker/${s.ticker}`} className="num font-semibold hover:text-accent">
                    {s.ticker}
                  </Link>
                </td>
                <td className="num r">{s.price.toFixed(2)}</td>
                <td className={`num r ${s.change_pct >= 0 ? "text-bull" : "text-bear"}`}>
                  {s.change_pct >= 0 ? "+" : "−"}
                  {Math.abs(s.change_pct).toFixed(2)}%
                </td>
                <td className={`num r ${s.relative_volume >= 1.3 ? "text-accent" : "text-ink-muted"}`}>
                  {s.relative_volume.toFixed(2)}×
                </td>
                <td className="num r">{pct(s.dark_pool_ratio, 0)}</td>
                <td
                  className={`num r ${Math.abs(s.dark_pool_zscore) >= 1.5 ? "text-accent font-semibold" : "text-ink-faint"}`}
                >
                  {zScore(s.dark_pool_zscore)}
                </td>
                <td className="num r text-ink-muted">{s.cluster_score.toFixed(2)}</td>
                <td>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] font-semibold w-[26px] shrink-0 ${acc ? "text-bull" : "text-bear"}`}
                    >
                      {acc ? "ACC" : "DIST"}
                    </span>
                    <span className="num text-[11px] w-7 shrink-0 text-right">{sig.score.toFixed(0)}</span>
                    <div className="flex-1 min-w-[64px]">
                      <ScoreBar signal={sig} tone={acc ? "bull" : "bear"} height={6} showScale={false} />
                    </div>
                  </div>
                </td>
                <td className="r">
                  <Confidence value={sig.confidence} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
