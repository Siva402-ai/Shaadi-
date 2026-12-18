import React, { useEffect, useState } from "react";
import {
  DndContext,
  DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import {
  Accessibility,
  AlertTriangle,
  CheckCircle2,
  GripVertical,
  Lock,
  Sparkles,
  Unlock,
  UserPlus,
  XCircle,
} from "lucide-react";
import { Guest, RepairDiff, RsvpChange, SeatingPlan, SeatingProblem, TableDerived } from "../generated/types";
import { STRINGS, Lang } from "../i18n";

interface Props {
  lang: Lang;
  problem: SeatingProblem;
  derivedTables: TableDerived[];
  activePlan: SeatingPlan | null;
  pendingRepair: SeatingPlan | null;
  pendingDiagnosis: any | null;
  runState: { stage: string; status: string; profileScores: Record<string, any> };
  onSolve: () => Promise<void>;
  onValidateEdit: (guestId: string, targetTableId: string) => Promise<{ valid: boolean; violations: any[] }>;
  onCommitEdit: (guestId: string, targetTableId: string) => Promise<void>;
  onPinGuest: (guestId: string, tableId: string | null) => Promise<void>;
  onSubmitRsvp: (change: RsvpChange) => Promise<void>;
  onDecideRsvp: (approved: boolean) => Promise<void>;
  onApplyRelaxation: (kind: string, params: Record<string, unknown>) => Promise<void>;
  busy: boolean;
}

const DraggableGuestRow: React.FC<{
  guest: Guest;
  seatIndex: number;
  isSelected: boolean;
  onSelect: () => void;
  onTogglePin: () => void;
  busy: boolean;
}> = ({ guest, seatIndex, isSelected, onSelect, onTogglePin, busy }) => {
  const { attributes, listeners, setNodeRef, transform } = useDraggable({
    id: guest.id,
  });
  const style = transform ? { transform: CSS.Translate.toString(transform) } : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="guest-row"
      data-testid={`guest-item-${guest.id}`}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 6, flex: 1 }}>
        <button
          type="button"
          aria-label={`Drag ${guest.name} (supports keyboard Space/Enter + arrows)`}
          className="btn btn-outline btn-sm"
          style={{ padding: "3px 5px", cursor: "grab" }}
          {...listeners}
          {...attributes}
        >
          <GripVertical size={13} />
        </button>
        <button
          type="button"
          onClick={onSelect}
          style={{
            background: "transparent",
            border: "none",
            textAlign: "left",
            cursor: "pointer",
            fontWeight: isSelected ? 800 : 600,
            color: isSelected ? "var(--primary)" : "var(--text)",
            padding: 0,
          }}
        >
          #{seatIndex + 1} · {guest.name}
        </button>
        {guest.wheelchair && <span className="badge badge-info">♿</span>}
        {guest.coldSensitive && <span className="badge badge-warn">Cold</span>}
      </div>
      <button
        type="button"
        aria-label={guest.pinnedTable ? `Unpin ${guest.name}` : `Pin ${guest.name}`}
        className={`btn btn-sm ${guest.pinnedTable ? "btn-primary" : "btn-outline"}`}
        disabled={busy}
        onClick={onTogglePin}
      >
        {guest.pinnedTable ? <Lock size={12} /> : <Unlock size={12} />}
      </button>
    </div>
  );
};

const DroppableTableTarget: React.FC<{
  table: TableDerived;
  occupancyEq: number;
  selected: boolean;
  onClick: () => void;
}> = ({ table, occupancyEq, selected, onClick }) => {
  const { isOver, setNodeRef } = useDroppable({ id: table.id });
  return (
    <button
      ref={setNodeRef}
      type="button"
      onClick={onClick}
      data-testid={`drop-table-${table.id}`}
      className={`droppable-table-card ${isOver ? "over" : ""}`}
      style={{
        cursor: "pointer",
        textAlign: "left",
        borderColor: selected ? "var(--primary)" : undefined,
        width: "100%",
      }}
    >
      <div style={{ fontWeight: 700, fontSize: "0.82rem" }}>
        {table.id} · Tier {table.tier}
      </div>
      <div style={{ fontSize: "0.74rem", color: "var(--muted)" }}>
        W {table.warmth} · {occupancyEq}/{table.capacity} eq {table.accessible ? "· ♿" : ""}
      </div>
    </button>
  );
};

