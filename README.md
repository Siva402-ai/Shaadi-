# Shaadi Seating Solver

Constraint-aware winter wedding seating optimizer and minimal-disruption late-RSVP repair engine (~400 guests across ~46 tables), built on **AWS Amplify Gen 2**, **AWS Step Functions**, **AWS Lambda (Python 3.12 container + TypeScript glue)**, and **React + TypeScript + Vite**.

> **Positioning:** A seating planner that understands family politics, wheelchair accessibility, and winter venue draught physics — then absorbs last-minute RSVPs without reshuffling the wedding.

---

## Architecture & Tech Stack

| Layer | Technology | Responsibility |
| --- | --- | --- |
| **Frontend** | React, TypeScript, Vite, Amplify UI, `@dnd-kit/core` | Interactive SVG venue editor, rule builder (with optional Bedrock NL parsing), heat-shaded floor plan, drag-and-drop with keyboard sensors & instant violation feedback, late-RSVP diff approval drawer, exports (PDF, CSV, table cards) |
| **Auth, API, Storage** | AWS Amplify Gen 2 (`Cognito`, `AppSync`, `DynamoDB`, `S3`) | `Planner` and `FamilyViewer` groups, GraphQL models + custom mutations, private artifact bucket, conditional event locks, optimistic `baseVersion` writes, 60 s RSVP batching, HMAC-signed guest links |
| **Orchestration** | AWS Step Functions (Standard, CDK via `backend.createStack`) | `SolveWorkflow` and `LateRsvpRepairWorkflow`, S3 pointer passing, `Retry` + `Catch -> MarkRunFailed`, `.waitForTaskToken` human approval/relaxation pauses, Standard logs (`includeExecutionData: false`) & X-Ray tracing |
| **Compute (Solver)** | Python 3.12 container Lambda (`services/seating_core`) + OR-Tools CP-SAT | 4-stage lexicographic CP-SAT solver + Simulated Annealing fallback, Stage 0 `sufficient_assumptions_for_infeasibility` diagnosis, `SeatAllocator`, independent `validate_plan()`, `explain_guest()`, L0–L3 repair escalation ladder |
| **Compute (Glue)** | TypeScript `defineFunction` Lambdas | Amplify Data I/O, DynamoDB locking, Step Functions start/task-token callbacks, Bedrock rule-parsing assist |

See detailed diagrams and operational runbooks in:
- [docs/architecture.md](docs/architecture.md)
- [docs/runbook.md](docs/runbook.md)
- [docs/assumptions.md](docs/assumptions.md)

---

## Repository Layout

```text
/amplify                  Auth, Data, Storage, TS glue functions/, workflows/ (CDK Step Functions), backend.ts, tests/
/services/seating_core    Python 3.12 package, OR-Tools CP-SAT + SA engines, validator, repair, FastAPI local server, Dockerfile, pytest suite
/schema                   Canonical JSON Schemas (problem.schema.json, plan.schema.json) + Pydantic/TS codegen (generate.py)
/web                      React + Vite + Amplify UI + @dnd-kit frontend & Playwright smoke tests
/scripts                  Deterministic 400-guest seed generator (seed.py), load benchmark (load_test.py), AWS cost estimator (cost_estimate.py)
/docs                     Architecture diagrams, operational runbook, recorded design assumptions
```

---

## Core Optimization & Repair Behavior

### Hard Constraints (Verified Independently Before Persist/Display)
- **H1 Capacity:** Regular guests occupy 1 seat; wheelchair users occupy 2 seat-equivalents. Closed tables hold 0 guests.
- **H2 Party Integrity:** Parties sit together unless larger than table capacity or explicitly marked splittable (`maxSplit` adjacent tables).
- **H3 Keep-Apart:** Guest-level `minTableDistance` (e.g., Uncle Ramesh & Uncle Suresh separated by `>= 2` table hops).
- **H4 Cold & Draught Protection:** `coldSensitive` guests (auto-set for age >= 70 and infants < 3) sit only at draught-free tables meeting `warmthFloor` (default `6`).
- **H5 Mobility & Wheelchair Routes:** Wheelchair users sit only at `accessible` tables (`>= 1.5 m` clearance on step-free route) respecting `wheelchairSlots`; walker/low-mobility guests respect `maxWalkMeters`.
- **H6 Pins, Must-Sit-Together, Closed Tables:** Enforced strictly by both solver and independent `validate_plan()`.

### Soft Terms & Fairness Profiles
Supports `balanced`, `comfort_first`, and `family_cohesion_first` profiles covering need-weighted warmth (`S1`), warm-table fairness (`S2`, min normalized warmth & closeness fairness), head-table/stage proximity (`S3`), bride/groom clustering (`S4`), elder exit/restroom proximity (`S5`), children near parents (`S6`), 5%+ late-RSVP slack buffer across Tier A/B tables (`S7`), split penalty (`S8`), and repair move stability (`S9`).

### Late-RSVP Escalation Ladder
- **L0:** Direct insertion into existing slack seats (`0` guests moved).
- **L1:** Re-pack affected table + same-tier neighbors (`max_moved_parties = 1`).
- **L2:** Re-solve warm zone within move budget (`<= 6` parties, never moving pinned or `coldSensitive` parties).
- **L3:** Full stability-weighted re-solve; pauses on `RequestHostApproval` via Step Functions `.waitForTaskToken` if moved parties exceed `approvalThreshold` (default `4`).
- **Infeasible (+30 guests fixture):** Returns structured `DiagnoseInfeasibility` output with assumption groups and suggested relaxations rather than crashing.

