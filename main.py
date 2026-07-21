"""FastAPI surface for the analytics engine.

Run locally:
    uvicorn app.main:app --reload --port 8000

The Next.js frontend proxies to this service when ANALYTICS_API_URL is
set; otherwise it serves the pre-exported static seed (same payloads).
"""

from __future__ import annotations

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from . import service

app = FastAPI(title="Block Trade Monitor Analytics", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["GET"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


@app.get("/overview")
def overview() -> dict:
    return service.overview()


@app.get("/tickers")
def tickers() -> list[dict]:
    return service.provider.tickers()


@app.get("/ticker/{symbol}")
def ticker(symbol: str) -> dict:
    symbol = symbol.upper()
    if symbol not in {t["ticker"] for t in service.provider.tickers()}:
        raise HTTPException(status_code=404, detail=f"Unknown ticker {symbol}")
    return service.ticker_detail(symbol)


@app.get("/screener")
def screener() -> list[dict]:
    return service.screener_rows()


@app.get("/alerts")
def alerts() -> dict:
    return service.evaluate_alerts()
