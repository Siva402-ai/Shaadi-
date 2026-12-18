# Shaadi Seating Solver — Architecture & Domain Assumptions

Recorded per working rules as phases progress.

## Phase 0 (Scaffold & Schema)
1. **Python runtime parity:** Production Lambda container targets `public.ecr.aws/lambda/python:3.12`; local host runs Python `3.11.9`. All `seating_core` code uses Python 3.11+ compatible typing so local tests and Python 3.12 container builds stay identical.
2. **Schema codegen:** `schema/generate.py` is the single source of truth generating `services/seating_core/seating_core/generated_models.py` (Pydantic v2) and `web/src/generated/types.ts` (TypeScript) from `/schema/problem.schema.json` and `/schema/plan.schema.json`.
3. **Geometry & Constraint Defaults:**
   - `draughtRadiusMeters = 5.0` m: tables within 5.0 m of an *open* door, window, or tent flap receive `draughtRisk = true`.
   - `warmthFloor = 6.0` (0–10 scale) for `coldSensitive` guests (`age >= 70`, `infant`, or explicit flag).
   - `maxWalkMeters = 16.0` m to entrance and restroom along step-free route for `walker` / `lowMobility` guests.
   - `adjacentDistanceMeters = 5.2` m defines table adjacency in the venue table graph (used for multi-table splittable parties and `keepApart(..., minTableDistance=2)` hop distance).
4. **Party Splitting & Keep-Apart (`H2` + `H3`):** If a single `Party` contains two members linked by `keepApart` or exceeds the largest open table capacity, the problem builder automatically permits a minimal split (`max(maxSplit, ceil(partySize / maxCap) + keepApartCount)`) and surfaces a clear UI notice flagging the forced split.
5. **AWS Deployment & Docker:** Container Lambdas (`seating_core`) require Docker at deploy time (`npx ampx sandbox` or CDK deploy pipeline). If Amplify Hosting CI lacks Docker-in-Docker, backend deploys run from a Docker-enabled CI job / local workstation and publish `amplify_outputs.json` to the frontend build.

## Phase 1 (Core Engine & Seed Fixtures)
6. **Sub-second L0 Repair & Slack Pockets:** Stage 3 optimization awards a mild consolidation bonus for 4-seat buffer pockets on non-draught tables (`capacity >= 8`), and `L0` executes a fast Python residual-capacity insertion path (`< 0.1s`) before falling back to `L1–L3` CP-SAT.
7. **Splittable Joint Family Fixture (b):** Fixture `(b)` (9 guests with 2 elders) is modeled with `keepTogether=false, maxSplit=2` per H2 ("flagged splittable, may split across at most `maxSplit` adjacent tables") with elders grouped together in the primary sub-unit; `L1` bounds `max_moved_parties=1` to guarantee minimal disruption.
8. **Relative Gap Limit:** CP-SAT optimization stages use `relative_gap_limit = 0.02`, keeping 400-guest seed solves around ~15s locally while guaranteeing hard feasibility first via Stage 0.
9. **Fixture (e) Overflow:** Adding 30 guests including 12 wheelchair users across 6 late parties adds 42 seat-equivalents (`407 + 42 = 449 > 444` hall seats), reliably triggering Stage 0 `sufficient_assumptions_for_infeasibility` diagnosis and relaxation suggestions.

## Phase 2 (Python Container Lambdas & Step Functions)
10. **S3 Pointers & State Limit:** Step Functions states pass `{ s3Bucket, problemKey, planKey, diagnosisKey }` pointers (< 2 KB) instead of raw guest/plan JSON to remain safely beneath Step Functions' 256 KB state limit.
11. **Map Error Boundary:** Inside `SolveWorkflow`, retries live on `SolveSingleProfile` inside `Map.ItemProcessor`, while `Catch -> SolveMarkRunFailed` is attached to the parent `SolveStrategies` Map state because ASL `Map` iterators cannot catch directly to an outer parent state.
12. **PII-Free Logs & Metrics:** Step Functions logging sets `includeExecutionData: false`, and CloudWatch EMF logs emit only `EventId`, `RunId`, `SolverStatus`, `SolverObjective`, `SolverWallTimeSeconds`, and `SolverConflicts` (never guest names).
13. **Least-Privilege IAM & Solver Tuning:** All Python container Lambdas share `services/seating_core/Dockerfile` (`python:3.12`) with distinct `cmd` overrides, solver Lambdas configured at `6144 MB` memory, and IAM grants scoped strictly to specific bucket prefixes (`runs/*`) and state machine function ARNs.

## Phase 3 (Amplify Auth, Data, Storage & TS Glue)
14. **Custom Mutation Authorization:** Amplify Gen 2 custom mutations do not support `allow.owner()`, so they use `allow.authenticated()` + `allow.groups(["Planner"])` (with `allow.publicApiKey()` added only on `submitRsvpChange`, strictly gated inside the handler by single-use HMAC-SHA256 expiring `GuestInviteToken` verification).
15. **Concurrency & Optimistic Locking:** `startSolve` and `submitRsvpChange` enforce one active run per event via DynamoDB conditional updates on `Event.activeRunId`; `persist-plan` and `approve-repair` enforce optimistic locking against `Event.activeVersion == baseVersion`.
16. **60-Second RSVP Batching:** Incoming RSVPs share a 60-second `windowBucket = floor(now / 60000)`. Subsequent RSVPs arriving in the same window queue onto the active repair batch instead of spawning duplicate Step Functions executions.
17. **Bedrock Rule Parser Fallback:** `parseRulesWithBedrock` calls Bedrock Claude when `BEDROCK_MODEL_ID` is configured and deterministically falls back to structured pattern extraction locally, always requiring human confirmation before saving rules.

## Phase 4 (Frontend & Playwright)
18. **Dual-Mode Frontend Bridge:** `/web` connects to Amplify Data `observeQuery()` when `web/src/amplify_outputs.json` is present and automatically falls back to FastAPI (`api_server.py`) for local development and Playwright E2E verification without AWS credentials.
19. **WCAG & Non-Color Encoding:** Heat-shaded floor plan tables combine background tier colors with diagonal SVG hatch patterns (`draughtRisk`) and explicit numeric labels (`W: x.x`, `Tier A/B/C`) plus `KeyboardSensor` and explicit `<select>`/`Test Move` keyboard controls.

## Phase 5: Hardening, Load Benchmarks & Cost Assumptions
- **Benchmark hardware profile:** Load benchmarks (`scripts/load_test.py`) run single-host locally using `CpSatEngine` (4 workers) across 400 seeded guests and 46 tables (`balanced`, `comfort_first`, `family_cohesion_first`, plus L0 and L1 repairs). Production Step Functions `Map` (`MaxConcurrency: 3`) executes profiles concurrently in 6144 MB Lambda containers.
- **Cost baseline (`scripts/cost_estimate.py`):** Uses indicative `us-east-1` pricing (`$0.0000166667` per GB-second Lambda compute, `$0.000025` per Step Functions state transition, `$1.25` per million AppSync writes / DynamoDB on-demand units) assuming 16.0 s average profile runtime at 6144 MB (~3.47 vCPUs).
- **Logging & Privacy verification:** `tests/test_phase5_security_and_load.py` statically verifies Step Functions `includeExecutionData: false`, X-Ray tracing enabled, `validate_plan()` gating before persistence in both `persist-plan/handler.ts` and `api_server.py`, and absence of guest names in stdout EMF solver metrics.
