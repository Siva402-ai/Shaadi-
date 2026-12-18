# Shaadi Seating Solver — Operations & Security Runbook

## 1. Deployment (Docker + Amplify Gen 2)
- The `seating_core` solver uses `services/seating_core/Dockerfile` (`python:3.12`). **Docker Desktop / Docker Engine must be running** when deploying via CDK or `npx ampx sandbox`.
- If Amplify Hosting's frontend CI container cannot run Docker builds:
  1. Deploy the backend from a Docker-capable CI runner or workstation:
     ```powershell
     npm ci
     npx ampx pipeline-deploy --branch main --app-id <AMPLIFY_APP_ID>
     ```
     (or `npx ampx sandbox --outputs-out-dir web/src` for dev).
  2. Supply the generated `amplify_outputs.json` to `web/src/amplify_outputs.json` before `npm run build --prefix web`.

## 2. Alarms & Failure Triage
- **`shaadi-solve-workflow-failed` / `shaadi-repair-workflow-failed`:**
  1. Open AWS Step Functions console for `shaadi-solve-workflow` or `shaadi-late-rsvp-repair-workflow` and inspect the failed execution ARN (`SolveRun.executionArn`).
  2. Every task catches `States.ALL` to `SolveMarkRunFailed` / `RepairMarkRunFailed`, which clears `Event.activeRunId` so new runs aren't permanently locked.
  3. If an execution was aborted manually outside Step Functions and left `Event.activeRunId` populated, clear `activeRunId` to `""` on that `Event` item in DynamoDB.
- **`shaadi-solver-duration-high` (`SolverWallTimeSeconds >= 60s`):**
  - Check `SolveStrategyPyFn` memory (default `6144 MB`, ~3.47 vCPUs for `num_search_workers=4`).
  - Raise memory up to `7076 MB` (4 full vCPUs) or reduce `timeBudgetSeconds` in `CpSatEngine`.

## 3. Recovering Stuck `.waitForTaskToken` Approvals
- Runs in `WAITING_APPROVAL` or `WAITING_RELAXATION` store their `taskToken` on the `SolveRun` DynamoDB item and time out after 24 hours.
- Normal recovery: host clicks **Approve Diff** / **Reject** or picks a relaxation in the UI (`approveRepair` / `chooseRelaxation` mutations call `SendTaskSuccess`).
- Emergency CLI abort: `aws stepfunctions send-task-failure --task-token <TOKEN> --error ManualAbort`.

## 4. Security & Privacy Verification
- **Zero PII in Logs:** Step Functions sets `includeExecutionData: false`. CloudWatch EMF logs emit only `EventId`, `RunId`, `SolverStatus`, `SolverObjective`, `SolverWallTimeSeconds`, and `SolverConflicts`.
- **Private Encrypted S3 Bucket:** `runs/*`, `imports/*`, and `exports/*` use SSE-S3 (`AES256`) and group-scoped Cognito access.
- **Single-Purpose Expiring RSVP Tokens:** Signed via HMAC-SHA256 (`token_crypto.py`) with `expiresAtIso` check and conditional DynamoDB `used = false -> true` update.
- **Validator Gate:** `persist-plan` and `api_server.py` refuse to save any plan with `HARD` violations or `status === "INFEASIBLE"`.
