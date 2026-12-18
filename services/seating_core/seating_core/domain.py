from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field
import math
from typing import Dict, List, Optional, Set, Tuple

from .generated_models import Guest, Party, SeatingProblem, TableDerived


@dataclass
class PartyUnit:
    unit_id: str
    party_id: str
    party_name: str
    side: str
    closeness: int
    keep_together: bool
    max_split: int
    guest_ids: List[str]
    seat_equivalents: int
    wheelchair_count: int
    has_cold_sensitive: bool
    has_mobility_walk_limit: bool
    has_restroom_need: bool
    has_parent: bool
    has_child: bool
    need_score: float
    pinned_tables: Set[str] = field(default_factory=set)
    forced_split_reason: Optional[str] = None


def normalize_problem_guests(problem: SeatingProblem) -> SeatingProblem:
    """Enforce derived domain defaults such as coldSensitive for age >= 70 or infants (< 3)."""
    updated_guests: List[Guest] = []
    pin_by_guest = {p.guestId: p.tableId for p in (problem.rules.pins or [])}

    for g in problem.guests:
        is_infant = bool(g.infant) or g.age < 3
        cold = bool(g.coldSensitive) or g.age >= 70 or is_infant
        pinned = g.pinnedTable or pin_by_guest.get(g.id)
        updated_guests.append(
            g.model_copy(
                update={
                    "infant": is_infant,
                    "coldSensitive": cold,
                    "pinnedTable": pinned,
                }
            )
        )
    return problem.model_copy(update={"guests": updated_guests})


def guest_need_score(g: Guest, closeness: int) -> float:
    base = 1.0
    if g.age >= 75:
        base = max(base, 10.0)
    elif g.age >= 65:
        base = max(base, 7.0)
    if g.infant or g.age < 3:
        base = max(base, 8.0)
    if g.wheelchair or g.walker or g.lowMobility or g.needsRestroomAccess or g.coldSensitive:
        base = max(base, 8.0)
    return base + (0.4 * closeness)


def compute_party_need(members: List[Guest], closeness: int) -> float:
    if not members:
        return 1.0
    return max(guest_need_score(m, closeness) for m in members)


