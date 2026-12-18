import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { buildLockedHallTables, computeLegendCounts } from "./lib/hallData";
import { HallMap2D } from "./components/HallMap2D";
import { ChangesView } from "./components/ChangesView";
import { SeatingPlanScreen } from "./components/SeatingPlanScreen";
import { Hall3DPreviewSidebar } from "./components/Hall3DPreviewSidebar";
import { TableDetailPanel } from "./components/TableDetailPanel";
import { LoginPage } from "./components/LoginPage";
import { SeatingPlan, SeatingProblem } from "./generated/types";

function makeMinimalProblem(): SeatingProblem {
  const derived = buildLockedHallTables();
  return {
    eventId: "demo-winter-hall-56",
    eventName: "Winter Hall Demo",
    venue: {
      widthMeters: 30,
      heightMeters: 25,
      tables: derived.map((t) => ({
        id: t.id,
        name: t.name,
        capacity: t.capacity,
        x: t.x,
        y: t.y,
        shape: "round",
        closed: t.closed,
      })),
      features: [],
      stepFreeRoutes: [],
    },
    parties: [
      { id: "P001", name: "Kapoor Family", side: "bride", closeness: 1, keepTogether: true, maxSplit: 1 },
      { id: "P_LATE", name: "Mehta Family", side: "both", closeness: 1, keepTogether: true, maxSplit: 1 },
    ],
    guests: [
      { id: "G1", partyId: "P001", name: "Dadi Kapoor", age: 74, wheelchair: false, coldSensitive: true, prefersWarm: true, needsConfirmedByOrganizer: true },
      { id: "G2", partyId: "P001", name: "Rohan Kapoor", age: 32, wheelchair: false, coldSensitive: false, prefersWarm: false, needsConfirmedByOrganizer: true },
    ],
    rules: { keepApart: [], mustSitTogether: [], pins: [], closedTables: [] },
  };
}

function makeMinimalPlan(problem: SeatingProblem): SeatingPlan {
  return {
    planId: "plan-1",
    versionNumber: 1,
    source: "SOLVE",
    engine: "CpSatEngine",
    status: "OPTIMAL",
    wallTimeSeconds: 0.4,
    assignments: {
      G1: { tableId: "T01", seatIndex: 0 },
      G2: { tableId: "T01", seatIndex: 1 },
    },
    derivedTables: [],
    scoreBreakdown: {
      hardNeedMargin: 1,
      minNormalizedWarmth: 8,
      warmthGini: 0.1,
      needWeightedWarmth: 8,
      slackRatio: 0.2,
      tierABSlackCoverage: 1,
      splitCount: 0,
      softTotal: 100,
    },
    violations: [],
    explanations: {},
  };
}