export const SeatingPlanView: React.FC<Props> = ({
  lang,
  problem,
  derivedTables,
  activePlan,
  pendingRepair,
  pendingDiagnosis,
  runState,
  onSolve,
  onValidateEdit,
  onCommitEdit,
  onPinGuest,
  onSubmitRsvp,
  onDecideRsvp,
  onApplyRelaxation,
  busy,
}) => {
  const t = STRINGS[lang];
  const [selectedTableId, setSelectedTableId] = useState<string>(derivedTables[0]?.id || "T01");
  const [selectedGuestId, setSelectedGuestId] = useState<string>(problem.guests[0]?.id || "");
  const [moveTargetTableId, setMoveTargetTableId] = useState<string>(derivedTables[1]?.id || "T02");
  const [editPreview, setEditPreview] = useState<{
    guestId: string;
    targetTableId: string;
    valid: boolean;
    violations: any[];
  } | null>(null);

  const [rsvpDrawerOpen, setRsvpDrawerOpen] = useState(true);
  const [customPartyName, setCustomPartyName] = useState("Mehta Family (6)");
  const [customHeadcount, setCustomHeadcount] = useState(6);
  const [customElders, setCustomElders] = useState(2);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor)
  );

  // Debounced validatePlan check whenever moveTargetTableId changes for selectedGuestId
  useEffect(() => {
    if (!activePlan || !selectedGuestId || !moveTargetTableId) return;
    const cur = activePlan.assignments[selectedGuestId]?.tableId;
    if (!cur || cur === moveTargetTableId) {
      setEditPreview(null);
      return;
    }
    const timer = setTimeout(() => {
      onValidateEdit(selectedGuestId, moveTargetTableId)
        .then((res) =>
          setEditPreview({
            guestId: selectedGuestId,
            targetTableId: moveTargetTableId,
            valid: res.valid,
            violations: res.violations,
          })
        )
        .catch(() => undefined);
    }, 220);
    return () => clearTimeout(timer);
  }, [activePlan, selectedGuestId, moveTargetTableId, onValidateEdit]);

  const handleDragEnd = async (event: DragEndEvent) => {
    const gid = String(event.active.id);
    const tid = event.over ? String(event.over.id) : null;
    if (!tid || !activePlan) return;
    const cur = activePlan.assignments[gid]?.tableId;
    if (cur === tid) return;
    const res = await onValidateEdit(gid, tid);
    setEditPreview({ guestId: gid, targetTableId: tid, valid: res.valid, violations: res.violations });
  };

  const guestMap = new Map(problem.guests.map((g) => [g.id, g]));
  const partyMap = new Map(problem.parties.map((p) => [p.id, p]));
  const guestsByTable: Record<string, Guest[]> = {};
  const eqByTable: Record<string, number> = {};

  if (activePlan) {
    for (const g of problem.guests) {
      const a = activePlan.assignments[g.id];
      if (a) {
        (guestsByTable[a.tableId] ||= []).push(g);
        eqByTable[a.tableId] = (eqByTable[a.tableId] || 0) + (g.wheelchair ? 2 : 1);
      }
    }
  }

  const selectedTable = derivedTables.find((tb) => tb.id === selectedTableId);
  const selectedTableGuests = (guestsByTable[selectedTableId] || []).sort(
    (a, b) => (activePlan?.assignments[a.id]?.seatIndex ?? 0) - (activePlan?.assignments[b.id]?.seatIndex ?? 0)
  );
  const selectedGuestExp = activePlan?.explanations?.[selectedGuestId];

  const handleAddFamily6Elders2 = async () => {
    const newPid = `P_LATE_${Date.now().toString().slice(-4)}`;
    const newGuests = Array.from({ length: customHeadcount }).map((_, i) => ({
      id: `G_LATE_${Date.now().toString().slice(-4)}_${i}`,
      partyId: newPid,
      name: i < customElders ? `Late Elder ${i + 1} (${customPartyName})` : `Late Guest ${i + 1} (${customPartyName})`,
      age: i < customElders ? 76 : 35,
      coldSensitive: i < customElders,
      needsRestroomAccess: i < customElders,
    }));
    await onSubmitRsvp({
      changeId: `rsvp_${Date.now()}`,
      changeType: "ADD_PARTY",
      newParty: {
        id: newPid,
        name: customPartyName,
        side: "bride",
        closeness: 3,
        keepTogether: customHeadcount <= 8,
        maxSplit: 2,
      },
      newGuests,
      notes: `Late RSVP: ${customPartyName}, ${customElders} elders`,
    });
  };

  const scale = 28;
  const svgW = problem.venue.widthMeters * scale;
  const svgH = problem.venue.heightMeters * scale;

  return (
    <div>
      {/* Solve Progress Timeline */}
      <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <strong>Seating run:</strong>{" "}
          <span className={`badge ${runState.status === "SUCCEEDED" ? "badge-ok" : runState.status === "FAILED" ? "badge-err" : "badge-info"}`}>
            {runState.status} · {runState.stage}
          </span>
          {Object.keys(runState.profileScores || {}).length > 0 && (
            <div style={{ fontSize: "0.78rem", color: "var(--muted)", marginTop: 4 }}>
              {Object.entries(runState.profileScores).map(([prof, sc]: [string, any]) => (
                <span key={prof} style={{ marginRight: 12 }}>
                  <strong>{prof}</strong>: {sc.status} ({sc.wallTimeSeconds}s, minWarmth={sc.minNormalizedWarmth})
                </span>
              ))}
            </div>
          )}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn btn-primary" disabled={busy} onClick={onSolve}>
            {busy ? "Solving..." : t.solveBtn}
          </button>
          <button className="btn btn-outline" onClick={() => setRsvpDrawerOpen((v) => !v)}>
            <UserPlus size={14} /> {t.lateRsvp}
          </button>
        </div>
      </div>

      {activePlan && <div className="card" aria-label="Solver result and warm requests">
        <strong>{activePlan.status}</strong> · {activePlan.wallTimeSeconds?.toFixed(2)} s
        {activePlan.solverGap != null && <> · Objective gap {(activePlan.solverGap * 100).toFixed(2)}%</>}
        <div style={{ color: "var(--muted)", marginTop: 6 }}>
          Warm requests unmet: <strong>{activePlan.warmRequestsUnmet ?? 0}</strong>
          {activePlan.warmRequestsBestBound != null && <> · Solver best bound: <strong>{activePlan.warmRequestsBestBound}</strong> unmet</>}
          {" "}· Theoretical lower bound: <strong>{activePlan.warmRequestLowerBound ?? 0}</strong>. The bound counts warm seats after mandatory pins; family grouping can raise the true minimum.
        </div>
      </div>}

      {/* Infeasibility Diagnosis & Relaxation Prompt */}
      {pendingDiagnosis && (
        <div className="card" style={{ borderColor: "var(--danger)", background: "var(--danger-bg)" }}>
          <h3 style={{ marginTop: 0, color: "var(--danger)" }}>
            <AlertTriangle size={16} style={{ verticalAlign: "middle", marginRight: 6 }} />
            Infeasibility Diagnosis (Select a Relaxation)
          </h3>
          <p style={{ marginTop: 0 }}>{pendingDiagnosis.summary}</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {(pendingDiagnosis.suggestions || []).map((sug: any) => (
              <button
                key={sug.id}
                className="btn btn-primary btn-sm"
                disabled={busy}
                onClick={() => onApplyRelaxation(sug.kind, sug.params || {})}
              >
                {sug.title} — {sug.description}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Pending Late RSVP Diff Approval Banner */}
      {pendingRepair && (() => {
        const repairDiff = pendingRepair.diff as unknown as RepairDiff | null | undefined;
        return (
        <div className="card" data-testid="rsvp-diff-panel" style={{ borderColor: "var(--accent)", background: "#fff9ed" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <div>
              <h3 style={{ margin: 0 }}>
                Proposed Late-RSVP Diff (Level {repairDiff?.levelUsed})
              </h3>
              <div style={{ fontSize: "0.86rem" }}>
                Add <strong>{repairDiff?.addedGuestCount ?? 0}</strong>, move <strong>{repairDiff?.movedGuestCount ?? 0}</strong> existing guest(s), remove <strong>{repairDiff?.removedGuestCount ?? 0}</strong>. Moved parties: {" "}
                <strong>{repairDiff?.movedPartyCount ?? 0}</strong> party(ies); keep{" "}
                <strong>{repairDiff?.unchangedGuestCount ?? 0}</strong> unchanged.
              </div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button className="btn btn-emerald" disabled={busy} onClick={() => onDecideRsvp(true)}>
                <CheckCircle2 size={14} /> {t.approve}
              </button>
              <button className="btn btn-outline" disabled={busy} onClick={() => onDecideRsvp(false)}>
                <XCircle size={14} /> {t.reject}
              </button>
            </div>
          </div>

          {repairDiff && repairDiff.moves && repairDiff.moves.length > 0 && (
            <table className="data-table" style={{ marginTop: 10, background: "#fff" }}>
              <thead>
                <tr>
                  <th>Guest</th>
                  <th>From</th>
                  <th>To</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {repairDiff.moves.map((m) => (
                  <tr key={m.guestId}>
                    <td><strong>{m.guestName}</strong></td>
                    <td>{m.fromTableId || "New RSVP"}</td>
                    <td>{m.toTableId || "Removed"}</td>
                    <td>{m.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        );
      })()}

      {!activePlan ? (
        <div className="alert alert-info">
          No active seating plan yet. Click <strong>{t.solveBtn}</strong> above to generate a validated CP-SAT plan for all {problem.guests.length} guests.
        </div>
      ) : (
        <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
          <div className="grid-2">
            <div>
              {/* Heat-shaded SVG Floor Plan */}
              <div className="card">
                <h2 style={{ marginTop: 0 }}>Heat-Shaded Venue Seating Plan (v{activePlan.versionNumber})</h2>
                <svg
                  role="img"
                  aria-label="Seating Plan Map with warmth shading, draught patterns, and wheelchair indicators"
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  style={{ width: "100%", height: "auto", border: "1px solid var(--border)", borderRadius: 10, background: "#fcfaf5" }}
                >
                  <defs>
                    <pattern id="planDraughtHatch" width="8" height="8" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
                      <line x1="0" y1="0" x2="0" y2="8" stroke="#1d4ed8" strokeWidth="2.4" strokeOpacity="0.45" />
                    </pattern>
                    <marker id="draughtArrow" markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto">
                      <path d="M0,0 L6,3 L0,6 Z" fill="#1d4ed8" />
                    </marker>
                  </defs>

                  {problem.venue.features.map((f) => {
                    const cx = f.x * scale;
                    const cy = f.y * scale;
                    const isDraught = (f.kind === "door" || f.kind === "window" || f.kind === "tentFlap") && (f.isOpen ?? true);
                    return (
                      <g key={f.id}>
                        <rect
                          x={cx - ((f.width || 2) * scale) / 2}
                          y={cy - ((f.height || 1) * scale) / 2}
                          width={(f.width || 2) * scale}
                          height={(f.height || 1) * scale}
                          rx={4}
                          fill={f.kind === "heater" ? "#ea580c" : f.kind === "stage" ? "#7c1c36" : isDraught ? "#1d4ed8" : "#6b7280"}
                        />
                        {isDraught && (
                          <line
                            x1={cx}
                            y1={cy}
                            x2={cx + (cx < svgW / 2 ? 32 : -32)}
                            y2={cy + (cy > svgH / 2 ? -32 : 24)}
                            stroke="#1d4ed8"
                            strokeWidth={2}
                            markerEnd="url(#draughtArrow)"
                          />
                        )}
                      </g>
                    );
                  })}

                  {derivedTables.map((tb) => {
                    const cx = tb.x * scale;
                    const cy = tb.y * scale;
                    const r = 1.25 * scale;
                    const occ = eqByTable[tb.id] || 0;
                    const hasWc = (guestsByTable[tb.id] || []).some((g) => g.wheelchair);
                    const fill = tb.tier === "A" ? "#fde68a" : tb.tier === "B" ? "#dbeafe" : "#e5e7eb";
                    return (
                      <g key={tb.id} onClick={() => setSelectedTableId(tb.id)} style={{ cursor: "pointer" }}>
                        <circle
                          cx={cx}
                          cy={cy}
                          r={r}
                          fill={fill}
                          stroke={tb.id === selectedTableId ? "#7c1c36" : "#374151"}
                          strokeWidth={tb.id === selectedTableId ? 3.2 : 1.5}
                        />
                        {tb.draughtRisk && <circle cx={cx} cy={cy} r={r} fill="url(#planDraughtHatch)" />}
                        <text x={cx} y={cy - 4} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#1c1511">
                          {tb.id} ({tb.tier})
                        </text>
                        <text x={cx} y={cy + 8} textAnchor="middle" fontSize="8.5" fill="#1c1511">
                          {occ}/{tb.capacity} {hasWc ? "♿" : ""}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                {/* dnd-kit Drop Grid for Keyboard & Pointer Drag-and-Drop */}
                <h3 style={{ marginBottom: 8 }}>Quick Drop Targets (Drag Guest Here or Use Keyboard Move)</h3>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(125px, 1fr))", gap: 6, maxHeight: 200, overflowY: "auto" }}>
                  {derivedTables.map((tb) => (
                    <DroppableTableTarget
                      key={tb.id}
                      table={tb}
                      occupancyEq={eqByTable[tb.id] || 0}
                      selected={tb.id === selectedTableId}
                      onClick={() => setSelectedTableId(tb.id)}
                    />
                  ))}
                </div>
              </div>

              {/* Fairness & Tier A Allocation Panel */}
              <div className="card">
                <h3 style={{ marginTop: 0 }}>{t.fairnessPanel}</h3>
                <div className="kpi-grid" style={{ marginBottom: 10 }}>
                  <div className="kpi">
                    <div className="kpi-label">Min Norm Warmth</div>
                    <div className="kpi-val">{activePlan.scoreBreakdown.minNormalizedWarmth}</div>
                  </div>
                  <div className="kpi">
                    <div className="kpi-label">Warmth Gini</div>
                    <div className="kpi-val">{activePlan.scoreBreakdown.warmthGini}</div>
                  </div>
                  <div className="kpi">
                    <div className="kpi-label">Slack Free Seats</div>
                    <div className="kpi-val">{(activePlan.scoreBreakdown.slackRatio * 100).toFixed(1)}%</div>
                  </div>
                  <div className="kpi">
                    <div className="kpi-label">Tier A/B Free Cov</div>
                    <div className="kpi-val">{(activePlan.scoreBreakdown.tierABSlackCoverage * 100).toFixed(0)}%</div>
                  </div>
                </div>
                <div style={{ fontSize: "0.82rem", color: "var(--muted)" }}>
                  <strong>Tier A Allocation Summary:</strong>{" "}
                  {derivedTables
                    .filter((tb) => tb.tier === "A" && (guestsByTable[tb.id] || []).length > 0)
                    .slice(0, 6)
                    .map((tb) => {
                      const topParty = partyMap.get(guestsByTable[tb.id][0].partyId)?.name || guestsByTable[tb.id][0].partyId;
                      return `${tb.id} (W=${tb.warmth}) -> ${topParty}`;
                    })
                    .join(" · ")}
                </div>
              </div>
            </div>

            {/* Right Sidebar: Table Guests, dnd/keyboard edit preview, Why here?, Late RSVP Drawer */}
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {/* Instant Edit Feedback */}
              {editPreview && (
                <div className={`alert ${editPreview.valid ? "alert-ok" : "alert-err"}`} data-testid="edit-validation-banner">
                  <strong>
                    {editPreview.valid ? "Validator Passed:" : "Hard Constraint Violation:"}
                  </strong>{" "}
                  Moving {guestMap.get(editPreview.guestId)?.name} → {editPreview.targetTableId}
                  {editPreview.violations.map((v, i) => (
                    <div key={i}>• [{v.constraintId}] {v.message}</div>
                  ))}
                  <div style={{ marginTop: 8, display: "flex", gap: 6 }}>
                    {editPreview.valid && (
                      <button
                        className="btn btn-emerald btn-sm"
                        disabled={busy}
                        onClick={async () => {
                          await onCommitEdit(editPreview.guestId, editPreview.targetTableId);
                          setEditPreview(null);
                        }}
                      >
                        Commit Move
                      </button>
                    )}
                    <button className="btn btn-outline btn-sm" onClick={() => setEditPreview(null)}>
                      Dismiss
                    </button>
                  </div>
                </div>
              )}

              {/* Selected Table Guests */}
              <div className="card">
                <h3 style={{ marginTop: 0 }}>
                  {selectedTable?.name} (Tier {selectedTable?.tier}, W={selectedTable?.warmth})
                </h3>
                <div style={{ fontSize: "0.8rem", color: "var(--muted)", marginBottom: 8 }}>
                  {selectedTable?.accessible ? <><Accessibility size={13} /> Step-free accessible · </> : "Non-accessible · "}
                  Draught risk: {selectedTable?.draughtRisk ? "YES" : "No"} · {eqByTable[selectedTableId] || 0}/{selectedTable?.capacity} seat-eq
                </div>

                {/* Accessible Keyboard Move Controls */}
                <div style={{ display: "flex", gap: 6, marginBottom: 10, alignItems: "center" }}>
                  <select
                    aria-label="Move selected guest to target table"
                    className="select"
                    value={moveTargetTableId}
                    onChange={(e) => setMoveTargetTableId(e.target.value)}
                  >
                    {derivedTables.map((tb) => (
                      <option key={tb.id} value={tb.id}>
                        Move to {tb.id} (Tier {tb.tier}, W {tb.warmth})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={busy || !selectedGuestId}
                    onClick={async () => {
                      const res = await onValidateEdit(selectedGuestId, moveTargetTableId);
                      setEditPreview({
                        guestId: selectedGuestId,
                        targetTableId: moveTargetTableId,
                        valid: res.valid,
                        violations: res.violations,
                      });
                    }}
                  >
                    Test Move
                  </button>
                </div>

                <div style={{ maxHeight: 260, overflowY: "auto" }}>
                  {selectedTableGuests.map((g) => (
                    <DraggableGuestRow
                      key={g.id}
                      guest={g}
                      seatIndex={activePlan.assignments[g.id]?.seatIndex ?? 0}
                      isSelected={g.id === selectedGuestId}
                      onSelect={() => setSelectedGuestId(g.id)}
                      onTogglePin={() => onPinGuest(g.id, g.pinnedTable ? null : selectedTableId)}
                      busy={busy}
                    />
                  ))}
                </div>
              </div>

              {/* Why Here? Explainability */}
              {selectedGuestExp && (
                <div className="card" data-testid="why-here-card">
                  <h3 style={{ marginTop: 0 }}>
                    <Sparkles size={15} style={{ verticalAlign: "middle", marginRight: 5 }} />
                    {t.whyHere} — {guestMap.get(selectedGuestId)?.name}
                  </h3>
                  <p style={{ fontSize: "0.84rem", fontWeight: 600 }}>{selectedGuestExp.summary}</p>
                  <ul style={{ margin: 0, paddingLeft: 18, fontSize: "0.82rem" }}>
                    {selectedGuestExp.reasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Late RSVP Drawer */}
              {rsvpDrawerOpen && (
                <div className="card" data-testid="late-rsvp-drawer">
                  <h3 style={{ marginTop: 0 }}>{t.lateRsvp}</h3>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: "0.84rem" }}>
                    <label>
                      Party Name
                      <input className="input" value={customPartyName} onChange={(e) => setCustomPartyName(e.target.value)} />
                    </label>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                      <label>
                        Headcount
                        <input className="input" type="number" min={1} max={12} value={customHeadcount} onChange={(e) => setCustomHeadcount(Number(e.target.value))} />
                      </label>
                      <label>
                        Elders (70+)
                        <input className="input" type="number" min={0} max={8} value={customElders} onChange={(e) => setCustomElders(Number(e.target.value))} />
                      </label>
                    </div>
                    <button className="btn btn-accent" disabled={busy} onClick={handleAddFamily6Elders2}>
                      <UserPlus size={14} /> Add family of {customHeadcount}, {customElders} elders
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </DndContext>
      )}
    </div>
  );
};
