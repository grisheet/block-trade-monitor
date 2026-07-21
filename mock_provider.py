"""Deterministic mock market data.

Each ticker carries a hidden `regime` (accumulate / distribute / neutral /
noisy) that shapes how block prints are generated: where they execute
relative to the spread, how often they land in dark pools, and how tightly
they cluster in time. The analytics engine never sees the regime — it has
to recover it from the prints, which makes the dashboard's signals feel
earned rather than painted on.

All randomness is seeded per (ticker, day) so the app is stable across
restarts and the frontend seed export is reproducible.
"""

from __future__ import annotations

import hashlib
import math
import random
import time
import uuid
from dataclasses import dataclass

from ..models import (
    DARK_VENUES,
    OFF_EXCHANGE_VENUES,
    PriceLocation,
    Side,
    Trade,
    Venue,
)

SESSION_OPEN = 9 * 3600 + 30 * 60   # 09:30 ET, seconds from midnight
SESSION_CLOSE = 16 * 3600           # 16:00 ET
SESSION_SECONDS = SESSION_CLOSE - SESSION_OPEN

LIT_VENUES = [Venue.NYSE, Venue.NASDAQ, Venue.ARCA, Venue.CBOE, Venue.IEX]


@dataclass(frozen=True)
class TickerSpec:
    ticker: str
    name: str
    sector: str
    cap_bucket: str
    base_price: float
    adv: int                 # average daily volume, shares
    regime: str              # accumulate | distribute | neutral | noisy
    regime_strength: float   # 0..1
    base_dark_ratio: float   # typical dark-pool share of block flow


UNIVERSE: list[TickerSpec] = [
    TickerSpec("NVAX", "Novira Semiconductors", "Technology", "large", 118.42, 9_400_000, "accumulate", 0.85, 0.34),
    TickerSpec("KYNR", "Kynar Industrial Systems", "Industrials", "mid", 64.13, 3_100_000, "accumulate", 0.7, 0.31),
    TickerSpec("HLDR", "Halder Financial Group", "Financials", "large", 88.97, 5_800_000, "accumulate", 0.55, 0.29),
    TickerSpec("TRVN", "Traverse Energy Partners", "Energy", "mid", 41.28, 4_500_000, "distribute", 0.8, 0.36),
    TickerSpec("MRCL", "Miracell Therapeutics", "Health Care", "mid", 152.6, 2_200_000, "distribute", 0.65, 0.33),
    TickerSpec("QNTM", "Quantum Grid Networks", "Technology", "mega", 312.75, 14_000_000, "neutral", 0.2, 0.3),
    TickerSpec("ASTR", "Astra Consumer Brands", "Consumer Staples", "large", 57.44, 3_900_000, "neutral", 0.15, 0.27),
    TickerSpec("VELO", "Velocity Freight Holdings", "Industrials", "small", 23.86, 1_600_000, "noisy", 0.4, 0.38),
    TickerSpec("ORCH", "Orchid Cloud Software", "Technology", "large", 201.33, 6_700_000, "accumulate", 0.45, 0.32),
    TickerSpec("PNTH", "Panther Metals & Mining", "Materials", "small", 17.92, 2_800_000, "distribute", 0.5, 0.35),
    TickerSpec("SLST", "Solstice Renewables", "Utilities", "mid", 34.51, 2_100_000, "neutral", 0.1, 0.26),
    TickerSpec("BRWD", "Birchwood Realty Trust", "Real Estate", "mid", 72.18, 1_900_000, "neutral", 0.12, 0.28),
    TickerSpec("CMPS", "Compass Media Group", "Communication Svcs", "large", 96.05, 4_200_000, "noisy", 0.35, 0.31),
    TickerSpec("AXIO", "Axiom Defense Technologies", "Industrials", "large", 143.7, 3_600_000, "accumulate", 0.6, 0.3),
]


