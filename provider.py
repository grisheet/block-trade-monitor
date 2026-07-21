"""Data provider interface.

The engine only depends on this protocol. To plug in a real vendor
(Polygon, dxFeed, FINRA ATS data, etc.) implement the same three methods
and return `Trade` objects and bar dictionaries in the same shape.
"""

from __future__ import annotations

from typing import Protocol

from ..models import Trade


class DataProvider(Protocol):
    def tickers(self) -> list[dict]:
        """Static ticker reference data: ticker, name, sector, cap bucket."""
        ...

    def trades(self, ticker: str, day_offset: int = 0) -> list[Trade]:
        """Block prints for a ticker for a given day (0 == today)."""
        ...

    def bars(self, ticker: str, day_offset: int = 0) -> list[dict]:
        """Minute bars: {t, o, h, l, c, v, vwap} for the session."""
        ...
