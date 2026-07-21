"""Accumulation / distribution scoring.

Design rule: every number the UI shows must be explainable from the
component breakdown. Each side (accumulation, distribution) is a weighted
sum of five normalised components, and the API returns each component's
raw value, weight, contribution and a one-line explanation.

Components (mirrored for distribution):
  flow        0.30  net signed block flow imbalance toward the side
  vwap_pos    0.20  share of that side's large prints worked at/below VWAP
                    (buyers) or at/above VWAP (sellers) — patient execution
  persistence 0.20  share of 30-min buckets with net flow toward the side
  clustering  0.15  time-cluster score (stealth slicing)
  dark_anom   0.15  dark-pool ratio z-score vs the ticker's own baseline

Confidence is separate from the score: it grows with print count, block
notional and agreement between components, so a big score on thin evidence
is visibly flagged as low confidence.
"""

from __future__ import annotations

import math
import statistics

from ..models import ScoreComponent, Side, SignalScore, Trade

WEIGHTS = {
    "flow": 0.30,
    "vwap_pos": 0.20,
    "persistence": 0.20,
    "clustering": 0.15,
    "dark_anom": 0.15,
}

BUCKET_SECONDS = 30 * 60
LARGE_REL_SIZE = 1.8   # a print counts as "large" above this multiple of median


def _clamp01(x: float) -> float:
    return max(0.0, min(1.0, x))


def _side_score(
    trades: list[Trade],
    side: Side,
    cluster_score: float,
    dark_z: float,
) -> SignalScore:
    total = sum(t.notional_value for t in trades)
    if not trades or total <= 0:
        return SignalScore(score=0.0, confidence=0.0, summary="No block prints in window.")

    with_flow = sum(t.notional_value for t in trades if t.side_inference == side)
    against = sum(
        t.notional_value
        for t in trades
        if t.side_inference not in (side, Side.NEUTRAL)
    )
    directional = with_flow + against
    imbalance = (with_flow - against) / directional if directional else 0.0
    flow_v = _clamp01(imbalance)  # only credit imbalance toward this side

    large_side = [t for t in trades if t.side_inference == side and t.rel_size >= LARGE_REL_SIZE]
    if large_side:
        if side == Side.BUY:
            patient = [t for t in large_side if t.premium_discount_to_vwap <= 0.05]
        else:
            patient = [t for t in large_side if t.premium_discount_to_vwap >= -0.05]
        # Small-sample penalty: 2/2 patient prints is weaker evidence than
        # 8/10, so scale by sample size up to 5 large prints.
        vwap_v = (len(patient) / len(large_side)) * _clamp01(len(large_side) / 5)
        vwap_detail = (
            f"{len(patient)}/{len(large_side)} large {side.value} prints executed "
            f"{'at or below' if side == Side.BUY else 'at or above'} VWAP"
        )
    else:
        vwap_v = 0.0
        vwap_detail = f"No large {side.value} prints (≥{LARGE_REL_SIZE}× median size)"

    # Persistence: bucket the session and count buckets leaning this way.
    buckets: dict[int, float] = {}
    for t in trades:
        b = int(t.timestamp // BUCKET_SECONDS)
        sign = 1 if t.side_inference == side else -1 if t.side_inference != Side.NEUTRAL else 0
        buckets[b] = buckets.get(b, 0.0) + sign * t.notional_value
    active = [v for v in buckets.values() if abs(v) > 0]
    persistence_v = (sum(1 for v in active if v > 0) / len(active)) if active else 0.0

    dark_v = _clamp01(dark_z / 3.0)

    components = [
        ScoreComponent(
            "flow", "Net block flow", round(flow_v, 3), WEIGHTS["flow"],
            round(flow_v * WEIGHTS["flow"] * 100, 1),
            f"{side.value.capitalize()}-side imbalance {imbalance:+.0%} of directional block notional",
        ),
        ScoreComponent(
            "vwap_pos", "VWAP positioning", round(vwap_v, 3), WEIGHTS["vwap_pos"],
            round(vwap_v * WEIGHTS["vwap_pos"] * 100, 1),
            vwap_detail,
        ),
        ScoreComponent(
            "persistence", "Persistence", round(persistence_v, 3), WEIGHTS["persistence"],
            round(persistence_v * WEIGHTS["persistence"] * 100, 1),
            f"{sum(1 for v in active if v > 0)}/{len(active)} thirty-minute buckets leaned {side.value}" if active else "No active buckets",
        ),
        ScoreComponent(
            "clustering", "Time clustering", round(cluster_score, 3), WEIGHTS["clustering"],
            round(cluster_score * WEIGHTS["clustering"] * 100, 1),
            f"Cluster score {cluster_score:.2f}: share of notional in tight print bursts",
        ),
        ScoreComponent(
            "dark_anom", "Dark pool anomaly", round(dark_v, 3), WEIGHTS["dark_anom"],
            round(dark_v * WEIGHTS["dark_anom"] * 100, 1),
            f"Dark-pool ratio {dark_z:+.1f}σ vs this ticker's trailing baseline",
        ),
    ]
    score = sum(c.contribution for c in components)

    # Confidence: evidence volume × component agreement.
    n = len(trades)
    volume_conf = _clamp01(math.log10(max(total, 1)) / 8.5) * _clamp01(n / 40)
    values = [c.value for c in components]
    spread = statistics.pstdev(values) if len(values) > 1 else 0.0
    agreement = _clamp01(1.0 - spread * 1.6)
    confidence = round(_clamp01(0.55 * volume_conf + 0.45 * agreement * _clamp01(score / 40)), 2)

    return SignalScore(score=score, confidence=confidence, components=components)


def summarize(ticker: str, side: Side, s: SignalScore, dark_ratio: float) -> str:
    """Plain-English 'why' text for the signal panel."""
    if s.score < 20:
        return f"No meaningful {'accumulation' if side == Side.BUY else 'distribution'} pattern in {ticker}'s block flow."
    top = sorted(s.components, key=lambda c: c.contribution, reverse=True)[:2]
    drivers = " and ".join(c.label.lower() for c in top)
    word = "accumulation" if side == Side.BUY else "distribution"
    return (
        f"{ticker} shows {word} characteristics driven mainly by {drivers}. "
        f"{top[0].detail}. {top[1].detail}. "
        f"Dark venues carried {dark_ratio:.0%} of block notional. "
        f"Confidence {s.confidence:.0%} given print count and component agreement."
    )


def score_ticker(trades: list[Trade], cluster_score: float, dark_z: float, ticker: str, dark_ratio: float) -> tuple[SignalScore, SignalScore]:
    acc = _side_score(trades, Side.BUY, cluster_score, dark_z)
    dist = _side_score(trades, Side.SELL, cluster_score, dark_z)
    acc.summary = summarize(ticker, Side.BUY, acc, dark_ratio)
    dist.summary = summarize(ticker, Side.SELL, dist, dark_ratio)
    return acc, dist
