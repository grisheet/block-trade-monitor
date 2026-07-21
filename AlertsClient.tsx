"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge, EmptyState, Help, Panel, SeverityDot } from "./ui";
import { downloadCsv, notional, pct, toCsv } from "@/lib/format";
import type { AlertRule, AlertsPayload, Severity, TriggeredAlert } from "@/lib/types";

/** Field vocabulary for the rule builder. Keeping this list explicit means
 *  the UI can validate a rule before it ever reaches the engine, and users
 *  see the same metric names the scoring layer uses. */
const FIELDS = [
  { key: "accumulation_score", label: "Accumulation score", max: 100, step: 1, fmt: (v: number) => v.toFixed(0) },
  { key: "distribution_score", label: "Distribution score", max: 100, step: 1, fmt: (v: number) => v.toFixed(0) },
  { key: "accumulation_confidence", label: "Accumulation confidence", max: 1, step: 0.05, fmt: (v: number) => pct(v, 0) },
  { key: "distribution_confidence", label: "Distribution confidence", max: 1, step: 0.05, fmt: (v: number) => pct(v, 0) },
  { key: "dark_pool_ratio", label: "Dark pool ratio", max: 1, step: 0.05, fmt: (v: number) => pct(v, 0) },
  { key: "dark_pool_zscore", label: "Dark pool z-score", max: 4, step: 0.1, fmt: (v: number) => `${v.toFixed(1)}σ` },
  { key: "cluster_score", label: "Cluster score", max: 1, step: 0.05, fmt: (v: number) => v.toFixed(2) },
  { key: "relative_volume", label: "Relative volume", max: 3, step: 0.1, fmt: (v: number) => `${v.toFixed(1)}×` },
  { key: "largest_print_notional", label: "Largest print", max: 60_000_000, step: 1_000_000, fmt: (v: number) => notional(v) },
] as const;

const SEVERITY_LABEL: Record<Severity, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

