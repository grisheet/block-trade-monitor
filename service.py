"""Assembly layer: turns raw provider data into API payloads.

This is the single place where trades are enriched and scored, so the
FastAPI routes and the static seed export produce byte-identical shapes.
"""

from __future__ import annotations

from functools import lru_cache

from .data.mock_provider import MockProvider
from .engine import anomaly, clustering, metrics, scoring
from .models import Side, TickerSnapshot, Trade

BASELINE_DAYS = 10
HISTORY_DAYS = 5   # multi-day flow window exposed to the UI

provider = MockProvider()


@lru_cache(maxsize=256)
def _session(ticker: str, day_offset: int) -> tuple[list[Trade], float]:
    """Enriched trades and cluster score for one (ticker, day)."""
    history: list[Trade] = []
    for d in range(day_offset + 1, day_offset + 4):
        history.extend(provider.trades(ticker, d))
    trades = provider.trades(ticker, day_offset)
    metrics.enrich_relative_size(trades, history)
    cluster = clustering.assign_clusters(trades)
    metrics.score_unusualness(trades)
    return trades, cluster


def _dark_baseline(ticker: str) -> anomaly.Baseline:
    ratios = [metrics.dark_pool_ratio(provider.trades(ticker, d)) for d in range(1, BASELINE_DAYS + 1)]
    return anomaly.build_baseline(ratios)


def snapshot(ticker: str, day_offset: int = 0) -> TickerSnapshot:
    spec = provider.spec(ticker)
    trades, cluster = _session(ticker, day_offset)
    bars = provider.bars(ticker, day_offset)

    dark = metrics.dark_pool_ratio(trades)
    base = _dark_baseline(ticker)
    dark_z = base.zscore(dark)

    price = bars[-1]["c"]
    prev_close = provider.bars(ticker, day_offset + 1)[-1]["c"]
    total_volume = sum(b["v"] for b in bars)
    avg_volume = sum(sum(b["v"] for b in provider.bars(ticker, d)) for d in range(1, 6)) / 5

    acc, dist = scoring.score_ticker(trades, cluster, dark_z, ticker, dark)

    return TickerSnapshot(
        ticker=ticker,
        name=spec.name,
        sector=spec.sector,
        market_cap_bucket=spec.cap_bucket,
        price=round(price, 2),
        change_pct=round((price / prev_close - 1) * 100, 2),
        total_volume=total_volume,
        relative_volume=round(total_volume / avg_volume, 2) if avg_volume else 1.0,
        vwap=bars[-1]["vwap"],
        dark_pool_ratio=round(dark, 4),
        off_exchange_share=round(metrics.off_exchange_share(trades), 4),
        baseline_dark_pool_ratio=round(base.mean, 4),
        dark_pool_zscore=round(dark_z, 2),
        block_volume=sum(t.size for t in trades),
        largest_print_notional=max((t.notional_value for t in trades), default=0.0),
        cluster_score=cluster,
        accumulation=acc,
        distribution=dist,
    )


def ticker_detail(ticker: str) -> dict:
    snap = snapshot(ticker)
    trades, _ = _session(ticker, 0)
    bars = provider.bars(ticker, 0)

    # Multi-day net flow for the flow chart.
    daily_flow = []
    for d in range(HISTORY_DAYS - 1, -1, -1):
        day_trades, day_cluster = _session(ticker, d)
        flow = metrics.net_flow(day_trades)
        day_snap_dark = metrics.dark_pool_ratio(day_trades)
        acc, dist = scoring.score_ticker(day_trades, day_cluster, _dark_baseline(ticker).zscore(day_snap_dark), ticker, day_snap_dark)
        daily_flow.append(
            {
                "day_offset": d,
                "buy_notional": flow["buy_notional"],
                "sell_notional": flow["sell_notional"],
                "net_notional": flow["net_notional"],
                "accumulation_score": round(acc.score, 1),
                "distribution_score": round(dist.score, 1),
            }
        )

    return {
        "snapshot": snap.to_dict(),
        "bars": bars,
        "trades": [t.to_dict() for t in trades],
        "flow": metrics.net_flow(trades),
        "daily_flow": daily_flow,
        "anomaly_level": anomaly.anomaly_level(snap.dark_pool_zscore),
    }


