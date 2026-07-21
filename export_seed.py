"""Export API payloads as static JSON so the frontend runs with zero backend.

    python -m app.scripts.export_seed ../frontend/src/data

Writes: overview.json, screener.json, alerts.json, tickers.json and one
detail file per ticker under tickers/. The Next.js API routes serve these
files unless ANALYTICS_API_URL points at the live FastAPI service.
"""

from __future__ import annotations

import json
import pathlib
import sys

from .. import service


def main(out_dir: str) -> None:
    out = pathlib.Path(out_dir)
    (out / "tickers").mkdir(parents=True, exist_ok=True)

    payloads = {
        "overview.json": service.overview(),
        "screener.json": service.screener_rows(),
        "alerts.json": service.evaluate_alerts(),
        "tickers.json": service.provider.tickers(),
    }
    for name, data in payloads.items():
        (out / name).write_text(json.dumps(data))
        print(f"wrote {out / name}")

    for t in service.provider.tickers():
        path = out / "tickers" / f"{t['ticker']}.json"
        path.write_text(json.dumps(service.ticker_detail(t["ticker"])))
        print(f"wrote {path}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "../frontend/src/data")
