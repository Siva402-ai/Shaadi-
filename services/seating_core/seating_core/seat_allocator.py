from __future__ import annotations

from collections import defaultdict
from typing import Dict, List, Optional, Tuple

from .generated_models import Assignment, Guest, RuleSet, TableDerived


class SeatAllocator:
    """
    Post-solve concrete seat index allocator.
    - Wheelchair users sit at aisle-side accessible slots with an adjacent clearance gap.
    - Elders (age >= 65) get aisle-facing seats (even indices).
    - Children (age < 13) sit directly beside a parent in their party when present.
    - Couples / mustSitTogether pairs sit adjacent around the table.
    """

    def allocate(
        self,
        tables: List[TableDerived],
        guests: List[Guest],
        table_assignments: Dict[str, str],
        rules: RuleSet,
    ) -> Dict[str, Assignment]:
        table_map = {t.id: t for t in tables}
        guest_map = {g.id: g for g in guests}

        by_table: Dict[str, List[Guest]] = defaultdict(list)
        for g in guests:
            tid = table_assignments.get(g.id)
            if tid:
                by_table[tid].append(g)

        pin_seat_by_guest: Dict[str, Tuple[str, int]] = {
            p.guestId: (p.tableId, p.seatIndex)
            for p in (rules.pins or [])
            if p.seatIndex is not None
        }

        together_peers: Dict[str, List[str]] = defaultdict(list)
        for mst in rules.mustSitTogether or []:
            for gid in mst.guestIds:
                for other in mst.guestIds:
                    if other != gid:
                        together_peers[gid].append(other)

        result: Dict[str, Assignment] = {}

        for tid, t_guests in by_table.items():
            t = table_map.get(tid)
            cap = t.capacity if t else max(10, len(t_guests))
            used_slots: set[int] = set()
            clearance_gaps: set[int] = set()
            assigned_local: Dict[str, int] = {}

            # 1. Explicit pinned seat indices
            for g in t_guests:
                if g.id in pin_seat_by_guest and pin_seat_by_guest[g.id][0] == tid:
                    slot = pin_seat_by_guest[g.id][1] % cap
                    if slot not in used_slots:
                        assigned_local[g.id] = slot
                        used_slots.add(slot)
                        if g.wheelchair:
                            clearance_gaps.add((slot + 1) % cap)

            # Preferred aisle-side wheelchair slots (spread evenly on aisle positions)
            wc_candidates = [0, cap // 2, 2, (cap // 2) + 2]
            aisle_slots = [i for i in range(cap) if i % 2 == 0] + [i for i in range(cap) if i % 2 == 1]

            def next_free(preferred_order: List[int], allow_gap_fallback: bool = True) -> int:
                for idx in preferred_order:
                    if idx not in used_slots and idx not in clearance_gaps:
                        return idx
                if allow_gap_fallback:
                    for idx in range(cap):
                        if idx not in used_slots:
                            return idx
                return 0

            # 2. Wheelchair users first (aisle side + adjacent clearance gap)
            for g in t_guests:
                if g.id in assigned_local or not g.wheelchair:
                    continue
                slot = next_free([i % cap for i in wc_candidates] + aisle_slots)
                assigned_local[g.id] = slot
                used_slots.add(slot)
                gap = (slot + 1) % cap
                if gap not in used_slots:
                    clearance_gaps.add(gap)

            # 3. Elders & mobility-limited on aisle-facing seats
            for g in sorted(t_guests, key=lambda x: -x.age):
                if g.id in assigned_local:
                    continue
                if g.age >= 65 or g.walker or g.lowMobility or g.coldSensitive:
                    slot = next_free(aisle_slots)
                    assigned_local[g.id] = slot
                    used_slots.add(slot)

            # 4. Parents + Children adjacent
            parents_by_party: Dict[str, List[Guest]] = defaultdict(list)
            children_by_party: Dict[str, List[Guest]] = defaultdict(list)
            for g in t_guests:
                if g.isParent:
                    parents_by_party[g.partyId].append(g)
                if g.age < 13 or g.infant:
                    children_by_party[g.partyId].append(g)

            for pid, kids in children_by_party.items():
                parents = parents_by_party.get(pid, [])
                for p in parents:
                    if p.id not in assigned_local:
                        pslot = next_free(list(range(cap)))
                        assigned_local[p.id] = pslot
                        used_slots.add(pslot)
                anchor_slots = [assigned_local[p.id] for p in parents if p.id in assigned_local]
                for kid in kids:
                    if kid.id in assigned_local:
                        continue
                    adj_prefs: List[int] = []
                    for a in anchor_slots:
                        adj_prefs.extend([(a + 1) % cap, (a - 1) % cap])
                    slot = next_free(adj_prefs + list(range(cap)))
                    assigned_local[kid.id] = slot
                    used_slots.add(slot)

            # 5. Couples / mustSitTogether pairs & remaining guests
            for g in t_guests:
                if g.id in assigned_local:
                    continue
                peer_prefs: List[int] = []
                for peer_id in together_peers.get(g.id, []):
                    if peer_id in assigned_local:
                        ps = assigned_local[peer_id]
                        peer_prefs.extend([(ps + 1) % cap, (ps - 1) % cap])
                # Also cluster same-party members adjacently
                for other in t_guests:
                    if other.id != g.id and other.partyId == g.partyId and other.id in assigned_local:
                        ps = assigned_local[other.id]
                        peer_prefs.extend([(ps + 1) % cap, (ps - 1) % cap])
                slot = next_free(peer_prefs + list(range(cap)))
                assigned_local[g.id] = slot
                used_slots.add(slot)

            for g in t_guests:
                result[g.id] = Assignment(tableId=tid, seatIndex=assigned_local[g.id])

        return result
