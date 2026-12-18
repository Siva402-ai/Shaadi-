# Shaadi Seating Solver — problem statement and current status

## Exact hackathon problem statement

> **Shaadi Seating Solver**
>
> Seat 400 guests at a winter wedding. Give grandparents a spot away from the draught, leave space for wheelchairs, and keep those two uncles at separate tables.
>
> **The hard part:** Finding a workable seating plan when everyone wants the same warm tables, then adjusting it when a family RSVPs at the last minute.

The problem card also lists **Amplify, Step Functions, and Lambda**. The card does not say whether all three are mandatory; the existing repository includes code for them.

## What the product should do

An organizer enters the venue tables and their capacities, warmth or draught exposure, and verified wheelchair access. They enter guests and requests collected through RSVPs. A solver assigns every attending guest to a suitable table without exceeding capacity or violating mandatory rules. The organizer can inspect and adjust the plan. When guests are added or cancel, or a table closes, the app proposes a revised plan, shows who moved, and explains conflicts.

Example: Table A has 8 seats and is warm, Table B has 10 seats and wheelchair access, and Table C is near a draughty door. A guest who requests warmth should preferably use A; a wheelchair user who requires access must use a suitable accessible table; two guests marked “apart” must use separate tables. If a family of four RSVPs late, the app should first look for space and otherwise move as few existing guests as practical while keeping mandatory rules intact.

The organizer gets guest needs from RSVP questions or direct conversations. Venue staff or the organizer label tables and access routes. The software should not infer a mandatory need solely from age. The supplied example mentions grandparents, but an individual requirement still needs to be recorded explicitly.

## What is in the uploaded ZIP

Source: `WinterHacks---QuantumForge-main.zip`, uploaded by the user. The repository is a substantial implementation, not only a proposal:

| Area | Present in source |
| --- | --- |
| Frontend | React, TypeScript, Vite; venue, guest/rule, seating plan, versions and export views |
| Seating logic | Python OR-Tools CP-SAT solver, plan validator, repair logic, conflict explainer |
| Demo data | Generator for about 400 guests and 46 tables |
| Local API | FastAPI endpoints for venue, guests, rules, solve, edits, RSVP changes, exports |
| AWS integration | Amplify Gen 2 auth/data/storage, Lambda handlers, Step Functions definitions |
| Tests and docs | Python tests, TypeScript/CDK tests, Playwright smoke tests, architecture/runbook/next steps |

The source includes PDF and CSV export endpoints and plan comparison UI. These are code features; each workflow still needs a full browser check before calling it reliably working.

## What I verified locally

- Unpacked the ZIP into this folder.
- Installed frontend dependencies and built a Vite production bundle directly. Vite reported a successful build.
- Installed backend dependencies into `.venv314` and installed the missing `python-multipart` package needed by FastAPI uploads.
- Started the local FastAPI server and confirmed `http://127.0.0.1:8010/` returns HTTP 200.
- Confirmed `/api/health` returns HTTP 200 with `400` sample guests and `46` tables.

The server may stop when its tool session ends. The checks above establish that the page and API served locally; they do not prove that every button and solver flow works end to end.

## Known gaps and unverified claims

1. **Full demo flow unverified:** Solve, inspect, submit late RSVP, approve repair, and export have not yet been exercised together in the browser.
2. **Local persistence:** The FastAPI state holder is in memory. A backend restart is likely to reset the local event, despite the presence of cloud data models.
3. **Age-based rule:** The code automatically marks guests aged 70+ and infants as cold-sensitive. Guest needs should be explicit and organizer-confirmed.
4. **Frontend type check:** The repository's `npm run build --prefix web` currently fails TypeScript checks around Amplify types and `observeQuery().subscribe`. The Vite bundle itself built successfully. These errors should be fixed before claiming a clean production build.
5. **Cloud status:** The repository's handoff says live AWS deployment and cloud measurements have not happened. Its benchmark numbers and test pass counts are teammate-reported and have not been reproduced in this review.
6. **GitHub access:** The provided GitHub URL returned 404 to the connected GitHub tool, and direct GitHub network access failed in this environment. The review used the uploaded ZIP.

## Recommended next work, after approval

1. Run the full local demo and existing tests; fix any failures.
2. Make guest needs explicit, including wheelchair space, draught protection, and warmth preference.
3. Add durable local persistence and verify saved plans survive restart.
4. Fix the frontend TypeScript build and make the key workflow easy to understand.
5. Verify the 400-guest plan and late RSVP comparison, including accurate moved-guest counts and honest solver status.
6. Work with the team lead to test AWS deployment and record real cloud timings and costs. Do not treat local estimates as cloud measurements.

## Scope and approval

The user asked for review and documentation first and wants to approve implementation before code changes to the product. This document records the project context and current evidence; it is not a claim of global memory.
