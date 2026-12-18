# Shaadi Seating Solver — Antigravity handoff

**Workspace:** `C:\typing\WinterHacks---QuantumForge-main`  
**Original upstream URL:** `https://github.com/Xeneium/WinterHacks---QuantumForge`  
**Important:** This folder came from a user-uploaded ZIP. It has **no `.git` directory** and is not connected to the upstream repository. Preserve this folder and compare it with a fresh Git clone before pushing or merging. Do not commit `.venv314`, `node_modules`, or `web/dist`.

## Project idea and exact challenge

> **Shaadi Seating Solver**  
> Seat 400 guests at a winter wedding. Give grandparents a spot away from the draught, leave space for wheelchairs, and keep those two uncles at separate tables.  
> **The hard part:** Finding a workable seating plan when everyone wants the same warm tables, then adjusting it when a family RSVPs at the last minute.

The challenge card also lists Amplify, Step Functions, and Lambda. The team lead handles AWS credentials, credits, and deployment. Do not deploy or incur AWS charges without their authorization.

The product is for an organizer. The organizer records the hall layout and guest requests collected through RSVPs. The app generates a seating plan, validates hard rules, lets the organizer inspect and adjust it, and shows what changes after a late RSVP. The key demo is **400 guests → valid plan → late family of four → clear added/moved/removed counts and explanation**. A useful infeasible example should also explain why no plan exists.

### Requirements and terminology

- **Hard rules:** every attending guest assigned once; table capacity and wheelchair slots respected; only verified accessible tables for wheelchair users; no closed table used; keep-apart and explicit together/pin rules obeyed; confirmed draught-sensitive guests kept away from draught and above the warmth floor. Never silently relax these.
- **Soft preferences:** warm tables for guests who request them; favor warmth requests from confirmed draught-sensitive guests; fair distribution across families; other comfort/placement preferences. Families marked `keepTogether` and explicit `mustSitTogether` are currently hard constraints, so retain them as hard unless the product requirements explicitly change.
- A **moved guest** is an existing attending guest assigned to a different table. A new guest is **added**, and a cancelled guest is **removed**. A changed seat at the same table does not count as moved.
- Age alone must not create a mandatory need. The Winter Hall fixture records `coldSensitive`, `prefersWarm`, and `needsConfirmedByOrganizer` explicitly. The legacy seed still includes age-derived cold flags when it constructs its sample data; this should be reviewed separately.
- Warmth and accessibility labels are organizer-provided venue facts for this demo, not measurements or certified assessments.

## Current implementation

| Area | Where | Current state |
| --- | --- | --- |
| Local API | `services/seating_core/seating_core/api_server.py` | FastAPI endpoints for event/preset selection, venue, CSV import, rules, solve, manual edit, RSVP repair, approval, and exports. State is **in memory** and resets on restart. |
| Solver | `services/seating_core/seating_core/engines.py` | OR-Tools CP-SAT feasibility, hard constraints, warm-request objective, family fairness tie-break, repair stability, objective/bound/gap fields, 30-second solver budget. `UNKNOWN` is distinct from proven `INFEASIBLE`. |
| Validation | `services/seating_core/seating_core/validator.py` | Independent hard-rule validation after solving and before plan use. |
| Repair | `services/seating_core/seating_core/repair.py` | L0 direct insertion plus L1–L3 escalation. Diff has `addedGuestCount`, `movedGuestCount`, `removedGuestCount`, `movedPartyCount`, `unchangedGuestCount`, and per-guest entries. Fast repair is labeled `FEASIBLE`, since global optimality is not proved. |
| Winter Hall fixture | `scripts/winter_hall.py` | Fixed random seed; 400 guests in 116 groups; 56 tables / 436 chairs; 10 wheelchair users, 40 explicit cold-sensitive, 120 warm requests, 6 keep-apart pairs, 3 explicit together requests. |
| Legacy fixture | `scripts/seed.py` | Preserved 46-table / 444-seat demo. Available as **Legacy demo (46 tables)** preset. |
| Frontend | `web/src/` | React, TypeScript, Vite. Overview with guided steps and real counts; sidebar; existing venue, guest/rule, seating, repair diff, saved plan, and export screens. The seating screen now displays status, elapsed time, objective gap, unmet warm requests, and a theoretical lower bound. |
| Schemas | `schema/problem.schema.json`, `schema/plan.schema.json` | Canonical guest and plan fields; generated Python/TypeScript models via `schema/generate.py`. |
| AWS | `amplify/` | Amplify Gen 2, Cognito/AppSync/DynamoDB/S3, Lambda handlers, and Step Functions definitions exist. Live deployment and end-to-end cloud verification have **not** happened. |

The Winter Hall table categories match the supplied floor plan: 12 warm 8-chair tables (`T1`–`T8`, `T16`, `T24`, `T32`, `T40`); 8 draughty 8-chair tables (`T49`–`T56`); 6 accessible tables with 6 chairs and 2 wheelchair slots (`T17`, `T18`, `T25`, `T26`, `T33`, `T34`); 30 normal 8-chair tables. `row=(n-1)//8`, `col=(n-1)%8`. **The venue SVG still needs visual work** to resemble the architectural reference: stage, bar, buffet, dance floor, ramp route, north/east heaters, and clear table type labels. The attached image is a design reference, not an app asset to paste as the map.

## Verified results (local, Windows)

