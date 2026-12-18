import React, { useCallback, useEffect, useState } from "react";
import { ThemeProvider } from "@aws-amplify/ui-react";
import "@aws-amplify/ui-react/styles.css";
import { Cloud, Globe } from "lucide-react";
import { apiClient, FullAppState, isAmplifyLive, subscribeAmplifySolveRun } from "./amplifyClient";
import { RulesAndGuests } from "./components/RulesAndGuests";
import { SeatingPlanView } from "./components/SeatingPlanView";
import { VenueEditor } from "./components/VenueEditor";
import { VersionsAndExports } from "./components/VersionsAndExports";
import { Lang, STRINGS } from "./i18n";

type Screen = "event" | "venue" | "guests" | "rules" | "plan" | "versions" | "exports";

export function App() {
  const [appState, setAppState] = useState<FullAppState | null>(null);
  const [screen, setScreen] = useState<Screen>("event");
  const [lang, setLang] = useState<Lang>("en");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [eventNameInput, setEventNameInput] = useState("Kapoor & Malhotra Winter Shaadi");
  const [profileInput, setProfileInput] = useState("balanced");
  const [useSeedInput, setUseSeedInput] = useState(true);

  const t = STRINGS[lang];

  const refresh = useCallback(async () => {
    try {
      const next = await apiClient.getState();
      setAppState(next);
      setEventNameInput(next.problem.eventName);
      setErrorMsg(null);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to load state");
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (!appState?.problem?.eventId) return;
    return subscribeAmplifySolveRun(appState.problem.eventId, () => {
      refresh();
    });
  }, [appState?.problem?.eventId, refresh]);

  const runAction = async (fn: () => Promise<FullAppState>) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const next = await fn();
      setAppState(next);
    } catch (err: any) {
      setErrorMsg(err?.message || "Action failed");
    } finally {
      setBusy(false);
    }
  };

  if (!appState) {
    return (
      <main className="container">
        <h1>{t.appTitle}</h1>
        <p>{errorMsg || "Loading Shaadi Seating Solver..."}</p>
      </main>
    );
  }

  const navItems: Array<{ id: Screen; label: string }> = [
    { id: "event", label: t.navEvent },
    { id: "venue", label: t.navVenue },
    { id: "guests", label: t.navGuests },
    { id: "rules", label: t.navRules },
    { id: "plan", label: t.navPlan },
    { id: "versions", label: t.navVersions },
    { id: "exports", label: t.navExports },
  ];

  return (
    <ThemeProvider>
      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        <header className="app-header">
          <div>
            <h1>{t.appTitle}</h1>
            <div className="sub">
              {appState.problem.eventName} · {appState.problem.guests.length} guests · {appState.derivedTables.length} tables
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className="badge badge-info">
              <Cloud size={12} /> {isAmplifyLive() ? "Amplify AppSync Live" : "Local FastAPI + CP-SAT"}
            </span>
            <button
              type="button"
              aria-label="Toggle language between English and Hindi"
              className="btn btn-outline btn-sm"
              onClick={() => setLang((l) => (l === "en" ? "hi" : "en"))}
            >
              <Globe size={13} /> {lang === "en" ? "EN / हिन्दी" : "हिन्दी / EN"}
            </button>
          </div>
        </header>

        <nav className="nav-bar" aria-label="Primary application screens">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-btn ${screen === item.id ? "active" : ""}`}
              onClick={() => setScreen(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <main className="container">
          {errorMsg && <div className="alert alert-err">{errorMsg}</div>}

          {screen === "event" && (
            <div className="card">
              <h2 style={{ marginTop: 0 }}>Event Setup</h2>
              <div style={{ display: "grid", gap: 12, maxWidth: 520 }}>
                <label>
                  Event Name
                  <input
                    aria-label="Event Name"
                    className="input"
                    value={eventNameInput}
                    onChange={(e) => setEventNameInput(e.target.value)}
                  />
                </label>
                <label>
                  Weight Profile
                  <select
                    aria-label="Weight Profile"
                    className="select"
                    value={profileInput}
                    onChange={(e) => setProfileInput(e.target.value)}
                  >
                    <option value="balanced">Balanced (Comfort + Fairness + Cohesion)</option>
                    <option value="comfort_first">Comfort First (Elders &amp; Warmth Priority)</option>
                    <option value="family_cohesion_first">Family Cohesion First</option>
                  </select>
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={useSeedInput}
                    onChange={(e) => setUseSeedInput(e.target.checked)}
                  />
                  Populate deterministic 400-guest / 46-table winter hall seed
                </label>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={() =>
                      runAction(async () => {
                        const res = await apiClient.createEvent(eventNameInput, useSeedInput, profileInput);
                        setScreen("guests");
                        return res;
                      })
                    }
                  >
                    Create / Update Event
                  </button>
                  <button
                    type="button"
                    className="btn btn-accent"
                    disabled={busy}
                    onClick={() =>
                      runAction(async () => {
                        const res = await apiClient.solve(profileInput, false);
                        setScreen("plan");
                        return res;
                      })
                    }
                  >
                    Solve &amp; Open Plan
                  </button>
                </div>
              </div>
            </div>
          )}

          {screen === "venue" && (
            <VenueEditor
              problem={appState.problem}
              derivedTables={appState.derivedTables}
              onSaveVenue={(v) => runAction(() => apiClient.updateVenue(v))}
              busy={busy}
            />
          )}

          {(screen === "guests" || screen === "rules") && (
            <RulesAndGuests
              mode={screen}
              problem={appState.problem}
              activePlan={appState.activePlan}
              onImportCsv={(file) => runAction(() => apiClient.importGuestsCsv(file))}
              onAddKeepApart={(r) => runAction(() => apiClient.addKeepApart(r))}
              onDeleteKeepApart={(id) => runAction(() => apiClient.deleteKeepApart(id))}
              onParseNatural={(txt) => apiClient.parseNaturalRules(txt)}
              onPinGuest={(gid, tid) => runAction(() => apiClient.setPin(gid, tid))}
              busy={busy}
            />
          )}

          {screen === "plan" && (
            <SeatingPlanView
              lang={lang}
              problem={appState.problem}
              derivedTables={appState.derivedTables}
              activePlan={appState.activePlan}
              pendingRepair={appState.pendingRepair}
              pendingDiagnosis={appState.pendingDiagnosis}
              runState={appState.runState}
              onSolve={() => runAction(() => apiClient.solve(profileInput, false))}
              onValidateEdit={(gid, tid) => apiClient.validateEdit(gid, tid)}
              onCommitEdit={(gid, tid) => runAction(() => apiClient.commitEdit(gid, tid))}
              onPinGuest={(gid, tid) => runAction(() => apiClient.setPin(gid, tid))}
              onSubmitRsvp={(ch) => runAction(() => apiClient.submitRsvp(ch))}
              onDecideRsvp={(ok) => runAction(() => apiClient.decideRsvp(ok))}
              onApplyRelaxation={(k, p) => runAction(() => apiClient.applyRelaxation(k, p))}
              busy={busy}
            />
          )}

          {(screen === "versions" || screen === "exports") && (
            <VersionsAndExports mode={screen} versions={appState.versions} />
          )}
        </main>
      </div>
    </ThemeProvider>
  );
}

export default App;
