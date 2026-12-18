from __future__ import annotations

import json


# Standard AWS us-east-1 indicative on-demand pricing
LAMBDA_GB_SEC_USD = 0.0000166667
LAMBDA_REQ_USD = 0.0000002
SFN_STATE_TRANSITION_USD = 0.000025
S3_PUT_USD = 0.000005
S3_GET_USD = 0.0000004
DDB_WRU_USD = 0.00000125


def estimate_costs(
    solver_memory_mb: int = 6144,
    avg_solve_seconds: float = 16.0,
    num_profiles_parallel: int = 3,
) -> dict:
    gb = solver_memory_mb / 1024.0
    # SolveWorkflow: 3 parallel 6144MB solver runs + 4 helper 1024MB calls (~1.5s each)
    solver_compute = num_profiles_parallel * gb * avg_solve_seconds * LAMBDA_GB_SEC_USD
    helper_compute = 4 * 1.0 * 1.5 * LAMBDA_GB_SEC_USD
    sfn_solve_transitions = 12 * SFN_STATE_TRANSITION_USD
    s3_sfn_io = 6 * S3_PUT_USD + 8 * S3_GET_USD + 10 * DDB_WRU_USD
    solve_total = solver_compute + helper_compute + sfn_solve_transitions + s3_sfn_io

    # LateRsvpRepairWorkflow (typical L0/L1, 1 solver call avg 2.0s + 3 helpers)
    repair_compute = (1 * gb * 2.0 + 3 * 1.0 * 0.6) * LAMBDA_GB_SEC_USD
    sfn_repair_transitions = 8 * SFN_STATE_TRANSITION_USD
    repair_total = repair_compute + sfn_repair_transitions + (3 * S3_PUT_USD + 4 * S3_GET_USD + 8 * DDB_WRU_USD)

    return {
        "assumptions": {
            "solverMemoryMB": solver_memory_mb,
            "vcpuNote": "AWS Lambda allocates ~1 vCPU per 1,769 MB; 6,144 MB provides ~3.47 vCPUs to saturate 4 OR-Tools CP-SAT workers.",
            "avgSolveSecondsPerProfile": avg_solve_seconds,
            "parallelProfiles": num_profiles_parallel,
        },
        "estimatedSolveCostUSD": round(solve_total, 5),
        "estimatedRepairCostUSD": round(repair_total, 5),
        "estimatedWeddingWeek50RepairsPlus5SolvesUSD": round(5 * solve_total + 50 * repair_total, 4),
    }


if __name__ == "__main__":
    print(json.dumps(estimate_costs(), indent=2))
