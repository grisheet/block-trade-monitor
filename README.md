# Block Trade Monitor

Institutional flow dashboard. Surfaces possible stealth accumulation and
distribution by analysing block prints, dark pool activity, and off-exchange
volume concentration.

Next.js frontend, Python analytics service, Chart.js visualisations. Runs on
seeded mock data out of the box and is structured so a real market data vendor
drops in behind the same interfaces.

---

## Running locally

### Frontend only (fastest path)

The repo ships pre-exported seed data, so the UI runs with no backend:

```bash
cd frontend
npm install
npm run dev          # http://localhost:3000
```

### With the analytics service

```bash
# Terminal 1
cd analytics
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# Terminal 2
cd frontend
ANALYTICS_API_URL=http://localhost:8000 npm run dev
```

With `ANALYTICS_API_URL` set, every page proxies to FastAPI. Without it, the
same payloads are served from `frontend/src/data/`. Both paths return identical
shapes — the top bar shows which source is live. If the API is unreachable the
frontend silently falls back to seed rather than failing the render.

### Regenerating seed data

```bash
cd analytics
python -m app.scripts.export_seed ../frontend/src/data
```

### Fonts

The design targets Inter (UI) and JetBrains Mono (all numerics). The CSS
variables in `globals.css` carry system-font fallbacks, so the app renders
correctly without them. To load the intended faces, add them via `next/font`
in `src/app/layout.tsx` — the tokens are already wired.

---

## How the scoring works

The core question is whether repeated large prints in a name look like one
institution working a parent order, or just noise. Every score is a weighted
sum of normalised components, and **every component is exposed in the UI** with
its raw input, weight, point contribution, and a sentence naming the actual
numbers behind it. There is no hidden term. If a number is on screen, the
"Why this signal" panel can account for all of it.

### Per-print enrichment

Before any composite score, each print is enriched:

| Field | Meaning |
| --- | --- |
| `rel_size` | Size as a multiple of the ticker's rolling median print. This is why "large" means large *for this name*, not large in absolute shares. |
| `cluster_id` | Time-cluster membership (see below). |
| `unusual_score` | 0–100 per-print score: size (≤55 pts, log-scaled `rel_size`), venue (20 dark / 10 other off-exchange), distance from VWAP (≤15), cluster membership (10). |

### The five components

Accumulation and distribution are mirrored — the same five measurements
evaluated on the buy and sell side respectively.

| Component | Weight | What it measures |
| --- | --- | --- |
| **Net block flow** | 30% | Signed imbalance of block notional toward this side, using inferred aggressor side. Only imbalance *toward* the side scores. |
| **VWAP positioning** | 20% | Share of *large* prints (≥1.8× median) worked at or below VWAP for buyers, at or above for sellers. Patient execution with size is the signature of a worked parent order rather than an urgent taker. Scaled down when the sample is thin — 2/2 is weaker evidence than 8/10. |
| **Persistence** | 20% | Share of 30-minute buckets whose net flow leaned this way. One burst is noise; a lean that holds across the session is a campaign. |
| **Time clustering** | 15% | Share of notional inside tight print bursts, blended with how concentrated those bursts are versus an even spread across the session. |
| **Dark pool anomaly** | 15% | Dark-pool ratio as a z-score against the ticker's own trailing 10-session baseline. Always "unusual for this name", never versus the market. |

Composite score = Σ (component value × weight × 100), giving 0–100.

### Time clustering

A 1-D density scan: prints within 7 minutes of each other join a cluster, and
clusters need at least 3 members to qualify. The score blends the share of
notional that executed inside qualifying clusters (65%) with how tight those
bursts were relative to an even distribution (35%). Cluster membership is
tagged on individual prints in the trade tables as `C0`, `C1`, and so on.

### Confidence is not score

Confidence is computed separately and deliberately:

```
confidence = 0.55 × volume_confidence + 0.45 × agreement × min(score/40, 1)
```

- `volume_confidence` grows with print count and total notional
- `agreement` is high when the five components point the same way (low spread)

So a 70 score built on eleven prints and one dominant component reports low
confidence, and the screener can filter it out. **A high score on thin evidence
is visibly flagged rather than quietly presented as fact.**

### Baseline anomaly detection

Each metric is z-scored against a trailing window for that same ticker.
Severity labels used across the UI: `normal` (<0.8σ), `elevated` (≥0.8σ),
`high` (≥1.5σ), `extreme` (≥2.5σ).

---

## Architecture