export default function AlertsClient({ data }: { data: AlertsPayload }) {
  const [rules, setRules] = useState<AlertRule[]>(data.rules);
  const [severity, setSeverity] = useState<Severity | "all">("all");
  const [draft, setDraft] = useState({
    field: FIELDS[0].key as string,
    op: ">" as ">" | "<",
    threshold: 55,
    severity: "medium" as Severity,
    name: "",
  });

  const enabledIds = useMemo(
    () => new Set(rules.filter((r) => r.enabled).map((r) => r.id)),
    [rules]
  );

  /** Locally-added rules evaluate client-side against the context the API
   *  already returned for each name, so a new rule shows results instantly
   *  without a round trip. Server rules keep their engine-side results. */
  const localRules = rules.filter((r) => r.id.startsWith("local-"));

  const contextByTicker = useMemo(() => {
    const m = new Map<string, Record<string, number>>();
    for (const a of data.triggered) if (!m.has(a.ticker)) m.set(a.ticker, a.context);
    return m;
  }, [data.triggered]);

  const localTriggered: TriggeredAlert[] = useMemo(() => {
    const out: TriggeredAlert[] = [];
    for (const r of localRules) {
      if (!r.enabled) continue;
      const m = /^(\w+) ([<>]) ([\d.]+)$/.exec(r.expression);
      if (!m) continue;
      const [, field, op, num] = m;
      const threshold = Number(num);
      for (const [ticker, ctx] of contextByTicker) {
        const v = ctx[field];
        if (v === undefined) continue;
        if (op === ">" ? v > threshold : v < threshold) {
          out.push({
            rule_id: r.id,
            rule_name: r.name,
            severity: r.severity,
            ticker,
            expression: r.expression,
            context: ctx,
          });
        }
      }
    }
    return out;
  }, [localRules, contextByTicker]);

  const triggered = useMemo(() => {
    const all = [...data.triggered.filter((a) => enabledIds.has(a.rule_id)), ...localTriggered];
    const rank: Record<Severity, number> = { high: 0, medium: 1, low: 2 };
    return all
      .filter((a) => severity === "all" || a.severity === severity)
      .sort((a, b) => rank[a.severity] - rank[b.severity]);
  }, [data.triggered, localTriggered, enabledIds, severity]);

  const counts = useMemo(() => {
    const all = [...data.triggered.filter((a) => enabledIds.has(a.rule_id)), ...localTriggered];
    return {
      high: all.filter((a) => a.severity === "high").length,
      medium: all.filter((a) => a.severity === "medium").length,
      low: all.filter((a) => a.severity === "low").length,
    };
  }, [data.triggered, localTriggered, enabledIds]);

  const field = FIELDS.find((f) => f.key === draft.field)!;
  const expression = `${draft.field} ${draft.op} ${draft.threshold}`;

  function addRule() {
    const name = draft.name.trim() || `${field.label} ${draft.op} ${field.fmt(draft.threshold)}`;
    setRules((prev) => [
      {
        id: `local-${Date.now()}`,
        name,
        expression,
        severity: draft.severity,
        enabled: true,
      },
      ...prev,
    ]);
    setDraft((d) => ({ ...d, name: "" }));
  }

  return (
    <div className="space-y-3">
      <div className="flex items-baseline gap-3">
        <h1 className="text-lg font-semibold tracking-tight">Alert center</h1>
        <span className="num text-[11px] text-ink-faint">
          {triggered.length} triggered · {rules.filter((r) => r.enabled).length} active rules
        </span>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)] gap-3">
        {/* Rules */}
        <div className="space-y-3 min-w-0">
          <Panel
            title="New rule"
            hint="Build a condition from any scoring metric. Rules added here evaluate immediately against the current session."
            bodyClassName="p-3 space-y-2"
          >
            <div className="flex gap-1.5">
              <select
                className="ctl flex-1 min-w-0"
                value={draft.field}
                onChange={(e) => {
                  const nf = FIELDS.find((x) => x.key === e.target.value)!;
                  setDraft((d) => ({ ...d, field: e.target.value, threshold: nf.max * 0.5 }));
                }}
                aria-label="Metric"
              >
                {FIELDS.map((x) => (
                  <option key={x.key} value={x.key}>
                    {x.label}
                  </option>
                ))}
              </select>
              <div className="seg" role="group" aria-label="Comparison">
                <button aria-pressed={draft.op === ">"} onClick={() => setDraft((d) => ({ ...d, op: ">" }))}>
                  &gt;
                </button>
                <button aria-pressed={draft.op === "<"} onClick={() => setDraft((d) => ({ ...d, op: "<" }))}>
                  &lt;
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="range"
                min={0}
                max={field.max}
                step={field.step}
                value={draft.threshold}
                onChange={(e) => setDraft((d) => ({ ...d, threshold: Number(e.target.value) }))}
                aria-label="Threshold"
                className="flex-1 accent-[var(--accent)]"
              />
              <span className="num text-[12px] text-accent w-16 text-right">
                {field.fmt(draft.threshold)}
              </span>
            </div>

            <div className="flex gap-1.5">
              <input
                value={draft.name}
                onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                placeholder="Rule name (optional)"
                aria-label="Rule name"
                className="ctl flex-1 min-w-0"
              />
              <select
                className="ctl"
                value={draft.severity}
                onChange={(e) => setDraft((d) => ({ ...d, severity: e.target.value as Severity }))}
                aria-label="Severity"
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>

            <div className="flex items-center gap-2 pt-0.5">
              <code className="num text-[10px] text-ink-faint truncate flex-1 bg-surface-2 border border-line rounded-sm px-1.5 py-1">
                {expression}
              </code>
              <button className="btn btn-accent" onClick={addRule}>
                Add rule
              </button>
            </div>
          </Panel>

          <Panel
            title="Rules"
            hint="Toggle a rule to include or exclude its alerts from the feed."
            bodyClassName="p-0"
          >
            <ul className="divide-y divide-line">
              {rules.map((r) => (
                <li key={r.id} className="px-3 py-2 flex items-start gap-2.5 hover:bg-surface-2">
                  <button
                    role="switch"
                    aria-checked={r.enabled}
                    aria-label={`Toggle rule ${r.name}`}
                    onClick={() =>
                      setRules((prev) =>
                        prev.map((x) => (x.id === r.id ? { ...x, enabled: !x.enabled } : x))
                      )
                    }
                    className={`mt-0.5 w-7 h-4 rounded-full shrink-0 relative transition-colors ${
                      r.enabled ? "bg-accent-dim" : "bg-surface-3 border border-line"
                    }`}
                  >
                    <span
                      className={`absolute top-[3px] w-2.5 h-2.5 rounded-full bg-ink transition-[left] ${
                        r.enabled ? "left-[15px]" : "left-[3px]"
                      }`}
                      aria-hidden
                    />
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <SeverityDot level={r.severity} />
                      <span className={`text-[12px] ${r.enabled ? "text-ink" : "text-ink-faint"}`}>
                        {r.name}
                      </span>
                    </div>
                    <code className="num text-[10px] text-ink-faint block truncate mt-0.5">
                      {r.expression}
                    </code>
                  </div>
                  {r.id.startsWith("local-") && (
                    <button
                      className="text-ink-faint hover:text-bear text-[13px] leading-none mt-0.5"
                      aria-label={`Delete rule ${r.name}`}
                      onClick={() => setRules((prev) => prev.filter((x) => x.id !== r.id))}
                    >
                      ×
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        {/* Feed */}
        <Panel
          title="Triggered alerts"
          hint="Every rule hit against the current session, ordered by severity. Context columns show the metric values that satisfied each condition."
          bodyClassName="p-0"
          actions={
            <>
              <div className="seg" role="group" aria-label="Severity filter">
                {(["all", "high", "medium", "low"] as const).map((s) => (
                  <button key={s} aria-pressed={severity === s} onClick={() => setSeverity(s)}>
                    {s === "all"
                      ? `All ${counts.high + counts.medium + counts.low}`
                      : `${SEVERITY_LABEL[s]} ${counts[s]}`}
                  </button>
                ))}
              </div>
              <button
                className="btn"
                disabled={!triggered.length}
                onClick={() =>
                  downloadCsv(
                    "alerts.csv",
                    toCsv(
                      triggered.map((a) => ({
                        ticker: a.ticker,
                        rule: a.rule_name,
                        severity: a.severity,
                        expression: a.expression,
                        ...a.context,
                      })) as any,
                      ["ticker", "rule", "severity", "expression", "accumulation_score", "distribution_score", "dark_pool_ratio", "dark_pool_zscore", "cluster_score", "relative_volume", "largest_print_notional"]
                    )
                  )
                }
              >
                Export CSV
              </button>
            </>
          }
        >
          {triggered.length === 0 ? (
            <EmptyState
              title="No alerts triggered"
              hint="No name currently satisfies an enabled rule. Loosen a threshold or enable more rules to widen the net."
            />
          ) : (
            <div className="overflow-auto scroll-thin max-h-[calc(100vh-220px)]">
              <table className="tbl">
                <thead>
                  <tr>
                    <th scope="col">Sev</th>
                    <th scope="col">Sym</th>
                    <th scope="col">Rule</th>
                    <th scope="col" className="r">
                      Acc
                    </th>
                    <th scope="col" className="r">
                      Dist
                    </th>
                    <th scope="col" className="r">
                      Dark
                    </th>
                    <th scope="col" className="r">
                      Dark z
                    </th>
                    <th scope="col" className="r">
                      Clust
                    </th>
                    <th scope="col" className="r">
                      Max print
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {triggered.map((a, i) => (
                    <tr key={`${a.rule_id}-${a.ticker}-${i}`} className="rise">
                      <td>
                        <span className="inline-flex items-center gap-1.5">
                          <SeverityDot level={a.severity} />
                          <span className="text-[10px] text-ink-faint uppercase">{a.severity}</span>
                        </span>
                      </td>
                      <td>
                        <Link href={`/ticker/${a.ticker}`} className="num font-semibold hover:text-accent">
                          {a.ticker}
                        </Link>
                      </td>
                      <td className="!whitespace-normal">
                        <div className="text-[12px]">{a.rule_name}</div>
                        <code className="num text-[10px] text-ink-faint">{a.expression}</code>
                      </td>
                      <td className="num r text-bull">{a.context.accumulation_score?.toFixed(0)}</td>
                      <td className="num r text-bear">{a.context.distribution_score?.toFixed(0)}</td>
                      <td className="num r">{pct(a.context.dark_pool_ratio ?? 0, 0)}</td>
                      <td className="num r text-ink-muted">
                        {(a.context.dark_pool_zscore ?? 0) >= 0 ? "+" : "−"}
                        {Math.abs(a.context.dark_pool_zscore ?? 0).toFixed(1)}σ
                      </td>
                      <td className="num r text-ink-muted">{a.context.cluster_score?.toFixed(2)}</td>
                      <td className="num r">{notional(a.context.largest_print_notional ?? 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
