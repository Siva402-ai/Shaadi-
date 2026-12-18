# Team Onboarding & Next Steps (Phase 6 Roadmap)

Welcome to **WinterHacks — Shaadi Seating Solver**. Phases **0 through 5** (tags `phase-0` .. `phase-5`) are implemented, tested locally, and passing CI checks. **Nothing has been deployed or benchmarked on live AWS yet** — that is **Phase 6**.

---

## Current Status Snapshot

| Area | Local / Automated Status | Live AWS Cloud Status | Notes |
| --- | --- | --- | --- |
| JSON Schema & Codegen (`schema/`) | **Done & Verified** | — | `python schema/generate.py --check` |
| Python CP-SAT Solver, SA, Validator, Repair (`services/seating_core`) | **Done & Verified** (`11 passed`) | Not yet deployed | 400-guest seed p95 `15.036 s`, L0 `1.071 s`, L1 `1.555 s` |
| Amplify Gen 2 & Step Functions (`amplify/`) | **Typechecked + CDK/Glue tests pass** | Not yet deployed | Blocked previously on AWS account setup/credentials |
| React + Vite + `@dnd-kit` UI (`web/`) | **Builds cleanly + Playwright E2E passes** | Running via FastAPI bridge | Switching default to `VITE_BACKEND=amplify` is part of Phase 6.3 |

---

## Quick Local Setup (For Teammates Without AWS Access)

```powershell
# 1. Python setup
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e "services\seating_core[dev]"

# 2. Verify schema sync + run Python suite
.\.venv\Scripts\python.exe schema\generate.py --check
Set-Location services\seating_core; ..\..\.venv\Scripts\python.exe -m pytest -v; Set-Location ..\..

# 3. Amplify / CDK checks (no AWS credentials needed for synth assertions)
npm install --no-audit --no-fund
npm run typecheck:amplify
npm run test:amplify
npm run test:cdk

# 4. Frontend build & Playwright smoke test
npm ci --prefix web
npm run build --prefix web
npm run test:e2e --prefix web
```

---

## Remaining Work: Phase 6 (Cloud Verification & Hardening)

Pick up tasks sequentially, test against a real Amplify sandbox, record every real measurement (never fake or simulate cloud numbers), and tag the completed release `phase-6`.

### Prerequisites Before Starting
1. **Docker Desktop** running (Linux containers active) to build `services/seating_core/Dockerfile`.
2. **AWS Account on standard Pay-as-you-go plan** (if newly created, complete card/phone setup and click *Upgrade plan* if blocked by Free Account Plan limitations on IAM/ECR/Amplify/Bedrock).
3. **AWS CLI v2 configured** (`aws sts get-caller-identity` succeeding, region e.g. `us-east-1`) + **CDK bootstrapped** (`npx cdk bootstrap`).
4. **Amazon Bedrock** model access active in your chosen region for `BEDROCK_MODEL_ID`.

---

### Task Checklist (`6.1` -> `6.9`)

- [ ] **6.1 Deploy to Amplify Sandbox**
  - Run `npm run ampx:sandbox` (`npx ampx sandbox --outputs-out-dir web/src`) with Docker running.
  - Fix any Docker/CDK/Lambda bundling issues and document exact steps in `README.md`.
  - Add a helper script to create test Cognito users in `Planner` and `FamilyViewer` groups.

- [ ] **6.2 Run `SolveWorkflow` & `LateRsvpRepairWorkflow` for Real**
  - Trigger the 400-guest seed solve via the `startSolve` AppSync mutation (do not invoke Lambdas directly).
  - Run **cold** and **warm** solves; record Step Functions state durations, Lambda max memory, init duration, and CP-SAT status/objective/wall time in `docs/cloud-verification.md`.
  - Run fixtures `(a)`–`(e)` through `LateRsvpRepairWorkflow` and verify: `(a)` moves `0` guests, `(b)` moves `<= 1` party, `(e)` returns a diagnosis with `>= 2` relaxations.
  - Report SLAs both ways (**compute time** vs **end-to-end** including cold starts and S3 I/O).

- [ ] **6.3 Connect Frontend Default Mode to Real Amplify**
  - Add `VITE_BACKEND=amplify|local` defaulting to `amplify` (keep local FastAPI bridge as dev-only).
  - Route queries/mutations through Amplify `generateClient()` and use `observeQuery` for live `SolveRun.stage` progress.
  - Run Playwright smoke test against the deployed sandbox as the test `Planner` user.

- [ ] **6.4 Cloud Exports Lambda (`exportPlan`)**
  - Move PDF seating chart, caterer CSV, usher sheet, and table cards generation out of local `api_server.py` into an `exportPlan` Lambda.
  - Write export files to a private S3 prefix and return 5-minute presigned URLs, enforcing event ownership + collaborator auth (with unauthorized-caller tests).

- [ ] **6.5 Failure-Injection & Chaos Suite (`scripts/chaos/` + `docs/failure-modes.md`)**
  - Test and document: solver timeout -> `LocalSearchEngine` fallback; Lambda OOM/timeout -> Retry then Catch -> `MarkRunFailed`; Bedrock `AccessDenied` -> deterministic fallback; wait-token approval timeout -> `TIMED_OUT` + lock released; stale `baseVersion` rejected; 60 s RSVP batching window; RSVP queued during active solve; duplicate RSVP idempotency; malformed/oversized input rejection; validator rejection proof.

- [ ] **6.6 Security Hardening Pass**
  - Move HMAC secret to Amplify `secret()` / Secrets Manager; enforce single-use nonce + expiry + constant-time comparison on guest RSVP tokens; throttle guest-role mutation + test.
  - Test that Bedrock prompts scrub guest PII (names/ages/mobility flags).
  - Extend CDK assertions for S3 public-access block, encryption at rest, deny non-TLS, and no undocumented wildcard IAM resources; add log-scrub tests proving zero guest names in handler logs.

- [ ] **6.7 CloudWatch Observability**
  - Add a CloudWatch dashboard (execution success rate, duration, solver timeouts, `LateRsvp` level distribution) and an alarm for stale/held event locks.

- [ ] **6.8 Real Cost & Region Calibration**
  - Update `scripts/cost_estimate.py` using actual CloudWatch GB-seconds and pricing for the deployed AWS region (replace indicative `us-east-1` defaults).

- [ ] **6.9 Demo Assets & Walkthrough**
  - Add `scripts/reset_demo.py`, `docs/demo-script.md` (3-minute demo guide: seed -> solve -> draught/wheelchair/uncle constraints -> late family of 9 -> diff approval), and screenshots of plan view, fairness panel, and diff drawer.

---

## Team Repo Hygiene Rules
1. **Never commit** `.env*`, `amplify_outputs.json`, `.venv/`, `node_modules/`, or `tmp_*.json`.
2. **Never persist/display** any plan that fails `validate_plan()`.
3. Before opening a PR, verify CI locally:
   - `python schema/generate.py --check`
   - `pytest services/seating_core/tests -v`
   - `npm run typecheck:amplify && npm run test:amplify && npm run test:cdk`
   - `npm run build --prefix web`
