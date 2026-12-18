import React from "react";
import { Download, FileText } from "lucide-react";
import { SeatingPlan } from "../generated/types";

interface Props {
  mode: "versions" | "exports";
  versions: SeatingPlan[];
}

export const VersionsAndExports: React.FC<Props> = ({ mode, versions }) => {
  if (mode === "exports") {
    return (
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Exports (PDF Chart, Caterer CSV, Usher Sheet &amp; Table Cards)</h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <a className="btn btn-primary" href="/api/exports/seating-chart.pdf" download>
            <FileText size={15} /> Download PDF Seating Chart
          </a>
          <a className="btn btn-emerald" href="/api/exports/caterer.csv" download>
            <Download size={15} /> Download Caterer CSV
          </a>
          <a className="btn btn-accent" href="/api/exports/usher.csv" download>
            <Download size={15} /> Download Usher Sheet CSV
          </a>
          <a className="btn btn-outline" href="/api/exports/table-cards.txt" download>
            <Download size={15} /> Download Table Cards
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>Plan Versions &amp; Diff History ({versions.length})</h2>
      {versions.length === 0 ? (
        <div className="alert alert-info">No persisted versions yet. Run the solver first.</div>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th>Version</th>
              <th>Parent</th>
              <th>Source &amp; Engine</th>
              <th>Fairness</th>
              <th>Repair Diff</th>
            </tr>
          </thead>
          <tbody>
            {versions.map((v) => (
              <tr key={v.planId}>
                <td><strong>v{v.versionNumber}</strong></td>
                <td>{v.parentVersion ? `v${v.parentVersion}` : "Root"}</td>
                <td>{v.source} ({v.engine}, {v.wallTimeSeconds}s)</td>
                <td>
                  minWarmth {v.scoreBreakdown.minNormalizedWarmth} · Gini {v.scoreBreakdown.warmthGini}
                </td>
                <td>
                  {v.diff
                    ? `Level ${(v.diff as any).levelUsed}: ${(v.diff as any).addedGuestCount ?? 0} added, ${(v.diff as any).movedGuestCount} moved, ${(v.diff as any).removedGuestCount ?? 0} removed`
                    : "Initial solve"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
};
