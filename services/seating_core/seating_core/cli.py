from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys

from .engines import CpSatEngine, LocalSearchEngine
from .generated_models import RsvpChange, SeatingPlan, SeatingProblem
from .geometry import derive_tables
from .repair import repair
from .validator import validate_plan


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="shaadi-cli", description="Shaadi Seating Solver CLI")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_solve = sub.add_parser("solve", help="Solve a SeatingProblem JSON file or built-in seed")
    p_solve.add_argument("--problem", type=str, help="Path to problem JSON")
    p_solve.add_argument("--seed", action="store_true", help="Solve deterministic 400-guest seed")
    p_solve.add_argument("--engine", choices=["cpsat", "local_search"], default="cpsat")
    p_solve.add_argument("--out", type=str, help="Write output plan JSON")

    p_val = sub.add_parser("validate", help="Validate a plan JSON against a problem JSON")
    p_val.add_argument("--problem", required=True, type=str)
    p_val.add_argument("--plan", required=True, type=str)

    p_rep = sub.add_parser("repair", help="Repair a base plan with an RSVP change JSON")
    p_rep.add_argument("--problem", required=True, type=str)
    p_rep.add_argument("--plan", required=True, type=str)
    p_rep.add_argument("--change", required=True, type=str)
    p_rep.add_argument("--level", choices=["L0", "L1", "L2", "L3"], default=None)
    p_rep.add_argument("--out", type=str)

    args = parser.parse_args(argv)

    if args.cmd == "solve":
        if args.seed:
            root = Path(__file__).resolve().parents[3]
            sys.path.insert(0, str(root))
            from scripts.seed import build_seed_problem

            problem = build_seed_problem()
        elif args.problem:
            problem = SeatingProblem.model_validate_json(Path(args.problem).read_text(encoding="utf-8"))
        else:
            parser.error("Provide --problem PATH or --seed")
            return 2

        eng = CpSatEngine() if args.engine == "cpsat" else LocalSearchEngine()
        plan = eng.solve(problem)
        payload = plan.model_dump_json(indent=2)
        if args.out:
            Path(args.out).write_text(payload, encoding="utf-8")
        print(
            f"Solved ({plan.engine}): status={plan.status}, wall={plan.wallTimeSeconds}s, "
            f"hardViolations={len([v for v in plan.violations if v.severity == 'HARD'])}, "
            f"minWarmth={plan.scoreBreakdown.minNormalizedWarmth}, gini={plan.scoreBreakdown.warmthGini}"
        )
        return 0 if plan.status != "INFEASIBLE" else 1

    if args.cmd == "validate":
        problem = SeatingProblem.model_validate_json(Path(args.problem).read_text(encoding="utf-8"))
        plan = SeatingPlan.model_validate_json(Path(args.plan).read_text(encoding="utf-8"))
        violations = validate_plan(problem, plan, derived_tables=derive_tables(problem))
        print(json.dumps([v.model_dump() for v in violations], indent=2))
        return 0 if not [v for v in violations if v.severity == "HARD"] else 1

    if args.cmd == "repair":
        problem = SeatingProblem.model_validate_json(Path(args.problem).read_text(encoding="utf-8"))
        plan = SeatingPlan.model_validate_json(Path(args.plan).read_text(encoding="utf-8"))
        raw_ch = json.loads(Path(args.change).read_text(encoding="utf-8"))
        changes = [RsvpChange(**raw_ch)] if isinstance(raw_ch, dict) else [RsvpChange(**c) for c in raw_ch]
        repaired = repair(problem, plan, changes, level=args.level)
        if args.out:
            Path(args.out).write_text(repaired.model_dump_json(indent=2), encoding="utf-8")
        print(
            f"Repaired: status={repaired.status}, diff={json.dumps(repaired.diff)}"
        )
        return 0 if repaired.status != "INFEASIBLE" else 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
