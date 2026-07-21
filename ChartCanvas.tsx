"use client";

import { useEffect, useRef } from "react";
import type { ChartConfiguration } from "chart.js";
import { Chart } from "@/lib/charts";
import { useTheme } from "@/components/ThemeProvider";

/** Mounts a Chart.js instance and rebuilds it when the theme flips, so
 *  colors resolved from CSS variables stay correct. Data-only changes
 *  update in place and animate. */
export default function ChartCanvas({
  config,
  className = "",
  height = 240,
  ariaLabel,
}: {
  config: () => ChartConfiguration<any>;
  className?: string;
  height?: number;
  ariaLabel: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const chart = useRef<Chart | null>(null);
  const { theme } = useTheme();

  useEffect(() => {
    if (!ref.current) return;
    chart.current?.destroy();
    chart.current = new Chart(ref.current, config());
    return () => {
      chart.current?.destroy();
      chart.current = null;
    };
    // `config` is a factory closing over current data; theme forces a rebuild.
  }, [config, theme]);

  return (
    <div className={`relative w-full ${className}`} style={{ height }}>
      <canvas ref={ref} role="img" aria-label={ariaLabel} />
    </div>
  );
}
