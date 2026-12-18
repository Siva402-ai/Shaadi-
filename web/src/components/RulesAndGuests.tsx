import React, { useState } from "react";
import { Lock, Plus, Sparkles, Trash2, Unlock, Upload } from "lucide-react";
import { KeepApartRule, SeatingPlan, SeatingProblem } from "../generated/types";

interface Props {
  mode: "guests" | "rules";
  problem: SeatingProblem;
  activePlan: SeatingPlan | null;
  onImportCsv: (file: File) => Promise<void>;
  onAddKeepApart: (rule: KeepApartRule) => Promise<void>;
  onDeleteKeepApart: (id: string) => Promise<void>;
  onParseNatural: (text: string) => Promise<any>;
  onPinGuest: (guestId: string, tableId: string | null) => Promise<void>;
  busy: boolean;
}

export const RulesAndGuests: React.FC<Props> = ({
  mode,
  problem,
  activePlan,
  onImportCsv,
  onAddKeepApart,
  onDeleteKeepApart,
  onParseNatural,
  onPinGuest,
  busy,
}) => {
  const [filter, setFilter] = useState("");
  const [guestA, setGuestA] = useState(problem.guests[0]?.id || "");
  const [guestB, setGuestB] = useState(problem.guests[1]?.id || "");
  const [minDist, setMinDist] = useState(2);
  const [nlText, setNlText] = useState("keep Uncle Ramesh and Uncle Suresh apart, put dadi near the heater but away from the door");
  const [nlDraft, setNlDraft] = useState<any>(null);

  const guestMap = new Map(problem.guests.map((g) => [g.id, g]));

  const handleCreateKeepApart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestA || !guestB || guestA === guestB) return;
    await onAddKeepApart({
      id: "",
      guestA,
      guestB,
      minTableDistance: minDist,
      reason: `Keep ${guestMap.get(guestA)?.name} and ${guestMap.get(guestB)?.name} at least ${minDist} tables apart`,
    });
  };

  const handleParseNl = async () => {
    const res = await onParseNatural(nlText);
    setNlDraft(res);
  };

  const confirmNlKeepApart = async (ka: any) => {
    const ga = problem.guests.find((g) => g.name.toLowerCase().includes(ka.guestAName.toLowerCase().replace("uncle ", "")));
    const gb = problem.guests.find((g) => g.name.toLowerCase().includes(ka.guestBName.toLowerCase().replace("uncle ", "")));
    if (ga && gb && ga.id !== gb.id) {
      await onAddKeepApart({
        id: "",
        guestA: ga.id,
        guestB: gb.id,
        minTableDistance: ka.minTableDistance || 2,
        reason: ka.reason,
      });
    }
    setNlDraft(null);
  };

  if (mode === "rules") {
    return (
      <div className="even-2">
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Plain-Language Rule Builder (H3 Keep-Apart)</h2>
          <form onSubmit={handleCreateKeepApart} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontSize: "0.9rem", lineHeight: 2 }}>
              Keep{" "}
              <select aria-label="First guest to separate" className="select" style={{ width: "auto", display: "inline-block" }} value={guestA} onChange={(e) => setGuestA(e.target.value)}>
                {problem.guests.slice(0, 120).map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>{" "}
              and{" "}
              <select aria-label="Second guest to separate" className="select" style={{ width: "auto", display: "inline-block" }} value={guestB} onChange={(e) => setGuestB(e.target.value)}>
                {problem.guests.slice(0, 120).map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>{" "}
              at separate tables, at least{" "}
              <input
                aria-label="Minimum table distance"
                className="input"
                type="number"
                min={1}
                max={5}
                style={{ width: 64, display: "inline-block" }}
                value={minDist}
                onChange={(e) => setMinDist(Number(e.target.value))}
              />{" "}
              tables apart.
            </div>
            <button className="btn btn-primary" type="submit" disabled={busy}>
              <Plus size={14} /> Add Keep-Apart Rule
            </button>
          </form>

          <h3 style={{ marginTop: 18 }}>Active Keep-Apart Rules ({(problem.rules.keepApart || []).length})</h3>
          {(problem.rules.keepApart || []).map((r) => (
            <div key={r.id} className="guest-row">
              <div>
                <strong>{guestMap.get(r.guestA)?.name || r.guestA}</strong> ↔{" "}
                <strong>{guestMap.get(r.guestB)?.name || r.guestB}</strong>{" "}
                <span className="badge badge-err">min {r.minTableDistance ?? 2} tables</span>
                <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>{r.reason}</div>
              </div>
              <button aria-label={`Delete rule ${r.id}`} className="btn btn-outline btn-sm" disabled={busy} onClick={() => onDeleteKeepApart(r.id)}>
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>

        {/* Optional Stretch: Bedrock-Assisted Rule Entry */}
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Natural-Language Rule Assistant (Bedrock + Confirmation)</h2>
          <p style={{ fontSize: "0.84rem", color: "var(--muted)" }}>
            Parse plain English instructions into structured rules—always shown for human confirmation before saving.
          </p>
          <textarea
            aria-label="Natural language seating rule prompt"
            className="input"
            rows={3}
            value={nlText}
            onChange={(e) => setNlText(e.target.value)}
          />
          <div style={{ marginTop: 10 }}>
            <button className="btn btn-accent" disabled={busy} onClick={handleParseNl}>
              <Sparkles size={14} /> Parse Rules for Confirmation
            </button>
          </div>

          {nlDraft && (
            <div className="alert alert-info" style={{ marginTop: 12 }}>
              <strong>Parsed Draft ({nlDraft.source}):</strong>
              {(nlDraft.keepApart || []).map((ka: any, i: number) => (
                <div key={i} style={{ marginTop: 6 }}>
                  • Keep-apart: <strong>{ka.guestAName}</strong> &amp; <strong>{ka.guestBName}</strong> (min {ka.minTableDistance} tables){" "}
                  <button className="btn btn-emerald btn-sm" onClick={() => confirmNlKeepApart(ka)}>
                    Confirm &amp; Save
                  </button>
                </div>
              ))}
              {(nlDraft.comfortRequests || []).map((c: any, i: number) => (
                <div key={i} style={{ marginTop: 6 }}>
                  • Thermal comfort: {c.targetName} — {c.preference}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  const filtered = problem.guests.filter((g) => {
    const q = filter.trim().toLowerCase();
    if (!q) return true;
    return g.name.toLowerCase().includes(q) || g.partyId.toLowerCase().includes(q);
  });

  return (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
        <div>
          <h2 style={{ margin: 0 }}>Guests &amp; Party Grouping ({problem.guests.length} guests / {problem.parties.length} parties)</h2>
          <div style={{ fontSize: "0.82rem", color: "var(--muted)" }}>
            Cold-sensitive auto-applies for age &ge; 70 and infants (&lt; 3). Wheelchair users consume 2 seat-equivalents.
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input
            aria-label="Filter guests"
            className="input"
            style={{ width: 220 }}
            placeholder="Search name or party..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <label className="btn btn-primary btn-sm" style={{ cursor: "pointer" }}>
            <Upload size={13} /> Import CSV
            <input
              aria-label="Import guests CSV"
              type="file"
              accept=".csv"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportCsv(f);
              }}
            />
          </label>
        </div>
      </div>

      <div style={{ maxHeight: 480, overflow: "auto" }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Guest</th>
              <th>Party</th>
              <th>Age</th>
              <th>Flags</th>
              <th>Current Table</th>
              <th>Pin (H6)</th>
            </tr>
          </thead>
          <tbody>
            {filtered.slice(0, 120).map((g) => {
              const asgn = activePlan?.assignments[g.id];
              return (
                <tr key={g.id}>
                  <td><strong>{g.name}</strong></td>
                  <td>{g.partyId}</td>
                  <td>{g.age}</td>
                  <td>
                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                      {g.coldSensitive && <span className="badge badge-warn">Cold-Sensitive</span>}
                      {g.wheelchair && <span className="badge badge-info">Wheelchair (2x)</span>}
                      {(g.walker || g.lowMobility) && <span className="badge badge-info">Low Mobility</span>}
                      {g.infant && <span className="badge badge-ok">Infant</span>}
                    </div>
                  </td>
                  <td>{asgn ? `${asgn.tableId} (#${asgn.seatIndex + 1})` : "Unassigned"}</td>
                  <td>
                    {asgn && (
                      <button
                        className={`btn btn-sm ${g.pinnedTable ? "btn-primary" : "btn-outline"}`}
                        disabled={busy}
                        onClick={() => onPinGuest(g.id, g.pinnedTable ? null : asgn.tableId)}
                      >
                        {g.pinnedTable ? <Lock size={12} /> : <Unlock size={12} />}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