```
analytics/
  app/
    models.py              Trade, ScoreComponent, SignalScore, TickerSnapshot
    service.py             Assembly layer — the only place trades get scored
    main.py                FastAPI routes
    data/
      provider.py          DataProvider protocol — the vendor seam
      mock_provider.py     Seeded generator with hidden per-ticker regimes
    engine/
      metrics.py           Per-trade enrichment, dark ratio, net flow
      clustering.py        Time-cluster detection
      anomaly.py           Baselines and z-scores
      scoring.py           Composite scores and component breakdowns
    scripts/
      export_seed.py       Static JSON export for the frontend

frontend/
  src/
    app/
      page.tsx             Overview
      ticker/[symbol]/     Ticker detail
      screener/            Screener
      alerts/              Alert center
    components/
      ui.tsx               Panel, Help, Badge, ScoreBar, Confidence, states
      charts/              Six Chart.js components
      ...                  TradeTable, HotList, SignalExplain, SectorPanel, …
    lib/
      source.ts            Data access — live API or seed, one seam
      charts.ts            Chart.js registration and shared theme
      format.ts            Finance-grade number formatting
      types.ts             Mirrors the Python models
    data/                  Exported seed JSON
```

### Plugging in real data

Implement the three methods in `DataProvider` — `tickers()`, `trades()`,
`bars()` — returning the same `Trade` objects and bar dicts, then swap the
provider in `service.py`. Nothing in the engine or the frontend changes.

Fields already modelled for real feeds: `side_inference`,
`trade_at_bid_ask_mid`, `premium_discount_to_vwap`, `premium_discount_to_last`,
`is_dark_pool`, `is_off_exchange`. If your vendor supplies true aggressor side
or venue-level ATS attribution, those slot straight into the existing scoring
inputs rather than requiring new ones.

### About the mock data

Each ticker carries a hidden `regime` (accumulate / distribute / neutral /
noisy) that shapes how its prints generate: venue selection, side skew, VWAP
positioning, clip sizing, and time clustering. **The scoring engine never sees
the regime** — it has to recover it from the prints alone. It currently
recovers all 14 correctly, which is the check that keeps the demo honest: the
signals are derived, not painted on.

---

## Design notes

The reference points are trading terminals and quant research tools, not
consumer SaaS. Concretely:

- **Dark mode is the designed default.** Light is a true paper inversion using
  the same hierarchy, not a filter. Charts read theme tokens at construction,
  so nothing drifts out of sync.
- **Every number is tabular monospace.** Columns align on the decimal, which is
  what makes a dense table scannable.
- **One accent.** Amber, borrowed from order-book highlighting, reserved for
  dark-venue data and active state. Green/red are semantic only — buy/sell,
  accumulation/distribution.
- **Hairlines, not shadows.** Surfaces separate by 1px rules and small
  luminance steps.
- **The score bar is the signature element.** Composite scores render as
  segmented bars where each segment is one weighted component sized by its
  point contribution. The bar *is* the breakdown, so "why 62?" is answered by
  looking rather than by opening a modal.
- **Compact page titles.** The largest in-app heading is 19px. There is no hero
  text anywhere.

### Accessibility and interaction

- `/` focuses ticker search; arrows navigate results, Enter opens
- Focus rings are always visible — this is a keyboard-driven research tool
- Charts carry `role="img"` with generated descriptions; score bars describe
  their full component breakdown to screen readers
- Sortable headers expose `aria-sort`; rule toggles are `role="switch"`
- `prefers-reduced-motion` disables all animation
- Sticky table headers and filter bars survive long scrolls

---

## Feature notes

**Overview** — six KPIs, intraday unusual-print timeline (bubble size is
notional, amber is dark), hot list ranked by dominant signal weighted by
dark-ratio anomaly, signals-now panel gated on both score and confidence,
sector lean as diverging bars, and the market tape.

**Ticker detail** — header stat strip, five KPIs, price/block overlay with VWAP
reference, venue split by half hour, log-bucketed size histogram tinted by
buy/sell mix, size-vs-VWAP scatter, rolling five-session scores, the full
signal explanation panel, and a filterable print table.

**Screener** — sticky filters across block size, dark ratio, relative volume,
off-exchange share, score, confidence, sector, and cap bucket. 1D/5D score
window toggle. Screens save to localStorage. CSV export.

**Alert center** — rule builder over the same metric vocabulary the engine
uses, so the UI can validate before evaluation. Locally-added rules evaluate
client-side for instant feedback. Severity-filtered feed with the context
values that satisfied each condition.

CSV export is available on every table.

---

## Not built

Stretch items left undone: intraday replay mode, editable watchlists,
side-by-side ticker comparison, whale activity calendar, and simulated
real-time updates. The alert rule builder persists rules in component state
only — wiring it to the backend would mean a POST to the analytics service and
persisting rules server-side.
