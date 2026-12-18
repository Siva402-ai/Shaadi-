from __future__ import annotations

from pathlib import Path
import sys

from hypothesis import HealthCheck, given, settings, strategies as st

ROOT = Path(__file__).resolve().parents[3]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.seed import build_late_rsvp_fixtures, build_seed_problem
from seating_core.cli import main as cli_main
from seating_core.engines import CpSatEngine, LocalSearchEngine
from seating_core.explainer import explain_guest
from seating_core.generated_models import (
    Guest,
    KeepApartRule,
    Party,
    RuleSet,
    RsvpChange,
    SeatingProblem,
    TableRaw,
    Venue,
    VenueFeature,
)
from seating_core.geometry import compute_table_hop_distances, derive_tables
from seating_core.repair import repair
from seating_core.validator import validate_plan


def test_seed_400_cpsat_zero_violations_and_fairness() -> None:
    problem = build_seed_problem()
    assert len(problem.venue.tables) == 46
    assert sum(t.capacity for t in problem.venue.tables) == 444
    assert len(problem.guests) == 400

    plan = CpSatEngine().solve(problem, time_budget_s=30.0)
    assert plan.status in ("OPTIMAL", "FEASIBLE")
    assert plan.wallTimeSeconds <= 60.0

    hard_v = [v for v in plan.violations if v.severity == "HARD"]
    assert hard_v == [], f"Unexpected hard violations: {hard_v}"

    # Verify independent validator agrees
    assert validate_plan(problem, plan) == []

    # Verify two uncles apart >= 2 table hops
    tables = derive_tables(problem)
    hops = compute_table_hop_distances(tables)
    ka_uncles = next(r for r in problem.rules.keepApart if r.id == "ka_uncles")
    t_a = plan.assignments[ka_uncles.guestA].tableId
    t_b = plan.assignments[ka_uncles.guestB].tableId
    assert hops[(t_a, t_b)] >= 2

    # Fairness metrics populated
    assert 0.0 < plan.scoreBreakdown.minNormalizedWarmth <= 1.0
    assert 0.0 <= plan.scoreBreakdown.warmthGini <= 1.0
    assert plan.scoreBreakdown.slackRatio >= 0.05

    # Explainer produces template-driven reasoning
    exp = explain_guest(problem, plan, ka_uncles.guestA, derived_tables=tables)
    assert "[H3]" in " ".join(exp.reasons)


def test_local_search_engine_solves_small_instance() -> None:
    prob = build_seed_problem()
    # Small 30-guest slice across 6 tables for quick local search verification
    small = SeatingProblem(
        eventId="small-ls",
        eventName="Small LS Test",
        venue=Venue(
            widthMeters=20.0,
            heightMeters=16.0,
            tables=prob.venue.tables[:6],
            features=prob.venue.features,
        ),
        parties=prob.parties[:8],
        guests=[g for g in prob.guests if g.partyId in {p.id for p in prob.parties[:8]}],
        rules=RuleSet(
            keepApart=[ka for ka in prob.rules.keepApart if ka.id == "ka_uncles"],
            pins=[p for p in prob.rules.pins if p.tableId in {t.id for t in prob.venue.tables[:6]}],
        ),
    )
    plan = LocalSearchEngine(steps=1200).solve(small, time_budget_s=5.0)
    assert plan.status == "LOCAL_SEARCH"
    assert [v for v in plan.violations if v.severity == "HARD"] == []


def test_late_rsvp_fixtures_a_through_e() -> None:
    problem = build_seed_problem()
    base_plan = CpSatEngine().solve(problem, time_budget_s=20.0)
    assert [v for v in base_plan.violations if v.severity == "HARD"] == []

    fixtures = build_late_rsvp_fixtures(problem)

    # (a) Family of 4, no special needs -> L0 insertion, 0 existing guests moved
    plan_a = repair(problem, base_plan, fixtures["a"])
    assert plan_a.status in ("OPTIMAL", "FEASIBLE")
    assert [v for v in plan_a.violations if v.severity == "HARD"] == []
    assert plan_a.diff["levelUsed"] == "L0"
    assert plan_a.wallTimeSeconds <= 5.0
    relocated_a = [m for m in plan_a.diff["moves"] if m["fromTableId"] is not None]
    assert len(relocated_a) == 0

    # (b) Family of 9 with 2 elders -> <= 1 existing party moved
    plan_b = repair(problem, base_plan, fixtures["b"])
    assert plan_b.status in ("OPTIMAL", "FEASIBLE")
    assert [v for v in plan_b.violations if v.severity == "HARD"] == []
    relocated_parties_b = {m["partyId"] for m in plan_b.diff["moves"] if m["fromTableId"] is not None}
    assert len(relocated_parties_b) <= 1

    # (c) Wheelchair user added to existing party
    plan_c = repair(problem, base_plan, fixtures["c"])
    assert plan_c.status in ("OPTIMAL", "FEASIBLE")
    assert [v for v in plan_c.violations if v.severity == "HARD"] == []

    # (d) Cancellation of ~12
    plan_d = repair(problem, base_plan, fixtures["d"])
    assert plan_d.status in ("OPTIMAL", "FEASIBLE")
    assert [v for v in plan_d.violations if v.severity == "HARD"] == []

    # (e) +30 guests -> triggers infeasibility diagnosis with >= 2 suggestions
    plan_e = repair(problem, base_plan, fixtures["e"])
    assert plan_e.status == "INFEASIBLE"
    assert plan_e.diagnosis is not None
    assert len(plan_e.diagnosis["summary"]) > 10
    assert len(plan_e.diagnosis["suggestions"]) >= 2


