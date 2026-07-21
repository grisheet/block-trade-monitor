export type Side = "buy" | "sell" | "neutral";
export type PriceLocation = "bid" | "mid" | "ask";
export type Severity = "high" | "medium" | "low";

export interface Trade {
  id: string;
  ticker: string;
  timestamp: number;
  price: number;
  size: number;
  notional_value: number;
  exchange: string;
  is_dark_pool: boolean;
  is_off_exchange: boolean;
  side_inference: Side;
  trade_at_bid_ask_mid: PriceLocation;
  premium_discount_to_vwap: number;
  premium_discount_to_last: number;
  unusual_score: number;
  rel_size: number;
  cluster_id: number | null;
}

export interface ScoreComponent {
  key: string;
  label: string;
  value: number;
  weight: number;
  contribution: number;
  detail: string;
}

export interface SignalScore {
  score: number;
  confidence: number;
  components: ScoreComponent[];
  summary: string;
}

export interface Snapshot {
  ticker: string;
  name: string;
  sector: string;
  market_cap_bucket: string;
  price: number;
  change_pct: number;
  total_volume: number;
  relative_volume: number;
  vwap: number;
  dark_pool_ratio: number;
  off_exchange_share: number;
  baseline_dark_pool_ratio: number;
  dark_pool_zscore: number;
  block_volume: number;
  largest_print_notional: number;
  cluster_score: number;
  accumulation: SignalScore;
  distribution: SignalScore;
}

export interface Bar {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
  vwap: number;
}

export interface DailyFlow {
  day_offset: number;
  buy_notional: number;
  sell_notional: number;
  net_notional: number;
  accumulation_score: number;
  distribution_score: number;
}

export interface Overview {
  kpis: {
    total_block_notional: number;
    total_block_volume: number;
    dark_pool_ratio: number;
    off_exchange_share: number;
    largest_print: Trade;
    avg_accumulation_score: number;
    avg_distribution_score: number;
    print_count: number;
  };
  hot_list: Snapshot[];
  tape: Trade[];
  sectors: SectorRow[];
  signals_now: Snapshot[];
}

export interface SectorRow {
  sector: string;
  avg_accumulation: number;
  avg_distribution: number;
  avg_dark_ratio: number;
  tickers: number;
}

export interface TickerDetail {
  snapshot: Snapshot;
  bars: Bar[];
  trades: Trade[];
  flow: {
    buy_notional: number;
    sell_notional: number;
    net_notional: number;
    imbalance: number;
  };
  daily_flow: DailyFlow[];
  anomaly_level: "normal" | "elevated" | "high" | "extreme";
}

export interface ScreenerRow extends Snapshot {
  max_print_size: number;
  print_count: number;
  net_imbalance: number;
  accumulation_5d: number;
  distribution_5d: number;
}

export interface AlertRule {
  id: string;
  name: string;
  expression: string;
  severity: Severity;
  enabled: boolean;
}

export interface TriggeredAlert {
  rule_id: string;
  rule_name: string;
  severity: Severity;
  ticker: string;
  expression: string;
  context: Record<string, number>;
}

export interface AlertsPayload {
  rules: AlertRule[];
  triggered: TriggeredAlert[];
}

export interface TickerRef {
  ticker: string;
  name: string;
  sector: string;
  market_cap_bucket: string;
}
