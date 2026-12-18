from __future__ import annotations

from collections import defaultdict
from typing import Dict, List

from .domain import normalize_problem_guests
from .generated_models import (
    Guest,
    GuestExplanation,
    SeatingPlan,
    SeatingProblem,
    TableDerived,
)
from .geometry import compute_table_hop_distances, derive_tables


def explain_guest(
    problem: SeatingProblem,
    plan: SeatingPlan,
    guest_id: str,
    derived_tables: List[TableDerived] | None = None,
) -> GuestExplanation:
    prob = normalize_problem_guests(problem)
    tables = derived_tables or derive_tables(prob)
    hops = compute_table_hop_distances(tables)

    table_map = {t.id: t for t in tables}
    guest_map = {g.id: g for g in prob.guests}
    party_map = {p.id: p for p in prob.parties}

    g = guest_map[guest_id]
    asgn = plan.assignments[guest_id]
    t = table_map[asgn.tableId]
    party = party_map.get(g.partyId)

    reasons: List[str] = []
    if g.pinnedTable == t.id:
        reasons.append(f"[H6] Pinned by host to {t.name}.")

    if g.coldSensitive:
        reasons.append(
            f"[H4/S1] Cold-sensitive thermal protection: {t.name} has warmth {t.warmth}/10 "
            f"(Tier {t.tier}, draughtRisk={t.draughtRisk})."
        )
    else:
        reasons.append(
            f"[S1/S2] Table comfort profile: {t.name} has warmth {t.warmth}/10 (Tier {t.tier})."
        )

    if g.wheelchair:
        reasons.append(
            f"[H5] Wheelchair accessible table ({t.wheelchairSlots} slots, step-free route) "
            f"with aisle-side seat #{asgn.seatIndex + 1} and adjacent clearance gap."
        )
    elif g.walker or g.lowMobility:
        reasons.append(
            f"[H5/S5] Low-mobility step-free route: {t.distEntrance}m from entrance, {t.distRestroom}m from restroom."
        )

    party_peers = [m for m in prob.guests if m.partyId == g.partyId and m.id != g.id]
    same_table_peers = [m for m in party_peers if plan.assignments.get(m.id) and plan.assignments[m.id].tableId == t.id]
    if party_peers:
        pname = party.name if party else g.partyId
        reasons.append(
            f"[H2] Seated with {len(same_table_peers)}/{len(party_peers)} other members of '{pname}'."
        )

    for ka in prob.rules.keepApart or []:
        if ka.guestA == g.id or ka.guestB == g.id:
            other_id = ka.guestB if ka.guestA == g.id else ka.guestA
            other_g = guest_map.get(other_id)
            other_asgn = plan.assignments.get(other_id)
            if other_g and other_asgn:
                hd = hops.get((t.id, other_asgn.tableId), 0)
                reasons.append(
                    f"[H3] Separated from {other_g.name} ({other_asgn.tableId}) by {hd} table hops "
                    f"(min {ka.minTableDistance or 2})."
                )

    if party and party.closeness >= 2:
        reasons.append(f"[S3] Closeness {party.closeness}/3: {t.distStage}m from Mandap/Stage.")

    if g.age < 13 or g.infant:
        reasons.append(f"[S6] Placed at seat #{asgn.seatIndex + 1} beside parents.")

    summary = f"{t.name} (Tier {t.tier}, Warmth {t.warmth}/10, Seat #{asgn.seatIndex + 1}) — " + (reasons[0] if reasons else "")
    return GuestExplanation(
        guestId=g.id,
        tableId=t.id,
        seatIndex=asgn.seatIndex,
        summary=summary,
        reasons=reasons,
    )


def explain_all_guests(
    problem: SeatingProblem,
    plan: SeatingPlan,
    derived_tables: List[TableDerived] | None = None,
) -> Dict[str, GuestExplanation]:
    tables = derived_tables or derive_tables(normalize_problem_guests(problem))
    return {
        gid: explain_guest(problem, plan, gid, derived_tables=tables)
        for gid in plan.assignments
    }