@settings(max_examples=12, deadline=None, suppress_health_check=[HealthCheck.too_slow])
@given(
    n_parties=st.integers(min_value=3, max_value=8),
    has_elder=st.booleans(),
    has_wc=st.booleans(),
    add_keep_apart=st.booleans(),
)
def test_property_solver_and_repair_never_violate_hard_constraints(
    n_parties: int,
    has_elder: bool,
    has_wc: bool,
    add_keep_apart: bool,
) -> None:
    tables = [
        TableRaw(
            id=f"T{i + 1}",
            name=f"Table {i + 1}",
            capacity=8,
            x=6.0 + (i % 4) * 5.5,
            y=6.0 + (i // 4) * 5.5,
            clearanceMeters=1.8,
            onStepFreeRoute=True,
            wheelchairSlots=2,
        )
        for i in range(8)
    ]
    features = [
        VenueFeature(id="h1", name="Heater", kind="heater", x=12.0, y=8.5),
        VenueFeature(id="st", name="Stage", kind="stage", x=12.0, y=1.5),
        VenueFeature(id="rr", name="Restroom", kind="restroom", x=6.0, y=9.0),
        VenueFeature(id="dr", name="Door", kind="door", x=14.0, y=22.0, isOpen=True),
    ]
    parties = [
        Party(id=f"P{i}", name=f"Party {i}", side="bride" if i % 2 == 0 else "groom", closeness=i % 3)
        for i in range(n_parties)
    ]
    guests = []
    for i in range(n_parties):
        for m in range(2):
            gid = f"G{i}_{m}"
            guests.append(
                Guest(
                    id=gid,
                    partyId=f"P{i}",
                    name=f"Guest {gid}",
                    age=76 if (has_elder and i == 0 and m == 0) else 34,
                    wheelchair=(has_wc and i == 1 and m == 0),
                )
            )
    ka = []
    if add_keep_apart and n_parties >= 2:
        ka.append(KeepApartRule(id="ka_rand", guestA="G0_0", guestB="G1_0", minTableDistance=2))

    prob = SeatingProblem(
        eventId="prop",
        eventName="Property Test",
        venue=Venue(widthMeters=26.0, heightMeters=24.0, tables=tables, features=features),
        parties=parties,
        guests=guests,
        rules=RuleSet(keepApart=ka),
        warmthFloor=5.0,
    )
    plan = CpSatEngine().solve(prob, time_budget_s=6.0)
    if plan.status != "INFEASIBLE":
        assert validate_plan(prob, plan) == []
        # Repair with a 2-person late addition must also pass validator
        repaired = repair(
            prob,
            plan,
            [
                RsvpChange(
                    changeId="prop_add",
                    changeType="ADD_PARTY",
                    newParty={"id": "P_ADD", "name": "Late", "side": "both", "closeness": 1},
                    newGuests=[{"id": "G_ADD_0", "partyId": "P_ADD", "name": "Late 0", "age": 30}],
                )
            ],
        )
        if repaired.status != "INFEASIBLE":
            after = prob.model_copy(
                update={
                    "parties": prob.parties + [Party(id="P_ADD", name="Late", side="both", closeness=1)],
                    "guests": prob.guests + [Guest(id="G_ADD_0", partyId="P_ADD", name="Late 0", age=30)],
                }
            )
            assert validate_plan(after, repaired) == []


def test_cli_solve_seed() -> None:
    rc = cli_main(["solve", "--seed"])
    assert rc == 0
