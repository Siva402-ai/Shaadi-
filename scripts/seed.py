from __future__ import annotations

import math
import random
from typing import Dict, List

from seating_core.generated_models import (
    Guest,
    KeepApartRule,
    Party,
    PinRule,
    RoutePolyline,
    RsvpChange,
    RuleSet,
    SeatingProblem,
    TableRaw,
    Venue,
    VenueFeature,
)


def build_seed_problem() -> SeatingProblem:
    """
    Deterministic 400-guest, 46-table (38x10 + 8x8 = 444 seats) Winter Shaadi seed.
    Hall: 30m x 24m with 2 open entrance doors, 3 windows, 1 tent flap, 6 heaters,
    stage, ramp, restroom, and kitchen pass.
    """
    features: List[VenueFeature] = [
        VenueFeature(id="f_stage", name="Mandap & Main Stage", kind="stage", x=15.0, y=2.0, width=9.0, height=2.4),
        VenueFeature(id="f_door_w", name="Entrance Door West", kind="door", x=11.0, y=23.6, width=2.4, height=0.8, isOpen=True),
        VenueFeature(id="f_door_e", name="Entrance Door East", kind="door", x=19.0, y=23.6, width=2.4, height=0.8, isOpen=True),
        VenueFeature(id="f_win_nw", name="North-West Window", kind="window", x=0.6, y=7.0, width=0.6, height=4.0, isOpen=True),
        VenueFeature(id="f_win_sw", name="South-West Window", kind="window", x=0.6, y=17.0, width=0.6, height=4.0, isOpen=True),
        VenueFeature(id="f_win_ne", name="North-East Window", kind="window", x=29.4, y=7.5, width=0.6, height=4.0, isOpen=True),
        VenueFeature(id="f_flap_e", name="East Courtyard Tent Flap", kind="tentFlap", x=29.4, y=16.5, width=0.8, height=4.5, isOpen=True),
        VenueFeature(id="f_heater_1", name="Heater NW", kind="heater", x=8.2, y=7.0, width=1.0, height=1.0),
        VenueFeature(id="f_heater_2", name="Heater NE", kind="heater", x=21.8, y=7.0, width=1.0, height=1.0),
        VenueFeature(id="f_heater_3", name="Heater Center W", kind="heater", x=9.5, y=12.0, width=1.0, height=1.0),
        VenueFeature(id="f_heater_4", name="Heater Center E", kind="heater", x=20.5, y=12.0, width=1.0, height=1.0),
        VenueFeature(id="f_heater_5", name="Heater Hearth W", kind="heater", x=10.5, y=16.2, width=1.0, height=1.0),
        VenueFeature(id="f_heater_6", name="Heater Hearth E", kind="heater", x=19.5, y=16.2, width=1.0, height=1.0),
        VenueFeature(id="f_restroom", name="Accessible Restroom", kind="restroom", x=6.2, y=13.0, width=2.4, height=2.0),
        VenueFeature(id="f_ramp", name="Step-Free Entrance Ramp", kind="ramp", x=15.0, y=22.4, width=3.0, height=1.6),
        VenueFeature(id="f_kitchen", name="Kitchen Pass", kind="kitchenPass", x=27.5, y=2.5, width=3.0, height=1.8),
    ]

    tables: List[TableRaw] = []
    # 46 tables in a clean 30x24 grid:
    # 38 tables of capacity 10 + 8 tables of capacity 8 = 444 seats
    xs = [3.8, 7.2, 10.6, 14.0, 17.4, 20.8, 24.2, 27.2]
    ys = [4.8, 8.2, 11.6, 15.0, 18.2, 21.0]
    t_num = 1
    for r_idx, y in enumerate(ys):
        for c_idx, x in enumerate(xs):
            if t_num > 46:
                break
            cap = 8 if t_num > 38 else 10
            # Keep perimeter tables non-step-free or tighter on corners so accessibility constraint has real contrast
            is_corner_tight = (r_idx == 5 and c_idx in (0, 7))
            tables.append(
                TableRaw(
                    id=f"T{t_num:02d}",
                    name=f"Table {t_num:02d}",
                    capacity=cap,
                    x=x,
                    y=y,
                    shape="round",
                    closed=False,
                    clearanceMeters=1.25 if is_corner_tight else 1.75,
                    onStepFreeRoute=not is_corner_tight,
                    wheelchairSlots=0 if is_corner_tight else 2,
                )
            )
            t_num += 1

    venue = Venue(
        widthMeters=30.0,
        heightMeters=24.0,
        tables=tables,
        features=features,
        stepFreeRoutes=[
            RoutePolyline(
                id="r_main",
                name="Main Step-Free Spine",
                points=[{"x": 15.0, "y": 23.0}, {"x": 15.0, "y": 13.0}, {"x": 6.2, "y": 13.0}, {"x": 15.0, "y": 4.8}],
                widthMeters=1.8,
            )
        ],
        aisles=[
            RoutePolyline(
                id="a_west",
                name="West Service Aisle",
                points=[{"x": 7.2, "y": 4.8}, {"x": 7.2, "y": 21.0}],
                widthMeters=1.5,
            ),
            RoutePolyline(
                id="a_east",
                name="East Service Aisle",
                points=[{"x": 20.8, "y": 4.8}, {"x": 20.8, "y": 21.0}],
                widthMeters=1.5,
            ),
        ],
    )

    rng = random.Random(20261218)
    parties: List[Party] = []
    guests: List[Guest] = []
    keep_apart: List[KeepApartRule] = []
    pins: List[PinRule] = []

    g_seq = 1

    def add_guest(
        pid: str,
        name: str,
        age: int,
        wc: bool = False,
        walker: bool = False,
        low_mob: bool = False,
        infant: bool = False,
        restroom: bool = False,
        is_parent: bool = False,
        pinned: str | None = None,
    ) -> str:
        nonlocal g_seq
        gid = f"G{g_seq:03d}"
        g_seq += 1
        guests.append(
            Guest(
                id=gid,
                partyId=pid,
                name=name,
                age=age,
                wheelchair=wc,
                walker=walker,
                lowMobility=low_mob,
                infant=infant,
                coldSensitive=(age >= 70 or age < 3 or infant),
                needsRestroomAccess=restroom or (age >= 70),
                isParent=is_parent,
                meal="KIDS" if age < 12 else rng.choice(["VEG", "VEG", "JAIN", "NON_VEG", "VEGAN"]),
                pinnedTable=pinned,
            )
        )
        return gid

    # 1. Head-table VIPs (2 parties of 3 = 6 VIPs pinned to T04 & T05 right in front of stage)
    parties.append(Party(id="P001", name="Bride Parents & Sister", side="bride", closeness=3, keepTogether=True, maxSplit=1))
    for k, nm in enumerate(["Rajeshwari Kapoor (VIP)", "Arvind Kapoor (VIP)", "Rhea Kapoor (VIP)"]):
        gid = add_guest("P001", nm, 55 - k * 10, pinned="T04")
        pins.append(PinRule(id=f"pin_{gid}", guestId=gid, tableId="T04", reason="Bride head table VIP"))

    parties.append(Party(id="P002", name="Groom Parents & Brother", side="groom", closeness=3, keepTogether=True, maxSplit=1))
    for k, nm in enumerate(["Harpreet Malhotra (VIP)", "Devinder Malhotra (VIP)", "Rohan Malhotra (VIP)"]):
        gid = add_guest("P002", nm, 56 - k * 10, pinned="T05")
        pins.append(PinRule(id=f"pin_{gid}", guestId=gid, tableId="T05", reason="Groom head table VIP"))

    # 2. Two rival uncles in separate parties (Keep-apart minTableDistance=2)
    parties.append(Party(id="P003", name="Uncle Ramesh Household", side="bride", closeness=2, keepTogether=True, maxSplit=1))
    ramesh_id = add_guest("P003", "Uncle Ramesh Kapoor", 56, is_parent=True)
    add_guest("P003", "Aunty Sunita Kapoor", 53, is_parent=True)
    add_guest("P003", "Kabir Kapoor", 19)

    parties.append(Party(id="P004", name="Uncle Suresh Household", side="bride", closeness=2, keepTogether=True, maxSplit=1))
    suresh_id = add_guest("P004", "Uncle Suresh Verma", 58, is_parent=True)
    add_guest("P004", "Aunty Meera Verma", 54, is_parent=True)
    add_guest("P004", "Diya Verma", 16)

    keep_apart.append(
        KeepApartRule(
            id="ka_uncles",
            guestA=ramesh_id,
            guestB=suresh_id,
            minTableDistance=2,
            reason="Two uncles must never share a table or neighboring tables",
        )
    )

    # 3. 3 additional keep-apart pairs across parties
    ka_anchors: List[str] = []
    for k in range(6):
        pid = f"P{5 + k:03d}"
        parties.append(Party(id=pid, name=f"Extended Clan {k + 1}", side="bride" if k % 2 == 0 else "groom", closeness=2, keepTogether=True))
        gid = add_guest(pid, f"Clan Lead {k + 1}", 48 + k)
        add_guest(pid, f"Clan Spouse {k + 1}", 45 + k)
        add_guest(pid, f"Clan Youth {k + 1}", 21 + k)
        ka_anchors.append(gid)
    for idx in range(0, 6, 2):
        keep_apart.append(
            KeepApartRule(
                id=f"ka_extra_{idx // 2 + 1}",
                guestA=ka_anchors[idx],
                guestB=ka_anchors[idx + 1],
                minTableDistance=2,
                reason="Historical family separation preference",
            )
        )

    # 4. Grandparent & Elderly parties (18 guests aged 70+, including 7 wheelchair users & 12 walker/low-mobility)
    elders_placed = 0
    wc_placed = 0
    mob_placed = 0
    p_idx = 11
    while elders_placed < 18:
        pid = f"P{p_idx:03d}"
        p_idx += 1
        parties.append(Party(id=pid, name=f"Grandparents & Elders {pid}", side="bride" if p_idx % 2 == 0 else "groom", closeness=3, keepTogether=True))
        # Pair of elders + optional caregiver
        for m in range(2):
            if elders_placed >= 18:
                break
            is_wc = wc_placed < 7 and m == 0
            is_mob = (not is_wc) and mob_placed < 12
            if is_wc:
                wc_placed += 1
            elif is_mob:
                mob_placed += 1
            age = rng.randint(72, 85)
            add_guest(pid, f"Elder {elders_placed + 1}", age, wc=is_wc, walker=is_mob, low_mob=is_mob, restroom=True)
            elders_placed += 1
        add_guest(pid, f"Elder Caregiver {pid}", 44)

    # Top up remaining wheelchair / walker / infant quotas into family parties until 7 wc, 12 mob, 15 infants
    infants_placed = 0
    while infants_placed < 15 or wc_placed < 7 or mob_placed < 12:
        pid = f"P{p_idx:03d}"
        p_idx += 1
        side = "bride" if p_idx % 2 == 0 else "groom"
        parties.append(Party(id=pid, name=f"Young Family {pid}", side=side, closeness=rng.randint(1, 3), keepTogether=True))
        add_guest(pid, f"Parent A {pid}", rng.randint(30, 42), is_parent=True)
        add_guest(pid, f"Parent B {pid}", rng.randint(29, 41), is_parent=True)
        if infants_placed < 15:
            add_guest(pid, f"Infant {infants_placed + 1}", rng.choice([1, 2]), infant=True)
            infants_placed += 1
        if wc_placed < 7:
            add_guest(pid, f"Wheelchair Guest {wc_placed + 1}", 50, wc=True, restroom=True)
            wc_placed += 1
        elif mob_placed < 12:
            add_guest(pid, f"Low-Mobility Guest {mob_placed + 1}", 66, low_mob=True, restroom=True)
            mob_placed += 1

    # 5. Fill remaining guests up to exactly 400 across ~110 total parties
    while len(guests) < 400:
        pid = f"P{p_idx:03d}"
        p_idx += 1
        remaining = 400 - len(guests)
        if len(parties) < 108 and remaining > 4:
            sz = min(remaining, rng.choice([3, 4, 4, 5]))
        else:
            sz = min(remaining, rng.choice([2, 3, 4]))
        side = rng.choice(["bride", "groom", "both"])
        parties.append(
            Party(
                id=pid,
                name=f"Family & Friends {pid}",
                side=side,
                closeness=rng.randint(0, 2),
                keepTogether=True,
                maxSplit=2,
            )
        )
        for m in range(sz):
            age = rng.randint(20, 62)
            add_guest(pid, f"Guest {g_seq:03d}", age, is_parent=(m == 0 and sz >= 3))

    assert len(guests) == 400, f"Expected 400 guests, got {len(guests)}"

    return SeatingProblem(
        eventId="seed-shaadi-400",
        eventName="Kapoor & Malhotra Winter Shaadi (400 Guests / 46 Tables)",
        venue=venue,
        parties=parties,
        guests=guests,
        rules=RuleSet(
            keepApart=keep_apart,
            mustSitTogether=[],
            pins=pins,
            closedTables=[],
        ),
        weightProfile="balanced",
        timeBudgetSeconds=45.0,
        warmthFloor=6.0,
        draughtRadiusMeters=5.0,
        maxWalkMeters=18.0,
        adjacentDistanceMeters=5.2,
    )


