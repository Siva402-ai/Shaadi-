from __future__ import annotations

import subprocess
import sys
from pathlib import Path

from seating_core.generated_models import SeatingPlan, SeatingProblem


def test_generated_schemas_in_sync() -> None:
    root = Path(__file__).resolve().parents[3]
    proc = subprocess.run(
        [sys.executable, str(root / "schema" / "generate.py"), "--check"],
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0, proc.stderr or proc.stdout


def test_problem_and_plan_roundtrip() -> None:
    problem = SeatingProblem(
        eventId="evt-0",
        eventName="Phase 0 Test Shaadi",
        venue={
            "widthMeters": 30.0,
            "heightMeters": 24.0,
            "tables": [{"id": "T1", "name": "Table 1", "capacity": 10, "x": 10.0, "y": 10.0}],
            "features": [{"id": "H1", "name": "Heater 1", "kind": "heater", "x": 10.0, "y": 9.0}],
        },
        parties=[{"id": "P1", "name": "Kapoor Elders", "side": "bride", "closeness": 3}],
        guests=[{"id": "G1", "partyId": "P1", "name": "Dada Kapoor", "age": 80, "coldSensitive": True}],
        rules={"keepApart": [], "mustSitTogether": [], "pins": [], "closedTables": []},
    )
    dumped = problem.model_dump_json()
    reloaded = SeatingProblem.model_validate_json(dumped)
    assert reloaded.eventId == "evt-0"

    plan = SeatingPlan(
        planId="plan-0",
        versionNumber=1,
        source="SOLVE",
        engine="CpSatEngine",
        status="OPTIMAL",
        assignments={"G1": {"tableId": "T1", "seatIndex": 0}},
        scoreBreakdown={
            "hardNeedMargin": 1.0,
            "minNormalizedWarmth": 0.9,
            "warmthGini": 0.05,
            "needWeightedWarmth": 90.0,
            "slackRatio": 0.9,
            "tierABSlackCoverage": 1.0,
            "splitCount": 0,
            "softTotal": 95.0,
        },
        violations=[],
    )
    assert plan.assignments["G1"].tableId == "T1"
