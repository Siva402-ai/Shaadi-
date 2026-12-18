import React from "react";
import {
  Accessibility,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flame,
  Info,
  Lock,
  Snowflake,
  User,
  Users,
} from "lucide-react";
import { Guest, SeatingPlan, SeatingProblem, TableDerived } from "../generated/types";
import { classifyTable, formatTableLabel } from "../lib/hallData";
import { Badge } from "./ui/badge";

interface Hall3DPreviewSidebarProps {
  table: TableDerived | null;
  problem: SeatingProblem;
  activePlan: SeatingPlan | null;
  snapshotUrl?: string | null;
  onPrevTable: () => void;
  onNextTable: () => void;
}

export const Hall3DPreviewSidebar: React.FC<Hall3DPreviewSidebarProps> = ({
  table,
  problem,
  activePlan,
  snapshotUrl,
  onPrevTable,
  onNextTable,
}) => {
  if (!table) {
    return (
      <aside className="w-full lg:w-[330px] shrink-0 border-l border-ivory-300 bg-ivory-50 p-5 flex flex-col justify-center text-sm text-navy-700/75">
        Select a table in the 3D hall to inspect its details and guests.
      </aside>
    );
  }

  const cat = classifyTable(table);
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

  const capacityText = table.accessible
    ? `${table.capacity} chairs + ${table.wheelchairSlots ?? 2} wheelchair spaces`
    : `${table.capacity} chairs`;

  const isDemo =
    problem.eventId === "demo-winter-hall-56" || problem.eventId === "seed-shaadi-400";
  const isVerified = Boolean((problem.venue as any)?.verified);

  const occupancyPct = activePlan
    ? Math.min(100, Math.round((seatedGuests.length / Math.max(1, table.capacity)) * 100))
    : 0;

  return (
    <aside
      aria-label="Selected table details"
      className="w-full lg:w-[330px] shrink-0 border-l border-ivory-300 bg-ivory-50 flex flex-col justify-between overflow-y-auto max-h-[calc(100vh-124px)]"
    >
      <div className="p-5 space-y-4">
        {/* Title + Prev/Next + Type Badge */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif text-2xl font-semibold text-navy-900">
              {formatTableLabel(table.id)}
            </h2>
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous table"
                onClick={onPrevTable}
                className="flex h-7 w-7 items-center justify-center rounded-full border border-ivory-300 bg-white text-navy-800 hover:bg-ivory-100"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Next table"
                onClick={onNextTable}
                className="flex h-7 w-7 items-center justify-center rounded-full border border-ivory-300 bg-white text-navy-800 hover:bg-ivory-100"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {cat === "warm" && (
              <Badge variant="warm">
                <Flame className="h-3 w-3" /> Warm
              </Badge>
            )}
            {cat === "draughty" && (
              <Badge variant="draughty">
                <Snowflake className="h-3 w-3" /> Draughty
              </Badge>
            )}
            {cat === "accessible" && (
              <Badge variant="accessible">
                <Accessibility className="h-3 w-3" /> Accessible
              </Badge>
            )}
            {cat === "normal" && <Badge variant="normal">Regular</Badge>}
            {table.closed && (
              <Badge variant="danger">
                <Lock className="h-3 w-3" /> Closed
              </Badge>
            )}
          </div>
        </div>

        {/* Representative venue photograph; assignments below remain live data. */}
        <div className="relative overflow-hidden rounded-xl border border-ivory-300 bg-navy-950 aspect-[16/10] flex items-center justify-center">
          {snapshotUrl ? (
            <img
              src={snapshotUrl}
              alt="Illustrative wedding table setting"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="text-xs text-ivory-200/75 px-3 text-center">
              Live 3D close-up of {formatTableLabel(table.id)}
            </div>
          )}
          <span className="absolute bottom-2 left-2 rounded-full bg-ivory-50/95 px-2.5 py-1 text-[10px] font-medium text-navy-900 shadow-sm">Style preview</span>
        </div>

        {/* Capacity + Occupancy */}
        <div className="space-y-2.5 text-xs">
          <div className="flex items-center gap-2 text-navy-900 font-medium">
            <Users className="h-4 w-4 text-navy-700/70 shrink-0" />
            <span>{capacityText}</span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-navy-900">
              <span className="text-navy-700/80">Occupancy</span>
              <span className="font-semibold">
                {activePlan ? `${seatedGuests.length} / ${table.capacity} guests` : "Not seated yet"}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-ivory-200 overflow-hidden">
              <div
                className="h-full rounded-full bg-sage-600 transition-all"
                style={{ width: `${occupancyPct}%` }}
              />
            </div>
          </div>

          {/* Rule status */}
          {table.closed ? (
            <div className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-red-800 font-medium">
              <Lock className="h-3.5 w-3.5 shrink-0" />
              Table closed (0 capacity)
            </div>
          ) : !activePlan ? (
            <div className="rounded-lg border border-ivory-300 bg-white px-2.5 py-2 text-navy-700/75">
              Not seated yet — generate a plan to assign guests.
            </div>
          ) : hardViolations.length > 0 ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-red-800 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                {hardViolations[0].message}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-sage-50 px-2.5 py-2 text-sage-700 font-medium">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              All rules satisfied
            </div>
          )}
        </div>

        {/* Assigned Guests List */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-navy-900">
            Assigned guests ({activePlan ? seatedGuests.length : 0})
          </div>
          {!activePlan ? (
            <p className="text-xs text-navy-700/65 italic">Not seated yet.</p>
          ) : seatedGuests.length === 0 ? (
            <p className="text-xs text-navy-700/65 italic">No guests assigned.</p>
          ) : (
            <div className="space-y-1.5">
              {seatedGuests.map(({ guest, seatIndex }) => (
                <div
                  key={guest.id}
                  className="flex items-center justify-between rounded-lg border border-ivory-200 bg-white px-2.5 py-2 text-xs shadow-2xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <User className="h-3.5 w-3.5 text-navy-700/60 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-medium text-navy-900 truncate">{guest.name}</div>
                      <div className="text-[10px] text-navy-700/65 truncate">
                        {partyMap.get(guest.partyId) || guest.partyId} · Seat {seatIndex + 1}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 ml-1.5">
                    {guest.wheelchair && (
                      <span title="Wheelchair" className="text-sage-700">
                        <Accessibility className="h-3.5 w-3.5" />
                      </span>
                    )}
                    {guest.prefersWarm && (
                      <span title="Prefers warm" className="text-amberbrand-600">
                        <Flame className="h-3.5 w-3.5" />
                      </span>
                    )}
                    {guest.coldSensitive && (
                      <span title="Draught-sensitive" className="text-sky-700">
                        <Snowflake className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Honest Footer Note */}
      <div className="border-t border-ivory-200 px-5 py-3 text-[11px] text-navy-700/75 flex items-center gap-2">
        <Info className="h-3.5 w-3.5 shrink-0 text-navy-700/60" />
        <span>
          {isVerified
            ? "Venue labels are organizer verified."
            : isDemo
            ? "Demo data · seeded winter hall"
            : "Organizer event data"}
        </span>
      </div>
    </aside>
  );
};
