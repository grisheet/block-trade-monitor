"""Domain models shared across the analytics engine and API layer.

Everything downstream (scoring, API responses, seed export) speaks these
shapes, so swapping the mock provider for a real market-data vendor only
requires emitting the same structures.
"""

from __future__ import annotations

from dataclasses import dataclass, field, asdict
from enum import Enum
from typing import Optional


class Side(str, Enum):
    BUY = "buy"
    SELL = "sell"
    NEUTRAL = "neutral"


class PriceLocation(str, Enum):
    AT_BID = "bid"
    AT_MID = "mid"
    AT_ASK = "ask"


class Venue(str, Enum):
    NYSE = "NYSE"
    NASDAQ = "NASDAQ"
    ARCA = "ARCA"
    CBOE = "CBOE"
    IEX = "IEX"
    UBS_ATS = "UBSA"      # dark
    MS_POOL = "MSPL"      # dark
    JPMX = "JPMX"         # dark
    CROSSFINDER = "CSFB"  # dark
    ADF = "ADF"           # off-exchange trade reporting facility


DARK_VENUES = {Venue.UBS_ATS, Venue.MS_POOL, Venue.JPMX, Venue.CROSSFINDER}
OFF_EXCHANGE_VENUES = DARK_VENUES | {Venue.ADF}


@dataclass
class Trade:
    """A single block trade / print."""

    id: str
    ticker: str
    timestamp: float           # unix seconds
    price: float
    size: int                  # shares
    notional_value: float
    exchange: str
    is_dark_pool: bool
    is_off_exchange: bool
    side_inference: Side
    trade_at_bid_ask_mid: PriceLocation
    premium_discount_to_vwap: float   # signed pct, +0.12 == 12 bps above VWAP? No: percent
    premium_discount_to_last: float
    unusual_score: float = 0.0        # 0..100, filled by the engine
    rel_size: float = 1.0             # size / rolling median print size
    cluster_id: Optional[int] = None

    def to_dict(self) -> dict:
        d = asdict(self)
        d["side_inference"] = self.side_inference.value
        d["trade_at_bid_ask_mid"] = self.trade_at_bid_ask_mid.value
        return d


@dataclass
class ScoreComponent:
    """One transparent input to a composite score."""

    key: str
    label: str
    value: float          # raw component value (already normalised 0..1)
    weight: float
    contribution: float   # value * weight * 100
    detail: str           # short human explanation with the actual numbers

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass
class SignalScore:
    """Composite accumulation or distribution score with full breakdown."""

    score: float                     # 0..100
    confidence: float                # 0..1
    components: list[ScoreComponent] = field(default_factory=list)
    summary: str = ""

    def to_dict(self) -> dict:
        return {
            "score": round(self.score, 1),
            "confidence": round(self.confidence, 2),
            "components": [c.to_dict() for c in self.components],
            "summary": self.summary,
        }


@dataclass
class TickerSnapshot:
    """Everything the ticker detail page needs."""

    ticker: str
    name: str
    sector: str
    market_cap_bucket: str           # mega | large | mid | small
    price: float
    change_pct: float
    total_volume: int
    relative_volume: float           # vs 20d average
    vwap: float
    dark_pool_ratio: float           # 0..1
    off_exchange_share: float        # 0..1
    baseline_dark_pool_ratio: float
    dark_pool_zscore: float
    block_volume: int
    largest_print_notional: float
    cluster_score: float             # 0..1
    accumulation: SignalScore | None = None
    distribution: SignalScore | None = None

    def to_dict(self) -> dict:
        d = asdict(self)
        d["accumulation"] = self.accumulation.to_dict() if self.accumulation else None
        d["distribution"] = self.distribution.to_dict() if self.distribution else None
        return d
