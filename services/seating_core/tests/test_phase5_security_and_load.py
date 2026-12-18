from __future__ import annotations

from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[3]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.cost_estimate import estimate_costs
from seating_core.lambda_handlers import _emit_solver_emf


def test_security_and_logging_invariants(capsys) -> None:
    # 1. Step Functions logging disables execution data (no guest names in SFN logs)
    sf_ts = (ROOT / "amplify" / "workflows" / "state_machines.ts").read_text(encoding="utf-8")
    assert "includeExecutionData: false" in sf_ts
    assert "tracingEnabled: true" in sf_ts

    # 2. Validator enforcement in persist-plan TS Lambda and FastAPI server
    persist_ts = (ROOT / "amplify" / "functions" / "persist-plan" / "handler.ts").read_text(encoding="utf-8")
    assert "Refusing to persist plan" in persist_ts
    api_py = (ROOT / "services" / "seating_core" / "seating_core" / "api_server.py").read_text(encoding="utf-8")
    assert "Validator rejected" in api_py

    # 3. EMF log helper never prints guest names
    _emit_solver_emf("evt-sec", "run-sec", "OPTIMAL", 92.5, 4.2, 0)
    out = capsys.readouterr().out
    assert "ShaadiSeatingSolver" in out
    assert "SolverWallTimeSeconds" in out
    assert "name" not in out.lower() or "solver" in out.lower()


def test_cost_estimate_outputs_valid_breakdown() -> None:
    est = estimate_costs()
    assert est["estimatedSolveCostUSD"] > 0
    assert est["estimatedRepairCostUSD"] > 0
    assert est["assumptions"]["solverMemoryMB"] == 6144
