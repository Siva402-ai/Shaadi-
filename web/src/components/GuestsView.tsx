import React, { useMemo, useState } from "react";
import {
  Accessibility,
  CheckCircle2,
  Flame,
  Info,
  Plus,
  Search,
  Upload,
  UserPlus,
} from "lucide-react";
import { Guest, KeepApartRule, SeatingPlan, SeatingProblem } from "../generated/types";
import { formatTableLabel } from "../lib/hallData";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Input } from "./ui/input";

interface GuestsViewProps {
  problem: SeatingProblem;
  activePlan: SeatingPlan | null;
  busy: boolean;
  onImportCsv: (file: File) => Promise<void>;
  onAddKeepApart: (rule: KeepApartRule) => Promise<void>;
  onPinGuest: (guestId: string, tableId: string | null) => Promise<void>;
}

export const GuestsView: React.FC<GuestsViewProps> = ({
  problem,
  activePlan,
  busy,
  onImportCsv,
  onAddKeepApart,
  onPinGuest,
}) => {
  const [search, setSearch] = useState("");
  const [needFilter, setNeedFilter] = useState<"all" | "wheelchair" | "cold" | "warm" | "unconfirmed">("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingGuest, setEditingGuest] = useState<Guest | null>(null);
  const [localNotice, setLocalNotice] = useState<string | null>(null);

  // Add / Edit form state (explicit needs, never inferred from age)
  const [formName, setFormName] = useState("");
  const [formFamily, setFormFamily] = useState("");
  const [formPartySize, setFormPartySize] = useState(1);
  const [formWheelchair, setFormWheelchair] = useState(false);
  const [formColdSensitive, setFormColdSensitive] = useState(false);
  const [formPrefersWarm, setFormPrefersWarm] = useState(false);
  const [formConfirmed, setFormConfirmed] = useState(true);
  const [formKeepApartId, setFormKeepApartId] = useState("");
  const [formSeatWithId, setFormSeatWithId] = useState("");
  const [formNotes, setFormNotes] = useState("");

  const partyMap = useMemo(
    () => new Map(problem.parties.map((p) => [p.id, p])),
    [problem.parties]
  );

  const filteredGuests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return problem.guests.filter((g) => {
      if (needFilter === "wheelchair" && !g.wheelchair) return false;
      if (needFilter === "cold" && !g.coldSensitive) return false;
      if (needFilter === "warm" && !g.prefersWarm) return false;
      if (needFilter === "unconfirmed" && g.needsConfirmedByOrganizer) return false;

      if (!q) return true;
      const partyName = partyMap.get(g.partyId)?.name.toLowerCase() || "";
      const assignedTid = activePlan?.assignments[g.id]?.tableId?.toLowerCase() || "";
      return (
        g.name.toLowerCase().includes(q) ||
        g.partyId.toLowerCase().includes(q) ||
        partyName.includes(q) ||
        assignedTid.includes(q)
      );
    });
  }, [problem.guests, search, needFilter, partyMap, activePlan]);

  const openAddDialog = () => {
    setEditingGuest(null);
    setFormName("");
    setFormFamily("");
    setFormPartySize(1);
    setFormWheelchair(false);
    setFormColdSensitive(false);
    setFormPrefersWarm(false);
    setFormConfirmed(true);
    setFormKeepApartId("");
    setFormSeatWithId("");
    setFormNotes("");
    setDialogOpen(true);
  };

  const openEditDialog = (g: Guest) => {
    setEditingGuest(g);
    setFormName(g.name);
    setFormFamily(partyMap.get(g.partyId)?.name || g.partyId);
    setFormPartySize(1);
    setFormWheelchair(Boolean(g.wheelchair));
    setFormColdSensitive(Boolean(g.coldSensitive));
    setFormPrefersWarm(Boolean(g.prefersWarm));
    setFormConfirmed(Boolean(g.needsConfirmedByOrganizer));
    setFormKeepApartId("");
    setFormSeatWithId("");
    setFormNotes("");
    setDialogOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;

    if (editingGuest) {
      if (formKeepApartId && formKeepApartId !== editingGuest.id) {
        await onAddKeepApart({
          id: `ka_${editingGuest.id}_${formKeepApartId}`,
          guestA: editingGuest.id,
          guestB: formKeepApartId,
          minTableDistance: 2,
          reason: "Added from guest editor",
        });
      }
      setLocalNotice(
        `Saved keep-apart rule if selected. Note: editing an existing guest's name/flags (${editingGuest.name}) is not persisted by the current backend API; use CSV import or Late RSVP after solving for persisted guest changes.`
      );
      setDialogOpen(false);
      return;
    }

    // Persist new guest(s) via the existing CSV import endpoint
    const partyId = `P_ADD_${Date.now().toString(36).slice(-5)}`;
    const partyName = formFamily.trim() || `${formName.trim()} Family`;
    const count = Math.max(1, Math.min(12, formPartySize));
    const header = "name,partyId,partyName,wheelchair,coldSensitive,prefersWarm,needsConfirmedByOrganizer,notes";
    const rows: string[] = [];
    for (let i = 0; i < count; i += 1) {
      const gName = i === 0 ? formName.trim() : `${formName.trim()} (+${i})`;
      const safeNotes = `${formNotes}${formSeatWithId ? ` [Seat with: ${formSeatWithId}]` : ""}`.replace(/"/g, '""');
      rows.push(
        `"${gName.replace(/"/g, '""')}","${partyId}","${partyName.replace(/"/g, '""')}",${
          i === 0 && formWheelchair
        },${formColdSensitive},${formPrefersWarm},${formConfirmed},"${safeNotes}"`
      );
    }
    const csvBlob = new Blob([[header, ...rows].join("\n")], { type: "text/csv" });
    const file = new File([csvBlob], "new_guest.csv", { type: "text/csv" });
    await onImportCsv(file);
    setLocalNotice(`Added ${count} guest(s) to ${partyName} via backend CSV import.`);
    setDialogOpen(false);
  };

  const wcCount = problem.guests.filter((g) => g.wheelchair).length;
  const coldCount = problem.guests.filter((g) => g.coldSensitive).length;
  const warmCount = problem.guests.filter((g) => g.prefersWarm).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-navy-900">Guests &amp; RSVP</h1>
          <p className="text-sm text-navy-700/75">
            {problem.guests.length} guests · {wcCount} wheelchair spaces · {coldCount} draught-sensitive · {warmCount} warm requests. Needs are explicit and never inferred from age.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-ivory-300 bg-white px-3 py-2 text-xs font-medium text-navy-900 hover:bg-ivory-100">
            <Upload className="h-3.5 w-3.5" />
            Import CSV
            <input
              type="file"
              accept=".csv"
              className="hidden"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void onImportCsv(f);
              }}
            />
          </label>
          <Button size="sm" onClick={openAddDialog} disabled={busy}>
            <UserPlus className="h-4 w-4" /> Add guest / family
          </Button>
        </div>
      </div>

      {localNotice && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <Info className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{localNotice}</span>
        </div>
      )}

      {/* Search + Need Filter Chips */}
      <Card>
        <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-navy-700/50" />
            <Input
              aria-label="Search guests"
              placeholder="Search by guest, family group, or table..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["all", `All (${problem.guests.length})`],
                ["wheelchair", `Wheelchair (${wcCount})`],
                ["cold", `Draught-sensitive (${coldCount})`],
                ["warm", `Prefers warm (${warmCount})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setNeedFilter(key)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  needFilter === key
                    ? "border-amberbrand-600 bg-amberbrand-600 text-white"
                    : "border-ivory-300 bg-ivory-50 text-navy-800 hover:bg-ivory-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Guest Table */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-lg">Guest directory ({filteredGuests.length})</CardTitle>
          <CardDescription>Click Edit to inspect or add a keep-apart constraint.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-ivory-100 border-b border-ivory-300 text-navy-800">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Guest</th>
                  <th className="px-4 py-2.5 font-semibold">Family group</th>
                  <th className="px-4 py-2.5 font-semibold">Explicit needs</th>
                  <th className="px-4 py-2.5 font-semibold">Organizer confirmed</th>
                  <th className="px-4 py-2.5 font-semibold">Table</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ivory-200">
                {filteredGuests.slice(0, 150).map((g) => {
                  const party = partyMap.get(g.partyId);
                  const assigned = activePlan?.assignments[g.id];
                  return (
                    <tr key={g.id} className="hover:bg-ivory-50/80">
                      <td className="px-4 py-2.5 font-medium text-navy-900">
                        {g.name}
                      </td>
                      <td className="px-4 py-2.5 text-navy-700/80">{party?.name || g.partyId}</td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {g.wheelchair && (
                            <Badge variant="accessible">
                              <Accessibility className="h-3 w-3" /> Wheelchair
                            </Badge>
                          )}
                          {g.coldSensitive && (
                            <Badge variant="warning">
                              <Flame className="h-3 w-3" /> Draught-sensitive
                            </Badge>
                          )}
                          {g.prefersWarm && <Badge variant="warm">Prefers warm</Badge>}
                          {!g.wheelchair && !g.coldSensitive && !g.prefersWarm && (
                            <span className="text-navy-700/45">Standard</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        {g.needsConfirmedByOrganizer ? (
                          <span className="inline-flex items-center gap-1 text-sage-700 font-medium">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Confirmed
                          </span>
                        ) : (
                          <span className="text-navy-700/50">Unconfirmed</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-medium">
                        {assigned ? formatTableLabel(assigned.tableId) : g.pinnedTable ? `${formatTableLabel(g.pinnedTable)} (pin)` : "—"}
                      </td>
                      <td className="px-4 py-2.5 text-right space-x-1.5">
                        <Button size="sm" variant="outline" onClick={() => openEditDialog(g)}>
                          Edit
                        </Button>
                        {g.pinnedTable && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => onPinGuest(g.id, null)}
                          >
                            Unpin
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {filteredGuests.length > 150 && (
              <div className="p-3 text-center text-xs text-navy-700/65 bg-ivory-50 border-t border-ivory-200">
                Showing first 150 of {filteredGuests.length} matching guests. Refine your search to narrow results.
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Add / Edit Guest Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingGuest ? `Edit ${editingGuest.name}` : "Add guest / family"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveForm} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Guest name</label>
                <Input value={formName} onChange={(e) => setFormName(e.target.value)} required />
              </div>
              <div>
                <label className="block font-semibold mb-1">Family group</label>
                <Input
                  value={formFamily}
                  onChange={(e) => setFormFamily(e.target.value)}
                  placeholder="e.g. Kapoor Family"
                />
              </div>
            </div>

            {!editingGuest && (
              <div>
                <label className="block font-semibold mb-1">Party size</label>
                <Input
                  type="number"
                  min={1}
                  max={12}
                  value={formPartySize}
                  onChange={(e) => setFormPartySize(Number(e.target.value) || 1)}
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <label className="flex items-center gap-2 rounded-lg border border-ivory-300 bg-white p-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formWheelchair}
                  onChange={(e) => setFormWheelchair(e.target.checked)}
                />
                <span>Wheelchair space needed</span>
              </label>
              <label className="flex items-center gap-2 rounded-lg border border-ivory-300 bg-white p-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formColdSensitive}
                  onChange={(e) => setFormColdSensitive(e.target.checked)}
                />
                <span>Draught-sensitive</span>
              </label>
              <label className="flex items-center gap-2 rounded-lg border border-ivory-300 bg-white p-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formPrefersWarm}
                  onChange={(e) => setFormPrefersWarm(e.target.checked)}
                />
                <span>Prefers warm table</span>
              </label>
              <label className="flex items-center gap-2 rounded-lg border border-ivory-300 bg-white p-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formConfirmed}
                  onChange={(e) => setFormConfirmed(e.target.checked)}
                />
                <span>Organizer-confirmed</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Keep apart from</label>
                <select
                  className="h-10 w-full rounded-lg border border-ivory-300 bg-white px-2.5 text-xs"
                  value={formKeepApartId}
                  onChange={(e) => setFormKeepApartId(e.target.value)}
                >
                  <option value="">None</option>
                  {problem.guests.slice(0, 80).map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Seat with</label>
                <select
                  className="h-10 w-full rounded-lg border border-ivory-300 bg-white px-2.5 text-xs"
                  value={formSeatWithId}
                  onChange={(e) => setFormSeatWithId(e.target.value)}
                >
                  <option value="">None</option>
                  {problem.guests.slice(0, 80).map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Notes</label>
              <Input
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                placeholder="Optional organizer notes"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={busy}>
                <Plus className="h-3.5 w-3.5" /> {editingGuest ? "Save" : "Add to guest list"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