def build_solver_units(
    problem: SeatingProblem,
    derived_tables: List[TableDerived],
) -> Tuple[List[PartyUnit], Dict[str, str], List[str]]:
    """
    Build party seating units (splitting automatically only when size exceeds max capacity
    or when an internal H3 keepApart rule forces a split inside one party).
    Returns: (units, guest_to_unit_map, forced_split_notices)
    """
    open_caps = [t.capacity for t in derived_tables if not t.closed]
    max_cap = max(open_caps, default=10)

    party_map: Dict[str, Party] = {p.id: p for p in problem.parties}
    members_by_party: Dict[str, List[Guest]] = defaultdict(list)
    for g in problem.guests:
        members_by_party[g.partyId].append(g)

    # Map keep-apart pairs within same party & mustSitTogether groups
    keep_apart_pairs: List[Tuple[str, str]] = [
        (r.guestA, r.guestB) for r in (problem.rules.keepApart or [])
    ]

    units: List[PartyUnit] = []
    guest_to_unit: Dict[str, str] = {}
    notices: List[str] = []

    for pid, members in members_by_party.items():
        party = party_map.get(
            pid,
            Party(id=pid, name=pid, side="both", closeness=1, keepTogether=True, maxSplit=2),
        )
        total_eq = sum(2 if m.wheelchair else 1 for m in members)

        member_ids = {m.id for m in members}
        internal_conflicts = [
            (a, b) for (a, b) in keep_apart_pairs if a in member_ids and b in member_ids
        ]
        distinct_pins = {m.pinnedTable for m in members if m.pinnedTable}

        must_split = (
            not party.keepTogether
            or total_eq > max_cap
            or len(internal_conflicts) > 0
            or len(distinct_pins) > 1
        )

        if not must_split:
            uid = f"u_{pid}"
            need = compute_party_need(members, party.closeness)
            u = PartyUnit(
                unit_id=uid,
                party_id=pid,
                party_name=party.name,
                side=party.side,
                closeness=party.closeness,
                keep_together=True,
                max_split=party.maxSplit or 2,
                guest_ids=[m.id for m in members],
                seat_equivalents=total_eq,
                wheelchair_count=sum(1 for m in members if m.wheelchair),
                has_cold_sensitive=any(m.coldSensitive for m in members),
                has_mobility_walk_limit=any(m.walker or m.lowMobility for m in members),
                has_restroom_need=any(m.needsRestroomAccess or m.age >= 70 for m in members),
                has_parent=any(m.isParent for m in members),
                has_child=any(m.age < 13 or m.infant for m in members),
                need_score=need,
                pinned_tables=distinct_pins,
            )
            units.append(u)
            for m in members:
                guest_to_unit[m.id] = uid
        else:
            # Partition members into minimal conflict-free, capacity-feasible sub-units
            sub_groups: List[List[Guest]] = []
            eff_max_split = max(party.maxSplit or 2, math.ceil(total_eq / max(1, max_cap)))
            group_cap = max_cap
            if not party.keepTogether and (party.maxSplit or 2) >= 2 and total_eq > 5:
                group_cap = min(max_cap, math.ceil(total_eq / min(eff_max_split, 2)))

            # Sort pinned, wheelchair & cold-sensitive elders first so elders stay together in unit 0
            ordered = sorted(
                members,
                key=lambda m: (
                    0 if m.pinnedTable else 1,
                    0 if m.wheelchair else 1,
                    0 if m.coldSensitive else 1,
                    -m.age,
                ),
            )
            conflict_adj: Dict[str, Set[str]] = defaultdict(set)
            for a, b in internal_conflicts:
                conflict_adj[a].add(b)
                conflict_adj[b].add(a)

            for m in ordered:
                placed = False
                m_eq = 2 if m.wheelchair else 1
                for grp in sub_groups:
                    grp_eq = sum(2 if x.wheelchair else 1 for x in grp)
                    grp_pins = {x.pinnedTable for x in grp if x.pinnedTable}
                    if grp_eq + m_eq > group_cap:
                        continue
                    if any(x.id in conflict_adj[m.id] for x in grp):
                        continue
                    if m.pinnedTable and grp_pins and m.pinnedTable not in grp_pins:
                        continue
                    grp.append(m)
                    placed = True
                    break
                if not placed:
                    sub_groups.append([m])

            reason = None
            if internal_conflicts:
                reason = f"Party '{party.name}' auto-split due to internal keepApart rule."
                notices.append(reason)
            elif total_eq > max_cap:
                reason = f"Party '{party.name}' ({total_eq} seat-eq) auto-split across adjacent tables (> {max_cap} cap)."
                notices.append(reason)

            eff_max_split = max(party.maxSplit or 2, len(sub_groups))
            for idx, grp in enumerate(sub_groups):
                uid = f"u_{pid}_{idx}"
                need = compute_party_need(grp, party.closeness)
                u = PartyUnit(
                    unit_id=uid,
                    party_id=pid,
                    party_name=party.name,
                    side=party.side,
                    closeness=party.closeness,
                    keep_together=bool(party.keepTogether),
                    max_split=eff_max_split,
                    guest_ids=[m.id for m in grp],
                    seat_equivalents=sum(2 if m.wheelchair else 1 for m in grp),
                    wheelchair_count=sum(1 for m in grp if m.wheelchair),
                    has_cold_sensitive=any(m.coldSensitive for m in grp),
                    has_mobility_walk_limit=any(m.walker or m.lowMobility for m in grp),
                    has_restroom_need=any(m.needsRestroomAccess or m.age >= 70 for m in grp),
                    has_parent=any(m.isParent for m in grp),
                    has_child=any(m.age < 13 or m.infant for m in grp),
                    need_score=need,
                    pinned_tables={m.pinnedTable for m in grp if m.pinnedTable},
                    forced_split_reason=reason,
                )
                units.append(u)
                for m in grp:
                    guest_to_unit[m.id] = uid

    return units, guest_to_unit, notices
