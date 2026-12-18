import React, { useState } from "react";
import { Flame, Lock, Wind } from "lucide-react";
import { SeatingProblem, TableDerived, Venue } from "../generated/types";

interface Props {
  problem: SeatingProblem;
  derivedTables: TableDerived[];
  onSaveVenue: (venue: Venue) => Promise<void>;
  busy: boolean;
}

export const VenueEditor: React.FC<Props> = ({ problem, derivedTables, onSaveVenue, busy }) => {
  const [selectedTableId, setSelectedTableId] = useState<string>(derivedTables[0]?.id || "T01");
  const scale = 28;
  const svgW = problem.venue.widthMeters * scale;
  const svgH = problem.venue.heightMeters * scale;

  const rawTable = problem.venue.tables.find((t) => t.id === selectedTableId);
  const derived = derivedTables.find((t) => t.id === selectedTableId);

  const toggleFeatureOpen = async (featureId: string) => {
    const nextFeatures = problem.venue.features.map((f) =>
      f.id === featureId ? { ...f, isOpen: !(f.isOpen ?? true) } : f
    );
    await onSaveVenue({ ...problem.venue, features: nextFeatures });
  };

  const updateTableField = async (patch: Record<string, unknown>) => {
    const nextTables = problem.venue.tables.map((t) =>
      t.id === selectedTableId ? { ...t, ...patch } : t
    );
    await onSaveVenue({ ...problem.venue, tables: nextTables });
  };

  return (
    <div className="grid-2">
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
          <div>
            <h2 style={{ margin: 0 }}>Venue Editor ({problem.venue.widthMeters}m × {problem.venue.heightMeters}m)</h2>
            <div style={{ fontSize: "0.82rem", color: "var(--muted)" }}>
              Warmth &amp; draught overlay uses both patterns (diagonal hatch = draught risk) and numeric labels (W + Tier).
            </div>
          </div>
        </div>

        <svg
          role="img"
          aria-label="Venue editor floorplan showing tables, doors, windows, heaters, stage, ramp, and step-free routes"
          viewBox={`0 0 ${svgW} ${svgH}`}
          style={{ width: "100%", height: "auto", border: "1px solid var(--border)", borderRadius: 10, background: "#fcfaf5" }}
        >
          <defs>
            <pattern id="draughtPattern" width="8" height="8" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
              <line x1="0" y1="0" x2="0" y2="8" stroke="#1d4ed8" strokeWidth="2.5" strokeOpacity="0.45" />
            </pattern>
          </defs>

          {/* Step-free routes */}
          {(problem.venue.stepFreeRoutes || []).map((rt) => (
            <polyline
              key={rt.id}
              fill="none"
              stroke="#0f766e"
              strokeWidth={6}
              strokeDasharray="8 4"
              opacity={0.35}
              points={rt.points.map((p) => `${p.x * scale},${p.y * scale}`).join(" ")}
            />
          ))}

          {/* Features */}
          {problem.venue.features.map((f) => {
            const cx = f.x * scale;
            const cy = f.y * scale;
            const w = (f.width || 2) * scale;
            const h = (f.height || 1) * scale;
            const open = f.isOpen ?? true;
            const fill =
              f.kind === "heater"
                ? "#ea580c"
                : f.kind === "stage"
                ? "#7c1c36"
                : f.kind === "restroom"
                ? "#184369"
                : f.kind === "ramp"
                ? "#135d44"
                : open
                ? "#1d4ed8"
                : "#6b7280";

            return (
              <g key={f.id}>
                <rect x={cx - w / 2} y={cy - h / 2} width={w} height={h} rx={5} fill={fill} />
                <text x={cx} y={cy + 3} textAnchor="middle" fontSize="9.5" fill="#fff" fontWeight="700">
                  {f.kind === "heater" ? "H" : f.name}
                </text>
              </g>
            );
          })}

          {/* Tables */}
          {derivedTables.map((t) => {
            const cx = t.x * scale;
            const cy = t.y * scale;
            const r = 1.25 * scale;
            const fill = t.tier === "A" ? "#fef3c7" : t.tier === "B" ? "#eef6ff" : "#f3f4f6";
            const stroke = t.closed ? "#9f1212" : t.id === selectedTableId ? "#7c1c36" : "#4b3f36";
            return (
              <g key={t.id} onClick={() => setSelectedTableId(t.id)} style={{ cursor: "pointer" }}>
                <circle cx={cx} cy={cy} r={r} fill={fill} stroke={stroke} strokeWidth={t.id === selectedTableId ? 3.2 : 1.6} />
                {t.draughtRisk && <circle cx={cx} cy={cy} r={r} fill="url(#draughtPattern)" />}
                <text x={cx} y={cy - 4} textAnchor="middle" fontSize="10" fontWeight="700" fill="#1c1511">
                  {t.id} ({t.tier})
                </text>
                <text x={cx} y={cy + 8} textAnchor="middle" fontSize="8.5" fill="#1c1511">
                  W:{t.warmth} {t.accessible ? "♿" : ""}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Selected Table: {derived?.name}</h3>
          {derived && rawTable && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: "0.85rem" }}>
              <div>
                Derived: <strong>Tier {derived.tier}</strong> · Warmth <strong>{derived.warmth}/10</strong> ·{" "}
                Draught Risk: <strong>{derived.draughtRisk ? "YES" : "No"}</strong> · Accessible:{" "}
                <strong>{derived.accessible ? "Yes" : "No"}</strong>
              </div>
              <div>
                Distances — Stage: {derived.distStage}m · Restroom: {derived.distRestroom}m · Entrance: {derived.distEntrance}m
              </div>

              <label>
                Manual Warmth Override (blank = computed)
                <input
                  className="input"
                  type="number"
                  step="0.5"
                  min={0}
                  max={10}
                  value={rawTable.warmthOverride ?? ""}
                  onChange={(e) =>
                    updateTableField({ warmthOverride: e.target.value === "" ? null : Number(e.target.value) })
                  }
                />
              </label>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  className={`btn btn-sm ${rawTable.closed ? "btn-danger" : "btn-outline"}`}
                  disabled={busy}
                  onClick={() => updateTableField({ closed: !rawTable.closed })}
                >
                  <Lock size={13} /> {rawTable.closed ? "Closed (Click to Reopen)" : "Close Table (H6)"}
                </button>
                <button
                  className="btn btn-sm btn-outline"
                  disabled={busy}
                  onClick={() =>
                    updateTableField({
                      draughtRiskOverride: rawTable.draughtRiskOverride === null ? !derived.draughtRisk : null,
                    })
                  }
                >
                  <Wind size={13} /> Toggle Draught Override
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Doors, Windows &amp; Tent Flaps</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {problem.venue.features
              .filter((f) => f.kind === "door" || f.kind === "window" || f.kind === "tentFlap")
              .map((f) => {
                const open = f.isOpen ?? true;
                return (
                  <div key={f.id} className="guest-row">
                    <span>
                      <strong>{f.name}</strong> ({f.kind})
                    </span>
                    <button
                      className={`btn btn-sm ${open ? "btn-accent" : "btn-emerald"}`}
                      disabled={busy}
                      onClick={() => toggleFeatureOpen(f.id)}
                    >
                      <Flame size={12} /> {open ? "Open (Close)" : "Closed (Open)"}
                    </button>
                  </div>
                );
              })}
          </div>
        </div>
      </div>
    </div>
  );
};
