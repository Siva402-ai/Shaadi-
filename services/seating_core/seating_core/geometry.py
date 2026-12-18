from __future__ import annotations

from collections import deque
import math
from typing import Dict, List, Tuple

from .generated_models import SeatingProblem, TableDerived, TableRaw, VenueFeature


def _dist(x1: float, y1: float, x2: float, y2: float) -> float:
    return math.hypot(x1 - x2, y1 - y2)


def derive_tables(problem: SeatingProblem) -> List[TableDerived]:
    venue = problem.venue
    features = venue.features
    closed_ids = set(problem.rules.closedTables or [])

    heaters = [f for f in features if f.kind == "heater"]
    draught_sources = [
        f for f in features
        if f.kind in ("door", "window", "tentFlap") and (f.isOpen if f.isOpen is not None else True)
    ]
    stages = [f for f in features if f.kind == "stage"]
    restrooms = [f for f in features if f.kind == "restroom"]
    entrances = [f for f in features if f.kind == "door"]

    raw_tables: List[TableRaw] = venue.tables
    adj_radius = problem.adjacentDistanceMeters if problem.adjacentDistanceMeters is not None else 5.2
    draught_radius = problem.draughtRadiusMeters if problem.draughtRadiusMeters is not None else 5.0

    # Precompute adjacency list by Euclidean distance
    adj_map: Dict[str, List[str]] = {t.id: [] for t in raw_tables}
    for i, t1 in enumerate(raw_tables):
        for j in range(i + 1, len(raw_tables)):
            t2 = raw_tables[j]
            if _dist(t1.x, t1.y, t2.x, t2.y) <= adj_radius:
                adj_map[t1.id].append(t2.id)
                adj_map[t2.id].append(t1.id)

    derived: List[TableDerived] = []
    for t in raw_tables:
        d_stage = round(min((_dist(t.x, t.y, s.x, s.y) for s in stages), default=12.0), 2)
        d_restroom = round(min((_dist(t.x, t.y, r.x, r.y) for r in restrooms), default=12.0), 2)
        d_entrance = round(min((_dist(t.x, t.y, d.x, d.y) for d in entrances), default=12.0), 2)

        # Inverse-square warmth model: baseline 5.2 + heater contribution - draught falloff
        heater_gain = sum(34.0 / (_dist(t.x, t.y, h.x, h.y) ** 2 + 4.5) for h in heaters)
        draught_loss = sum(28.0 / (_dist(t.x, t.y, d.x, d.y) ** 2 + 3.0) for d in draught_sources)
        computed_warmth = round(min(10.0, max(0.0, 5.2 + heater_gain - draught_loss)), 2)

        min_draught_dist = min((_dist(t.x, t.y, d.x, d.y) for d in draught_sources), default=99.0)
        computed_draught = min_draught_dist <= draught_radius

        warmth = float(t.warmthOverride) if t.warmthOverride is not None else computed_warmth
        draught_risk = bool(t.draughtRiskOverride) if t.draughtRiskOverride is not None else computed_draught

        if not draught_risk and warmth >= 7.2:
            tier = "A"
        elif not draught_risk and warmth >= 5.5:
            tier = "B"
        else:
            tier = "C"

        clearance = t.clearanceMeters if t.clearanceMeters is not None else 1.6
        on_step_free = t.onStepFreeRoute if t.onStepFreeRoute is not None else True
        computed_acc = (clearance >= 1.5) and on_step_free
        accessible = bool(t.accessibleOverride) if t.accessibleOverride is not None else computed_acc

        closed = bool(t.closed) or (t.id in closed_ids)

        derived.append(
            TableDerived(
                id=t.id,
                name=t.name,
                capacity=t.capacity,
                x=t.x,
                y=t.y,
                shape=t.shape or "round",
                closed=closed,
                warmth=warmth,
                draughtRisk=draught_risk,
                tier=tier,  # type: ignore[arg-type]
                accessible=accessible,
                wheelchairSlots=t.wheelchairSlots if t.wheelchairSlots is not None else 2,
                distStage=d_stage,
                distRestroom=d_restroom,
                distEntrance=d_entrance,
                adjacentTableIds=sorted(adj_map[t.id]),
            )
        )

    return derived


def compute_table_hop_distances(tables: List[TableDerived]) -> Dict[Tuple[str, str], int]:
    """All-pairs shortest hop count in the table adjacency graph (fallback Euclidean proxy if disconnected)."""
    adj = {t.id: list(t.adjacentTableIds) for t in tables}
    coords = {t.id: (t.x, t.y) for t in tables}
    hops: Dict[Tuple[str, str], int] = {}

    for src in tables:
        dist: Dict[str, int] = {src.id: 0}
        q = deque([src.id])
        while q:
            cur = q.popleft()
            for nxt in adj.get(cur, []):
                if nxt not in dist:
                    dist[nxt] = dist[cur] + 1
                    q.append(nxt)
        for dst in tables:
            if dst.id in dist:
                hops[(src.id, dst.id)] = dist[dst.id]
            else:
                # Disconnected component fallback based on ~5m per hop
                eu = _dist(coords[src.id][0], coords[src.id][1], coords[dst.id][0], coords[dst.id][1])
                hops[(src.id, dst.id)] = max(2, int(round(eu / 4.5)))
    return hops
