// AUTO-GENERATED from /schema/*.schema.json via schema/generate.py — DO NOT EDIT MANUALLY.

export interface Point2D {
  x: number;
  y: number;
}

export interface TableRaw {
  id: string;
  name: string;
  capacity: number;
  x: number;
  y: number;
  shape?: "round" | "rect";
  closed?: boolean;
  clearanceMeters?: number;
  onStepFreeRoute?: boolean;
  wheelchairSlots?: number;
  warmthOverride?: number | null;
  draughtRiskOverride?: boolean | null;
  accessibleOverride?: boolean | null;
}

export interface TableDerived {
  id: string;
  name: string;
  capacity: number;
  x: number;
  y: number;
  shape: "round" | "rect";
  closed: boolean;
  warmth: number;
  draughtRisk: boolean;
  tier: "A" | "B" | "C";
  accessible: boolean;
  wheelchairSlots: number;
  distStage: number;
  distRestroom: number;
  distEntrance: number;
  adjacentTableIds: Array<string>;
}

export interface VenueFeature {
  id: string;
  name: string;
  kind: "door" | "window" | "tentFlap" | "heater" | "stage" | "restroom" | "ramp" | "kitchenPass";
  x: number;
  y: number;
  width?: number;
  height?: number;
  isOpen?: boolean;
}

export interface RoutePolyline {
  id: string;
  name: string;
  points: Array<Point2D>;
  widthMeters?: number;
}

export interface Venue {
  widthMeters: number;
  heightMeters: number;
  tables: Array<TableRaw>;
  features: Array<VenueFeature>;
  stepFreeRoutes?: Array<RoutePolyline>;
  aisles?: Array<RoutePolyline>;
}

export interface Party {
  id: string;
  name: string;
  side: "bride" | "groom" | "both";
  closeness: number;
  keepTogether?: boolean;
  maxSplit?: number;
}

export interface Guest {
  id: string;
  partyId: string;
  name: string;
  age: number;
  wheelchair?: boolean;
  walker?: boolean;
  lowMobility?: boolean;
  infant?: boolean;
  coldSensitive?: boolean;
  prefersWarm?: boolean;
  needsConfirmedByOrganizer?: boolean;
  needsRestroomAccess?: boolean;
  isParent?: boolean;
  meal?: string;
  pinnedTable?: string | null;
}

export interface KeepApartRule {
  id: string;
  guestA: string;
  guestB: string;
  minTableDistance?: number;
  reason?: string;
}

export interface MustSitTogetherRule {
  id: string;
  guestIds: Array<string>;
  reason?: string;
}

export interface PinRule {
  id: string;
  guestId: string;
  tableId: string;
  seatIndex?: number | null;
  reason?: string;
}

export interface RuleSet {
  keepApart?: Array<KeepApartRule>;
  mustSitTogether?: Array<MustSitTogetherRule>;
  pins?: Array<PinRule>;
  closedTables?: Array<string>;
}

export interface SeatingProblem {
  eventId: string;
  eventName: string;
  venue: Venue;
  parties: Array<Party>;
  guests: Array<Guest>;
  rules: RuleSet;
  weightProfile?: "comfort_first" | "family_cohesion_first" | "balanced";
  timeBudgetSeconds?: number;
  warmthFloor?: number;
  draughtRadiusMeters?: number;
  maxWalkMeters?: number;
  adjacentDistanceMeters?: number;
}

export interface Assignment {
  tableId: string;
  seatIndex: number;
}

export interface TableDerivedRef {
  id: string;
  warmth: number;
  draughtRisk: boolean;
  tier: "A" | "B" | "C";
  accessible: boolean;
}

export interface ScoreBreakdown {
  hardNeedMargin: number;
  minNormalizedWarmth: number;
  warmthGini: number;
  needWeightedWarmth: number;
  slackRatio: number;
  tierABSlackCoverage: number;
  splitCount: number;
  softTotal: number;
}

export interface Violation {
  constraintId: string;
  severity: "HARD" | "SOFT";
  guestIds?: Array<string>;
  tableIds?: Array<string>;
  message: string;
}

export interface GuestExplanation {
  guestId: string;
  tableId: string;
  seatIndex: number;
  summary: string;
  reasons: Array<string>;
}

export interface MoveEntry {
  guestId: string;
  guestName: string;
  partyId?: string;
  fromTableId: string | null;
  fromSeatIndex?: number | null;
  toTableId: string | null;
  toSeatIndex?: number | null;
  reason: string;
}

export interface RepairDiff {
  levelUsed: "L0" | "L1" | "L2" | "L3";
  addedGuestCount: number;
  movedGuestCount: number;
  removedGuestCount: number;
  movedPartyCount: number;
  unchangedGuestCount: number;
  moves: Array<MoveEntry>;
}

export interface RelaxationSuggestion {
  id: string;
  title: string;
  description: string;
  kind: string;
  params?: Record<string, unknown>;
}

export interface InfeasibilityDiagnosis {
  summary: string;
  failedConstraintGroups: Array<string>;
  suggestions: Array<RelaxationSuggestion>;
}

export interface RsvpChange {
  changeId: string;
  changeType: "ADD_PARTY" | "CHANGE_HEADCOUNT" | "CANCEL_PARTY" | "ADD_WHEELCHAIR" | "ADD_ELDER";
  partyId?: string | null;
  guestId?: string | null;
  deltaHeadcount?: number | null;
  newParty?: Record<string, unknown> | null;
  newGuests?: Array<Record<string, unknown>>;
  notes?: string;
}

export interface SeatingPlan {
  planId: string;
  versionNumber: number;
  parentVersion?: number | null;
  source: "SOLVE" | "REPAIR" | "MANUAL";
  engine: string;
  weightProfile?: string;
  status: "OPTIMAL" | "FEASIBLE" | "INFEASIBLE" | "UNKNOWN" | "LOCAL_SEARCH";
  wallTimeSeconds?: number;
  solverObjective?: number | null;
  solverBound?: number | null;
  solverGap?: number | null;
  warmRequestLowerBound?: number;
  warmRequestsBestBound?: number | null;
  warmRequestsUnmet?: number;
  assignments: Record<string, Assignment>;
  derivedTables?: Array<TableDerivedRef>;
  scoreBreakdown: ScoreBreakdown;
  violations: Array<Violation>;
  explanations?: Record<string, GuestExplanation>;
  diff?: Record<string, unknown> | null;
  diagnosis?: Record<string, unknown> | null;
}
