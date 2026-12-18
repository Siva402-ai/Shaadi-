# Shaadi Seating Solver — Architecture & State Machines

## System Architecture

```mermaid
flowchart LR
  User["Planner / FamilyViewer (React + Amplify UI + dnd-kit)"] -->|"Cognito JWT / Signed RSVP Token"| AppSync["AWS AppSync GraphQL + observeQuery"]
  AppSync -->|"Custom Mutations (startSolve, submitRsvpChange, approveRepair, chooseRelaxation, validatePlan)"| GlueTS["TypeScript Glue Lambdas (defineFunction)"]
  AppSync -->|"Real-Time Data"| DDB["Amazon DynamoDB (Event, Venue, Party, Guest, RuleSet, SolveRun, PlanVersion, RsvpChange)"]
  GlueTS -->|"S3 Pointers (problem.json / plan.json)"| S3["Amazon S3 (Private Encrypted Bucket)"]
  GlueTS -->|"StartExecution / SendTaskSuccess"| SFN["AWS Step Functions (SolveWorkflow & LateRsvpRepairWorkflow)"]
  SFN -->|"Container Image (Python 3.12 + OR-Tools CP-SAT)"| PyLambdas["seating_core Lambdas (6144 MB Solver, 4 Workers)"]
  PyLambdas --> S3
  PyLambdas -->|"EMF Metrics (No PII)"| CW["CloudWatch Logs, Metrics & Alarms"]
  GlueTS -->|"Optional NL Rule Parse"| Bedrock["Amazon Bedrock (Claude)"]
```

## SolveWorkflow (Standard Step Function)

```mermaid
stateDiagram-v2
  [*] --> RecordValidating
  RecordValidating --> ValidateEvent
  ValidateEvent --> CheckValidEvent
  CheckValidEvent --> BuildProblem: valid == true
  CheckValidEvent --> SaveValidationErrors: valid == false
  BuildProblem --> SolveStrategies: Map (MaxConcurrency 3)
  SolveStrategies --> PickBest: Independent validate_plan()
  PickBest --> CheckFeasiblePlan
  CheckFeasiblePlan --> PersistSolvedPlan: feasible == true
  CheckFeasiblePlan --> DiagnoseInfeasibility: feasible == false
  DiagnoseInfeasibility --> ProposeRelaxations: waitForTaskToken (24h)
  ProposeRelaxations --> ApplyRelaxations
  ApplyRelaxations --> SolveStrategies
  PersistSolvedPlan --> [*]
  SaveValidationErrors --> SolveMarkRunFailed
  SolveMarkRunFailed --> [*]
```

## LateRsvpRepairWorkflow (Standard Step Function)

```mermaid
stateDiagram-v2
  [*] --> LoadBaseAndApplyChange
  LoadBaseAndApplyChange --> RunRepairLadderStep: levelIndex = 0 (L0..L3)
  RunRepairLadderStep --> CheckRepairStepOutcome
  CheckRepairStepOutcome --> CheckApprovalThreshold: valid == true
  CheckRepairStepOutcome --> AdvanceRepairLevel: invalid & hasMoreLevels
  AdvanceRepairLevel --> RunRepairLadderStep
  CheckRepairStepOutcome --> DiagnoseRepairInfeasibility: invalid after L3
  DiagnoseRepairInfeasibility --> ProposeRepairRelaxations: waitForTaskToken (24h)
  ProposeRepairRelaxations --> ApplyRepairRelaxations
  ApplyRepairRelaxations --> RunRepairLadderStep: reset to L0
  CheckApprovalThreshold --> RequestHostApproval: movedPartyCount > approvalThreshold
  CheckApprovalThreshold --> PersistRepairedPlan: within threshold
  RequestHostApproval --> CheckHostApprovalDecision: waitForTaskToken
  CheckHostApprovalDecision --> PersistRepairedPlan: approved == true
  CheckHostApprovalDecision --> RepairRejectedByHost: approved == false
  PersistRepairedPlan --> [*]
  RepairRejectedByHost --> [*]
```
