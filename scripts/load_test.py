from __future__ import annotations

import json
from pathlib import Path
import sys
import time

ROOT = Path(__file__).resolve().parent.parent
SEATING_CORE = ROOT / "services" / "seating_core"
for p in (SEATING_CORE, ROOT):
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))

from scripts.seed import build_late_rsvp_fixtures, build_seed_problem
from seating_core.engines import CpSatEngine
from seating_core.repair import repair


def run_load_benchmark() -> dict:
    problem = build_seed_problem()
    profiles = ["balanced", "comfort_first", "family_cohesion_first"]
    solve_times = []
    base_plan = None

    for prof in profiles:
        t0 = time.perf_counter()
        plan = CpSatEngine().solve(problem.model_copy(update={"weightProfile": prof}), time_budget_s=25.0)
        dt = round(time.perf_counter() - t0, 3)
        hard_v = [v for v in plan.violations if v.severity == "HARD"]
        assert not hard_v, f"Profile {prof} produced hard violations: {hard_v}"
        solve_times.append(dt)
        if prof == "balanced":
            base_plan = plan

    assert base_plan is not None
    fixtures = build_late_rsvp_fixtures(problem)

    t_l0 = time.perf_counter()
    p_l0 = repair(problem, base_plan, fixtures["a"])
    l0_s = round(time.perf_counter() - t_l0, 3)
    assert p_l0.diff["levelUsed"] == "L0"
    assert [v for v in p_l0.violations if v.severity == "HARD"] == []

    t_l1 = time.perf_counter()
    p_l1 = repair(problem, base_plan, fixtures["b"])
    l1_s = round(time.perf_counter() - t_l1, 3)
    assert [v for v in p_l1.violations if v.severity == "HARD"] == []

    p95 = max(solve_times)
    report = {
        "guests": len(problem.guests),
        "tables": len(problem.venue.tables),
        "initialSolveSecondsByProfile": dict(zip(profiles, solve_times)),
        "initialSolveP95Seconds": p95,
        "l0RepairSeconds": l0_s,
        "l1RepairSeconds": l1_s,
        "slaPassed": (p95 <= 60.0 and l0_s <= 2.0 and l1_s <= 15.0),
    }
    return report


if __name__ == "__main__":
    out = run_load_benchmark()
    print(json.dumps(out, indent=2))
    raise SystemExit(0 if out["slaPassed"] else 1)
