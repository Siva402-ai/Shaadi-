import React, { Suspense, useMemo, useState } from "react";
import {
  Accessibility,
  AlertTriangle,
  Armchair,
  CheckCircle2,
  Flame,
  Play,
  ShieldAlert,
  Snowflake,
  Sparkles,
  Users,
  UserX,
} from "lucide-react";
import { SeatingPlan, SeatingProblem, TableDerived, Venue } from "../generated/types";
import { computeLegendCounts, TableCategory } from "../lib/hallData";
import { HallMap2D } from "./HallMap2D";
import { TableDetailPanel } from "./TableDetailPanel";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent } from "./ui/card";

const PlateHallView = React.lazy(() => import("./PlateHallView"));

interface OverviewAndVenueProps {
  mode: "overview" | "venue";
  problem: SeatingProblem;
  derivedTables: TableDerived[];
  activePlan: SeatingPlan | null;
  pendingDiagnosis: any | null;
  runState: { stage: string; status: string };
  busy: boolean;
  selectedTableId?: string | null;
  onSelectTable?: (tableId: string) => void;
  onSolve: () => Promise<void>;
  onSaveVenue: (venue: Venue) => Promise<void>;
  onApplyRelaxation: (kind: string, params: Record<string, unknown>) => Promise<void>;
}

