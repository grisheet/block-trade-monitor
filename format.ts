/** Display formatting. Finance rules: fixed decimals, explicit signs on
 *  deltas, compact notional with unit suffixes, 24h clock for timestamps. */

export function notional(v: number, decimals = 1): string {
  const a = Math.abs(v);
  if (a >= 1e12) return `$${(v / 1e12).toFixed(decimals)}T`;
  if (a >= 1e9) return `$${(v / 1e9).toFixed(decimals)}B`;
  if (a >= 1e6) return `$${(v / 1e6).toFixed(decimals)}M`;
  if (a >= 1e3) return `$${(v / 1e3).toFixed(0)}K`;
  return `$${v.toFixed(0)}`;
}

export function signedNotional(v: number, decimals = 1): string {
  const s = notional(Math.abs(v), decimals);
  return `${v >= 0 ? "+" : "−"}${s}`;
}

export function shares(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return v.toFixed(0);
}

export function pct(v: number, decimals = 1): string {
  return `${(v * 100).toFixed(decimals)}%`;
}

export function signedPct(v: number, decimals = 2): string {
  return `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(decimals)}%`;
}

export function bps(v: number): string {
  const b = v * 100;
  return `${b >= 0 ? "+" : "−"}${Math.abs(b).toFixed(0)}bp`;
}

export function price(v: number): string {
  return v.toFixed(2);
}

export function clock(ts: number): string {
  const d = new Date(ts * 1000);
  return d.toLocaleTimeString("en-US", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function hm(ts: number): string {
  const d = new Date(ts * 1000);
  return d.toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit" });
}

export function dayLabel(offset: number): string {
  if (offset === 0) return "Today";
  const d = new Date(Date.now() - offset * 86400_000);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function zScore(v: number): string {
  return `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}σ`;
}

export function toCsv(rows: Record<string, unknown>[], columns: string[]): string {
  const esc = (x: unknown) => {
    const s = x === null || x === undefined ? "" : String(x);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [columns.join(","), ...rows.map((r) => columns.map((c) => esc(r[c])).join(","))].join("\n");
}

export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
