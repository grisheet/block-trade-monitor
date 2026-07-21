"""Time-cluster detection.

Institutions slicing a parent order tend to leave bursts of similar-sized
prints inside short windows. We run a simple 1-D density scan: prints
within `gap_seconds` of each other join a cluster; clusters need at least
`min_size` members to count. This is intentionally transparent — the UI
shows cluster membership on each print.
"""

from __future__ import annotations

from ..models import Trade

GAP_SECONDS = 420   # 7 minutes
MIN_SIZE = 3


def assign_clusters(trades: list[Trade], gap_seconds: int = GAP_SECONDS, min_size: int = MIN_SIZE) -> float:
    """Label trades with cluster ids and return a 0..1 cluster score.

    Score = share of block notional that executed inside qualifying
    clusters, scaled by how concentrated those clusters are in time.
    """
    if not trades:
        return 0.0

    ordered = sorted(trades, key=lambda t: t.timestamp)
    groups: list[list[Trade]] = [[ordered[0]]]
    for t in ordered[1:]:
        if t.timestamp - groups[-1][-1].timestamp <= gap_seconds:
            groups[-1].append(t)
        else:
            groups.append([t])

    cluster_id = 0
    clustered_notional = 0.0
    tightness_acc = 0.0
    for g in groups:
        if len(g) >= min_size:
            for t in g:
                t.cluster_id = cluster_id
            cluster_id += 1
            notional = sum(t.notional_value for t in g)
            clustered_notional += notional
            span = max(g[-1].timestamp - g[0].timestamp, 60)
            # Tighter bursts (more notional per minute) score higher.
            tightness_acc += notional / span
        else:
            for t in g:
                t.cluster_id = None

    total = sum(t.notional_value for t in trades)
    if not total or not cluster_id:
        return 0.0

    share = clustered_notional / total
    # Normalise tightness against "everything spread evenly over the session".
    even_rate = total / (6.5 * 3600)
    tightness = min(1.0, (tightness_acc / cluster_id) / (even_rate * 6) if even_rate else 0.0)
    return round(min(1.0, 0.65 * share + 0.35 * tightness), 3)
