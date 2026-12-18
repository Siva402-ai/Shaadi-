# Shaadi Seating Solver

Constraint-aware winter wedding seating optimizer built for ~400 guests across ~46 tables, featuring staged lexicographic OR-Tools CP-SAT optimization, simulated annealing fallback, independent constraint validation, infeasibility diagnosis, and minimal-disruption late-RSVP repair via AWS Step Functions.

## Repository Layout
- `schema/` — JSON Schemas (`problem.schema.json`, `plan.schema.json`) and `generate.py` codegen for Python + TypeScript
- `services/seating_core/` — Python 3.12 CP-SAT + Simulated Annealing engine, independent validator, repair ladder, CLI, and Lambda handlers
- `amplify/` — AWS Amplify Gen 2 (`auth`, `data`, `storage`, TypeScript glue Lambdas) and `backend.ts` CDK Step Functions + Container Lambdas
- `web/` — React + TypeScript + Vite + Amplify UI + `@dnd-kit` frontend
- `scripts/` — Deterministic 400-guest seed & fixtures (`seed.py`), load-test, and cost estimator
- `docs/` — Architecture, state-machine diagrams, assumptions, and operational runbook

## Docker & Amplify Deployment Note
The `seating_core` solver Lambdas are packaged as a **Python 3.12 container image** (`services/seating_core/Dockerfile`). **Docker is required at deploy time** (`npx ampx sandbox` or CI/CD CDK deploy). If Amplify Hosting's standard web build environment does not have Docker running, deploy the backend from a Docker-enabled pipeline or workstation (`npx ampx pipeline-deploy` / `npx ampx sandbox --outputs-out-dir web/src`) and commit/pass `amplify_outputs.json` to the frontend build.

## Estimated Cost & Lambda Tuning (Preliminary)
- **Solver Lambda tuning:** Configure `6144 MB` memory (~3.5+ vCPUs) with `4` CP-SAT search workers (`num_search_workers=4`) for sub-60s p95 solves at 400 guests.
- Detailed cost-per-solve math and load-test measurements are generated in `scripts/cost_estimate.py` during Phase 5.
