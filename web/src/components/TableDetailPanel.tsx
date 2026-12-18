import React from "react";
import {
  Accessibility,
  AlertTriangle,
  Armchair,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flame,
  Lock,
  Snowflake,
  Unlock,
  Users,
  Wind,
} from "lucide-react";
import { Guest, SeatingPlan, SeatingProblem, TableDerived } from "../generated/types";
import { classifyTable, formatTableLabel, getRawTable, seatSummaryText } from "../lib/hallData";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

interface TableDetailPanelProps {
  table: TableDerived | null;
  problem: SeatingProblem;
  activePlan: SeatingPlan | null;
  editableVenue?: boolean;
  busy?: boolean;
  onPrevTable?: () => void;
  onNextTable?: () => void;
  onToggleClosed?: (tableId: string) => void;
  onToggleDraughtOverride?: (tableId: string) => void;
  showPhoto?: boolean;
}

export const TableDetailPanel: React.FC<TableDetailPanelProps> = ({
  table,
  problem,
  activePlan,
  editableVenue = false,
  busy = false,
  onPrevTable,
  onNextTable,
  onToggleClosed,
  onToggleDraughtOverride,
  showPhoto = false,
}) => {
  if (!table) {
    return (
      <Card className="h-full">
        <CardHeader>
          <CardTitle>Select a table</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-navy-700/75">
          Click any table on the hall map to inspect its category, seat capacity, assigned guests, and rule status.
        </CardContent>
      </Card>
    );
  }

  const cat = classifyTable(table);
  const rawTable = getRawTable(problem.venue.tables, table.id);

  const guestMap = new Map<string, Guest>(problem.guests.map((g) => [g.id, g]));
  const partyMap = new Map(problem.parties.map((p) => [p.id, p.name]));

  const seatedGuests: Array<{ guest: Guest; seatIndex: number }> = [];
  if (activePlan) {
    for (const [gid, asgn] of Object.entries(activePlan.assignments)) {
      if (asgn.tableId === table.id) {
        const g = guestMap.get(gid);
        if (g) seatedGuests.push({ guest: g, seatIndex: asgn.seatIndex });
      }
    }
    seatedGuests.sort((a, b) => a.seatIndex - b.seatIndex);
  }

  const tableViolations =
    activePlan?.violations.filter(
      (v) =>
        v.tableIds?.includes(table.id) ||
        v.guestIds?.some((gid) => seatedGuests.some((sg) => sg.guest.id === gid))
    ) ?? [];
  const hardViolations = tableViolations.filter((v) => v.severity === "HARD");

  const typeBadge =
    cat === "warm" ? (
      <Badge variant="warm">
        <Flame className="h-3 w-3" /> Warm
      </Badge>
    ) : cat === "draughty" ? (
      <Badge variant="draughty">
        <Snowflake className="h-3 w-3" /> Draughty
      </Badge>
    ) : cat === "accessible" ? (
      <Badge variant="accessible">
        <Accessibility className="h-3 w-3" /> Accessible
      </Badge>
    ) : (
      <Badge variant="normal">
        <Armchair className="h-3 w-3" /> Normal
      </Badge>
    );

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CardTitle className="text-2xl">{formatTableLabel(table.id)}</CardTitle>
            {typeBadge}
          </div>
          <div className="flex items-center gap-1">
            {table.closed && (
              <Badge variant="danger">
                <Lock className="h-3 w-3" /> Closed
              </Badge>
            )}
            {(onPrevTable || onNextTable) && (
              <div className="inline-flex items-center rounded-lg border border-ivory-300 bg-white">
                <button
                  type="button"
                  aria-label="Previous table"
                  onClick={onPrevTable}
                  className="p-1 text-navy-800 hover:bg-ivory-100 rounded-l-lg"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next table"
                  onClick={onNextTable}
                  className="p-1 text-navy-800 hover:bg-ivory-100 rounded-r-lg border-l border-ivory-200"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>
        {showPhoto && (
          <div className="relative mt-3 overflow-hidden rounded-xl border border-gold-300/70 bg-ivory-100">
            <img src="/3d/table-detail-photo.webp" alt="Illustrative wedding table setting" className="aspect-[16/9] w-full object-cover" />
            <span className="absolute bottom-2 left-2 rounded-full bg-ivory-50/95 px-2.5 py-1 text-[10px] font-medium text-navy-800 shadow-sm">Style preview · seating data below</span>
          </div>
        )}
        <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-navy-700/80 pt-1">
          <div className="rounded-lg bg-ivory-100 px-2.5 py-2">
            <div className="text-[11px] text-navy-700/60">Seats</div>
            <div className="font-semibold text-navy-900">{seatSummaryText(table)}</div>
          </div>
          <div className="rounded-lg bg-ivory-100 px-2.5 py-2">
            <div className="text-[11px] text-navy-700/60">Seated</div>
            <div className="font-semibold text-navy-900">
              {activePlan ? `${seatedGuests.length} / ${table.capacity}` : `Not run / ${table.capacity}`}
            </div>
          </div>
        </div>
        {/* Occupancy Progress Bar */}
        <div className="mt-2 space-y-1">
          <div className="h-1.5 w-full rounded-full bg-ivory-200 overflow-hidden">
            <div
              className="h-full rounded-full bg-sage-600 transition-all"
              style={{
                width: `${activePlan ? Math.min(100, Math.round((seatedGuests.length / Math.max(1, table.capacity)) * 100)) : 0}%`,
              }}
            />
          </div>
        </div>
        <div className="mt-1 flex items-center justify-between text-xs text-navy-700/70">
          <span>Warmth score: <strong>{table.warmth.toFixed(1)}</strong></span>
          <span>Tier {table.tier}</span>
        </div>
      </CardHeader>

      <CardContent className="flex-1 flex flex-col justify-between space-y-4">
        {/* Rule Status */}
        <div className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-navy-700/70">
            Rule status
          </div>
          {!activePlan ? (
            <div className="rounded-lg border border-ivory-300 bg-ivory-50 px-3 py-2 text-xs text-navy-700/75">
              Generate a seating plan to validate guest placements at this table.
            </div>
          ) : hardViolations.length > 0 ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-3.5 w-3.5" />
                {hardViolations.length} hard rule conflict(s)
              </div>
              {hardViolations.map((v, i) => (
                <div key={i}>• {v.message}</div>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-sage-50 px-3 py-2 text-xs font-medium text-sage-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              All mandatory rules satisfied
            </div>
          )}
        </div>

        {/* Guest List */}
        <div className="space-y-2 flex-1 min-h-0">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-navy-700/70">
            <span className="inline-flex items-center gap-1">
              <Users className="h-3.5 w-3.5" /> Seated guests ({seatedGuests.length})
            </span>
          </div>

          {!activePlan ? (
            <p className="text-xs text-navy-700/65 italic">No plan generated yet.</p>
          ) : seatedGuests.length === 0 ? (
            <p className="text-xs text-navy-700/65 italic">No guests assigned to this table.</p>
          ) : (
            <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
              {seatedGuests.map(({ guest, seatIndex }) => (
                <div
                  key={guest.id}
                  className="flex items-center justify-between rounded-lg border border-ivory-200 bg-ivory-50 px-2.5 py-1.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-navy-900 truncate">{guest.name}</div>
                    <div className="text-[11px] text-navy-700/65 truncate">
                      {partyMap.get(guest.partyId) || guest.partyId} · Seat {seatIndex + 1}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 ml-2">
                    {guest.wheelchair && (
                      <span title="Wheelchair user" className="text-sage-700">
                        <Accessibility className="h-3.5 w-3.5" />
                      </span>
                    )}
                    {guest.coldSensitive && (
                      <span title="Draught-sensitive" className="text-amberbrand-700">
                        <Flame className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Venue Controls when on Venue tab */}
        {editableVenue && rawTable && (
          <div className="pt-3 border-t border-ivory-200 flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={rawTable.closed ? "sage" : "destructive"}
              disabled={busy}
              onClick={() => onToggleClosed?.(rawTable.id)}
            >
              {rawTable.closed ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
              {rawTable.closed ? "Reopen Table" : "Close Table (H6)"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => onToggleDraughtOverride?.(rawTable.id)}
            >
              <Wind className="h-3.5 w-3.5" />
              {table.draughtRisk ? "Clear Draught" : "Mark Draughty"}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
