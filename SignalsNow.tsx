"use client";

import Link from "next/link";
import { Confidence, EmptyState, ScoreBar } from "./ui";
import { pct } from "@/lib/format";
import type { Snapshot } from "@/lib/types";

/** Highest-conviction names right now — score and confidence both clear the
 *  bar. Each card leads with the reason, not the number. */
export default function SignalsNow({ signals }: { signals: Snapshot[] }) {
  if (!signals.length) {
    return (
      <EmptyState
        title="No high-conviction signals"
        hint="Nothing currently clears both the score and confidence thresholds. The hot list still ranks everything by relative activity."
      />
    );
  }

  return (
    <ul className="divide-y divide-line">
      {signals.map((s) => {
        const acc = s.accumulation.score >= s.distribution.score;
        const sig = acc ? s.accumulation : s.distribution;
        const top = [...sig.components].sort((a, b) => b.contribution - a.contribution)[0];
        return (
          <li key={s.ticker} className="px-3 py-2.5 hover:bg-surface-2">
            <div className="flex items-center gap-2 mb-1.5">
              <Link href={`/ticker/${s.ticker}`} className="num text-[13px] font-semibold hover:text-accent">
                {s.ticker}
              </Link>
              <span className={`text-[10px] font-semibold ${acc ? "text-bull" : "text-bear"}`}>
                {acc ? "ACCUMULATION" : "DISTRIBUTION"}
              </span>
              <div className="flex-1" />
              <span className="num text-[13px] font-medium">{sig.score.toFixed(0)}</span>
              <Confidence value={sig.confidence} />
            </div>
            <ScoreBar signal={sig} tone={acc ? "bull" : "bear"} height={6} showScale={false} />
            <p className="mt-1.5 text-[11px] leading-[15px] text-ink-muted">
              {top.detail}. Dark venues took {pct(s.dark_pool_ratio, 0)} of block notional.
            </p>
          </li>
        );
      })}
    </ul>
  );
}
