"use client";

import { pct } from "@/lib/format";
import type { SectorRow } from "@/lib/types";

/** Sector lean: a single diverging bar per sector, accumulation right of
 *  center and distribution left. Reading which way a whole sector tilts is
 *  faster than comparing two columns of numbers. */
export default function SectorPanel({ rows }: { rows: SectorRow[] }) {
  // Scale against the largest net lean, not the largest raw score — otherwise
  // every bar compresses into the middle and the comparison is unreadable.
  const max = Math.max(...rows.map((r) => Math.abs(r.avg_accumulation - r.avg_distribution)), 1);

  return (
    <ul className="divide-y divide-line">
      {rows.map((r) => {
        const net = r.avg_accumulation - r.avg_distribution;
        const w = (Math.abs(net) / max) * 50;
        return (
          <li key={r.sector} className="px-3 py-1.5 hover:bg-surface-2">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[11px] text-ink-muted truncate flex-1">{r.sector}</span>
              <span className="num text-[10px] text-ink-faint">{r.tickers}n</span>
              <span className="num text-[10px] text-ink-faint w-9 text-right" title="Average dark-pool ratio">
                {pct(r.avg_dark_ratio, 0)}
              </span>
              <span
                className={`num text-[11px] w-9 text-right ${net >= 0 ? "text-bull" : "text-bear"}`}
              >
                {net >= 0 ? "+" : "−"}
                {Math.abs(net).toFixed(0)}
              </span>
            </div>
            <div className="relative h-2 bg-surface-3 rounded-sm overflow-hidden">
              <span className="absolute left-1/2 inset-y-0 w-px bg-line-strong z-10" aria-hidden />
              <span
                className="absolute inset-y-0 rounded-sm"
                style={{
                  background: net >= 0 ? "var(--bull)" : "var(--bear)",
                  left: net >= 0 ? "50%" : `${50 - w}%`,
                  width: `${Math.max(w, 1.5)}%`,
                }}
                aria-hidden
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