def overview() -> dict:
    snaps = [snapshot(t["ticker"]) for t in provider.tickers()]
    all_trades: list[Trade] = []
    for t in provider.tickers():
        trades, _ = _session(t["ticker"], 0)
        all_trades.extend(trades)

    total_block_notional = sum(t.notional_value for t in all_trades)
    largest = max(all_trades, key=lambda t: t.notional_value)

    hot = sorted(
        snaps,
        key=lambda s: max(s.accumulation.score, s.distribution.score) * (0.5 + 0.5 * min(abs(s.dark_pool_zscore) / 2, 1)),
        reverse=True,
    )

    # Market-wide unusual print tape. Wide enough that the intraday timeline
    # shows real density; the table filters down from the same set.
    tape = sorted(all_trades, key=lambda t: t.unusual_score, reverse=True)[:220]
    tape.sort(key=lambda t: t.timestamp, reverse=True)

    sectors: dict[str, dict] = {}
    for s in snaps:
        agg = sectors.setdefault(s.sector, {"sector": s.sector, "acc": [], "dist": [], "dark": []})
        agg["acc"].append(s.accumulation.score)
        agg["dist"].append(s.distribution.score)
        agg["dark"].append(s.dark_pool_ratio)
    sector_rows = [
        {
            "sector": k,
            "avg_accumulation": round(sum(v["acc"]) / len(v["acc"]), 1),
            "avg_distribution": round(sum(v["dist"]) / len(v["dist"]), 1),
            "avg_dark_ratio": round(sum(v["dark"]) / len(v["dark"]), 4),
            "tickers": len(v["acc"]),
        }
        for k, v in sectors.items()
    ]
    sector_rows.sort(key=lambda r: max(r["avg_accumulation"], r["avg_distribution"]), reverse=True)

    signals_now = [
        s for s in hot
        if max(s.accumulation.score, s.distribution.score) >= 45
        and max(s.accumulation.confidence, s.distribution.confidence) >= 0.45
    ][:6]

    return {
        "kpis": {
            "total_block_notional": round(total_block_notional, 2),
            "total_block_volume": sum(t.size for t in all_trades),
            "dark_pool_ratio": round(metrics.dark_pool_ratio(all_trades), 4),
            "off_exchange_share": round(metrics.off_exchange_share(all_trades), 4),
            "largest_print": largest.to_dict(),
            "avg_accumulation_score": round(sum(s.accumulation.score for s in snaps) / len(snaps), 1),
            "avg_distribution_score": round(sum(s.distribution.score for s in snaps) / len(snaps), 1),
            "print_count": len(all_trades),
        },
        "hot_list": [s.to_dict() for s in hot],
        "tape": [t.to_dict() for t in tape],
        "sectors": sector_rows,
        "signals_now": [s.to_dict() for s in signals_now],
    }


def screener_rows() -> list[dict]:
    rows = []
    for t in provider.tickers():
        s = snapshot(t["ticker"])
        trades, _ = _session(t["ticker"], 0)
        # 5-day average scores back the screener's "5D" window toggle.
        acc5, dist5 = [], []
        base = _dark_baseline(t["ticker"])
        for d in range(HISTORY_DAYS):
            day_trades, day_cluster = _session(t["ticker"], d)
            dark = metrics.dark_pool_ratio(day_trades)
            a, di = scoring.score_ticker(day_trades, day_cluster, base.zscore(dark), t["ticker"], dark)
            acc5.append(a.score)
            dist5.append(di.score)
        rows.append(
            {
                **s.to_dict(),
                "max_print_size": max((tr.size for tr in trades), default=0),
                "print_count": len(trades),
                "net_imbalance": metrics.net_flow(trades)["imbalance"],
                "accumulation_5d": round(sum(acc5) / len(acc5), 1),
                "distribution_5d": round(sum(dist5) / len(dist5), 1),
            }
        )
    return rows


DEFAULT_ALERT_RULES = [
    {
        "id": "rule-dark-acc",
        "name": "Dark accumulation",
        "expression": "dark_pool_ratio > 0.40 and accumulation_score > 55",
        "severity": "high",
        "enabled": True,
    },
    {
        "id": "rule-dist-conf",
        "name": "Confident distribution",
        "expression": "distribution_score > 50 and distribution_confidence > 0.55",
        "severity": "high",
        "enabled": True,
    },
    {
        "id": "rule-whale",
        "name": "Whale print",
        "expression": "largest_print_notional > 25_000_000",
        "severity": "medium",
        "enabled": True,
    },
    {
        "id": "rule-dark-z",
        "name": "Dark ratio anomaly",
        "expression": "dark_pool_zscore > 1.5",
        "severity": "medium",
        "enabled": True,
    },
    {
        "id": "rule-cluster",
        "name": "Stealth clustering",
        "expression": "cluster_score > 0.55 and relative_volume > 1.1",
        "severity": "low",
        "enabled": True,
    },
]


def evaluate_alerts() -> dict:
    """Evaluate default rules against today's snapshots."""
    triggered = []
    for t in provider.tickers():
        s = snapshot(t["ticker"])
        ctx = {
            "dark_pool_ratio": s.dark_pool_ratio,
            "dark_pool_zscore": s.dark_pool_zscore,
            "accumulation_score": s.accumulation.score,
            "accumulation_confidence": s.accumulation.confidence,
            "distribution_score": s.distribution.score,
            "distribution_confidence": s.distribution.confidence,
            "largest_print_notional": s.largest_print_notional,
            "cluster_score": s.cluster_score,
            "relative_volume": s.relative_volume,
        }
        for rule in DEFAULT_ALERT_RULES:
            if not rule["enabled"]:
                continue
            try:
                # Rules are our own literals, not user input from the network;
                # eval against a bare context keeps the rule language honest.
                hit = eval(rule["expression"], {"__builtins__": {}}, ctx)  # noqa: S307
            except Exception:
                hit = False
            if hit:
                triggered.append(
                    {
                        "rule_id": rule["id"],
                        "rule_name": rule["name"],
                        "severity": rule["severity"],
                        "ticker": s.ticker,
                        "expression": rule["expression"],
                        "context": {k: round(v, 4) if isinstance(v, float) else v for k, v in ctx.items()},
                    }
                )
    sev_rank = {"high": 0, "medium": 1, "low": 2}
    triggered.sort(key=lambda a: (sev_rank[a["severity"]], -a["context"]["accumulation_score"]))
    return {"rules": DEFAULT_ALERT_RULES, "triggered": triggered}