def build_late_rsvp_fixtures(problem: SeatingProblem) -> Dict[str, List[RsvpChange]]:
    """Build deterministic Late-RSVP fixtures (a) through (e) against the seed problem."""
    non_wc_party = next(
        p.id for p in problem.parties
        if not any(g.wheelchair or g.coldSensitive for g in problem.guests if g.partyId == p.id)
    )
    cancel_parties = [
        p.id for p in problem.parties
        if not any(g.pinnedTable for g in problem.guests if g.partyId == p.id)
    ]

    # Pick parties summing to ~12 guests for fixture (d)
    d_changes: List[RsvpChange] = []
    cancelled_count = 0
    for pid in reversed(cancel_parties):
        if cancelled_count >= 12:
            break
        cnt = sum(1 for g in problem.guests if g.partyId == pid)
        d_changes.append(RsvpChange(changeId=f"d_{pid}", changeType="CANCEL_PARTY", partyId=pid, notes="Cancelled travel"))
        cancelled_count += cnt

    # Fixture (e): +30 guests across 6 parties with elders/wheelchair (400 + 30 = 430 -> exceeds capacity/slack/warmth)
    e_changes: List[RsvpChange] = []
    for k in range(6):
        new_pid = f"P_OVER_{k + 1}"
        new_gs = [
            {
                "id": f"G_OVER_{k}_{m}",
                "partyId": new_pid,
                "name": f"Overflow Guest {k}-{m}",
                "age": 78 if m < 2 else 36,
                "wheelchair": (m < 2),
                "coldSensitive": (m < 2),
                "needsRestroomAccess": (m < 2),
            }
            for m in range(5)
        ]
        e_changes.append(
            RsvpChange(
                changeId=f"e_{k}",
                changeType="ADD_PARTY",
                newParty={"id": new_pid, "name": f"Late Bus Party {k + 1}", "side": "bride", "closeness": 2, "keepTogether": True, "maxSplit": 1},
                newGuests=new_gs,
            )
        )

    return {
        # (a) Family of 4, no special needs -> L0 insertion, 0 moves
        "a": [
            RsvpChange(
                changeId="fix_a",
                changeType="ADD_PARTY",
                newParty={"id": "P_FIX_A", "name": "Late Friends (4)", "side": "groom", "closeness": 1, "keepTogether": True, "maxSplit": 1},
                newGuests=[
                    {"id": f"G_FIX_A_{i}", "partyId": "P_FIX_A", "name": f"Late Friend {i + 1}", "age": 30 + i}
                    for i in range(4)
                ],
                notes="Fixture (a): family of 4, no special needs",
            )
        ],
        # (b) Family of 9 with 2 elders (splittable across up to maxSplit=2 adjacent warm tables)
        "b": [
            RsvpChange(
                changeId="fix_b",
                changeType="ADD_PARTY",
                newParty={"id": "P_FIX_B", "name": "Late Joint Family (9)", "side": "bride", "closeness": 3, "keepTogether": False, "maxSplit": 2},
                newGuests=[
                    {
                        "id": f"G_FIX_B_{i}",
                        "partyId": "P_FIX_B",
                        "name": f"Joint Family Elder {i + 1}" if i < 2 else f"Joint Family Member {i + 1}",
                        "age": 76 if i < 2 else 34,
                        "coldSensitive": i < 2,
                        "needsRestroomAccess": i < 2,
                    }
                    for i in range(9)
                ],
                notes="Fixture (b): family of 9 with 2 elders",
            )
        ],
        # (c) Wheelchair user added to existing party
        "c": [
            RsvpChange(
                changeId="fix_c",
                changeType="ADD_WHEELCHAIR",
                partyId=non_wc_party,
                notes="Fixture (c): existing guest needs wheelchair slot",
            )
        ],
        # (d) Cancellation of ~12 guests
        "d": d_changes,
        # (e) +30 guests -> triggers infeasibility diagnosis
        "e": e_changes,
    }
