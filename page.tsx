import { notFound } from "next/navigation";
import { Badge, Panel } from "@/components/ui";
import { KpiCard } from "@/components/KpiCard";
import SignalExplain from "@/components/SignalExplain";
import TradeTable from "@/components/TradeTable";
import PriceBlockChart from "@/components/charts/PriceBlockChart";
import VenueSplitChart from "@/components/charts/VenueSplitChart";
import SizeHistogram from "@/components/charts/SizeHistogram";
import SizeVsPremiumScatter from "@/components/charts/SizeVsPremiumScatter";
import RollingScoreChart from "@/components/charts/RollingScoreChart";
import { getTicker, getTickers } from "@/lib/source";
import { notional, pct, shares, zScore } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function generateStaticParams() {
  const tickers = await getTickers();
  return tickers.map((t) => ({ symbol: t.ticker }));
}

const ANOMALY_TONE = {
  extreme: "bear",
  high: "warn",
  elevated: "accent",
  normal: "neutral",
} as const;

export default async function TickerPage({ params }: { params: { symbol: string } }) {
  const data = await getTicker(params.symbol);
  if (!data) notFound();

  const s = data.snapshot;
  const up = s.change_pct >= 0;

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="panel px-3 py-2.5 flex flex-wrap items-center gap-x-5 gap-y-2">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h1 className="num text-lg font-semibold tracking-tight">{s.ticker}</h1>
          <span className="text-[12px] text-ink-muted truncate max-w-[220px]">{s.name}</span>
          <Badge>{s.sector}</Badge>
          <Badge>{s.market_cap_bucket}</Badge>
        </div>

        <div className="flex items-baseline gap-2">
          <span className="num text-num font-medium">{s.price.toFixed(2)}</span>
          <span className={`num text-[13px] ${up ? "text-bull" : "text-bear"}`}>
            {up ? "+" : "−"}
            {Math.abs(s.change_pct).toFixed(2)}%
          </span>
        </div>

        <div className="flex-1" />

        <dl className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px]">
          <Stat label="VWAP" value={s.vwap.toFixed(2)} />
          <Stat label="Volume" value={shares(s.total_volume)} />
          <Stat
            label="RVol"
            value={`${s.relative_volume.toFixed(2)}×`}
            tone={s.relative_volume >= 1.3 ? "accent" : undefined}
          />
          <Stat label="Block vol" value={shares(s.block_volume)} />
          <Stat label="Dark" value={pct(s.dark_pool_ratio, 0)} tone="accent" />
          <Stat
            label="Dark z"
            value={zScore(s.dark_pool_zscore)}
            tone={Math.abs(s.dark_pool_zscore) >= 1.5 ? "accent" : undefined}
          />
        </dl>

        <Badge tone={ANOMALY_TONE[data.anomaly_level]}>{data.anomaly_level}</Badge>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        <KpiCard
          label="Accumulation"
          value={s.accumulation.score.toFixed(1)}
          sub={`${(s.accumulation.confidence * 100).toFixed(0)}% confidence`}
          hint="Composite 0–100 score from net block flow, VWAP positioning, persistence, time clustering, and dark-pool anomaly. Full breakdown in the signal panel below."
          tone="bull"
        />
        <KpiCard
          label="Distribution"
          value={s.distribution.score.toFixed(1)}
          sub={`${(s.distribution.confidence * 100).toFixed(0)}% confidence`}
          hint="Mirror of the accumulation score, measuring the same five components on the sell side."
          tone="bear"
        />
        <KpiCard
          label="Net block flow"
          value={`${data.flow.net_notional >= 0 ? "+" : "−"}${notional(Math.abs(data.flow.net_notional))}`}
          sub={`${(data.flow.imbalance * 100).toFixed(0)}% imbalance`}
          hint="Buy-side minus sell-side block notional using inferred aggressor side. Imbalance normalises this against total directional notional."
          tone={data.flow.net_notional >= 0 ? "bull" : "bear"}
        />
        <KpiCard
          label="Cluster score"
          value={s.cluster_score.toFixed(2)}
          sub="0–1, stealth slicing"
          hint="Share of block notional executing inside tight print bursts, scaled by how concentrated those bursts are. High values suggest a parent order being sliced."
          tone="accent"
        />
        <KpiCard
          label="Largest print"
          value={notional(s.largest_print_notional)}
          sub={`baseline dark ${pct(s.baseline_dark_pool_ratio, 0)}`}
          hint="Biggest single block print in this name today, with the ticker's own trailing dark-pool baseline for context."
        />
      </div>

      {/* Price + blocks */}
      <Panel
        title="Price and block prints"
        hint="Intraday price with VWAP dashed in amber. Circles are block prints — green buy-side, red sell-side, sized by notional."
        bodyClassName="p-2"
      >
        <PriceBlockChart bars={data.bars} trades={data.trades} height={280} />
      </Panel>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,420px)] gap-3">
        <div className="space-y-3 min-w-0">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <Panel
              title="Venue split"
              hint="Block notional by half hour, split into lit exchanges, other off-exchange reporting, and dark pools."
              bodyClassName="p-2"
            >
              <VenueSplitChart trades={data.trades} />
            </Panel>
            <Panel
              title="Print size distribution"
              hint="Log-spaced buckets of print size. Bars tint green or red where that bucket leans strongly buy or sell."
              bodyClassName="p-2"
            >
              <SizeHistogram trades={data.trades} />
            </Panel>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <Panel
              title="Size vs VWAP"
              hint="Large prints at or below VWAP on the buy side indicate patient execution — the signature of a worked parent order rather than an urgent taker."
              bodyClassName="p-2"
            >
              <SizeVsPremiumScatter trades={data.trades} />
            </Panel>
            <Panel
              title="Rolling scores"
              hint="Five sessions of accumulation and distribution scores with net block flow bars. Persistence across days matters more than any single session."
              bodyClassName="p-2"
            >
              <RollingScoreChart daily={data.daily_flow} />
            </Panel>
          </div>
        </div>

        <Panel
          title="Why this signal"
          hint="Every point in the composite score, traced back to the inputs that produced it."
          bodyClassName="p-0"
          className="min-w-0"
        >
          <SignalExplain accumulation={s.accumulation} distribution={s.distribution} />
        </Panel>
      </div>

      <Panel
        title={`${s.ticker} block prints`}
        hint="Every qualifying print today. Rel is size as a multiple of this ticker's rolling median print. C-tags mark time-cluster membership."
        bodyClassName="p-0"
      >
        <TradeTable trades={data.trades} maxHeight={380} filename={`${s.ticker}-prints.csv`} />
      </Panel>
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "accent";
}) {
  return (
    <div className="flex items-baseline gap-1.5">
      <dt className="eyebrow">{label}</dt>
      <dd className={`num text-[12px] ${tone === "accent" ? "text-accent" : "text-ink"}`}>{value}</dd>
    </div>
  );
}
