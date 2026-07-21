"use client";

import { useState, type ReactNode } from "react";
import type { ScoreComponent, SignalScore } from "@/lib/types";

/* ── Panel ─────────────────────────────────────────────────────────── */

export function Panel({
  title,
  hint,
  actions,
  children,
  className = "",
  bodyClassName = "",
}: {
  title?: string;
  hint?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={`panel flex flex-col min-w-0 ${className}`}>
      {title && (
        <header className="panel-head shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <h2 className="eyebrow truncate">{title}</h2>
            {hint && <Help text={hint} />}
          </div>
          {actions && <div className="flex items-center gap-1.5 shrink-0">{actions}</div>}
        </header>
      )}
      <div className={`min-w-0 flex-1 ${bodyClassName}`}>{children}</div>
    </section>
  );
}

/* ── Help ──────────────────────────────────────────────────────────────
   Every metric in this app carries its definition. Hover or focus — the
   tooltip is keyboard reachable because the whole app is.               */

export function Help({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex shrink-0">
      <button
        type="button"
        aria-label={`Definition: ${text}`}
        className="w-3.5 h-3.5 rounded-full border border-line-strong text-ink-faint text-[9px] leading-none flex items-center justify-center hover:text-accent hover:border-accent"
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={(e) => {
          e.preventDefault();
          setOpen((o) => !o);
        }}
      >
        ?
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute left-0 top-5 z-50 w-60 rounded border border-line-strong bg-surface-3 px-2.5 py-2 text-[11px] leading-[15px] text-ink-muted shadow-lg"
        >
          {text}
        </span>
      )}
    </span>
  );
}

/* ── Delta ─────────────────────────────────────────────────────────── */

export function Delta({ value, suffix = "%" }: { value: number; suffix?: string }) {
  const cls = value > 0 ? "text-bull" : value < 0 ? "text-bear" : "text-ink-muted";
  return (
    <span className={`num ${cls}`}>
      {value >= 0 ? "+" : "−"}
      {Math.abs(value).toFixed(2)}
      {suffix}
    </span>
  );
}

/* ── Badges ────────────────────────────────────────────────────────── */

export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "bull" | "bear" | "accent" | "warn";
}) {
  const tones: Record<string, string> = {
    neutral: "border-line text-ink-faint",
    bull: "border-bull/40 text-bull bg-bull/10",
    bear: "border-bear/40 text-bear bg-bear/10",
    accent: "border-accent-dim text-accent bg-accent-wash",
    warn: "border-warn/40 text-warn bg-warn/10",
  };
  return (
    <span
      className={`inline-flex items-center rounded-sm border px-1.5 h-[17px] text-[10px] font-semibold tracking-wide uppercase ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export function SeverityDot({ level }: { level: "high" | "medium" | "low" }) {
  const c = level === "high" ? "bg-bear" : level === "medium" ? "bg-warn" : "bg-ink-faint";
  return <span className={`inline-block w-1.5 h-1.5 rounded-full ${c}`} aria-hidden />;
}

/* ── Score bar — the signature element ─────────────────────────────────
   A composite score is drawn as its own breakdown: each segment is one
   weighted component, sized by its point contribution. The bar IS the
   explanation, so "why 62?" is answered by looking at it rather than by
   opening a modal. Hovering a segment names the component and its input. */

const COMPONENT_SHADE: Record<string, number> = {
  flow: 1,
  vwap_pos: 0.82,
  persistence: 0.64,
  clustering: 0.46,
  dark_anom: 0.3,
};

export function ScoreBar({
  signal,
  tone,
  height = 8,
  showScale = true,
}: {
  signal: SignalScore;
  tone: "bull" | "bear";
  height?: number;
  showScale?: boolean;
}) {
  const [hover, setHover] = useState<ScoreComponent | null>(null);
  const color = tone === "bull" ? "var(--bull)" : "var(--bear)";

  return (
    <div className="w-full">
      <div
        className="relative w-full overflow-hidden rounded-sm bg-surface-3 flex"
        style={{ height }}
        role="img"
        aria-label={`Score ${signal.score.toFixed(1)} of 100, composed of ${signal.components
          .map((c) => `${c.label} ${c.contribution.toFixed(1)} points`)
          .join(", ")}`}
      >
        {signal.components.map((c) => (
          <div
            key={c.key}
            onMouseEnter={() => setHover(c)}
            onMouseLeave={() => setHover(null)}
            className="h-full transition-[width] duration-300 border-r border-surface-1 last:border-r-0"
            style={{
              width: `${c.contribution}%`,
              background: color,
              opacity: COMPONENT_SHADE[c.key] ?? 0.5,
            }}
            title={`${c.label}: ${c.contribution.toFixed(1)} pts`}
          />
        ))}
        {showScale && (
          <>
            <span className="absolute inset-y-0 left-1/4 w-px bg-surface-1/60" aria-hidden />
            <span className="absolute inset-y-0 left-1/2 w-px bg-surface-1/60" aria-hidden />
            <span className="absolute inset-y-0 left-3/4 w-px bg-surface-1/60" aria-hidden />
          </>
        )}
      </div>
      {hover && (
        <p className="mt-1 text-[10px] leading-[13px] text-ink-faint">
          <span className="text-ink-muted font-semibold">{hover.label}</span> ·{" "}
          {hover.contribution.toFixed(1)} pts · {hover.detail}
        </p>
      )}
    </div>
  );
}

/* ── Confidence pips ───────────────────────────────────────────────── */

export function Confidence({ value }: { value: number }) {
  const filled = Math.round(value * 5);
  return (
    <span className="inline-flex items-center gap-[2px]" title={`Confidence ${(value * 100).toFixed(0)}%`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <span
          key={i}
          className={`w-[3px] rounded-[1px] ${i < filled ? "bg-accent" : "bg-line-strong"}`}
          style={{ height: 4 + i * 2 }}
          aria-hidden
        />
      ))}
      <span className="sr-only">Confidence {(value * 100).toFixed(0)} percent</span>
    </span>
  );
}

/* ── States ────────────────────────────────────────────────────────── */

export function EmptyState({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 py-12 px-6 text-center">
      <p className="text-sm text-ink-muted">{title}</p>
      <p className="text-xs text-ink-faint max-w-xs">{hint}</p>
    </div>
  );
}

export function Skeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="p-3 space-y-2">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-4 rounded-sm bg-surface-3 animate-pulse" style={{ opacity: 1 - i * 0.1 }} />
      ))}
    </div>
  );
}
