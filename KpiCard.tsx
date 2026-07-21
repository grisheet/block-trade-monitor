"use client";

import { Help } from "./ui";

/** Compact KPI tile. Value is the loudest element; label and context are
 *  deliberately quiet. Optional sparkline draws inline as raw SVG — no
 *  chart library for something this small. */
export function KpiCard({
  label,
  value,
  sub,
  hint,
  tone = "neutral",
  spark,
}: {
  label: string;
  value: string;
  sub?: string;
  hint: string;
  tone?: "neutral" | "bull" | "bear" | "accent";
  spark?: number[];
}) {
  const toneCls =
    tone === "bull" ? "text-bull" : tone === "bear" ? "text-bear" : tone === "accent" ? "text-accent" : "text-ink";

  return (
    <div className="panel px-3 py-2.5 flex flex-col gap-1 min-w-0">
      <div className="flex items-center gap-1.5">
        <span className="eyebrow truncate">{label}</span>
        <Help text={hint} />
      </div>
      <div className="flex items-end justify-between gap-2 min-w-0">
        <span className={`num text-num font-medium truncate ${toneCls}`}>{value}</span>
        {spark && spark.length > 1 && <Sparkline values={spark} tone={tone} />}
      </div>
      {sub && <span className="text-[10px] text-ink-faint truncate">{sub}</span>}
    </div>
  );
}

export function Sparkline({
  values,
  tone = "neutral",
  width = 56,
  height = 18,
}: {
  values: number[];
  tone?: "neutral" | "bull" | "bear" | "accent";
  width?: number;
  height?: number;
}) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * width;
      const y = height - ((v - min) / span) * (height - 2) - 1;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const stroke =
    tone === "bull"
      ? "var(--bull)"
      : tone === "bear"
      ? "var(--bear)"
      : tone === "accent"
      ? "var(--accent)"
      : "var(--ink-muted)";

  return (
    <svg width={width} height={height} className="shrink-0 opacity-80" aria-hidden focusable="false">
      <polyline points={pts} fill="none" stroke={stroke} strokeWidth="1.25" strokeLinejoin="round" />
    </svg>
  );
}