def _seed_for(ticker: str, day_offset: int, salt: str = "") -> int:
    h = hashlib.sha256(f"{ticker}:{day_offset}:{salt}".encode()).hexdigest()
    return int(h[:12], 16)


def _session_start_ts(day_offset: int) -> float:
    """Unix timestamp of session open `day_offset` trading days ago (0=today)."""
    now = time.time()
    midnight = now - (now % 86400)
    return midnight - day_offset * 86400 + SESSION_OPEN


class MockProvider:
    """Seeded generator implementing the DataProvider protocol."""

    def __init__(self, universe: list[TickerSpec] | None = None):
        self.universe = universe or UNIVERSE
        self._by_ticker = {t.ticker: t for t in self.universe}

    # ------------------------------------------------------------------ api

    def tickers(self) -> list[dict]:
        return [
            {
                "ticker": t.ticker,
                "name": t.name,
                "sector": t.sector,
                "market_cap_bucket": t.cap_bucket,
            }
            for t in self.universe
        ]

    def bars(self, ticker: str, day_offset: int = 0) -> list[dict]:
        spec = self._by_ticker[ticker]
        rng = random.Random(_seed_for(ticker, day_offset, "bars"))
        start = _session_start_ts(day_offset)

        # Regime-informed gentle drift so price action loosely matches flow.
        drift = {
            "accumulate": 0.0004,
            "distribute": -0.0005,
            "neutral": 0.0,
            "noisy": 0.0,
        }[spec.regime] * spec.regime_strength

        price = spec.base_price * (1 + rng.uniform(-0.01, 0.01)) * (1 - drift * 200 * day_offset)
        bars: list[dict] = []
        cum_pv = 0.0
        cum_v = 0
        minutes = SESSION_SECONDS // 60
        for i in range(int(minutes)):
            t = start + i * 60
            # U-shaped intraday volume curve.
            x = i / minutes
            u_shape = 1.6 - 2.2 * x * (1 - x) * 2
            vol = max(200, int(spec.adv / minutes * u_shape * rng.uniform(0.4, 1.9)))
            ret = rng.gauss(drift, 0.0011)
            o = price
            c = price * (1 + ret)
            h = max(o, c) * (1 + abs(rng.gauss(0, 0.0006)))
            low = min(o, c) * (1 - abs(rng.gauss(0, 0.0006)))
            price = c
            cum_pv += c * vol
            cum_v += vol
            bars.append(
                {
                    "t": t,
                    "o": round(o, 2),
                    "h": round(h, 2),
                    "l": round(low, 2),
                    "c": round(c, 2),
                    "v": vol,
                    "vwap": round(cum_pv / cum_v, 4),
                }
            )
        return bars

    def trades(self, ticker: str, day_offset: int = 0) -> list[Trade]:
        spec = self._by_ticker[ticker]
        rng = random.Random(_seed_for(ticker, day_offset, "trades"))
        bars = self.bars(ticker, day_offset)
        start = _session_start_ts(day_offset)

        n_base = max(18, int(spec.adv / 180_000))
        # Active regimes print more blocks; noisy tickers swing day to day.
        activity = 1.0 + spec.regime_strength * (0.8 if spec.regime in ("accumulate", "distribute") else 0.0)
        if spec.regime == "noisy":
            activity *= rng.uniform(0.5, 2.2)
        n_trades = int(n_base * activity * rng.uniform(0.8, 1.25))

        # Stealth execution shows up as time clusters: pick 2-4 windows where
        # a disproportionate share of prints land.
        n_clusters = rng.randint(2, 4) if spec.regime in ("accumulate", "distribute") else rng.randint(0, 2)
        clusters = [
            (rng.uniform(0.08, 0.85) * SESSION_SECONDS, rng.uniform(240, 1200))
            for _ in range(n_clusters)
        ]
        clustered_share = 0.25 + 0.45 * spec.regime_strength if n_clusters else 0.0

        median_print = max(2_000, int(spec.adv * 0.0022))
        trades: list[Trade] = []
        for _ in range(n_trades):
            if clusters and rng.random() < clustered_share:
                center, width = rng.choice(clusters)
                offset = min(max(rng.gauss(center, width / 2), 60), SESSION_SECONDS - 60)
            else:
                offset = rng.uniform(60, SESSION_SECONDS - 60)
            ts = start + offset
            bar = bars[min(int(offset // 60), len(bars) - 1)]

            # Log-normal sizes with a fat tail for whale prints.
            size = int(median_print * math.exp(rng.gauss(0, 0.75)))
            is_whale = rng.random() < 0.05
            if is_whale:
                size = int(size * rng.uniform(4, 11))
            size = max(size, 1_000)

            # Side skew is where the regime leaks through. Whale prints lean
            # harder toward the parent order's side — that is the footprint
            # the engine is supposed to recover.
            skew = spec.regime_strength * (1 if spec.regime == "accumulate" else -1 if spec.regime == "distribute" else 0)
            buy_p = 0.5 + (0.44 if is_whale else 0.32) * skew
            is_buy = rng.random() < buy_p

            # The working side of a parent order also prints bigger clips.
            side_sign = 1 if is_buy else -1
            if skew * side_sign > 0:
                size = int(size * (1 + 0.55 * abs(skew)))
            elif skew * side_sign < 0:
                size = int(size * (1 - 0.25 * abs(skew)))

            # Patient institutions work the passive side: accumulators lift
            # quietly at mid or bid-side pullbacks, especially in the dark.
            if is_buy:
                loc = rng.choices(
                    [PriceLocation.AT_ASK, PriceLocation.AT_MID, PriceLocation.AT_BID],
                    weights=[0.42, 0.38 + 0.2 * max(skew, 0), 0.2],
                )[0]
                side = Side.BUY
            else:
                loc = rng.choices(
                    [PriceLocation.AT_BID, PriceLocation.AT_MID, PriceLocation.AT_ASK],
                    weights=[0.42, 0.38 + 0.2 * max(-skew, 0), 0.2],
                )[0]
                side = Side.SELL

            dark_p = spec.base_dark_ratio + 0.18 * abs(skew) * spec.regime_strength
            in_dark = rng.random() < dark_p
            off_exchange = in_dark or rng.random() < 0.12
            if in_dark:
                venue = rng.choice(sorted(DARK_VENUES, key=lambda v: v.value))
            elif off_exchange:
                venue = Venue.ADF
            else:
                venue = rng.choice(LIT_VENUES)

            spread = bar["c"] * 0.0006
            base = bar["c"]
            price = {
                PriceLocation.AT_BID: base - spread / 2,
                PriceLocation.AT_MID: base,
                PriceLocation.AT_ASK: base + spread / 2,
            }[loc] * (1 + rng.gauss(0, 0.0004))
            price = round(price, 2)

            trades.append(
                Trade(
                    id=str(uuid.UUID(int=rng.getrandbits(128))),
                    ticker=ticker,
                    timestamp=ts,
                    price=price,
                    size=size,
                    notional_value=round(price * size, 2),
                    exchange=venue.value,
                    is_dark_pool=venue in DARK_VENUES,
                    is_off_exchange=venue in OFF_EXCHANGE_VENUES,
                    side_inference=side if loc != PriceLocation.AT_MID else (side if rng.random() < 0.75 else Side.NEUTRAL),
                    trade_at_bid_ask_mid=loc,
                    premium_discount_to_vwap=round((price / bar["vwap"] - 1) * 100, 3),
                    premium_discount_to_last=round((price / base - 1) * 100, 3),
                )
            )

        trades.sort(key=lambda t: t.timestamp)
        return trades

    # ------------------------------------------------------------ reference

    def spec(self, ticker: str) -> TickerSpec:
        return self._by_ticker[ticker]
