from __future__ import annotations

from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[3]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.seed import build_late_rsvp_fixtures, build_seed_problem
from seating_core.lambda_handlers import (
    apply_relaxations_handler,
    apply_rsvp_change_handler,
    build_problem_handler,
    diagnose_infeasibility_handler,
    pick_best_handler,
    repair_step_handler,
    solve_strategy_handler,
    validate_event_handler,
)


def test_s3_pointer_solve_workflow_handlers_end_to_end(tmp_path, monkeypatch, capsys) -> None:
    monkeypatch.setenv("LOCAL_S3_DIR", str(tmp_path))
    bucket = "test-bucket"
    run_id = "run-001"

    prob = build_seed_problem()
    raw_key = f"runs/{prob.eventId}/{run_id}/raw.json"
    raw_path = tmp_path / bucket / raw_key
    raw_path.parent.mkdir(parents=True, exist_ok=True)
    raw_path.write_text(prob.model_dump_json(), encoding="utf-8")

    val = validate_event_handler({"s3Bucket": bucket, "rawProblemKey": raw_key})
    assert val["valid"] is True

    built = build_problem_handler({"s3Bucket": bucket, "rawProblemKey": raw_key, "runId": run_id})
    assert built["problemKey"].endswith("problem.json")

    cand = solve_strategy_handler(
        {
            "s3Bucket": bucket,
            "problemKey": built["problemKey"],
            "runId": run_id,
            "profile": "balanced",
            "timeBudgetSeconds": 18.0,
        }
    )
    assert cand["feasible"] is True

    picked = pick_best_handler(
        {
            "s3Bucket": bucket,
            "problemKey": built["problemKey"],
            "candidates": [cand],
        }
    )
    assert picked["feasible"] is True
    assert picked["winningProfile"] == "balanced"

    # Verify EMF metric log contains IDs only and zero guest names
    out = capsys.readouterr().out
    assert "ShaadiSeatingSolver" in out
    assert "SolverWallTimeSeconds" in out
    assert "Rajeshwari Kapoor" not in out


def test_s3_pointer_repair_and_infeasibility_relaxation_handlers(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("LOCAL_S3_DIR", str(tmp_path))
    bucket = "test-bucket"
    run_id = "run-002"

    prob = build_seed_problem()
    raw_key = f"runs/{prob.eventId}/{run_id}/problem.json"
    p = tmp_path / bucket / raw_key
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(prob.model_dump_json(), encoding="utf-8")

    base = solve_strategy_handler(
        {"s3Bucket": bucket, "problemKey": raw_key, "runId": run_id, "profile": "balanced", "timeBudgetSeconds": 18.0}
    )
    fixtures = build_late_rsvp_fixtures(prob)

    # Fixture (a) -> L0 valid
    step_a = repair_step_handler(
        {
            "s3Bucket": bucket,
            "preChangeProblemKey": raw_key,
            "basePlanKey": base["planKey"],
            "changes": [c.model_dump() for c in fixtures["a"]],
            "levelIndex": 0,
            "runId": run_id,
        }
    )
    assert step_a["valid"] is True
    assert step_a["levelUsed"] == "L0"
    assert step_a["movedPartyCount"] == 0  # a newly inserted party is not moved

    # Fixture (e) -> diagnose + relax
    applied_e = apply_rsvp_change_handler(
        {
            "s3Bucket": bucket,
            "problemKey": raw_key,
            "basePlanKey": base["planKey"],
            "changes": [c.model_dump() for c in fixtures["e"]],
            "runId": run_id,
        }
    )
    diag = diagnose_infeasibility_handler({"s3Bucket": bucket, "problemKey": applied_e["problemKey"], "runId": run_id})
    assert len(diag["diagnosis"]["suggestions"]) >= 2

    relaxed = apply_relaxations_handler(
        {
            "s3Bucket": bucket,
            "problemKey": applied_e["problemKey"],
            "runId": run_id,
            "relaxation": {"kind": "ADD_BACKUP_CAPACITY", "params": {"extraSeats": 40}},
        }
    )
    assert relaxed["problemKey"].endswith("problem_relaxed.json")