export const OverviewAndVenue: React.FC<OverviewAndVenueProps> = ({
  mode,
  problem,
  derivedTables,
  activePlan,
  pendingDiagnosis,
  runState,
  busy,
  selectedTableId: controlledSelectedId,
  onSelectTable: controlledOnSelect,
  onSolve,
  onSaveVenue,
  onApplyRelaxation,
}) => {
  const [localSelectedId, setLocalSelectedId] = useState<string | null>(
    derivedTables[16]?.id || derivedTables[0]?.id || null
  );
  const selectedTableId = controlledSelectedId !== undefined ? controlledSelectedId : localSelectedId;
  const setSelectedTableId = (id: string) => {
    setLocalSelectedId(id);
    controlledOnSelect?.(id);
  };
  const [categoryFilter, setCategoryFilter] = useState<TableCategory | "all">("all");

  const counts = useMemo(() => computeLegendCounts(derivedTables), [derivedTables]);
  const hallCapacity = derivedTables.reduce((total, table) => total + (table.closed ? 0 : table.capacity), 0);
  const selectedIdx = derivedTables.findIndex((t) => t.id === selectedTableId);
  const selectedTable = selectedIdx >= 0 ? derivedTables[selectedIdx] : null;
  const goPrevTable = () => {
    if (derivedTables.length === 0) return;
    const nextIdx = selectedIdx <= 0 ? derivedTables.length - 1 : selectedIdx - 1;
    setSelectedTableId(derivedTables[nextIdx].id);
  };
  const goNextTable = () => {
    if (derivedTables.length === 0) return;
    const nextIdx = selectedIdx >= derivedTables.length - 1 ? 0 : selectedIdx + 1;
    setSelectedTableId(derivedTables[nextIdx].id);
  };

  const totalGuests = problem.guests.length;
  const seatedCount = activePlan ? Object.keys(activePlan.assignments).length : null;
  const unseatedCount = seatedCount !== null ? Math.max(0, totalGuests - seatedCount) : null;
  const hardConflicts = activePlan
    ? activePlan.violations.filter((v) => v.severity === "HARD").length
    : null;

  const conflictTableIds = new Set<string>();
  if (activePlan) {
    for (const v of activePlan.violations) {
      if (v.severity === "HARD" && v.tableIds) {
        for (const tid of v.tableIds) conflictTableIds.add(tid);
      }
    }
  }

  const toggleClosed = async (tableId: string) => {
    const nextTables = problem.venue.tables.map((t) =>
      t.id === tableId ? { ...t, closed: !t.closed } : t
    );
    await onSaveVenue({ ...problem.venue, tables: nextTables });
  };

  const toggleDraughtOverride = async (tableId: string) => {
    const derived = derivedTables.find((t) => t.id === tableId);
    const nextTables = problem.venue.tables.map((t) =>
      t.id === tableId
        ? {
            ...t,
            draughtRiskOverride:
              t.draughtRiskOverride == null ? !(derived?.draughtRisk ?? false) : null,
          }
        : t
    );
    await onSaveVenue({ ...problem.venue, tables: nextTables });
  };

  const toggleDoorOpen = async (featureId: string) => {
    const nextFeatures = problem.venue.features.map((f) =>
      f.id === featureId ? { ...f, isOpen: !(f.isOpen ?? true) } : f
    );
    await onSaveVenue({ ...problem.venue, features: nextFeatures });
  };

  const doors = problem.venue.features.filter(
    (f) => f.kind === "door" || f.kind === "window" || f.kind === "tentFlap"
  );

  return (
    <div className="space-y-6">
      {/* Stat Cards */}
      <div className="overview-stats grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-ivory-50">
          <CardContent className="p-4 flex items-center gap-3.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amberbrand-700">
              <Users className="h-5 w-5" />
            </span>
            <div>
              <div className="text-xs font-medium text-navy-700/70">Guests</div>
              <div className="font-serif text-2xl font-semibold text-navy-900">{totalGuests}</div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-sage-50/70">
          <CardContent className="p-4 flex items-center gap-3.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sage-100 text-sage-700">
              <Armchair className="h-5 w-5" />
            </span>
            <div>
              <div className="text-xs font-medium text-navy-700/70">Seated</div>
              <div className="font-serif text-2xl font-semibold text-navy-900">
                {seatedCount !== null ? seatedCount : "Not run"}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-red-50/50">
          <CardContent className="p-4 flex items-center gap-3.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-100 text-red-700">
              <UserX className="h-5 w-5" />
            </span>
            <div>
              <div className="text-xs font-medium text-navy-700/70">Unseated</div>
              <div className="font-serif text-2xl font-semibold text-navy-900">
                {unseatedCount !== null ? unseatedCount : "Not run"}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white">
          <CardContent className="p-4 flex items-center gap-3.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-ivory-200 text-navy-800">
              <ShieldAlert className="h-5 w-5" />
            </span>
            <div>
              <div className="text-xs font-medium text-navy-700/70">Rule conflicts</div>
              <div className="font-serif text-2xl font-semibold text-navy-900">
                {hardConflicts !== null ? hardConflicts : "Not run"}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Infeasible / Unknown Banner */}
      {pendingDiagnosis && (runState.status === "WAITING_RELAXATION" || runState.status === "UNKNOWN") && (
        <Card className="border-red-300 bg-red-50">
          <CardContent className="p-5 space-y-3">
            <div className="flex items-center gap-2 text-red-800 font-semibold">
              <AlertTriangle className="h-5 w-5" />
              {runState.status === "UNKNOWN"
                ? "Solver reached time limit without proving feasibility or infeasibility (UNKNOWN)"
                : "No valid seating plan exists under current constraints (INFEASIBLE)"}
            </div>
            <p className="text-sm text-red-900/90">{pendingDiagnosis.summary}</p>
            {(pendingDiagnosis.suggestions || []).length > 0 && (
              <div className="flex flex-wrap gap-2">
                {(pendingDiagnosis.suggestions || []).map((sug: any) => (
                  <Button
                    key={sug.id}
                    size="sm"
                    disabled={busy}
                    onClick={() => onApplyRelaxation(sug.kind, sug.params || {})}
                  >
                    {sug.title}
                  </Button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Hall Map + Selected Table Panel */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-semibold text-navy-900">
          {mode === "overview" ? "Winter Hall floor plan" : "Edit the 2D venue plan"}
        </div>

        {/* Computed Legend Filter Strip */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setCategoryFilter("all")}
            className={`rounded-full border px-2.5 py-1 font-medium ${
              categoryFilter === "all"
                ? "border-navy-900 bg-navy-900 text-ivory-50"
                : "border-ivory-300 bg-white text-navy-800"
            }`}
          >
            All ({counts.totalTables})
          </button>
          <button
            type="button"
            onClick={() => setCategoryFilter(categoryFilter === "warm" ? "all" : "warm")}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-medium ${
              categoryFilter === "warm"
                ? "border-amberbrand-600 bg-amberbrand-600 text-white"
                : "border-amber-300 bg-amber-50 text-amber-900"
            }`}
          >
            <Flame className="h-3 w-3" /> Warm ({counts.warm})
          </button>
          <button
            type="button"
            onClick={() => setCategoryFilter(categoryFilter === "draughty" ? "all" : "draughty")}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-medium ${
              categoryFilter === "draughty"
                ? "border-sky-700 bg-sky-700 text-white"
                : "border-sky-300 bg-sky-50 text-sky-900"
            }`}
          >
            <Snowflake className="h-3 w-3" /> Draughty ({counts.draughty})
          </button>
          <button
            type="button"
            onClick={() => setCategoryFilter(categoryFilter === "accessible" ? "all" : "accessible")}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-medium ${
              categoryFilter === "accessible"
                ? "border-sage-600 bg-sage-600 text-white"
                : "border-emerald-300 bg-emerald-50 text-emerald-900"
            }`}
          >
            <Accessibility className="h-3 w-3" /> Accessible ({counts.accessible})
          </button>
          <button
            type="button"
            onClick={() => setCategoryFilter(categoryFilter === "normal" ? "all" : "normal")}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-medium ${
              categoryFilter === "normal"
                ? "border-navy-700 bg-navy-700 text-white"
                : "border-ivory-300 bg-ivory-100 text-navy-800"
            }`}
          >
            <Armchair className="h-3 w-3" /> Normal ({counts.normal})
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start xl:items-stretch">
        <div className={mode === "overview" ? "xl:col-span-8 flex h-full flex-col overflow-hidden rounded-xl border border-ivory-300 bg-white shadow-card" : "xl:col-span-8 space-y-4"}>
          {mode === "venue" ? (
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
              showLegend={false}
            />
          ) : (
            <Suspense
              fallback={
                <div className="aspect-video flex items-center justify-center rounded-xl border border-ivory-300 bg-ivory-100 text-navy-800 text-sm">
                  Loading hall view...
                </div>
              }
            >
              <PlateHallView
                variant="overview"
                tables={derivedTables}
                features={problem.venue.features}
                activePlan={activePlan}
                selectedTableId={selectedTableId}
                onSelectTable={setSelectedTableId}
                categoryFilter={categoryFilter}
                onChangeFilter={setCategoryFilter}
                conflictTableIds={conflictTableIds}
                showLegend={false}
              />
            </Suspense>
          )}

          {mode === "overview" && (
            <div className="flex flex-1 flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-white to-amber-50/70 px-5 py-4 sm:px-7">
              <div>
                <p className="text-sm font-semibold text-navy-900">Explore the floor plan</p>
                <p className="mt-0.5 text-xs text-navy-700">Choose a numbered table to review guests, capacity, and rule status in the panel beside the map.</p>
              </div>
              <span className="rounded-full border border-gold-300 bg-white px-3 py-1 text-xs font-semibold text-navy-900">{derivedTables.length} tables · {hallCapacity} places</span>
            </div>
          )}

          {mode === "venue" && doors.length > 0 && (
            <Card>
              <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm font-medium text-navy-900">
                  Doors &amp; Draught Sources
                </div>
                <div className="flex flex-wrap gap-2">
                  {doors.map((d) => {
                    const open = d.isOpen ?? true;
                    return (
                      <Button
                        key={d.id}
                        size="sm"
                        variant={open ? "outline" : "sage"}
                        disabled={busy}
                        onClick={() => toggleDoorOpen(d.id)}
                      >
                        <Flame className="h-3.5 w-3.5" />
                        {d.name}: {open ? "Open (Close)" : "Closed (Open)"}
                      </Button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="xl:col-span-4">
          <TableDetailPanel
            table={selectedTable}
            problem={problem}
            activePlan={activePlan}
            editableVenue={mode === "venue"}
            busy={busy}
            onPrevTable={goPrevTable}
            onNextTable={goNextTable}
            onToggleClosed={toggleClosed}
            onToggleDraughtOverride={toggleDraughtOverride}
            showPhoto={false}
          />
        </div>
      </div>

      {/* Bottom Generate Plan Bar */}
      <Card className="relative overflow-hidden border-gold-300/80 bg-gradient-to-r from-ivory-50 via-white to-amber-50/70">
        <svg
          aria-hidden="true"
          viewBox="0 0 320 96"
          className="pointer-events-none absolute right-28 bottom-0 h-24 w-64 opacity-25"
        >
          <path d="M0 96 Q70 72 150 84 T320 78 L320 96 Z" fill="#D4B475" />
          <polygon points="75,85 95,28 115,85" fill="#94A3B8" opacity="0.6" />
          <polygon points="120,86 135,44 150,86" fill="#94A3B8" opacity="0.5" />
          <circle cx="48" cy="24" r="2" fill="#C77A1A" />
          <circle cx="178" cy="18" r="1.5" fill="#C77A1A" />
        </svg>
        <CardContent className="relative z-10 p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amberbrand-600" />
              <h2 className="font-serif text-xl font-semibold text-navy-900">
                {activePlan ? "Seating plan generated" : "Ready to create your seating plan"}
              </h2>
              {activePlan && (
                <Badge
                  variant={
                    activePlan.status === "OPTIMAL" || activePlan.status === "FEASIBLE"
                      ? "success"
                      : "danger"
                  }
                >
                  <CheckCircle2 className="h-3 w-3" />
                  {activePlan.status} · {activePlan.wallTimeSeconds?.toFixed(2)} s
                </Badge>
              )}
            </div>
            <p className="text-sm text-navy-700/75">
              {activePlan
                ? `Warm requests unmet: ${activePlan.warmRequestsUnmet ?? 0}${
                    activePlan.warmRequestsBestBound != null
                      ? ` (solver best bound: ${activePlan.warmRequestsBestBound})`
                      : ""
                  } · Theoretical bound: ${activePlan.warmRequestLowerBound ?? 0}.`
                : `Seat all ${totalGuests} guests across ${derivedTables.length} tables respecting accessibility, warmth, and family rules.`}
            </p>
          </div>

          <Button size="lg" disabled={busy} onClick={onSolve}>
            <Play className="h-4 w-4 fill-current" />
            {busy ? "Solving..." : activePlan ? "Re-generate plan" : "Generate plan"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};
