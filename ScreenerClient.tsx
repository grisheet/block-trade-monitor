"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Confidence, EmptyState, Help, Panel, ScoreBar } from "./ui";
import { downloadCsv, notional, pct, shares, toCsv, zScore } from "@/lib/format";
import type { ScreenerRow } from "@/lib/types";

interface Filters {
  minBlockSize: number;
  minDarkRatio: number;
  minRelVolume: number;
  minOffExchange: number;
  minScore: number;
  minConfidence: number;
  side: "any" | "acc" | "dist";
  window: "1d" | "5d";
  sectors: string[];
  caps: string[];
  query: string;
}

const DEFAULTS: Filters = {
  minBlockSize: 0,
  minDarkRatio: 0,
  minRelVolume: 0,
  minOffExchange: 0,
  minScore: 0,
  minConfidence: 0,
  side: "any",
  window: "1d",
  sectors: [],
  caps: [],
  query: "",
};

const PRESET_KEY = "btm-screen-presets";

type SortKey =
  | "signal"
  | "dark_pool_ratio"
  | "relative_volume"
  | "cluster_score"
  | "block_volume"
  | "max_print_size"
  | "net_imbalance"
  | "dark_pool_zscore";

const CSV_COLUMNS = [
  "ticker",
  "name",
  "sector",
  "market_cap_bucket",
  "price",
  "change_pct",
  "relative_volume",
  "dark_pool_ratio",
  "dark_pool_zscore",
  "off_exchange_share",
  "cluster_score",
  "block_volume",
  "max_print_size",
  "net_imbalance",
  "print_count",
];

