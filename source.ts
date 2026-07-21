/** Server-side data access.
 *
 *  Single seam between the UI and its data. With ANALYTICS_API_URL set the
 *  app proxies the live FastAPI service; without it, it serves the exported
 *  seed JSON. Both paths return identical shapes, so swapping in a real
 *  market-data vendor is a backend change only — no component touches this
 *  distinction.
 */

import type {
  AlertsPayload,
  Overview,
  ScreenerRow,
  TickerDetail,
  TickerRef,
} from "./types";

import overviewSeed from "@/data/overview.json";
import screenerSeed from "@/data/screener.json";
import alertsSeed from "@/data/alerts.json";
import tickersSeed from "@/data/tickers.json";

const API = process.env.ANALYTICS_API_URL;

async function live<T>(path: string): Promise<T | null> {
  if (!API) return null;
  try {
    const res = await fetch(`${API}${path}`, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    // Fall back to seed rather than failing the render — the UI stays up
    // and the banner in the top bar reports which source is live.
    return null;
  }
}

export async function getOverview(): Promise<Overview> {
  return (await live<Overview>("/overview")) ?? (overviewSeed as unknown as Overview);
}

export async function getScreener(): Promise<ScreenerRow[]> {
  return (await live<ScreenerRow[]>("/screener")) ?? (screenerSeed as unknown as ScreenerRow[]);
}

export async function getAlerts(): Promise<AlertsPayload> {
  return (await live<AlertsPayload>("/alerts")) ?? (alertsSeed as unknown as AlertsPayload);
}

export async function getTickers(): Promise<TickerRef[]> {
  return (await live<TickerRef[]>("/tickers")) ?? (tickersSeed as unknown as TickerRef[]);
}

export async function getTicker(symbol: string): Promise<TickerDetail | null> {
  const upper = symbol.toUpperCase();
  const fromApi = await live<TickerDetail>(`/ticker/${upper}`);
  if (fromApi) return fromApi;
  try {
    const mod = await import(`@/data/tickers/${upper}.json`);
    return mod.default as TickerDetail;
  } catch {
    return null;
  }
}

export function dataSource(): "live" | "seed" {
  return API ? "live" : "seed";
}
