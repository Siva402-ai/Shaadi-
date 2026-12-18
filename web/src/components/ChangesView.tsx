import React, { useEffect, useMemo, useState } from "react";
import {
  Accessibility,
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Lock,
  ShieldCheck,
  UserMinus,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import {
  RepairDiff,
  RsvpChange,
  SeatingPlan,
  SeatingProblem,
  TableDerived,
  Venue,
} from "../generated/types";
import { formatTableLabel } from "../lib/hallData";
import { MiniDiffHallSvg } from "./MiniDiffHallSvg";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Input } from "./ui/input";

interface ChangesViewProps {
  problem: SeatingProblem;
  derivedTables: TableDerived[];
  activePlan: SeatingPlan | null;
  pendingRepair: SeatingPlan | null;
  pendingDiagnosis: any | null;
  runState: { stage: string; status: string };
  busy: boolean;
  onSubmitRsvp: (change: RsvpChange) => Promise<void>;
  onDecideRsvp: (approved: boolean) => Promise<void>;
  onCloseTableAndRepair: (venue: Venue) => Promise<void>;
  onApplyRelaxation: (kind: string, params: Record<string, unknown>) => Promise<void>;
}

export const ChangesView: React.FC<ChangesViewProps> = ({
  problem,
  derivedTables,
  activePlan,
  pendingRepair,
  pendingDiagnosis,
  runState,
  busy,
  onSubmitRsvp,
  onDecideRsvp,
  onCloseTableAndRepair,
  onApplyRelaxation,
}) => {
  const [changeTab, setChangeTab] = useState<"late_family" | "cancel" | "close_table">("late_family");
  const [familyName, setFamilyName] = useState("Mehta Family (Late RSVP)");
  const [partySize, setPartySize] = useState(4);
  const [needsWheelchair, setNeedsWheelchair] = useState(false);
  const [coldSensitive, setColdSensitive] = useState(false);
  const [prefersWarm, setPrefersWarm] = useState(false);
  const [cancelPartyId, setCancelPartyId] = useState(problem.parties[2]?.id || problem.parties[0]?.id || "");
  const [closeTableId, setCloseTableId] = useState("T03");

  // Review plan: pendingRepair if awaiting approval, otherwise activePlan with diff (e.g. table closure)
  const reviewPlan = pendingRepair || (activePlan?.diff ? activePlan : null);
  const diff = (reviewPlan?.diff as unknown as RepairDiff | null | undefined) ?? null;

  // Collapse the Change Request drawer automatically once a diff result exists
  const [formOpen, setFormOpen] = useState(!diff);
  useEffect(() => {
    if (diff) setFormOpen(false);
  }, [diff]);

  const partyMap = useMemo(
    () => new Map(problem.parties.map((p) => [p.id, p.name])),
    [problem.parties]
  );

  const { changedTableIds, changedTableCounts } = useMemo(() => {
    const ids = new Set<string>();
    const counts = new Map<string, number>();
    for (const m of diff?.moves || []) {
      if (m.fromTableId) {
        ids.add(m.fromTableId);
        counts.set(m.fromTableId, (counts.get(m.fromTableId) || 0) + 1);
      }
      if (m.toTableId) {
        ids.add(m.toTableId);
        counts.set(m.toTableId, (counts.get(m.toTableId) || 0) + 1);
      }
    }
    return { changedTableIds: ids, changedTableCounts: counts };
  }, [diff]);

  const hardViolations =
    reviewPlan?.violations.filter((v) => v.severity === "HARD") ?? [];
  const accessViolations = hardViolations.filter(
    (v) =>
      v.constraintId?.toLowerCase().includes("wheelchair") ||
      v.constraintId?.toLowerCase().includes("access") ||
      v.constraintId?.toLowerCase().includes("walk") ||
      v.message?.toLowerCase().includes("wheelchair")
  );
  const sepViolations = hardViolations.filter(
    (v) =>
      v.constraintId?.toLowerCase().includes("apart") ||
      v.constraintId?.toLowerCase().includes("split") ||
      v.constraintId?.toLowerCase().includes("together") ||
      v.message?.toLowerCase().includes("apart")
  );

  // Build plain-language subline and Decision summary naming the exact tables involved
  const changeSubline = useMemo(() => {
    if (!diff) {
      return "Submit a late family, cancellation, or table closure (e.g. T3 heater failure) and inspect the diff.";
    }
    if (diff.addedGuestCount > 0 && diff.movedGuestCount === 0 && diff.removedGuestCount === 0) {
      return `A family of ${diff.addedGuestCount} has RSVPed late. Review the revised plan before approving.`;
    }
    if (diff.removedGuestCount > 0 && diff.addedGuestCount === 0) {
      return `${diff.removedGuestCount} guest(s) cancelled. Review the updated seating chart before approving.`;
    }
    return `${diff.movedGuestCount} existing guest(s) relocated at repair level ${diff.levelUsed}. Review the changes below.`;
  }, [diff]);

  const decisionSummary = useMemo(() => {
    if (!diff) return "";
    const toTables = Array.from(
      new Set(diff.moves.map((m) => m.toTableId).filter((x): x is string => Boolean(x)))
    ).map(formatTableLabel);
    const fromTables = Array.from(
      new Set(diff.moves.map((m) => m.fromTableId).filter((x): x is string => Boolean(x)))
    ).map(formatTableLabel);

    if (diff.addedGuestCount > 0 && diff.movedGuestCount === 0 && diff.removedGuestCount === 0) {
      const targetStr = toTables.join(", ") || "open seats";
      return `${targetStr} had free seats for ${diff.addedGuestCount} new guest(s). No existing assignments changed. Mandatory accessibility and separation rules remain satisfied.`;
    }
    if (diff.removedGuestCount > 0 && diff.addedGuestCount === 0 && diff.movedGuestCount === 0) {
      return `${diff.removedGuestCount} cancelled guest(s) removed from ${fromTables.join(", ") || "their table"}. No existing guests moved.`;
    }
    const movePairs = Array.from(
      new Set(
        diff.moves
          .filter((m) => m.fromTableId && m.toTableId)
          .map((m) => `${formatTableLabel(m.fromTableId!)} → ${formatTableLabel(m.toTableId!)}`)
      )
    ).slice(0, 4);
    return `${diff.movedGuestCount} existing guest(s) moved (${movePairs.join(", ")}${
      movePairs.length >= 4 ? ", …" : ""
    }) at repair level ${diff.levelUsed}. ${
      hardViolations.length === 0
        ? "Mandatory accessibility and separation rules remain satisfied."
        : `${hardViolations.length} hard-rule conflict(s) detected.`
    }`;
  }, [diff, hardViolations.length]);

  const handleLateFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    const pid = `P_LATE_${Date.now().toString(36).slice(-4)}`;
    const count = Math.max(1, Math.min(10, partySize));
    const guests = Array.from({ length: count }, (_, idx) => ({
      id: `${pid}_G${idx + 1}`,
      partyId: pid,
      name: `${familyName.trim() || "Late Guest"} #${idx + 1}`,
      age: 35,
      wheelchair: idx === 0 && needsWheelchair,
      coldSensitive,
      prefersWarm,
      needsConfirmedByOrganizer: true,
    }));
    await onSubmitRsvp({
      changeId: `rsvp_${Date.now().toString(36)}`,
      changeType: "ADD_PARTY",
      newParty: {
        id: pid,
        name: familyName.trim() || "Late Family",
        side: "both",
        closeness: 1,
        keepTogether: true,
        maxSplit: 1,
      },
      newGuests: guests,
    });
  };

  const handleCancelParty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelPartyId) return;
    await onSubmitRsvp({
      changeId: `cancel_${Date.now().toString(36)}`,
      changeType: "CANCEL_PARTY",
      partyId: cancelPartyId,
    });
  };

  const handleCloseTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!closeTableId) return;
    const nextTables = problem.venue.tables.map((t) =>
      t.id === closeTableId ? { ...t, closed: true } : t
    );
    await onCloseTableAndRepair({ ...problem.venue, tables: nextTables });
  };

  return (
    <div className="space-y-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-navy-900 leading-tight">
            Review the change
          </h1>
          <p className="mt-0.5 text-sm text-navy-700/75">{changeSubline}</p>
        </div>

        <div className="flex items-center gap-2">
          {reviewPlan && (
            <Badge
              variant={
                reviewPlan.status === "OPTIMAL" || reviewPlan.status === "FEASIBLE"
                  ? "success"
                  : "danger"
              }
              className="px-3 py-1 text-xs"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Solver result: {reviewPlan.status}, {reviewPlan.wallTimeSeconds?.toFixed(2)} s
            </Badge>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => setFormOpen((v) => !v)}
          >
            Change request
            {formOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </Button>
        </div>
      </div>

      {/* Collapsible Change Request Drawer */}
      {formOpen && (
        <Card>
          <CardHeader className="pb-2 pt-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base">Change request</CardTitle>
              <div className="flex flex-wrap gap-1.5">
                <Button
                  size="sm"
                  variant={changeTab === "late_family" ? "default" : "outline"}
                  onClick={() => setChangeTab("late_family")}
                >
                  <UserPlus className="h-3.5 w-3.5" /> Late family
                </Button>
                <Button
                  size="sm"
                  variant={changeTab === "cancel" ? "default" : "outline"}
                  onClick={() => setChangeTab("cancel")}
                >
                  <UserMinus className="h-3.5 w-3.5" /> Cancellation
                </Button>
                <Button
                  size="sm"
                  variant={changeTab === "close_table" ? "default" : "outline"}
                  onClick={() => setChangeTab("close_table")}
                >
                  <Lock className="h-3.5 w-3.5" /> Table closure
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pb-3.5">
            {!activePlan && (
              <p className="mb-2 text-xs text-amberbrand-700">
                Generate an initial seating plan on Overview or Seating Plan first.
              </p>
            )}
            {changeTab === "late_family" && (
              <form onSubmit={handleLateFamily} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end text-xs">
                <div className="sm:col-span-4">
                  <label className="block font-semibold mb-1">Family name</label>
                  <Input value={familyName} onChange={(e) => setFamilyName(e.target.value)} />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">Party size</label>
                  <Input
                    type="number"
                    min={1}
                    max={10}
                    value={partySize}
                    onChange={(e) => setPartySize(Number(e.target.value) || 1)}
                  />
                </div>
                <div className="sm:col-span-4 flex flex-wrap gap-3 pb-2">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={needsWheelchair} onChange={(e) => setNeedsWheelchair(e.target.checked)} />
                    Wheelchair
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={coldSensitive} onChange={(e) => setColdSensitive(e.target.checked)} />
                    Draught-sensitive
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={prefersWarm} onChange={(e) => setPrefersWarm(e.target.checked)} />
                    Prefers warm
                  </label>
                </div>
                <div className="sm:col-span-2">
                  <Button type="submit" size="sm" disabled={busy || !activePlan} className="w-full">
                    Run RSVP repair
                  </Button>
                </div>
              </form>
            )}

            {changeTab === "cancel" && (
              <form onSubmit={handleCancelParty} className="flex flex-wrap items-end gap-3 text-xs">
                <div className="flex-1 min-w-[220px]">
                  <label className="block font-semibold mb-1">Family / party to cancel</label>
                  <select
                    className="h-9 w-full rounded-lg border border-ivory-300 bg-white px-2.5 text-xs"
                    value={cancelPartyId}
                    onChange={(e) => setCancelPartyId(e.target.value)}
                  >
                    {problem.parties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.id})
                      </option>
                    ))}
                  </select>
                </div>
                <Button type="submit" size="sm" disabled={busy || !activePlan}>
                  Remove &amp; compute diff
                </Button>
              </form>
            )}

            {changeTab === "close_table" && (
              <form onSubmit={handleCloseTable} className="flex flex-wrap items-end gap-3 text-xs">
                <div className="flex-1 min-w-[220px]">
                  <label className="block font-semibold mb-1">Table to close (e.g. T03 heater failure)</label>
                  <select
                    className="h-9 w-full rounded-lg border border-ivory-300 bg-white px-2.5 text-xs"
                    value={closeTableId}
                    onChange={(e) => setCloseTableId(e.target.value)}
                  >
                    {derivedTables
                      .filter((t) => !t.closed)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {formatTableLabel(t.id)} ({t.id})
                        </option>
                      ))}
                  </select>
                </div>
                <Button type="submit" size="sm" variant="destructive" disabled={busy || !activePlan}>
                  Close table &amp; repair
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      )}

      {/* INFEASIBLE or UNKNOWN Diagnosis */}
      {pendingDiagnosis && (runState.status === "WAITING_RELAXATION" || runState.status === "UNKNOWN") && (
        <Card className="border-red-300 bg-red-50">
          <CardContent className="p-4 space-y-2.5">
            <div className="flex items-center gap-2 font-semibold text-red-800 text-sm">
              <AlertTriangle className="h-4 w-4" />
              {runState.status === "UNKNOWN"
                ? "Solver returned UNKNOWN within the time limit (not proved infeasible)"
                : "No valid repair exists under current constraints (INFEASIBLE)"}
            </div>
            <p className="text-xs text-red-900">{pendingDiagnosis.summary}</p>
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

      {/* Main Diff View */}
      {diff && reviewPlan && (
        <>
          {/* Row of 4 Stat Cards */}
          <div className="change-stats grid grid-cols-2 lg:grid-cols-4 gap-3" aria-label="Change diff summary">
            <Card className="bg-sage-50 border-emerald-200/80">
              <CardContent className="px-4 py-3 flex items-center gap-3">
                <Users className="h-5 w-5 text-sage-700 shrink-0" />
                <div className="flex items-baseline gap-1.5">
                  <span className="font-serif text-2xl font-semibold text-navy-900">
                    {diff.addedGuestCount}
                  </span>{" "}
                  <span className="text-xs font-medium text-navy-800">guests added</span>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="px-4 py-3 flex items-center gap-3">
                <ArrowLeftRight className="h-5 w-5 text-navy-800 shrink-0" />
                <div className="flex items-baseline gap-1.5">
                  <span className="font-serif text-2xl font-semibold text-navy-900">
                    {diff.movedGuestCount}
                  </span>{" "}
                  <span className="text-xs font-medium text-navy-800">existing guests moved</span>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="px-4 py-3 flex items-center gap-3">
                <XCircle className="h-5 w-5 text-navy-800 shrink-0" />
                <div className="flex items-baseline gap-1.5">
                  <span className="font-serif text-2xl font-semibold text-navy-900">
                    {diff.removedGuestCount}
                  </span>{" "}
                  <span className="text-xs font-medium text-navy-800">cancelled</span>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="px-4 py-3 flex items-center gap-3">
                <ShieldCheck className="h-5 w-5 text-sage-700 shrink-0" />
                <div className="flex items-baseline gap-1.5">
                  <span className="font-serif text-2xl font-semibold text-navy-900">
                    {hardViolations.length}
                  </span>{" "}
                  <span className="text-xs font-medium text-navy-800">hard-rule conflicts</span>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Main Grid: Before Map (40%) + Green Arrow + After Map (40%) + Decision Card (20%) */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr_0.55fr] gap-3 items-stretch">
            <Card>
              <CardContent className="p-3">
                <div className="mb-1.5 flex items-baseline justify-between">
                  <span className="font-serif text-base font-semibold text-navy-900">
                    Before (current plan)
                  </span>
                  <span className="text-[11px] text-navy-700/70">
                    {derivedTables.length} tables · 7 rows × 8 cols
                  </span>
                </div>
                <MiniDiffHallSvg
                  tables={derivedTables}
                  highlightTableIds={changedTableIds}
                  highlightCounts={changedTableCounts}
                />
              </CardContent>
            </Card>

            <div className="hidden lg:flex items-center justify-center px-0.5">
              <ArrowRight className="h-6 w-6 text-sage-600" />
            </div>

            <Card>
              <CardContent className="p-3">
                <div className="mb-1.5 flex items-baseline justify-between">
                  <span className="font-serif text-base font-semibold text-navy-900">
                    After (revised plan)
                  </span>
                  <span className="text-[11px] text-navy-700/70">
                    {derivedTables.length} tables · Level {diff.levelUsed}
                  </span>
                </div>
                <MiniDiffHallSvg
                  tables={derivedTables}
                  highlightTableIds={changedTableIds}
                  highlightCounts={changedTableCounts}
                />
              </CardContent>
            </Card>

            <Card className="flex flex-col justify-between">
              <CardHeader className="p-4 pb-2">
                <CardTitle className="text-xl">Decision</CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-1 flex-1 flex flex-col justify-between space-y-3 text-xs">
                <div className="rounded-xl border border-emerald-200 bg-sage-50 p-3 text-navy-900 flex items-start gap-2">
                  <Info className="h-4 w-4 shrink-0 mt-0.5 text-sage-700" />
                  <p className="leading-relaxed">{decisionSummary}</p>
                </div>

                <div className="divide-y divide-ivory-200 border-t border-ivory-200">
                  <div className="py-2.5 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 font-medium text-navy-900">
                        <Accessibility className="h-4 w-4 text-navy-700" /> Accessibility rules
                      </span>
                      {accessViolations.length === 0 ? (
                        <CheckCircle2 className="h-4 w-4 text-sage-600" />
                      ) : (
                        <XCircle className="h-4 w-4 text-red-600" />
                      )}
                    </div>
                    {accessViolations.length > 0 && (
                      <div className="text-[11px] text-red-700">{accessViolations[0].message}</div>
                    )}
                  </div>
                  <div className="py-2.5 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 font-medium text-navy-900">
                        <Users className="h-4 w-4 text-navy-700" /> Separation rules
                      </span>
                      {sepViolations.length === 0 ? (
                        <CheckCircle2 className="h-4 w-4 text-sage-600" />
                      ) : (
                        <XCircle className="h-4 w-4 text-red-600" />
                      )}
                    </div>
                    {sepViolations.length > 0 && (
                      <div className="text-[11px] text-red-700">{sepViolations[0].message}</div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Changes (N) Table */}
          <Card>
            <CardHeader className="px-4 py-2.5 border-b border-ivory-200">
              <CardTitle className="text-lg">Changes ({diff.moves.length})</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto max-h-56 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-ivory-100 border-b border-ivory-300 text-navy-800">
                    <tr>
                      <th className="px-4 py-2 font-semibold">Guest name</th>
                      <th className="px-4 py-2 font-semibold">Relationship / Family</th>
                      <th className="px-4 py-2 font-semibold">Assignment (revised plan)</th>
                      <th className="px-4 py-2 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ivory-200">
                    {diff.moves.map((m) => {
                      const statusLabel = !m.fromTableId
                        ? "New guest"
                        : !m.toTableId
                        ? "Removed"
                        : "Moved";
                      const variant = !m.fromTableId
                        ? "success"
                        : !m.toTableId
                        ? "danger"
                        : "warning";
                      return (
                        <tr key={m.guestId}>
                          <td className="px-4 py-2 font-medium text-navy-900">{m.guestName}</td>
                          <td className="px-4 py-2 text-navy-700/80">
                            {m.partyId ? partyMap.get(m.partyId) || m.partyId : "—"}
                          </td>
                          <td className="px-4 py-2">
                            {m.toTableId
                              ? m.fromTableId
                                ? `${formatTableLabel(m.fromTableId)} → ${formatTableLabel(m.toTableId)}`
                                : formatTableLabel(m.toTableId)
                              : `Removed from ${m.fromTableId ? formatTableLabel(m.fromTableId) : "plan"}`}
                          </td>
                          <td className="px-4 py-2">
                            <Badge variant={variant}>{statusLabel}</Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Right-aligned Reject / Approve Footer */}
          {pendingRepair && (
            <div className="flex justify-end gap-3 pt-1">
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => onDecideRsvp(false)}
              >
                Reject proposal
              </Button>
              <Button
                disabled={busy || hardViolations.length > 0}
                onClick={() => onDecideRsvp(true)}
              >
                Approve revised plan
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
