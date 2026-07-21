"""Baseline anomaly detection.

Today's session is compared against a trailing window of prior sessions
for the same ticker. Each metric gets a z-score against its own history,
so "unusual" always means unusual *for this name*, not vs the market.
"""

from __future__ import annotations

import statistics
from dataclasses import dataclass


@dataclass
class Baseline:
    mean: float
    stdev: float

    def zscore(self, value: float) -> float:
        if self.stdev <= 1e-9:
            return 0.0
        return (value - self.mean) / self.stdev


def build_baseline(values: list[float]) -> Baseline:
    if len(values) < 2:
        v = values[0] if values else 0.0
        return Baseline(mean=v, stdev=max(abs(v) * 0.15, 1e-6))
    return Baseline(mean=statistics.fmean(values), stdev=statistics.pstdev(values) or 1e-6)


def anomaly_level(z: float) -> str:
    """Map a z-score to a severity label used across the UI."""
    az = abs(z)
    if az >= 2.5:
        return "extreme"
    if az >= 1.5:
        return "high"
    if az >= 0.8:
        return "elevated"
    return "normal"
