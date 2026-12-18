# AUTO-GENERATED from /schema/*.schema.json via schema/generate.py — DO NOT EDIT MANUALLY.
from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

class Point2D(BaseModel):
    x: float
    y: float

class TableRaw(BaseModel):
    id: str
    name: str
    capacity: int
    x: float
    y: float
    shape: Literal['round', 'rect'] = 'round'
    closed: bool = False
    clearanceMeters: float = 1.6
    onStepFreeRoute: bool = True
    wheelchairSlots: int = 2
    warmthOverride: Optional[float] = None
    draughtRiskOverride: Optional[bool] = None
    accessibleOverride: Optional[bool] = None

class TableDerived(BaseModel):
    id: str
    name: str
    capacity: int
    x: float
    y: float
    shape: Literal['round', 'rect']
    closed: bool
    warmth: float
    draughtRisk: bool
    tier: Literal['A', 'B', 'C']
    accessible: bool
    wheelchairSlots: int
    distStage: float
    distRestroom: float
    distEntrance: float
    adjacentTableIds: List[str]

class VenueFeature(BaseModel):
    id: str
    name: str
    kind: Literal['door', 'window', 'tentFlap', 'heater', 'stage', 'restroom', 'ramp', 'kitchenPass']
    x: float
    y: float
    width: float = 2.0
    height: float = 1.0
    isOpen: bool = True

class RoutePolyline(BaseModel):
    id: str
    name: str
    points: List[Point2D]
    widthMeters: float = 1.6

class Venue(BaseModel):
    widthMeters: float = 30.0
    heightMeters: float = 24.0
    tables: List[TableRaw]
    features: List[VenueFeature]
    stepFreeRoutes: List[RoutePolyline] = Field(default_factory=list)
    aisles: List[RoutePolyline] = Field(default_factory=list)

class Party(BaseModel):
    id: str
    name: str
    side: Literal['bride', 'groom', 'both']
    closeness: int
    keepTogether: bool = True
    maxSplit: int = 2

class Guest(BaseModel):
    id: str
    partyId: str
    name: str
    age: int
    wheelchair: bool = False
    walker: bool = False
    lowMobility: bool = False
    infant: bool = False
    coldSensitive: bool = False
    prefersWarm: bool = False
    needsConfirmedByOrganizer: bool = False
    needsRestroomAccess: bool = False
    isParent: bool = False
    meal: str = 'VEG'
    pinnedTable: Optional[str] = None

class KeepApartRule(BaseModel):
    id: str
    guestA: str
    guestB: str
    minTableDistance: int = 2
    reason: str = ''

class MustSitTogetherRule(BaseModel):
    id: str
    guestIds: List[str]
    reason: str = ''

class PinRule(BaseModel):
    id: str
    guestId: str
    tableId: str
    seatIndex: Optional[int] = None
    reason: str = ''

class RuleSet(BaseModel):
    keepApart: List[KeepApartRule] = Field(default_factory=list)
    mustSitTogether: List[MustSitTogetherRule] = Field(default_factory=list)
    pins: List[PinRule] = Field(default_factory=list)
    closedTables: List[str] = Field(default_factory=list)

class SeatingProblem(BaseModel):
    eventId: str
    eventName: str
    venue: Venue
    parties: List[Party]
    guests: List[Guest]
    rules: RuleSet
    weightProfile: Literal['comfort_first', 'family_cohesion_first', 'balanced'] = 'balanced'
    timeBudgetSeconds: float = 45.0
    warmthFloor: float = 6.0
    draughtRadiusMeters: float = 5.0
    maxWalkMeters: float = 16.0
    adjacentDistanceMeters: float = 5.2

class Assignment(BaseModel):
    tableId: str
    seatIndex: int

class TableDerivedRef(BaseModel):
    id: str
    warmth: float
    draughtRisk: bool
    tier: Literal['A', 'B', 'C']
    accessible: bool

class ScoreBreakdown(BaseModel):
    hardNeedMargin: float
    minNormalizedWarmth: float
    warmthGini: float
    needWeightedWarmth: float
    slackRatio: float
    tierABSlackCoverage: float
    splitCount: int
    softTotal: float

class Violation(BaseModel):
    constraintId: str
    severity: Literal['HARD', 'SOFT']
    guestIds: List[str] = Field(default_factory=list)
    tableIds: List[str] = Field(default_factory=list)
    message: str

class GuestExplanation(BaseModel):
    guestId: str
    tableId: str
    seatIndex: int
    summary: str
    reasons: List[str]

class MoveEntry(BaseModel):
    guestId: str
    guestName: str
    partyId: Optional[str] = None
    fromTableId: Optional[str]
    fromSeatIndex: Optional[int] = None
    toTableId: Optional[str]
    toSeatIndex: Optional[int] = None
    reason: str

class RepairDiff(BaseModel):
    levelUsed: Literal['L0', 'L1', 'L2', 'L3']
    addedGuestCount: int
    movedGuestCount: int
    removedGuestCount: int
    movedPartyCount: int
    unchangedGuestCount: int
    moves: List[MoveEntry]

class RelaxationSuggestion(BaseModel):
    id: str
    title: str
    description: str
    kind: str
    params: Dict[str, Any] = Field(default_factory=dict)

class InfeasibilityDiagnosis(BaseModel):
    summary: str
    failedConstraintGroups: List[str]
    suggestions: List[RelaxationSuggestion]

class RsvpChange(BaseModel):
    changeId: str
    changeType: Literal['ADD_PARTY', 'CHANGE_HEADCOUNT', 'CANCEL_PARTY', 'ADD_WHEELCHAIR', 'ADD_ELDER']
    partyId: Optional[str] = None
    guestId: Optional[str] = None
    deltaHeadcount: Optional[int] = None
    newParty: Optional[Dict[str, Any]] = None
    newGuests: List[Dict[str, Any]] = Field(default_factory=list)
    notes: str = ''

class SeatingPlan(BaseModel):
    planId: str
    versionNumber: int
    parentVersion: Optional[int] = None
    source: Literal['SOLVE', 'REPAIR', 'MANUAL']
    engine: str
    weightProfile: str = 'balanced'
    status: Literal['OPTIMAL', 'FEASIBLE', 'INFEASIBLE', 'UNKNOWN', 'LOCAL_SEARCH']
    wallTimeSeconds: float = 0.0
    solverObjective: Optional[float] = None
    solverBound: Optional[float] = None
    solverGap: Optional[float] = None
    warmRequestLowerBound: int = 0
    warmRequestsBestBound: Optional[int] = None
    warmRequestsUnmet: int = 0
    assignments: Dict[str, Assignment]
    derivedTables: List[TableDerivedRef] = Field(default_factory=list)
    scoreBreakdown: ScoreBreakdown
    violations: List[Violation]
    explanations: Dict[str, GuestExplanation] = Field(default_factory=dict)
    diff: Optional[Dict[str, Any]] = None
    diagnosis: Optional[Dict[str, Any]] = None
