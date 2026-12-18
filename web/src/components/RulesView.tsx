import React, { useMemo, useState } from "react";
import { Flame, Link2, Lock, Plus, ShieldCheck, Sparkles, Trash2, Users } from "lucide-react";
import { KeepApartRule, SeatingProblem } from "../generated/types";
import { formatTableLabel } from "../lib/hallData";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Input } from "./ui/input";

interface RulesViewProps {
  problem: SeatingProblem;
  busy: boolean;
  onAddKeepApart: (rule: KeepApartRule) => Promise<void>;
  onDeleteKeepApart: (id: string) => Promise<void>;
  onPinGuest: (guestId: string, tableId: string | null) => Promise<void>;
  onParseNatural: (text: string) => Promise<any>;
}

export const RulesView: React.FC<RulesViewProps> = ({
  problem,
  busy,
  onAddKeepApart,
  onDeleteKeepApart,
  onPinGuest,
  onParseNatural,
}) => {
  const [guestA, setGuestA] = useState(problem.guests[0]?.id || "");
  const [guestB, setGuestB] = useState(problem.guests[1]?.id || "");
  const [minDist, setMinDist] = useState(2);
  const [reason, setReason] = useState("");
  const [nlText, setNlText] = useState("");
  const [nlResult, setNlResult] = useState<string | null>(null);

  const guestMap = useMemo(
    () => new Map(problem.guests.map((g) => [g.id, g])),
    [problem.guests]
  );

  const handleAddKeepApart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestA || !guestB || guestA === guestB) return;
    await onAddKeepApart({
      id: `ka_${Date.now().toString(36)}`,
      guestA,
      guestB,
      minTableDistance: minDist,
      reason: reason.trim() || "Organizer keep-apart rule",
    });
    setReason("");
  };

  const handleParse = async () => {
    if (!nlText.trim()) return;
    const res = await onParseNatural(nlText);
    setNlResult(JSON.stringify(res, null, 2));
  };

  const keepApartRules = problem.rules.keepApart || [];
  const togetherRules = problem.rules.mustSitTogether || [];
  const pinRules = problem.rules.pins || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-semibold text-navy-900">Seating Rules</h1>
        <p className="text-sm text-navy-700/75">
          Mandatory rules are never silently relaxed. Soft preferences guide the solver when space allows.
        </p>
      </div>

      {/* Mandatory vs Soft Preferences Plain-Language Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="border-emerald-200 bg-sage-50/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <ShieldCheck className="h-5 w-5 text-sage-700" />
              Mandatory rules (Hard — never violated)
            </CardTitle>
            <CardDescription>
              Every valid plan must satisfy 100% of these rules.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs space-y-2 text-navy-900">
            <div>• Every attending guest is seated at exactly one open table.</div>
            <div>• Table seat capacity and wheelchair slot limits are strictly respected.</div>
            <div>• Wheelchair users sit only at verified accessible, draught-free tables.</div>
            <div>• Closed tables hold zero guests.</div>
            <div>• Confirmed draught-sensitive guests sit away from draughts and above the warmth floor ({problem.warmthFloor ?? 6.0}).</div>
            <div>• Families marked keep-together, explicit seat-together pairs, keep-apart pairs, and pinned seats are obeyed.</div>
          </CardContent>
        </Card>

        <Card className="border-amber-200 bg-amber-50/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Flame className="h-5 w-5 text-amberbrand-600" />
              Soft preferences (Best-effort optimization)
            </CardTitle>
            <CardDescription>
              Maximized after all mandatory rules are met.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs space-y-2 text-navy-900">
            <div>• Place guests who requested a warm table at Tier A warm tables.</div>
            <div>• Prioritize warmth requests from confirmed draught-sensitive guests.</div>
            <div>• Distribute warm-table access fairly across families.</div>
            <div>• Keep guests with mobility/restroom needs near facilities and close families near the stage.</div>
          </CardContent>
        </Card>
      </div>

      {/* Keep-Apart Rules */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Users className="h-5 w-5 text-amberbrand-600" />
            Keep-apart pairs ({keepApartRules.length})
          </CardTitle>
          <CardDescription>
            Guests who must be separated by at least the chosen number of table hops.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleAddKeepApart} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold mb-1">Guest A</label>
              <select
                className="h-10 w-full rounded-lg border border-ivory-300 bg-white px-2.5 text-xs"
                value={guestA}
                onChange={(e) => setGuestA(e.target.value)}
              >
                {problem.guests.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold mb-1">Guest B</label>
              <select
                className="h-10 w-full rounded-lg border border-ivory-300 bg-white px-2.5 text-xs"
                value={guestB}
                onChange={(e) => setGuestB(e.target.value)}
              >
                {problem.guests.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Min hops</label>
              <Input
                type="number"
                min={1}
                max={6}
                value={minDist}
                onChange={(e) => setMinDist(Number(e.target.value) || 1)}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Reason</label>
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Optional note"
              />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" disabled={busy || guestA === guestB} className="w-full">
                <Plus className="h-4 w-4" /> Add pair
              </Button>
            </div>
          </form>

          <div className="space-y-2">
            {keepApartRules.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ivory-200 bg-ivory-50 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <span className="font-semibold text-navy-900">
                    {guestMap.get(r.guestA)?.name || r.guestA}
                  </span>
                  {" ↔ "}
                  <span className="font-semibold text-navy-900">
                    {guestMap.get(r.guestB)?.name || r.guestB}
                  </span>
                  <Badge variant="warning" className="ml-2">
                    ≥ {r.minTableDistance ?? 2} table hop(s)
                  </Badge>
                  {r.reason && <span className="ml-2 text-navy-700/70">({r.reason})</span>}
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => onDeleteKeepApart(r.id)}
                >
                  <Trash2 className="h-3.5 w-3.5 text-red-600" />
                </Button>
              </div>
            ))}
            {keepApartRules.length === 0 && (
              <p className="text-xs text-navy-700/65">No keep-apart pairs configured.</p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Seat-Together + Pinned Placements */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Link2 className="h-5 w-5 text-sage-700" />
              Seat-together pairs ({togetherRules.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {togetherRules.map((r) => (
              <div key={r.id} className="rounded-lg border border-ivory-200 bg-ivory-50 px-3 py-2">
                <div className="font-semibold text-navy-900">
                  {r.guestIds.map((gid) => guestMap.get(gid)?.name || gid).join(" + ")}
                </div>
                {r.reason && <div className="text-navy-700/70">{r.reason}</div>}
              </div>
            ))}
            {togetherRules.length === 0 && (
              <p className="text-navy-700/65">No explicit cross-family seat-together pairs.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Lock className="h-5 w-5 text-navy-800" />
              Pinned guests ({pinRules.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {pinRules.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-lg border border-ivory-200 bg-ivory-50 px-3 py-2"
              >
                <span>
                  <strong>{guestMap.get(p.guestId)?.name || p.guestId}</strong> →{" "}
                  {formatTableLabel(p.tableId)}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => onPinGuest(p.guestId, null)}
                >
                  Unpin
                </Button>
              </div>
            ))}
            {pinRules.length === 0 && (
              <p className="text-navy-700/65">No guests pinned to specific tables.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Optional NL Rule Helper */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-4 w-4 text-amberbrand-600" />
            Natural-language rule assistant
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex gap-2">
            <Input
              value={nlText}
              onChange={(e) => setNlText(e.target.value)}
              placeholder='e.g. "keep Uncle Ramesh and Uncle Suresh apart by 2 tables"'
            />
            <Button variant="outline" onClick={handleParse} disabled={busy}>
              Parse
            </Button>
          </div>
          {nlResult && (
            <pre className="rounded-lg bg-ivory-100 p-3 text-[11px] overflow-x-auto">{nlResult}</pre>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