describe("Shaadi Seating Solver Frontend", () => {
  afterEach(() => cleanup());
  it("builds 56 locked hall tables with 12/8/6/30 split and 436 total capacity", () => {
    const tables = buildLockedHallTables();
    const counts = computeLegendCounts(tables);
    expect(counts.totalTables).toBe(56);
    expect(counts.warm).toBe(12);
    expect(counts.draughty).toBe(8);
    expect(counts.accessible).toBe(6);
    expect(counts.normal).toBe(30);
    expect(counts.totalCapacity).toBe(436);
  });

  it("renders HallMap2D legend counts from table data", () => {
    const tables = buildLockedHallTables();
    const problem = makeMinimalProblem();
    render(
      <HallMap2D
        tables={tables}
        features={[]}
        guests={problem.guests}
        activePlan={null}
        selectedTableId={null}
        onSelectTable={() => undefined}
      />
    );
    expect(screen.getByText("All (56)")).toBeTruthy();
    expect(screen.getByText("Warm (12)")).toBeTruthy();
    expect(screen.getByText("Draughty (8)")).toBeTruthy();
    expect(screen.getByText("Accessible (6)")).toBeTruthy();
    expect(screen.getByText("Normal (30)")).toBeTruthy();
  });

  it("displays 4 / 0 / 0 / 0 diff-card counts for a free-seat late family", () => {
    const tables = buildLockedHallTables();
    const problem = makeMinimalProblem();
    const basePlan = makeMinimalPlan(problem);
    const pendingRepair: SeatingPlan = {
      ...basePlan,
      planId: "plan-2",
      versionNumber: 2,
      source: "REPAIR",
      status: "FEASIBLE",
      wallTimeSeconds: 0.02,
      diff: {
        levelUsed: "L0",
        addedGuestCount: 4,
        movedGuestCount: 0,
        removedGuestCount: 0,
        movedPartyCount: 0,
        unchangedGuestCount: 400,
        moves: [
          { guestId: "L1", guestName: "Late Guest 1", partyId: "P_LATE", toTableId: "T39", toSeatIndex: 0, reason: "L0" },
          { guestId: "L2", guestName: "Late Guest 2", partyId: "P_LATE", toTableId: "T39", toSeatIndex: 1, reason: "L0" },
          { guestId: "L3", guestName: "Late Guest 3", partyId: "P_LATE", toTableId: "T39", toSeatIndex: 2, reason: "L0" },
          { guestId: "L4", guestName: "Late Guest 4", partyId: "P_LATE", toTableId: "T39", toSeatIndex: 3, reason: "L0" },
        ],
      },
    };

    render(
      <ChangesView
        problem={problem}
        derivedTables={tables}
        activePlan={basePlan}
        pendingRepair={pendingRepair}
        pendingDiagnosis={null}
        runState={{ stage: "AWAITING_HOST_APPROVAL", status: "WAITING_APPROVAL" }}
        busy={false}
        onSubmitRsvp={vi.fn()}
        onDecideRsvp={vi.fn()}
        onCloseTableAndRepair={vi.fn()}
        onApplyRelaxation={vi.fn()}
      />
    );

    const diffSummary = screen.getByLabelText("Change diff summary");
    expect(diffSummary.textContent).toContain("4 guests added");
    expect(diffSummary.textContent).toContain("0 existing guests moved");
    expect(diffSummary.textContent).toContain("0 cancelled");
    expect(diffSummary.textContent).toContain("0 hard-rule conflicts");
  });

  it("shows exact mandatory-rule validation message when moving a guest is blocked", async () => {
    const tables = buildLockedHallTables();
    const problem = makeMinimalProblem();
    const plan = makeMinimalPlan(problem);
    const onValidateEdit = vi.fn().mockResolvedValue({
      valid: false,
      violations: [
        {
          constraintId: "H4_DRAUGHT",
          severity: "HARD",
          message: "Dadi Kapoor is draught-sensitive and cannot sit at draughty table T49.",
        },
      ],
    });

    render(
      <SeatingPlanScreen
        problem={problem}
        derivedTables={tables}
        activePlan={plan}
        busy={false}
        onSolve={vi.fn()}
        onValidateEdit={onValidateEdit}
        onCommitEdit={vi.fn()}
      />
    );

    fireEvent.change(screen.getByLabelText("Target table"), { target: { value: "T49" } });
    fireEvent.click(screen.getByRole("button", { name: "Check move" }));

    await waitFor(() => {
      expect(screen.getByText("Move blocked by mandatory rule:")).toBeTruthy();
      expect(
        screen.getByText(/Dadi Kapoor is draught-sensitive and cannot sit at draughty table T49\./)
      ).toBeTruthy();
    });
  });

  it("updates 3D sidebar with type, capacity text, guest list, and cycles T56 -> T01", () => {
    const tables = buildLockedHallTables();
    const problem = makeMinimalProblem();
    const plan: SeatingPlan = {
      ...makeMinimalPlan(problem),
      assignments: {
        G1: { tableId: "T17", seatIndex: 0 },
        G2: { tableId: "T17", seatIndex: 1 },
      },
    };
    const t17 = tables.find((t) => t.id === "T17")!;
    const t56 = tables.find((t) => t.id === "T56")!;

    let currentIdx = tables.findIndex((t) => t.id === "T56");
    const onNext = () => {
      currentIdx = (currentIdx + 1) % tables.length;
    };

    const { rerender } = render(
      <Hall3DPreviewSidebar
        table={t56}
        problem={problem}
        activePlan={plan}
        onPrevTable={vi.fn()}
        onNextTable={onNext}
      />
    );
    expect(screen.getByText("Table 56")).toBeTruthy();
    expect(screen.getByText("Draughty")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Next table"));
    expect(tables[currentIdx].id).toBe("T01");

    // Verify T17 shows identical occupancy in 3D sidebar and 2D TableDetailPanel
    rerender(
      <div>
        <Hall3DPreviewSidebar
          table={t17}
          problem={problem}
          activePlan={plan}
          onPrevTable={vi.fn()}
          onNextTable={vi.fn()}
        />
        <TableDetailPanel table={t17} problem={problem} activePlan={plan} />
      </div>
    );
    expect(screen.getAllByText("6 chairs + 2 wheelchair spaces").length).toBe(2);
    expect(screen.getByText("2 / 6 guests")).toBeTruthy();
    expect(screen.getByText("2 / 6")).toBeTruthy();
    expect(screen.getAllByText("Dadi Kapoor").length).toBe(2);
  });

  it("renders landing headlines, 12/30/6/8 legend counts, Explore demo, and inline email validation", () => {
    const tables = buildLockedHallTables();
    const onExploreDemo = vi.fn();
    render(<LoginPage tables={tables} onExploreDemo={onExploreDemo} onSignedIn={vi.fn()} />);

    expect(screen.getByText(/A place for/i)).toBeTruthy();
    expect(screen.getByText("From a beautiful room to a thoughtful plan.")).toBeTruthy();
    expect(screen.getByText("See the celebration before it begins.")).toBeTruthy();
    expect(screen.getByText("Ready to make room for everyone?")).toBeTruthy();

    const legend = screen.getByLabelText("Hall table legend");
    expect(legend.textContent).toContain("Warm table (12)");
    expect(legend.textContent).toContain("Regular table (30)");
    expect(legend.textContent).toContain("Accessible table (6)");
    expect(legend.textContent).toContain("Draught-aware table (8)");

    // Invalid email shows inline error
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "not-an-email" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in to your workspace" }));
    expect(screen.getByRole("alert").textContent).toContain("valid email address");

    // Explore demo bypasses auth
    fireEvent.click(screen.getByRole("button", { name: "Explore demo" }));
    expect(onExploreDemo).toHaveBeenCalledTimes(1);
  });

  it("separates account creation from sign-in and explains unavailable local auth", () => {
    render(<LoginPage tables={buildLockedHallTables()} onExploreDemo={vi.fn()} onSignedIn={vi.fn()} />);
    fireEvent.click(screen.getByRole("tab", { name: "Create account" }));
    expect(screen.getByLabelText("Confirm password")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "host@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "password123" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "password123" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Create account" }).at(-1)!);
    expect(screen.getByRole("alert").textContent).toContain("AWS Cognito configuration");
    fireEvent.click(screen.getByRole("tab", { name: "Sign in" }));
    expect(screen.getByRole("button", { name: "Sign in to your workspace" })).toBeTruthy();
  });
});
