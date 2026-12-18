from __future__ import annotations

from collections import defaultdict
import math
from typing import Dict, List, Optional, Set, Tuple

from .domain import compute_party_need, normalize_problem_guests
from .generated_models import (
    Assignment,
    Guest,
    Party,
    ScoreBreakdown,
    SeatingPlan,
    SeatingProblem,
    TableDerived,
    Violation,
)
from .geometry import compute_table_hop_distances, derive_tables


def _gini(values: List[float]) -> float:
    n = len(values)
    if n <= 1:
        return 0.0
    s = sorted(values)
    total = sum(s)
    if total <= 0:
        return 0.0
    weighted = sum((i + 1) * v for i, v in enumerate(s))
    return round((2.0 * weighted) / (n * total) - (n + 1.0) / n, 4)


def validate_plan(
    problem: SeatingProblem,
    plan: SeatingPlan,
    derived_tables: Optional[List[TableDerived]] = None,
    hop_distances: Optional[Dict[Tuple[str, str], int]] = None,
) -> List[Violation]:
    """
    Independent constraint validator (separate code path from solver).
    Checks H1-H6 hard constraints and emits structured violations.
    No persisted plan may have any HARD violation.
    """
    prob = normalize_problem_guests(problem)
    tables = derived_tables or derive_tables(prob)
    hops = hop_distances or compute_table_hop_distances(tables)

    table_map: Dict[str, TableDerived] = {t.id: t for t in tables}
    guest_map: Dict[str, Guest] = {g.id: g for g in prob.guests}
    party_map: Dict[str, Party] = {p.id: p for p in prob.parties}
    violations: List[Violation] = []

    assignments = plan.assignments
    seated_by_table: Dict[str, List[Guest]] = defaultdict(list)
    used_seats_by_table: Dict[str, Dict[int, str]] = defaultdict(dict)

    # H1: Every guest seated exactly once; valid table & seat index; capacity (wheelchair = 2 seat-eq)
    for g in prob.guests:
        asgn = assignments.get(g.id)
        if asgn is None:
            violations.append(
                Violation(
                    constraintId="H1",
                    severity="HARD",
                    guestIds=[g.id],
                    message=f"H1 Capacity: Guest '{g.name}' ({g.id}) is not assigned to any table.",
                )
            )
            continue
        t = table_map.get(asgn.tableId)
        if t is None:
            violations.append(
                Violation(
                    constraintId="H1",
                    severity="HARD",
                    guestIds=[g.id],
                    tableIds=[asgn.tableId],
                    message=f"H1 Capacity: Guest '{g.name}' assigned to unknown table '{asgn.tableId}'.",
                )
            )
            continue
        if asgn.seatIndex < 0 or asgn.seatIndex >= t.capacity:
            violations.append(
                Violation(
                    constraintId="H1",
                    severity="HARD",
                    guestIds=[g.id],
                    tableIds=[t.id],
                    message=f"H1 Capacity: Seat index {asgn.seatIndex} out of range for table '{t.id}' (cap {t.capacity}).",
                )
            )
        if asgn.seatIndex in used_seats_by_table[t.id]:
            other_id = used_seats_by_table[t.id][asgn.seatIndex]
            violations.append(
                Violation(
                    constraintId="H1",
                    severity="HARD",
                    guestIds=[other_id, g.id],
                    tableIds=[t.id],
                    message=f"H1 Capacity: Duplicate seat #{asgn.seatIndex + 1} at table '{t.id}'.",
                )
            )
        used_seats_by_table[t.id][asgn.seatIndex] = g.id
        seated_by_table[t.id].append(g)

    # Extra unknown guests in assignments
    for gid in assignments:
        if gid not in guest_map:
            violations.append(
                Violation(
                    constraintId="H1",
                    severity="HARD",
                    guestIds=[gid],
                    message=f"H1 Capacity: Assignment references unknown guest '{gid}'.",
                )
            )

    warmth_floor = prob.warmthFloor if prob.warmthFloor is not None else 6.0
    max_walk = prob.maxWalkMeters if prob.maxWalkMeters is not None else 16.0
    open_caps = [t.capacity for t in tables if not t.closed]
    max_table_cap = max(open_caps, default=10)

    # Per-table checks: H1 capacity, H4 draught, H5 mobility, H6 closed tables
    for t in tables:
        t_guests = seated_by_table.get(t.id, [])
        if t.closed and t_guests:
            violations.append(
                Violation(
                    constraintId="H6",
                    severity="HARD",
                    guestIds=[g.id for g in t_guests],
                    tableIds=[t.id],
                    message=f"H6 Closed Table: Table '{t.id}' is closed but has {len(t_guests)} assigned guests.",
                )
            )

        seat_eq = sum(2 if g.wheelchair else 1 for g in t_guests)
        if seat_eq > t.capacity:
            violations.append(
                Violation(
                    constraintId="H1",
                    severity="HARD",
                    guestIds=[g.id for g in t_guests],
                    tableIds=[t.id],
                    message=f"H1 Capacity: Table '{t.id}' uses {seat_eq} seat-equivalents > capacity {t.capacity}.",
                )
            )

        wc_guests = [g for g in t_guests if g.wheelchair]
        if wc_guests:
            if not t.accessible:
                violations.append(
                    Violation(
                        constraintId="H5",
                        severity="HARD",
                        guestIds=[g.id for g in wc_guests],
                        tableIds=[t.id],
                        message=f"H5 Mobility: Wheelchair user(s) at non-accessible table '{t.id}'.",
                    )
                )
            if len(wc_guests) > t.wheelchairSlots:
                violations.append(
                    Violation(
                        constraintId="H5",
                        severity="HARD",
                        guestIds=[g.id for g in wc_guests],
                        tableIds=[t.id],
                        message=f"H5 Mobility: {len(wc_guests)} wheelchair users at '{t.id}' exceed {t.wheelchairSlots} slots.",
                    )
                )
            if t.draughtRisk:
                violations.append(
                    Violation(
                        constraintId="H5",
                        severity="HARD",
                        guestIds=[g.id for g in wc_guests],
                        tableIds=[t.id],
                        message=f"H5 Mobility: Wheelchair user(s) seated in draught at table '{t.id}'.",
                    )
                )

        for g in t_guests:
            if g.coldSensitive:
                if t.draughtRisk or t.warmth < warmth_floor:
                    violations.append(
                        Violation(
                            constraintId="H4",
                            severity="HARD",
                            guestIds=[g.id],
                            tableIds=[t.id],
                            message=(
                                f"H4 Draught: Cold-sensitive guest '{g.name}' at table '{t.id}' "
                                f"(draughtRisk={t.draughtRisk}, warmth={t.warmth} < {warmth_floor})."
                            ),
                        )
                    )
            if g.walker or g.lowMobility:
                if not t.accessible or t.distEntrance > max_walk or t.distRestroom > max_walk:
                    violations.append(
                        Violation(
                            constraintId="H5",
                            severity="HARD",
                            guestIds=[g.id],
                            tableIds=[t.id],
                            message=(
                                f"H5 Mobility: Low-mobility/walker guest '{g.name}' at '{t.id}' exceeds walk/route limit "
                                f"(accessible={t.accessible}, entrance={t.distEntrance}m, restroom={t.distRestroom}m)."
                            ),
                        )
                    )
            if g.pinnedTable and g.pinnedTable != t.id:
                violations.append(
                    Violation(
                        constraintId="H6",
                        severity="HARD",
                        guestIds=[g.id],
                        tableIds=[t.id],
                        message=f"H6 Pin: Guest '{g.name}' is pinned to '{g.pinnedTable}' but seated at '{t.id}'.",
                    )
                )

    # H3 Keep-apart checks
    keep_apart_pairs: Set[Tuple[str, str]] = set()
    for r in prob.rules.keepApart or []:
        keep_apart_pairs.add((r.guestA, r.guestB))
        keep_apart_pairs.add((r.guestB, r.guestA))
        a1 = assignments.get(r.guestA)
        a2 = assignments.get(r.guestB)
        if not a1 or not a2:
            continue
        min_d = r.minTableDistance if r.minTableDistance is not None else 2
        d = hops.get((a1.tableId, a2.tableId), 99)
        if d < min_d:
            violations.append(
                Violation(
                    constraintId="H3",
                    severity="HARD",
                    guestIds=[r.guestA, r.guestB],
                    tableIds=[a1.tableId, a2.tableId],
                    message=(
                        f"H3 Keep-Apart: '{r.guestA}' ({a1.tableId}) and '{r.guestB}' ({a2.tableId}) "
                        f"are {d} table hops apart (min {min_d})."
                    ),
                )
            )

    # H6 Explicit PinRule & MustSitTogetherRule
    for pin in prob.rules.pins or []:
        a = assignments.get(pin.guestId)
        if not a or a.tableId != pin.tableId or (pin.seatIndex is not None and a.seatIndex != pin.seatIndex):
            violations.append(
                Violation(
                    constraintId="H6",
                    severity="HARD",
                    guestIds=[pin.guestId],
                    tableIds=[pin.tableId],
                    message=f"H6 Pin: Guest '{pin.guestId}' not at pinned target {pin.tableId}.",
                )
            )

    for mst in prob.rules.mustSitTogether or []:
        tids = {assignments[gid].tableId for gid in mst.guestIds if gid in assignments}
        if len(tids) > 1:
            violations.append(
                Violation(
                    constraintId="H6",
                    severity="HARD",
                    guestIds=list(mst.guestIds),
                    tableIds=sorted(tids),
                    message=f"H6 Must-Sit-Together: Group {mst.id} split across {sorted(tids)}.",
                )
            )

    # H2 Party integrity & H4 party following coldSensitive member
    members_by_party: Dict[str, List[Guest]] = defaultdict(list)
    for g in prob.guests:
        members_by_party[g.partyId].append(g)

    for pid, members in members_by_party.items():
        party = party_map.get(pid)
        keep_together = party.keepTogether if party and party.keepTogether is not None else True
        max_split = party.maxSplit if party and party.maxSplit is not None else 2
        total_eq = sum(2 if m.wheelchair else 1 for m in members)
        tids = sorted({assignments[m.id].tableId for m in members if m.id in assignments})
        if not tids:
            continue

        internal_ka = any((m1.id, m2.id) in keep_apart_pairs for m1 in members for m2 in members if m1.id != m2.id)
        distinct_pins = {m.pinnedTable for m in members if m.pinnedTable}

        if keep_together and total_eq <= max_table_cap and not internal_ka and len(distinct_pins) <= 1:
            if len(tids) > 1:
                violations.append(
                    Violation(
                        constraintId="H2",
                        severity="HARD",
                        guestIds=[m.id for m in members],
                        tableIds=tids,
                        message=f"H2 Party Integrity: Party '{pid}' split across tables {tids}.",
                    )
                )
        else:
            allowed_splits = max(max_split, math.ceil(total_eq / max(1, max_table_cap)) + (1 if internal_ka else 0))
            if len(tids) > allowed_splits:
                violations.append(
                    Violation(
                        constraintId="H2",
                        severity="HARD",
                        guestIds=[m.id for m in members],
                        tableIds=tids,
                        message=f"H2 Party Integrity: Splittable party '{pid}' uses {len(tids)} tables > maxSplit {allowed_splits}.",
                    )
                )
            # Check adjacency among split tables when not forced apart by internal keepApart
            if len(tids) > 1 and not internal_ka and len(distinct_pins) <= 1:
                for tid in tids:
                    has_adj = any(other != tid and hops.get((tid, other), 99) == 1 for other in tids)
                    if not has_adj:
                        violations.append(
                            Violation(
                                constraintId="H2",
                                severity="HARD",
                                guestIds=[m.id for m in members],
                                tableIds=tids,
                                message=f"H2 Party Integrity: Split party '{pid}' includes non-adjacent table '{tid}' in {tids}.",
                            )
                        )

        # H4 party follows coldSensitive unless split
        if keep_together and not internal_ka and any(m.coldSensitive for m in members):
            for tid in tids:
                t = table_map.get(tid)
                if t and (t.draughtRisk or t.warmth < warmth_floor):
                    violations.append(
                        Violation(
                            constraintId="H4",
                            severity="HARD",
                            guestIds=[m.id for m in members],
                            tableIds=[tid],
                            message=f"H4 Draught: Party '{pid}' with cold-sensitive member placed at unsafe table '{tid}'.",
                        )
                    )

    return violations


