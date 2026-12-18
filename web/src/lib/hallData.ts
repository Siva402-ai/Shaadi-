import { TableDerived, TableRaw } from "../generated/types";

export type TableCategory = "warm" | "draughty" | "accessible" | "normal";

export const LOCKED_WARM_NUMS = new Set([1, 2, 3, 4, 5, 6, 7, 8, 16, 24, 32, 40]);
export const LOCKED_DRAUGHTY_NUMS = new Set([49, 50, 51, 52, 53, 54, 55, 56]);
export const LOCKED_ACCESSIBLE_NUMS = new Set([17, 18, 25, 26, 33, 34]);

export function parseTableNumber(id: string): number {
  const m = id.match(/\d+/);
  return m ? Number(m[0]) : 0;
}

export function formatShortTableId(id: string): string {
  const num = parseTableNumber(id);
  return num > 0 ? String(num) : id;
}

export function formatTableLabel(id: string): string {
  const num = parseTableNumber(id);
  return num > 0 ? `Table ${num}` : id;
}

export function classifyTable(table: Pick<TableDerived, "accessible" | "draughtRisk" | "tier">): TableCategory {
  if (table.accessible) return "accessible";
  if (table.draughtRisk) return "draughty";
  if (table.tier === "A") return "warm";
  return "normal";
}

export interface LegendCounts {
  warm: number;
  draughty: number;
  accessible: number;
  normal: number;
  closed: number;
  totalTables: number;
  totalCapacity: number;
  openCapacity: number;
}

export function computeLegendCounts(tables: TableDerived[]): LegendCounts {
  let warm = 0;
  let draughty = 0;
  let accessible = 0;
  let normal = 0;
  let closed = 0;
  let totalCapacity = 0;
  let openCapacity = 0;

  for (const t of tables) {
    totalCapacity += t.capacity;
    if (t.closed) {
      closed += 1;
    } else {
      openCapacity += t.capacity;
    }
    const cat = classifyTable(t);
    if (cat === "warm") warm += 1;
    else if (cat === "draughty") draughty += 1;
    else if (cat === "accessible") accessible += 1;
    else normal += 1;
  }

  return {
    warm,
    draughty,
    accessible,
    normal,
    closed,
    totalTables: tables.length,
    totalCapacity,
    openCapacity,
  };
}

export function seatSummaryText(table: Pick<TableDerived, "accessible" | "capacity" | "wheelchairSlots">): string {
  if (table.accessible) {
    const wc = table.wheelchairSlots ?? 2;
    return `${table.capacity} chairs + ${wc} wheelchair spaces`;
  }
  return `${table.capacity} seats`;
}

/**
 * Generates the canonical 56-table Winter Hall layout for fallback / unit verification.
 */
export function buildLockedHallTables(): TableDerived[] {
  const out: TableDerived[] = [];
  for (let n = 1; n <= 56; n += 1) {
    const row = Math.floor((n - 1) / 8);
    const col = (n - 1) % 8;
    const accessible = LOCKED_ACCESSIBLE_NUMS.has(n);
    const warm = LOCKED_WARM_NUMS.has(n);
    const draughtRisk = LOCKED_DRAUGHTY_NUMS.has(n);
    const id = `T${String(n).padStart(2, "0")}`;
    out.push({
      id,
      name: `Table ${String(n).padStart(2, "0")}`,
      capacity: accessible ? 6 : 8,
      x: 3.8 + col * 3.2,
      y: 5.0 + row * 2.8,
      shape: "round",
      closed: false,
      warmth: warm ? 8.5 : accessible ? 7.0 : draughtRisk ? 2.5 : 6.2,
      draughtRisk,
      tier: warm ? "A" : draughtRisk ? "C" : "B",
      accessible,
      wheelchairSlots: accessible ? 2 : 0,
      distStage: 4 + row * 2.8,
      distRestroom: 4 + col * 2.5,
      distEntrance: 20 - row * 2.5,
      adjacentTableIds: [],
    });
  }
  return out;
}

export function getRawTable(rawTables: TableRaw[], id: string): TableRaw | undefined {
  return rawTables.find((t) => t.id === id);
}
