"use client";

/** Chart.js setup.
 *
 *  Charts read their colors from the same CSS variables as the rest of the
 *  app, so theme switching needs no per-chart palette and nothing drifts
 *  out of sync with the surface tokens.
 */

import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Filler,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  ScatterController,
  TimeScale,
  Tooltip,
  type ChartOptions,
} from "chart.js";

Chart.register(
  BarController,
  BarElement,
  CategoryScale,
  Filler,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  ScatterController,
  TimeScale,
  Tooltip
);

Chart.defaults.font.family =
  'var(--font-mono), ui-monospace, "SF Mono", Menlo, monospace';
Chart.defaults.font.size = 10;
Chart.defaults.animation = { duration: 260, easing: "easeOutQuad" };
Chart.defaults.datasets.line = { ...Chart.defaults.datasets.line, borderJoinStyle: "round" };

export function token(name: string): string {
  if (typeof window === "undefined") return "#888";
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#888";
}

export function palette() {
  return {
    accent: token("--accent"),
    accentDim: token("--accent-dim"),
    bull: token("--bull"),
    bear: token("--bear"),
    ink: token("--ink"),
    muted: token("--ink-muted"),
    faint: token("--ink-faint"),
    grid: token("--grid"),
    line: token("--line"),
    surface2: token("--surface-2"),
  };
}

/** Dense, finance-grade tooltip: dark chip, monospace, no rounded fluff. */
export function tooltipStyle() {
  const p = palette();
  return {
    enabled: true,
    backgroundColor: token("--surface-3"),
    titleColor: p.ink,
    bodyColor: p.muted,
    borderColor: token("--line-strong"),
    borderWidth: 1,
    cornerRadius: 3,
    padding: 8,
    titleFont: { size: 10, weight: 600 as const },
    bodyFont: { size: 11 },
    displayColors: false,
    caretSize: 4,
  };
}

export function baseOptions(): ChartOptions<any> {
  const p = palette();
  return {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: "index", intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: tooltipStyle(),
    },
    scales: {
      x: {
        grid: { color: p.grid, drawTicks: false },
        border: { color: p.line },
        ticks: { color: p.faint, maxRotation: 0, autoSkipPadding: 24, padding: 6 },
      },
      y: {
        grid: { color: p.grid, drawTicks: false },
        border: { display: false },
        ticks: { color: p.faint, padding: 6, maxTicksLimit: 6 },
      },
    },
  };
}

export { Chart };