---

## Measured Benchmarks & Cost Estimate

### Local Solver Benchmark (`scripts/load_test.py` on deterministic 400-guest / 46-table seed)
Measured on the target seed dataset (`400` guests, `46` tables / `444` seats):

| Metric | Measured Result | SLA Target |
| --- | --- | --- |
| Initial solve (`balanced`) | `15.036 s` | — |
| Initial solve (`comfort_first`) | `14.933 s` | — |
| Initial solve (`family_cohesion_first`) | `14.930 s` | — |
| Initial solve **p95** | **`15.036 s`** | `<= 60 s` |
| **L0** late-RSVP repair (family of 4) | **`1.071 s`** | `<= 2 s` |
| **L1** late-RSVP repair (family of 9 w/ 2 elders) | **`1.555 s`** | `<= 15 s` |
| **SLA Check (`slaPassed`)** | **`true`** | Pass all |

### Estimated AWS Cost & Lambda Sizing (`scripts/cost_estimate.py`)
- **Solver Lambda Sizing:** Start at **`6144 MB`** (~3.47 vCPUs, since AWS Lambda allocates ~1 vCPU per 1,769 MB) with **`4` OR-Tools CP-SAT workers**. Lower memory throttling causes search-worker contention and pushes solves near the 60 s SLA.
- **Estimated per-solve cost (3 parallel profiles @ 16.0 s avg):** **`$0.00525` USD**
- **Estimated per-repair cost:** **`$0.00046` USD**
- **Estimated wedding-week workload (5 solves + 50 RSVP repairs):** **`$0.0491` USD**

*(Indicative `us-east-1` pricing; see [scripts/cost_estimate.py](scripts/cost_estimate.py) for exact rate constants.)*

---

## Prerequisites & Deployment Notes

- **Python 3.11+ / 3.12** with `ortools`, `pydantic`, `fastapi`, `uvicorn`, `reportlab`, `pytest`, `hypothesis`.
- **Node.js 20+** and `npm` for Amplify Gen 2, CDK tests, and Vite frontend.
- **Docker** is required at cloud deploy time to build the Python 3.12 container image (`services/seating_core/Dockerfile`).
  - Region and account come strictly from environment configuration (`CDK_DEFAULT_ACCOUNT`, `CDK_DEFAULT_REGION`, `AWS_REGION`).
  - If your Amplify Hosting CI image lacks a Docker daemon, deploy the backend stack (`npx ampx sandbox` or `npx ampx pipeline-deploy`) from a build environment with Docker enabled.

---

## Quickstart & Runnable Demo Commands

### 1. Verify Schema Codegen
```powershell
.\.venv\Scripts\python.exe schema\generate.py --check
```

### 2. Run CLI Seed Solve, Validation & Benchmark (No AWS Needed)
```powershell
$env:PYTHONPATH = "$PWD\services\seating_core;$PWD"
.\.venv\Scripts\python.exe -m seating_core.cli solve --seed --out .\tmp_plan.json
.\.venv\Scripts\python.exe scripts\load_test.py
.\.venv\Scripts\python.exe scripts\cost_estimate.py
```

### 3. Run All Automated Tests
```powershell
# Python domain, CP-SAT solver, Hypothesis property tests, Lambda handlers & security checks
Set-Location services\seating_core
..\..\.venv\Scripts\python.exe -m pytest -v

# Amplify TS typecheck, TS glue unit tests, and CDK Step Functions / IAM assertions
Set-Location ..\..
npm run typecheck:amplify
npm run test:amplify
npm run test:cdk

# Frontend production bundle
Set-Location web
npm run build
```

### 4. Run Local Full-Stack App + Playwright E2E Smoke Test
Start the FastAPI bridge serving both the solver API and built React bundle (`web/dist`):
```powershell
$env:PYTHONPATH = "$PWD\services\seating_core;$PWD"
.\.venv\Scripts\python.exe -m uvicorn seating_core.api_server:app --host 127.0.0.1 --port 8010
```
Open `http://127.0.0.1:8010` in Chrome/Edge, or run `web/tests/smoke.spec.ts` against `http://127.0.0.1:8010` with `PLAYWRIGHT_NO_SERVER=1`.


---

## Team Onboarding & Next Steps (Phase 6 Roadmap)

Phases **0–5** are complete and verified locally (`phase-0` .. `phase-5`). **Live AWS deployment and cloud verification (Phase 6)** are the next milestone.

- Read the full teammate handoff checklist in [docs/next-steps.md](docs/next-steps.md):
  1. Complete AWS account setup/Pay-as-you-go activation + `aws configure` + `npx cdk bootstrap`, ensure Docker Desktop is running, then run `npm run ampx:sandbox`.
  2. Trigger real `SolveWorkflow` (cold & warm) and `LateRsvpRepairWorkflow` fixtures `(a)`–`(e)` via AppSync and log real timings/memory/GB-s into `docs/cloud-verification.md`.
  3. Default frontend to `VITE_BACKEND=amplify` (`generateClient` + `observeQuery`), move exports to an `exportPlan` S3 presigned-URL Lambda, run chaos/security hardening (`scripts/chaos/`, `docs/failure-modes.md`), add the CloudWatch dashboard/lock alarm, and finish `scripts/reset_demo.py` + `docs/demo-script.md`.
