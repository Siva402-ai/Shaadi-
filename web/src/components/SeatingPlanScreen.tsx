import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Flame,
  Play,
  ShieldAlert,
  UserX,
} from "lucide-react";
import { Guest, SeatingPlan, SeatingProblem, TableDerived } from "../generated/types";
import { classifyTable, formatTableLabel, TableCategory } from "../lib/hallData";
import { HallMap2D } from "./HallMap2D";
import { TableDetailPanel } from "./TableDetailPanel";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";

interface SeatingPlanScreenProps {
  problem: SeatingProblem;
  derivedTables: TableDerived[];
  activePlan: SeatingPlan | null;
  busy: boolean;
  onSolve: () => Promise<void>;
  onValidateEdit: (guestId: string, targetTableId: string) => Promise<{ valid: boolean; violations: any[] }>;
  onCommitEdit: (guestId: string, targetTableId: string) => Promise<void>;
}

export const SeatingPlanScreen: React.FC<SeatingPlanScreenProps> = ({
  problem,
  derivedTables,
  activePlan,
  busy,
  onSolve,
  onValidateEdit,
  onCommitEdit,
}) => {
  const [selectedTableId, setSelectedTableId] = useState<string | null>(
    derivedTables[0]?.id || null
  );
  const [categoryFilter, setCategoryFilter] = useState<TableCategory | "all">("all");
  const [moveGuestId, setMoveGuestId] = useState<string>(problem.guests[0]?.id || "");
  const [targetTableId, setTargetTableId] = useState<string>(derivedTables[0]?.id || "");
  const [validationResult, setValidationResult] = useState<{
    guestId: string;
    targetTableId: string;
    valid: boolean;
    violations: any[];
  } | null>(null);
  const [showMissedWarm, setShowMissedWarm] = useState(false);

  const selectedTable = derivedTables.find((t) => t.id === selectedTableId) || null;
  const tableMap = useMemo(() => new Map(derivedTables.map((t) => [t.id, t])), [derivedTables]);
  const partyMap = useMemo(() => new Map(problem.parties.map((p) => [p.id, p.name])), [problem.parties]);

  const unseatedGuests = useMemo(() => {
    if (!activePlan) return problem.guests;
    return problem.guests.filter((g) => !activePlan.assignments[g.id]);
  }, [activePlan, problem.guests]);

  const hardViolations = useMemo(
    () => activePlan?.violations.filter((v) => v.severity === "HARD") ?? [],
    [activePlan]
  );

  const conflictTableIds = useMemo(() => {
    const ids = new Set<string>();
    for (const v of hardViolations) {
      if (v.tableIds) {
        for (const tid of v.tableIds) ids.add(tid);
      }
    }
    return ids;
  }, [hardViolations]);

  const warmStats = useMemo(() => {
    const warmTables = derivedTables.filter((t) => !t.closed && classifyTable(t) === "warm");
    const warmSeats = warmTables.reduce((s, t) => s + t.capacity, 0);
    const warmRequests = problem.guests.filter((g) => g.prefersWarm);
    const missed: Array<{ guest: Guest; assignedTableId: string | null }> = [];
    if (activePlan) {
      const warmSet = new Set(warmTables.map((t) => t.id));
      for (const g of warmRequests) {
        const tid = activePlan.assignments[g.id]?.tableId || null;
        if (!tid || !warmSet.has(tid)) {
          missed.push({ guest: g, assignedTableId: tid });
        }
      }
    }
    return {
      warmSeats,
      totalRequests: warmRequests.length,
      missed,
    };
  }, [derivedTables, problem.guests, activePlan]);

  const handleCheckMove = async () => {
    if (!moveGuestId || !targetTableId) return;
    const res = await onValidateEdit(moveGuestId, targetTableId);
    setValidationResult({
      guestId: moveGuestId,
      targetTableId,
      valid: res.valid,
      violations: res.violations,
    });
  };

  const handleConfirmMove = async () => {
    if (!validationResult || !validationResult.valid) return;
    await onCommitEdit(validationResult.guestId, validationResult.targetTableId);
    setSelectedTableId(validationResult.targetTableId);
    setValidationResult(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-navy-900">Seating Plan</h1>
          <p className="text-sm text-navy-700/75">
            Inspect table assignments, move guests with instant rule validation, and review warm-seat coverage.
          </p>
        </div>
        <Button onClick={onSolve} disabled={busy}>
          <Play className="h-4 w-4 fill-current" />
          {busy ? "Solving..." : activePlan ? "Re-solve plan" : "Generate plan"}
        </Button>
      </div>

      {/* Solver Status & Warm-Seat Shortfall Card */}
      {activePlan && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge
                    variant={
                      activePlan.status === "OPTIMAL" || activePlan.status === "FEASIBLE"
                        ? "success"
                        : "danger"
                    }
                  >
                    {activePlan.status}
                  </Badge>
                  <span className="text-xs font-medium text-navy-800">
                    {activePlan.wallTimeSeconds?.toFixed(2)} s
                    {activePlan.solverGap != null &&
                      ` · Objective gap ${(activePlan.solverGap * 100).toFixed(2)}%`}
                  </span>
                </div>
                <div className="text-xs text-navy-700/75">
                  {hardViolations.length === 0
                    ? "0 hard-rule conflicts."
                    : `${hardViolations.length} hard-rule conflict(s) highlighted in red.`}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-navy-900">
                  <Flame className="h-4 w-4 text-amberbrand-600" />
                  Warm-seat coverage: {warmStats.totalRequests - warmStats.missed.length} / {warmStats.totalRequests} requests met
                </div>
                <button
                  type="button"
                  onClick={() => setShowMissedWarm((v) => !v)}
                  className="text-xs font-medium text-amberbrand-700 underline underline-offset-2"
                >
                  {showMissedWarm ? "Hide who missed out" : `Who missed out (${warmStats.missed.length})`}
                </button>
              </div>
              <div className="text-xs text-navy-700/75">
                {warmStats.warmSeats} warm seats available for {warmStats.totalRequests} requests · Unmet:{" "}
                <strong>{activePlan.warmRequestsUnmet ?? warmStats.missed.length}</strong>
                {activePlan.warmRequestsBestBound != null && (
                  <>
                    {" "}· Solver best bound: <strong>{activePlan.warmRequestsBestBound}</strong> unmet
                  </>
                )}{" "}
                · Theoretical lower bound: <strong>{activePlan.warmRequestLowerBound ?? 0}</strong>.
              </div>
              {showMissedWarm && warmStats.missed.length > 0 && (
                <div className="max-h-36 overflow-y-auto rounded-lg border border-ivory-200 bg-ivory-50 p-2 text-xs space-y-1">
                  {warmStats.missed.map(({ guest, assignedTableId }) => (
                    <div key={guest.id} className="flex justify-between">
                      <span>
                        {guest.name} ({partyMap.get(guest.partyId) || guest.partyId})
                      </span>
                      <span className="text-navy-700/70">
                        {assignedTableId ? formatTableLabel(assignedTableId) : "Unseated"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Hard-rule conflicts banner */}
      {hardViolations.length > 0 && (
        <Card className="border-red-300 bg-red-50">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base text-red-800">
              <ShieldAlert className="h-4 w-4" />
              Hard-rule conflicts ({hardViolations.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-red-900 space-y-1">
            {hardViolations.map((v, idx) => (
              <div key={idx}>• {v.message}</div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* 2D Map + Selected Table Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8">
          <HallMap2D
            tables={derivedTables}
            features={problem.venue.features}
            guests={problem.guests}
            activePlan={activePlan}
            selectedTableId={selectedTableId}
            onSelectTable={setSelectedTableId}
            categoryFilter={categoryFilter}
            onChangeFilter={setCategoryFilter}
            conflictTableIds={conflictTableIds}
          />
        </div>
        <div className="xl:col-span-4">
          <TableDetailPanel
            table={selectedTable}
            problem={problem}
            activePlan={activePlan}
          />
        </div>
      </div>

      {/* Move Guest (with instant validation) + Unseated Guests */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <ArrowRightLeft className="h-5 w-5 text-amberbrand-600" />
              Move a guest
            </CardTitle>
            <CardDescription>
              Validate any manual move against all mandatory rules before applying it.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {!activePlan ? (
              <p className="text-navy-700/70">Generate a seating plan first to move guests.</p>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="move-guest-select" className="block font-semibold mb-1">
                      Guest
                    </label>
                    <select
                      id="move-guest-select"
                      className="h-10 w-full rounded-lg border border-ivory-300 bg-white px-2.5 text-xs"
                      value={moveGuestId}
                      onChange={(e) => {
                        setMoveGuestId(e.target.value);
                        setValidationResult(null);
                      }}
                    >
                      {problem.guests.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name} (
                          {activePlan.assignments[g.id]
                            ? formatTableLabel(activePlan.assignments[g.id].tableId)
                            : "Unseated"}
                          )
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="move-table-select" className="block font-semibold mb-1">
                      Target table
                    </label>
                    <select
                      id="move-table-select"
                      className="h-10 w-full rounded-lg border border-ivory-300 bg-white px-2.5 text-xs"
                      value={targetTableId}
                      onChange={(e) => {
                        setTargetTableId(e.target.value);
                        setValidationResult(null);
                      }}
                    >
                      {derivedTables.map((t) => (
                        <option key={t.id} value={t.id}>
                          {formatTableLabel(t.id)} ({classifyTable(t)}
                          {t.closed ? " · CLOSED" : ""})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" disabled={busy} onClick={handleCheckMove}>
                    Check move
                  </Button>
                  {validationResult?.valid && (
                    <Button size="sm" variant="sage" disabled={busy} onClick={handleConfirmMove}>
                      Confirm move
                    </Button>
                  )}
                </div>

                {validationResult && (
                  <div
                    role="status"
                    className={`rounded-lg border p-3 ${
                      validationResult.valid
                        ? "border-emerald-200 bg-sage-50 text-sage-700"
                        : "border-red-200 bg-red-50 text-red-800"
                    }`}
                  >
                    {validationResult.valid ? (
                      <div className="flex items-center gap-1.5 font-medium">
                        <CheckCircle2 className="h-4 w-4" />
                        Valid move to{" "}
                        {formatTableLabel(
                          tableMap.get(validationResult.targetTableId)?.id ||
                            validationResult.targetTableId
                        )}
                        . Click &ldquo;Confirm move&rdquo; to apply.
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 font-semibold">
                          <AlertTriangle className="h-4 w-4" />
                          Move blocked by mandatory rule:
                        </div>
                        {validationResult.violations.map((v, i) => (
                          <div key={i}>• {v.message}</div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <UserX className="h-5 w-5 text-navy-800" />
              Unseated guests ({activePlan ? unseatedGuests.length : "Not run"})
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs">
            {!activePlan ? (
              <p className="text-navy-700/70">Run the solver to see seated and unseated counts.</p>
            ) : unseatedGuests.length === 0 ? (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-sage-50 px-3 py-2.5 text-sage-700 font-medium">
                <CheckCircle2 className="h-4 w-4" />
                All {problem.guests.length} attending guests are seated.
              </div>
            ) : (
              <div className="max-h-40 overflow-y-auto space-y-1">
                {unseatedGuests.map((g) => (
                  <div key={g.id} className="rounded border border-red-200 bg-red-50 px-2.5 py-1.5">
                    {g.name} ({partyMap.get(g.partyId) || g.partyId})
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
