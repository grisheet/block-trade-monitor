"use client";

import { useState } from "react";
import { Confidence, Help } from "./ui";
import type { SignalScore } from "@/lib/types";

/** The anti-black-box panel. Every component of the composite score is
 *  listed with its normalised input, weight, point contribution, and the
 *  actual numbers behind it — the same values the Python engine used. If a
 *  score can't be explained here, it shouldn't be on the screen. */
export default function SignalExplain({
  accumulation,
  distribution,
}: {
  accumulation: SignalScore;
  distribution: SignalScore;
}) {
  const [side, setSide] = useState<"acc" | "dist">(
    accumulation.score >= distribution.score ? "acc" : "dist"
  );
  const sig = side === "acc" ? accumulation : distribution;
  const tone = side === "acc" ? "var(--bull)" : "var(--bear)";
  const maxContribution = Math.max(...sig.components.map((c) => c.weight * 100), 1);

  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-line">
        <div className="seg" role="group" aria-label="Signal side">
          <button aria-pressed={side === "acc"} onClick={() => setSide("acc")}>
            Accumulation
          </button>
          <button aria-pressed={side === "dist"} onClick={() => setSide("dist")}>
            Distribution
          </button>
        </div>
        <div className="flex-1" />
        <span className="num text-xl font-medium" style={{ color: tone }}>
          {sig.score.toFixed(1)}
        </span>
        <span className="text-[10px] text-ink-faint">/100</span>
        <span className="w-px h-4 bg-line mx-1" aria-hidden />
        <Confidence value={sig.confidence} />
        <span className="num text-[11px] text-ink-muted">{(sig.confidence * 100).toFixed(0)}%</span>
        <Help text="Confidence is separate from score. It rises with print count and notional, and with agreement between the five components. A high score at low confidence means the pattern is real but thinly evidenced." />
      </div>

      <p className="px-3 py-2.5 text-[12px] leading-[17px] text-ink-muted border-b border-line">
        {sig.summary}
      </p>

      <table className="tbl">
        <thead>
          <tr>
            <th scope="col">Component</th>
            <th scope="col" className="r">
              Input
            </th>
            <th scope="col" className="r">
              Weight
            </th>
            <th scope="col" className="w-[92px]">
              Points
            </th>
          </tr>
        </thead>
        <tbody>
          {sig.components.map((c) => (
            <tr key={c.key}>
              <td className="!whitespace-normal">
                <div className="text-[12px] text-ink">{c.label}</div>
                <div className="text-[10px] leading-[14px] text-ink-faint mt-0.5">{c.detail}</div>
              </td>
              <td className="num r align-top">{c.value.toFixed(2)}</td>
              <td className="num r align-top text-ink-faint">{(c.weight * 100).toFixed(0)}%</td>
              <td className="align-top">
                <div className="flex items-center gap-1.5">
                  <div className="flex-1 h-1.5 bg-surface-3 rounded-sm overflow-hidden min-w-[36px]">
                    <div
                      className="h-full transition-[width] duration-300"
                      style={{
                        width: `${(c.contribution / maxContribution) * 100}%`,
                        background: tone,
                      }}
                    />
                  </div>
                  <span className="num text-[11px] w-7 text-right">{c.contribution.toFixed(1)}</span>
                </div>
              </td>
            </tr>
          ))}
          <tr>
            <td className="text-[11px] font-semibold text-ink-muted">Composite</td>
            <td />
            <td className="num r text-ink-faint">100%</td>
            <td className="num text-right text-[12px] font-semibold" style={{ color: tone }}>
              {sig.score.toFixed(1)}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