- `npm run build --prefix web`: **passed** after schema/UI changes.
- `python -m pytest services\seating_core\tests -q`: **16 passed in 179.49 seconds** using the local Python 3.14 virtual environment.
- Restarted FastAPI at `http://127.0.0.1:8010/`; `/api/health` returned `status=ok`, `guests=400`, `tables=56`, and `/api/state` identified `Winter Hall · 400 guest demo`.
- Winter Hall baseline: **FEASIBLE**, 400 seated, 0 unseated, 0 hard-rule violations. One measured run took **30.148 s**, left **66/120** warm requests unmet versus an optimistic **24** lower bound, with **4.77%** objective gap. A later run took **31.007 s** and left **64** unmet. The run is nondeterministic; do not present either number as a guaranteed outcome or claim optimality. The 30-second limit applies to solver search; total wall time may exceed it slightly.
- Late family of four: **4 added, 0 existing moved, 0 removed** in **0.015 s** in one measured run; hard-rule violations 0.
- Four-guest cancellation: **0 added, 0 moved, 4 removed** in **0.014 s** in one measured run.
- T3 closed after baseline: **UNKNOWN** after **15.497 s**, no plan produced, and no proof of infeasibility. Earlier code mislabeled this as infeasible; that has been fixed. This is a material demo gap.
- Closing all six accessible tables: **INFEASIBLE**, with an explanation of the 10-wheelchair-user slot shortfall and total seat-equivalent capacity shortfall. This is a proven infeasible example.

These are code/API and test results, not a complete browser walkthrough. The exact Keyvent space-calculator URL was inaccessible during design review; Planning.Wedding informed the simple guest → room → seat → adjust flow. See `web/DESIGN_REVIEW.md` for design notes.

## How to run locally

From this folder in PowerShell. Python 3.11 or 3.12 is the repository's declared target; the latest checks ran in `.venv314` with Python 3.14. If creating a new environment, install the upload dependency explicitly because `python-multipart` is currently absent from `pyproject.toml`.

```powershell
cd C:\typing\WinterHacks---QuantumForge-main
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e "services\seating_core[dev]"
.\.venv\Scripts\python.exe -m pip install python-multipart
npm ci --prefix web
npm run build --prefix web
$env:PYTHONPATH = "$PWD\services\seating_core;$PWD"
.\.venv\Scripts\python.exe -m uvicorn seating_core.api_server:app --host 127.0.0.1 --port 8010
```

Open `http://127.0.0.1:8010/`. The Vite dev server can alternatively run with `npm run dev --prefix web` at port 5174; it proxies `/api` to port 8010. A clean `npm ci` at repository root previously failed because the root lockfile and package manifest were out of sync. `npm ci --prefix web` worked. Do not assume the AWS TypeScript checks pass until the root dependency issue is resolved.

Run checks:

```powershell
$env:PYTHONPATH = "$PWD\services\seating_core;$PWD"
.\.venv\Scripts\python.exe schema\generate.py --check
.\.venv\Scripts\python.exe -m pytest services\seating_core\tests -q
npm run build --prefix web
```

## What to do next, in order

1. **Make the T3 closure case reliable.** Determine whether the 56-table baseline plus T3 closure is feasible. The current feasibility stage returns `UNKNOWN` after its share of the 30-second budget. Investigate search/model performance, provide a valid repair or a genuine infeasibility proof, and add a regression test. Do not relabel a timeout or weaken mandatory rules. Measure moved existing guests.
2. **Improve warm-request optimization.** The latest plans leave 64–66 requests unmet against an optimistic lower bound of 24. Investigate whether the difference is structural (family sizes / hard placements) or search quality. Report actual solver objective and bound. Preserve the priority of minimizing moved existing guests in repairs. The current fairness tie-break rewards covering more families after the weighted warm-request total.
3. **Finish the venue map redesign.** Render the 56-table architecture interactively from data with clear labels, table category legend, occupancy, ramp route, main door, stage, dance floor, bar, buffet, and heaters. Keep map and solver data synchronized; do not paste the provided image as the functional map. Validate that the image's wheelchair-space and chair-capacity interpretation matches the model.
4. **Complete the organizer journey.** Make explicit guest needs easy to enter and confirm, distinguish hard rules from preferences, provide clear edit validation, and run a manual browser demo: load → solve → inspect → move → late RSVP → approve/reject → export. Show loading, error, infeasible, and unknown states plainly.
5. **Persist local state.** FastAPI currently stores event and plan versions in memory. Add SQLite or another durable local store, and verify refresh and backend restart retain approved plans. Keep API contracts and schema models synchronized.
6. **Check the AWS path with the team lead.** Fix root lockfile/install, run Amplify type/CDK tests, deploy only with authorized credentials, and measure actual cloud timings and costs. The cloud architecture is code, not yet a verified deployment.

## Known implementation cautions

- The local `api_server.py` has some older CSV/RSVP/UI wording and paths that should be checked for age-based inference. The normalization path now preserves explicit `coldSensitive` values, and CSV import no longer automatically marks age 70+ or infants as cold-sensitive. `guest_need_score` still uses age as a *soft* score; review whether that is acceptable for this product.
- `mustSitTogether` and `keepTogether` are hard. The requested soft priority for these is redundant under the current rules. Do not accidentally convert them to soft constraints.
- The warm lower bound is optimistic: it subtracts known pinned non-request occupants from warm seats, then compares seats with request count. It does not prove the true attainable minimum under family grouping.
- `UNKNOWN` should never be treated as feasible or persisted as a plan. The local API, repair path, and principal Lambda selection paths were updated accordingly; audit all remaining AWS paths before deployment.
- FastAPI's local event state resets on restart; users should export their work until persistence is implemented.
- This folder is a ZIP extraction. Before sharing with another agent, tell it to work here, preserve the legacy preset, run the tests, and avoid claiming AWS is deployed.