def compute_score_breakdown(
    problem: SeatingProblem,
    derived_tables: List[TableDerived],
    assignments: Dict[str, Assignment],
    hops: Optional[Dict[Tuple[str, str], int]] = None,
) -> ScoreBreakdown:
    prob = normalize_problem_guests(problem)
    table_map = {t.id: t for t in derived_tables}
    party_map = {p.id: p for p in prob.parties}
    warmth_floor = prob.warmthFloor if prob.warmthFloor is not None else 6.0

    members_by_party: Dict[str, List[Guest]] = defaultdict(list)
    for g in prob.guests:
        members_by_party[g.partyId].append(g)

    need_weighted = 0.0
    party_warmths: List[float] = []
    high_need_norm_warmths: List[float] = []
    hard_margins: List[float] = []
    split_count = 0

    for pid, members in members_by_party.items():
        party = party_map.get(pid)
        closeness = party.closeness if party else 1
        need = compute_party_need(members, closeness)
        t_ids = [assignments[m.id].tableId for m in members if m.id in assignments]
        if not t_ids:
            continue
        unique_t = set(t_ids)
        split_count += max(0, len(unique_t) - 1)
        avg_w = sum(table_map[tid].warmth for tid in t_ids if tid in table_map) / len(t_ids)
        party_warmths.append(avg_w)
        need_weighted += need * avg_w

        if any(m.coldSensitive for m in members):
            hard_margins.extend((table_map[tid].warmth - warmth_floor) for tid in unique_t if tid in table_map)
        if need >= 7.0:
            high_need_norm_warmths.append(avg_w / 10.0)

    min_norm = round(min(high_need_norm_warmths, default=1.0), 4)
    hard_margin = round(min(hard_margins, default=2.0), 3)
    gini = _gini(party_warmths)

    # S7 Slack metrics
    used_eq_by_table: Dict[str, int] = defaultdict(int)
    for g in prob.guests:
        asgn = assignments.get(g.id)
        if asgn:
            used_eq_by_table[asgn.tableId] += 2 if g.wheelchair else 1

    open_tables = [t for t in derived_tables if not t.closed]
    total_cap = sum(t.capacity for t in open_tables)
    total_used = sum(used_eq_by_table.get(t.id, 0) for t in open_tables)
    slack_ratio = round((total_cap - total_used) / max(1, total_cap), 4)

    ab_tables = [t for t in open_tables if t.tier in ("A", "B")]
    ab_with_free = sum(1 for t in ab_tables if used_eq_by_table.get(t.id, 0) < t.capacity)
    tier_ab_slack = round(ab_with_free / max(1, len(ab_tables)), 4)

    soft_total = round(
        need_weighted * 0.1
        + min_norm * 40.0
        + (1.0 - gini) * 30.0
        + slack_ratio * 20.0
        + tier_ab_slack * 15.0
        - split_count * 12.0,
        2,
    )

    return ScoreBreakdown(
        hardNeedMargin=hard_margin,
        minNormalizedWarmth=min_norm,
        warmthGini=gini,
        needWeightedWarmth=round(need_weighted, 2),
        slackRatio=slack_ratio,
        tierABSlackCoverage=tier_ab_slack,
        splitCount=split_count,
        softTotal=soft_total,
    )
