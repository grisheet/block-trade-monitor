"""Per-trade enrichment and per-ticker aggregate metrics."""

from __future__ import annotations

import statistics

from ..models import Side, Trade


def enrich_relative_size(trades: list[Trade], history: list[Trade]) -> None:
    """Set `rel_size` on each trade vs the rolling median print size.

    The median comes from trailing history plus the session itself, which
    approximates a rolling window without needing tick-level state.
    """
    pool = [t.size for t in history] + [t.size for t in trades]
    median = statistics.median(pool) if pool else 1
    for t in trades:
        t.rel_size = round(t.size / max(median, 1), 2)


def score_unusualness(trades: list[Trade]) -> None:
    """0-100 per-print unusual score from size, venue and pricing context.

    Deliberately simple and inspectable:
      size        up to 55 pts — log-scaled multiple of the median print
      dark/off    up to 20 pts — hidden venues carry more information
      vs VWAP     up to 15 pts — paying up / hitting down through VWAP
      clustered   up to 10 pts — part of a time cluster (set later)
    """
    for t in trades:
        size_pts = min(55.0, 22.0 * max(0.0, _log2(t.rel_size)))
        venue_pts = 20.0 if t.is_dark_pool else 10.0 if t.is_off_exchange else 0.0
        vwap_pts = min(15.0, abs(t.premium_discount_to_vwap) * 30.0)
        cluster_pts = 10.0 if t.cluster_id is not None else 0.0
        t.unusual_score = round(min(100.0, size_pts + venue_pts + vwap_pts + cluster_pts), 1)


def dark_pool_ratio(trades: list[Trade]) -> float:
    total = sum(t.notional_value for t in trades)
    if not total:
        return 0.0
    dark = sum(t.notional_value for t in trades if t.is_dark_pool)
    return dark / total


def off_exchange_share(trades: list[Trade]) -> float:
    total = sum(t.notional_value for t in trades)
    if not total:
        return 0.0
    off = sum(t.notional_value for t in trades if t.is_off_exchange)
    return off / total


def net_flow(trades: list[Trade]) -> dict:
    """Signed block flow using inferred aggressor side."""
    buy = sum(t.notional_value for t in trades if t.side_inference == Side.BUY)
    sell = sum(t.notional_value for t in trades if t.side_inference == Side.SELL)
    total = sum(t.notional_value for t in trades)
    return {
        "buy_notional": round(buy, 2),
        "sell_notional": round(sell, 2),
        "net_notional": round(buy - sell, 2),
        "imbalance": round((buy - sell) / total, 4) if total else 0.0,
    }


def _log2(x: float) -> float:
    import math

    return math.log2(max(x, 1e-9))