export default function ScreenerClient({ rows }: { rows: ScreenerRow[] }) {
  const [f, setF] = useState<Filters>(DEFAULTS);
  const [sort, setSort] = useState<SortKey>("signal");
  const [dir, setDir] = useState<1 | -1>(-1);
  const [presets, setPresets] = useState<Record<string, Filters>>({});
  const [presetName, setPresetName] = useState("");

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(PRESET_KEY);
      if (raw) setPresets(JSON.parse(raw));
    } catch {
      // Corrupt or unavailable storage just means no saved screens.
    }
  }, []);

  function persist(next: Record<string, Filters>) {
    setPresets(next);
    try {
      window.localStorage.setItem(PRESET_KEY, JSON.stringify(next));
    } catch {
      // Non-fatal: the screen still applies for this session.
    }
  }

  const sectors = useMemo(() => [...new Set(rows.map((r) => r.sector))].sort(), [rows]);
  const caps = useMemo(() => [...new Set(rows.map((r) => r.market_cap_bucket))], [rows]);

  const scoreOf = (r: ScreenerRow, which: "acc" | "dist") => {
    if (f.window === "5d") return which === "acc" ? r.accumulation_5d : r.distribution_5d;
    return which === "acc" ? r.accumulation.score : r.distribution.score;
  };

  const filtered = useMemo(() => {
    const q = f.query.trim().toUpperCase();
    return rows.filter((r) => {
      if (q && !r.ticker.includes(q) && !r.name.toUpperCase().includes(q)) return false;
      if (r.max_print_size < f.minBlockSize) return false;
      if (r.dark_pool_ratio < f.minDarkRatio) return false;
      if (r.relative_volume < f.minRelVolume) return false;
      if (r.off_exchange_share < f.minOffExchange) return false;
      if (f.sectors.length && !f.sectors.includes(r.sector)) return false;
      if (f.caps.length && !f.caps.includes(r.market_cap_bucket)) return false;

      const acc = scoreOf(r, "acc");
      const dist = scoreOf(r, "dist");
      const conf = Math.max(r.accumulation.confidence, r.distribution.confidence);
      if (conf < f.minConfidence) return false;
      if (f.side === "acc") return acc >= f.minScore && acc >= dist;
      if (f.side === "dist") return dist >= f.minScore && dist >= acc;
      return Math.max(acc, dist) >= f.minScore;
    });
  }, [rows, f]);

  const sorted = useMemo(() => {
    const val = (r: ScreenerRow) => {
      if (sort === "signal") return Math.max(scoreOf(r, "acc"), scoreOf(r, "dist"));
      if (sort === "net_imbalance") return Math.abs(r.net_imbalance);
      return (r as any)[sort] as number;
    };
    return [...filtered].sort((a, b) => (val(a) - val(b)) * dir);
  }, [filtered, sort, dir, f.window]);

  function th(key: SortKey, label: string, hint?: string) {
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
        title={hint}
      >
        {label}
        <span className={`ml-1 ${active ? "text-accent" : "opacity-0"}`} aria-hidden>
          {dir === 1 ? "▲" : "▼"}
        </span>
      </th>
    );
  }

  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => setF((p) => ({ ...p, [k]: v }));

  function toggleIn(list: string[], v: string) {
    return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
  }

  const activeCount = Object.entries(f).filter(([k, v]) => {
    const d = (DEFAULTS as any)[k];
    return Array.isArray(v) ? v.length > 0 : v !== d;
  }).length;

  return (
    <div className="space-y-3">
      <div className="flex items-baseline gap-3">
        <h1 className="text-lg font-semibold tracking-tight">Screener</h1>
        <span className="num text-[11px] text-ink-faint">
          {sorted.length} of {rows.length} names
        </span>
      </div>

      {/* Sticky filter bar */}
      <div className="panel sticky top-11 z-20">
        <div className="flex flex-wrap items-center gap-2 px-3 py-2">
          <input
            value={f.query}
            onChange={(e) => set("query", e.target.value)}
            placeholder="Ticker or name"
            aria-label="Filter by ticker or name"
            className="ctl num w-[132px]"
          />

          <div className="seg" role="group" aria-label="Signal side">
            {(["any", "acc", "dist"] as const).map((s) => (
              <button key={s} aria-pressed={f.side === s} onClick={() => set("side", s)}>
                {s === "any" ? "Any" : s === "acc" ? "Accum" : "Distrib"}
              </button>
            ))}
          </div>

          <div className="seg" role="group" aria-label="Score window">
            {(["1d", "5d"] as const).map((w) => (
              <button key={w} aria-pressed={f.window === w} onClick={() => set("window", w)}>
                {w.toUpperCase()}
              </button>
            ))}
          </div>

          <Range
            label="Score"
            value={f.minScore}
            max={80}
            step={5}
            onChange={(v) => set("minScore", v)}
            format={(v) => `≥${v}`}
            hint="Minimum composite score on the selected side."
          />
          <Range
            label="Conf"
            value={f.minConfidence}
            max={0.9}
            step={0.05}
            onChange={(v) => set("minConfidence", v)}
            format={(v) => `≥${(v * 100).toFixed(0)}%`}
            hint="Minimum confidence. Filters out patterns with too few prints to trust."
          />
          <Range
            label="Dark"
            value={f.minDarkRatio}
            max={0.7}
            step={0.05}
            onChange={(v) => set("minDarkRatio", v)}
            format={(v) => `≥${(v * 100).toFixed(0)}%`}
            hint="Minimum share of block notional executed on dark venues."
          />
          <Range
            label="RVol"
            value={f.minRelVolume}
            max={2.5}
            step={0.1}
            onChange={(v) => set("minRelVolume", v)}
            format={(v) => `≥${v.toFixed(1)}×`}
            hint="Minimum volume relative to the ticker's 5-session average."
          />
          <Range
            label="Off-exch"
            value={f.minOffExchange}
            max={0.9}
            step={0.05}
            onChange={(v) => set("minOffExchange", v)}
            format={(v) => `≥${(v * 100).toFixed(0)}%`}
            hint="Minimum off-exchange share, covering dark pools plus TRF prints."
          />

          <select
            className="ctl"
            value={f.minBlockSize}
            onChange={(e) => set("minBlockSize", Number(e.target.value))}
            aria-label="Minimum largest print size"
          >
            <option value={0}>Any print</option>
            <option value={25_000}>Print ≥ 25K</option>
            <option value={50_000}>Print ≥ 50K</option>
            <option value={100_000}>Print ≥ 100K</option>
            <option value={250_000}>Print ≥ 250K</option>
          </select>

          <div className="flex-1" />

          {activeCount > 0 && (
            <button className="btn" onClick={() => setF(DEFAULTS)}>
              Clear {activeCount}
            </button>
          )}
          <button
            className="btn"
            onClick={() => downloadCsv("screen-results.csv", toCsv(sorted as any, CSV_COLUMNS))}
            disabled={!sorted.length}
          >
            Export CSV
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 px-3 pb-2 border-t border-line pt-2">
          <span className="eyebrow mr-1">Sector</span>
          {sectors.map((s) => (
            <Chip key={s} active={f.sectors.includes(s)} onClick={() => set("sectors", toggleIn(f.sectors, s))}>
              {s}
            </Chip>
          ))}
          <span className="w-px h-4 bg-line mx-1.5" aria-hidden />
          <span className="eyebrow mr-1">Cap</span>
          {caps.map((c) => (
            <Chip key={c} active={f.caps.includes(c)} onClick={() => set("caps", toggleIn(f.caps, c))}>
              {c}
            </Chip>
          ))}
        </div>

        {/* Presets */}
        <div className="flex flex-wrap items-center gap-1.5 px-3 pb-2 border-t border-line pt-2">
          <span className="eyebrow mr-1">Saved screens</span>
          {Object.keys(presets).length === 0 && (
            <span className="text-[11px] text-ink-faint">None yet — name a screen and save it.</span>
          )}
          {Object.entries(presets).map(([name, saved]) => (
            <span key={name} className="inline-flex items-center">
              <button className="btn rounded-r-none" onClick={() => setF(saved)}>
                {name}
              </button>
              <button
                className="btn rounded-l-none border-l-0 px-1.5 text-ink-faint hover:text-bear"
                aria-label={`Delete screen ${name}`}
                onClick={() => {
                  const next = { ...presets };
                  delete next[name];
                  persist(next);
                }}
              >
                ×
              </button>
            </span>
          ))}
          <div className="flex-1" />
          <input
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder="Screen name"
            aria-label="Name for this screen"
            className="ctl w-[132px]"
          />
          <button
            className="btn btn-accent"
            disabled={!presetName.trim()}
            onClick={() => {
              persist({ ...presets, [presetName.trim()]: f });
              setPresetName("");
            }}
          >
            Save screen
          </button>
        </div>
      </div>

      <Panel bodyClassName="p-0">
        {sorted.length === 0 ? (
          <EmptyState
            title="No names match this screen"
            hint="Lower the score, confidence, or dark-pool thresholds, or clear a sector filter to bring results back."
          />
        ) : (
          <div className="overflow-auto scroll-thin max-h-[calc(100vh-320px)]">
            <table className="tbl">
              <thead>
                <tr>
                  <th scope="col">Sym</th>
                  <th scope="col">Sector</th>
                  <th scope="col" className="r">
                    Last
                  </th>
                  <th scope="col" className="r">
                    Chg
                  </th>
                  {th("relative_volume", "RVol")}
                  {th("dark_pool_ratio", "Dark")}
                  {th("dark_pool_zscore", "Dark z")}
                  {th("cluster_score", "Clust")}
                  {th("max_print_size", "Max print")}
                  {th("net_imbalance", "Imbal")}
                  {th("signal", `Signal ${f.window.toUpperCase()}`)}
                  <th scope="col" className="w-[132px]">
                    Breakdown
                  </th>
                  <th scope="col" className="r">
                    Conf
                  </th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((r) => {
                  const acc = scoreOf(r, "acc") >= scoreOf(r, "dist");
                  const sig = acc ? r.accumulation : r.distribution;
                  const shown = acc ? scoreOf(r, "acc") : scoreOf(r, "dist");
                  return (
                    <tr key={r.ticker}>
                      <td>
                        <Link href={`/ticker/${r.ticker}`} className="num font-semibold hover:text-accent">
                          {r.ticker}
                        </Link>
                      </td>
                      <td className="text-[11px] text-ink-faint">{r.sector}</td>
                      <td className="num r">{r.price.toFixed(2)}</td>
                      <td className={`num r ${r.change_pct >= 0 ? "text-bull" : "text-bear"}`}>
                        {r.change_pct >= 0 ? "+" : "−"}
                        {Math.abs(r.change_pct).toFixed(2)}%
                      </td>
                      <td className={`num r ${r.relative_volume >= 1.3 ? "text-accent" : "text-ink-muted"}`}>
                        {r.relative_volume.toFixed(2)}×
                      </td>
                      <td className="num r">{pct(r.dark_pool_ratio, 0)}</td>
                      <td
                        className={`num r ${Math.abs(r.dark_pool_zscore) >= 1.5 ? "text-accent font-semibold" : "text-ink-faint"}`}
                      >
                        {zScore(r.dark_pool_zscore)}
                      </td>
                      <td className="num r text-ink-muted">{r.cluster_score.toFixed(2)}</td>
                      <td className="num r">{shares(r.max_print_size)}</td>
                      <td
                        className={`num r ${r.net_imbalance > 0 ? "text-bull" : r.net_imbalance < 0 ? "text-bear" : "text-ink-faint"}`}
                      >
                        {r.net_imbalance >= 0 ? "+" : "−"}
                        {Math.abs(r.net_imbalance * 100).toFixed(0)}%
                      </td>
                      <td className="r">
                        <span className={`text-[10px] font-semibold mr-1.5 ${acc ? "text-bull" : "text-bear"}`}>
                          {acc ? "ACC" : "DIST"}
                        </span>
                        <span className="num">{shown.toFixed(0)}</span>
                      </td>
                      <td>
                        <ScoreBar signal={sig} tone={acc ? "bull" : "bear"} height={6} showScale={false} />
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
        )}
      </Panel>
    </div>
  );
}

function Chip({
  children,
  active,
  onClick,
}: {
  children: React.ReactNode;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`h-[21px] px-1.5 rounded-sm border text-[10px] font-medium ${
        active
          ? "border-accent-dim bg-accent-wash text-accent"
          : "border-line text-ink-faint hover:text-ink hover:border-line-strong"
      }`}
    >
      {children}
    </button>
  );
}

function Range({
  label,
  value,
  max,
  step,
  onChange,
  format,
  hint,
}: {
  label: string;
  value: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  format: (v: number) => string;
  hint: string;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="eyebrow">{label}</span>
      <Help text={hint} />
      <input
        type="range"
        min={0}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={`Minimum ${label}`}
        className="w-[56px] accent-[var(--accent)]"
      />
      <span className={`num text-[10px] w-[34px] ${value > 0 ? "text-accent" : "text-ink-faint"}`}>
        {format(value)}
      </span>
    </div>
  );
}
