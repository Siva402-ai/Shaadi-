import React, { useMemo, useRef, useState } from "react";
import {
  Accessibility,
  Armchair,
  Flame,
  Lock,
  Maximize2,
  Minimize2,
  ShieldCheck,
  Snowflake,
  Utensils,
  Wine,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import overviewPlateUrl from "../assets/plates/overview-hall-plate.webp";
import hall3dPlateUrl from "../assets/plates/hall-3d-plate-v2.webp";
import tableWarmUrl from "../assets/plates/table-warm.webp";
import tableDraughtyUrl from "../assets/plates/table-draughty.webp";
import tableAccessibleUrl from "../assets/plates/table-accessible.webp";
import tableNormalUrl from "../assets/plates/table-normal.webp";
import { SeatingPlan, TableDerived, VenueFeature } from "../generated/types";
import {
  classifyTable,
  computeLegendCounts,
  formatShortTableId,
  formatTableLabel,
  parseTableNumber,
  TableCategory,
} from "../lib/hallData";
import {
  HALL_3D_PLATE_CONFIG,
  OVERVIEW_PLATE_CONFIG,
  projectTableIndex,
} from "../lib/plateProjection";
import { cn } from "../lib/utils";

interface PlateHallViewProps {
  variant: "overview" | "3d";
  tables: TableDerived[];
  features: VenueFeature[];
  activePlan: SeatingPlan | null;
  selectedTableId: string | null;
  onSelectTable: (tableId: string) => void;
  categoryFilter?: TableCategory | "all";
  onChangeFilter?: (cat: TableCategory | "all") => void;
  conflictTableIds?: Set<string>;
  showLegend?: boolean;
}

const SPRITE_BY_CAT: Record<TableCategory, string> = {
  warm: tableWarmUrl,
  draughty: tableDraughtyUrl,
  accessible: tableAccessibleUrl,
  normal: tableNormalUrl,
};

const BADGE_STYLE: Record<TableCategory, string> = {
  warm: "bg-amber-50/95 text-amber-950 border-amber-400",
  draughty: "bg-sky-50/95 text-sky-950 border-sky-400",
  accessible: "bg-emerald-50/95 text-emerald-950 border-emerald-500",
  normal: "bg-ivory-50/95 text-navy-900 border-gold-300",
};

export const PlateHallView: React.FC<PlateHallViewProps> = ({
  variant,
  tables,
  features,
  activePlan,
  selectedTableId,
  onSelectTable,
  categoryFilter = "all",
  onChangeFilter,
  conflictTableIds,
  showLegend = true,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const is3D = variant === "3d";
  const plateSrc = is3D ? hall3dPlateUrl : overviewPlateUrl;
  const projCfg = is3D ? HALL_3D_PLATE_CONFIG : OVERVIEW_PLATE_CONFIG;
  const counts = useMemo(() => computeLegendCounts(tables), [tables]);

  const seatedByTable = useMemo(() => {
    const map = new Map<string, number>();
    if (activePlan) {
      for (const a of Object.values(activePlan.assignments)) {
        map.set(a.tableId, (map.get(a.tableId) || 0) + 1);
      }
    }
    return map;
  }, [activePlan]);

  const openDoors = features.some((f) => f.kind === "door" && (f.isOpen ?? true));

  const rowAnchors = useMemo(
    () =>
      Array.from({ length: 7 }, (_, r) => {
        const p = projectTableIndex(r * 8 + 1, projCfg);
        return {
          row: r + 1,
          topPct: p.topPct,
          leftPct: is3D ? p.leftPct - 6.2 : 14.5,
        };
      }),
    [projCfg, is3D]
  );

  const colAnchors = useMemo(
    () =>
      Array.from({ length: 8 }, (_, c) => {
        const p = projectTableIndex(48 + c + 1, projCfg);
        return { col: c + 1, leftPct: p.leftPct, topPct: p.topPct + 7.5 };
      }),
    [projCfg]
  );

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen?.();
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  };

  return (
    <div
      ref={containerRef}
      className={cn(
        "relative w-full overflow-hidden rounded-xl border shadow-card select-none",
        is3D ? "border-navy-700 bg-navy-950" : "border-ivory-300 bg-ivory-100"
      )}
    >
      {/* Static Scene Wrapper (exact 1024:573 aspect ratio on Overview, 16:9 on 3D) */}
      <div
        className={cn(
          "relative w-full transition-transform duration-150 ease-out",
          is3D ? "aspect-video" : "aspect-[1024/573]"
        )}
        style={{ transform: `scale(${zoom})` }}
      >
        <img
          src={plateSrc}
          alt={
            is3D
              ? "3D winter wedding hall architectural plate"
              : "Overview winter wedding hall architectural plate"
          }
          className="h-full w-full object-cover pointer-events-none"
        />

        {/* Soft Warm Heater Glow Pulses (3D view) */}
        {is3D && (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-[28%] top-[14%] h-16 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-400/30 blur-xl animate-pulse"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-[63%] top-[14%] h-16 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-400/30 blur-xl animate-pulse"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-[77%] top-[44%] h-24 w-16 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-400/30 blur-xl animate-pulse"
            />
          </>
        )}

        {/* Dashed Green Step-Free Path + Cold-Draught Arrows (3D view only) */}
        {is3D && (
          <svg
            viewBox="0 0 1600 900"
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            <path
              d="M 278 440 L 210 755 L 760 755"
              fill="none"
              stroke="#4ADE80"
              strokeWidth="5"
              strokeDasharray="14 10"
              opacity="0.9"
            />
            {openDoors && (
              <g stroke="#38BDF8" strokeWidth="3.5" fill="none" opacity="0.85">
                <path d="M 740 785 L 740 742 M 730 754 L 740 742 L 750 754" />
                <path d="M 800 785 L 800 735 M 790 747 L 800 735 L 810 747" />
                <path d="M 860 785 L 860 742 M 850 754 L 860 742 L 870 754" />
              </g>
            )}
          </svg>
        )}

        {/* Architectural Label Chips */}
        {is3D ? (
          <>
            <span className="pointer-events-none absolute left-[49%] top-[10%] -translate-x-1/2 rounded-full border border-gold-300 bg-ivory-50/95 px-2.5 py-0.5 text-[11px] font-semibold text-navy-900 shadow-sm">
              Wedding Stage (North)
            </span>
            <span className="pointer-events-none absolute left-[28%] top-[18%] -translate-x-1/2 inline-flex items-center gap-1 rounded-full border border-gold-300 bg-ivory-50/95 px-2.5 py-0.5 text-[10px] font-semibold text-navy-900 shadow-sm">
              <Wine className="h-3 w-3 text-amberbrand-600" /> Bar (North-West)
            </span>
            <span className="pointer-events-none absolute left-[61%] top-[12%] -translate-x-1/2 inline-flex items-center gap-1 rounded-full border border-gold-300 bg-ivory-50/95 px-2.5 py-0.5 text-[10px] font-semibold text-amber-900 shadow-sm">
              <Flame className="h-3 w-3 text-amberbrand-600" /> Heaters (North)
            </span>
            <span className="pointer-events-none absolute left-[65%] top-[21%] -translate-x-1/2 inline-flex items-center gap-1 rounded-full border border-gold-300 bg-ivory-50/95 px-2.5 py-0.5 text-[10px] font-semibold text-navy-900 shadow-sm">
              <Utensils className="h-3 w-3 text-amberbrand-600" /> Buffet (North-East)
            </span>
            <span className="pointer-events-none absolute left-[78%] top-[44%] -translate-x-1/2 inline-flex items-center gap-1 rounded-full border border-gold-300 bg-ivory-50/95 px-2.5 py-0.5 text-[10px] font-semibold text-amber-900 shadow-sm">
              <Flame className="h-3 w-3 text-amberbrand-600" /> Heaters (East)
            </span>
            <span className="pointer-events-none absolute left-[48%] top-[31%] -translate-x-1/2 rounded-full border border-gold-300 bg-ivory-50/95 px-3 py-0.5 text-[11px] font-semibold text-navy-900 shadow-sm">
              Dance Floor
            </span>
            <span className="pointer-events-none absolute left-[11.5%] top-[55%] -translate-x-1/2 inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-ivory-50/95 px-2 py-0.5 text-[10px] font-semibold text-sage-700 shadow-sm">
              <Accessibility className="h-3 w-3" /> Accessible Ramp
            </span>
            <span className="pointer-events-none absolute left-[48%] top-[93%] -translate-x-1/2 rounded-full border border-sky-300 bg-ivory-50/95 px-2.5 py-0.5 text-[10px] font-semibold text-sky-900 shadow-sm">
              Main Entrance (South)
            </span>
          </>
        ) : (
          <>
            <span className="pointer-events-none absolute left-1/2 top-[13.5%] -translate-x-1/2 rounded-full border border-gold-300 bg-ivory-50/95 px-3.5 py-0.5 text-[11px] font-semibold text-navy-900 shadow-xs">
              Stage
            </span>
            <span className="pointer-events-none absolute left-1/2 top-[21.5%] -translate-x-1/2 font-serif italic text-xs font-semibold text-amber-900/90">
              Dance Floor
            </span>
            <span className="pointer-events-none absolute left-[5.8%] top-[61%] -translate-x-1/2 inline-flex flex-col items-center rounded-lg border border-emerald-300/80 bg-ivory-50/95 px-2 py-1 text-center text-[10px] font-semibold leading-tight text-navy-900 shadow-xs">
              <Accessibility className="h-3.5 w-3.5 mb-0.5 text-navy-900" />
              Accessible
              <br />
              Ramp
            </span>
            <span className="pointer-events-none absolute left-1/2 top-[93%] -translate-x-1/2 rounded-full border border-gold-300 bg-ivory-50/95 px-3.5 py-0.5 text-[11px] font-semibold text-navy-900 shadow-xs">
              Main Entrance
            </span>
          </>
        )}

        {/* Row Labels R1-R7 */}
        {rowAnchors.map((ra) => (
          <span
            key={ra.row}
            style={{ left: `${ra.leftPct}%`, top: `${ra.topPct}%` }}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-md bg-white/90 border border-ivory-300/90 px-1.5 py-0.5 text-[10px] font-bold text-navy-900 shadow-xs"
          >
            {is3D ? `Row ${ra.row}` : `R${ra.row}`}
          </span>
        ))}

        {/* Col Labels Col 1-Col 8 on 3D view */}
        {is3D &&
          colAnchors.map((ca) => (
            <span
              key={ca.col}
              style={{ left: `${ca.leftPct}%`, top: `${ca.topPct}%` }}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-md bg-ivory-50/90 border border-ivory-300 px-1.5 py-0.5 text-[9px] font-bold text-navy-900 shadow-xs"
            >
              Col {ca.col}
            </span>
          ))}

        {/* 56 Calibrated Table Sprites + Number-Only Center Overlay */}
        {tables.map((t) => {
          const num = parseTableNumber(t.id);
          const pos = projectTableIndex(num, projCfg);
          const cat = classifyTable(t);
          const isSelected = selectedTableId === t.id;
          const hasConflict = conflictTableIds?.has(t.id);
          const dimmed = categoryFilter !== "all" && categoryFilter !== cat;
          const seatedCount = seatedByTable.get(t.id) || 0;
          const tooltipText = `${formatTableLabel(t.id)} · ${cat}${t.closed ? " · CLOSED" : ""}${
            activePlan ? ` · ${seatedCount}/${t.capacity} seated` : ` · ${t.capacity} seats`
          }`;

          return (
            <button
              key={t.id}
              type="button"
              title={tooltipText}
              onClick={() => onSelectTable(t.id)}
              aria-label={tooltipText}
              style={{
                left: `${pos.leftPct}%`,
                top: `${pos.topPct}%`,
                width: `${pos.widthPct}%`,
                aspectRatio: is3D ? "1 / 1" : "1 / 0.78",
              }}
              className={cn(
                "group absolute -translate-x-1/2 -translate-y-1/2 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amberbrand-600",
                dimmed ? "opacity-25" : "opacity-100",
                isSelected && "z-30"
              )}
            >
              {/* Selection or Conflict Glow Ring (static, no scale movement) */}
              {(isSelected || hasConflict) && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute -inset-1 rounded-full ring-2",
                    hasConflict
                      ? "ring-red-500 bg-red-500/20"
                      : "ring-amber-400 bg-amber-400/20 shadow-[0_0_14px_rgba(245,158,11,0.8)]"
                  )}
                />
              )}

              {/* Rendered Table Sprite (squashed to 1:0.78 on Overview to match perspective) */}
              <img
                src={SPRITE_BY_CAT[cat]}
                alt=""
                draggable={false}
                className={cn(
                  "h-full w-full drop-shadow-xs",
                  is3D ? "object-contain" : "object-fill",
                  t.closed && "grayscale brightness-75"
                )}
              />

              {/* Crisp Table Number Only */}
              <span
                className={cn(
                  "absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center rounded-full border px-1.5 min-w-[20px] h-[20px] text-[10px] font-bold leading-none shadow-xs",
                  t.closed
                    ? "border-red-600 bg-red-600 text-white"
                    : BADGE_STYLE[cat]
                )}
              >
                {formatShortTableId(t.id)}
              </span>

              {/* Hover-only Tooltip Pill (occupancy + type icon) */}
              <span
                aria-hidden="true"
                className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap z-40 inline-flex items-center gap-1 rounded-md bg-navy-900/95 px-2 py-0.5 text-[10px] font-medium text-ivory-50 shadow-md"
              >
                {t.closed ? (
                  <Lock className="h-2.5 w-2.5 text-red-400" />
                ) : cat === "warm" ? (
                  <Flame className="h-2.5 w-2.5 text-amber-400" />
                ) : cat === "draughty" ? (
                  <Snowflake className="h-2.5 w-2.5 text-sky-400" />
                ) : cat === "accessible" ? (
                  <Accessibility className="h-2.5 w-2.5 text-emerald-400" />
                ) : null}
                <span>
                  {t.closed
                    ? "Closed"
                    : activePlan
                    ? `${seatedCount}/${t.capacity}`
                    : `${t.capacity} seats`}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Left Legend Card on 3D View */}
      {is3D && showLegend && (
        <div className="absolute top-3 left-3 z-30 w-44 rounded-xl border border-ivory-300/95 bg-ivory-50/95 p-2.5 text-[11px] shadow-lg space-y-1.5">
          <div className="font-serif text-sm font-semibold text-navy-900">
            Table Legend ({counts.totalTables} tables)
          </div>
          <button
            type="button"
            onClick={() => onChangeFilter?.(categoryFilter === "warm" ? "all" : "warm")}
            className="w-full flex items-center justify-between rounded-md px-1.5 py-1 hover:bg-amber-50"
          >
            <span className="inline-flex items-center gap-1.5 text-amber-950">
              <Flame className="h-3.5 w-3.5 text-amberbrand-600" /> Warm table
            </span>
            <strong>{counts.warm}</strong>
          </button>
          <button
            type="button"
            onClick={() => onChangeFilter?.(categoryFilter === "draughty" ? "all" : "draughty")}
            className="w-full flex items-center justify-between rounded-md px-1.5 py-1 hover:bg-sky-50"
          >
            <span className="inline-flex items-center gap-1.5 text-sky-950">
              <Snowflake className="h-3.5 w-3.5 text-sky-600" /> Draughty table
            </span>
            <strong>{counts.draughty}</strong>
          </button>
          <button
            type="button"
            onClick={() => onChangeFilter?.(categoryFilter === "accessible" ? "all" : "accessible")}
            className="w-full flex items-center justify-between rounded-md px-1.5 py-1 hover:bg-emerald-50"
          >
            <span className="inline-flex items-center gap-1.5 text-emerald-950">
              <Accessibility className="h-3.5 w-3.5 text-sage-600" /> Accessible
            </span>
            <strong>{counts.accessible}</strong>
          </button>
          <button
            type="button"
            onClick={() => onChangeFilter?.(categoryFilter === "normal" ? "all" : "normal")}
            className="w-full flex items-center justify-between rounded-md px-1.5 py-1 hover:bg-ivory-100"
          >
            <span className="inline-flex items-center gap-1.5 text-navy-900">
              <Armchair className="h-3.5 w-3.5 text-navy-700" /> Regular table
            </span>
            <strong>{counts.normal}</strong>
          </button>
          <div className="pt-1 border-t border-ivory-200 text-[10px] text-sage-700 flex items-center gap-1.5">
            <span className="inline-block w-4 border-t-2 border-dashed border-sage-600" />
            Step-free path
          </div>
        </div>
      )}

      {/* Top-right Zoom & Fullscreen Controls */}
      <div className="absolute top-3 right-3 z-30 flex items-center gap-1 rounded-lg border border-ivory-300/90 bg-ivory-50/95 p-1 shadow-sm">
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => setZoom((z) => Math.max(1, Number((z - 0.15).toFixed(2))))}
          className="rounded p-1 text-navy-900 hover:bg-ivory-200"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <span className="px-1.5 text-[11px] font-semibold text-navy-800">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
          className="rounded p-1 text-navy-900 hover:bg-ivory-200"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          aria-label="Toggle fullscreen"
          onClick={toggleFullscreen}
          className="rounded p-1 text-navy-900 hover:bg-ivory-200"
        >
          {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Footer Chip on 3D View */}
      {is3D && (
        <div className="absolute bottom-3 left-3 z-30 inline-flex items-center gap-1.5 rounded-full border border-ivory-300/90 bg-ivory-50/95 px-3 py-1 text-[11px] font-medium text-navy-800 shadow-sm">
          <ShieldCheck className="h-3.5 w-3.5 text-sage-600" />
          Illustrative hall · seating data is live
        </div>
      )}
    </div>
  );
};

export default PlateHallView;
