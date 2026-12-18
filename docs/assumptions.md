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
