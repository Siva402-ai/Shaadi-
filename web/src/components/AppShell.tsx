import React from "react";
import {
  LayoutDashboard,
  Map as MapIcon,
  Users,
  SlidersHorizontal,
  Armchair,
  ArrowLeftRight,
  Box,
  Download,
  Sparkles,
  Check,
  Cloud,
  Globe,
  LogOut,
} from "lucide-react";
import { cn } from "../lib/utils";
import { Lang } from "../i18n";

export type Screen = "overview" | "venue" | "3d" | "guests" | "rules" | "plan" | "changes" | "export";

interface AppShellProps {
  screen: Screen;
  onNavigate: (s: Screen) => void;
  eventName: string;
  guestCount: number;
  tableCount: number;
  totalCapacity: number;
  hasActivePlan: boolean;
  hasPendingChange: boolean;
  hasSavedVersions: boolean;
  hasRules: boolean;
  isAmplify: boolean;
  userEmail: string | null;
  lang: Lang;
  onToggleLang: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: Screen; label: string; icon: React.ReactNode }> = [
  { id: "overview", label: "Overview", icon: <LayoutDashboard className="h-4 w-4" /> },
  { id: "venue", label: "2D Plan", icon: <MapIcon className="h-4 w-4" /> },
  { id: "3d", label: "3D Preview", icon: <Box className="h-4 w-4" /> },
  { id: "guests", label: "Guests", icon: <Users className="h-4 w-4" /> },
  { id: "rules", label: "Rules", icon: <SlidersHorizontal className="h-4 w-4" /> },
  { id: "plan", label: "Seating Plan", icon: <Armchair className="h-4 w-4" /> },
  { id: "changes", label: "Changes", icon: <ArrowLeftRight className="h-4 w-4" /> },
  { id: "export", label: "Exports", icon: <Download className="h-4 w-4" /> },
];

const STEPPER_ITEMS: Array<{ id: Screen; label: string }> = [
  { id: "venue", label: "Venue" },
  { id: "guests", label: "Guests" },
  { id: "rules", label: "Rules" },
  { id: "plan", label: "Solve" },
  { id: "changes", label: "Review" },
];

export const AppShell: React.FC<AppShellProps> = ({
  screen,
  onNavigate,
  eventName,
  guestCount,
  tableCount,
  totalCapacity,
  hasActivePlan,
  hasPendingChange,
  hasSavedVersions,
  hasRules,
  isAmplify,
  userEmail,
  lang,
  onToggleLang,
  onSignOut,
  children,
}) => {
  const isStepDone = (id: Screen): boolean => {
    if (id === "venue") return tableCount > 0;
    if (id === "guests") return guestCount > 0;
    if (id === "rules") return hasRules;
    if (id === "plan") return hasActivePlan;
    if (id === "changes") return hasSavedVersions && !hasPendingChange && hasActivePlan;
    if (id === "export") return false;
    return false;
  };

  return (
    <div className={cn("min-h-screen flex flex-col lg:flex-row bg-ivory-100 text-navy-900", screen !== "3d" ? "workspace-shell" : "hall-screen")}>
      {/* Deep Navy Sidebar */}
      <aside className={cn("relative w-full lg:w-64 shrink-0 bg-gradient-to-b from-navy-900 via-navy-900 to-navy-800 text-ivory-50 flex flex-col justify-between overflow-hidden", screen !== "3d" ? "workspace-sidebar" : "hall-screen-sidebar")}>
        <div className="relative z-10 p-5">
          {/* Brand */}
          <div className="workspace-brand flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amberbrand-600/20 border border-gold-400/40 text-gold-300">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <div className="font-serif text-lg font-semibold leading-tight tracking-tight text-ivory-50">
                Shaadi Seating
              </div>
              <div className="text-[10px] tracking-[0.18em] uppercase text-gold-300/80">
                Wedding Planning
              </div>
            </div>
          </div>

          {/* Gold ornament divider */}
          <div className="my-4 flex items-center gap-2">
            <span className="h-px flex-1 bg-gold-400/25" />
            <span className="text-[10px] text-gold-300/80">❖</span>
            <span className="h-px flex-1 bg-gold-400/25" />
          </div>

          {/* Navigation */}
          <nav aria-label="Primary application screens" className="workspace-nav grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-1 gap-1">
            {NAV_ITEMS.map((item) => {
              const active = screen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={cn(
                    "flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-all",
                    active
                      ? "bg-amberbrand-600 text-white shadow-sm"
                      : "text-ivory-200/80 hover:bg-white/10 hover:text-ivory-50"
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {item.id === "changes" && hasPendingChange && (
                    <span className="rounded-full bg-gold-300 px-1.5 py-0.5 text-[10px] font-bold text-navy-950">
                      1
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom winter lantern & snow decorative SVG */}
        <div className="relative z-10 hidden lg:block px-5 pb-5 pt-6">
          <div className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs text-ivory-200/85">
            <div className="font-medium text-ivory-50">Demo Workspace</div>
            <div className="text-[11px] text-ivory-200/70">
              {guestCount} guests · {tableCount} tables
            </div>
          </div>
          <svg
            aria-hidden="true"
            viewBox="0 0 220 90"
            className="mt-3 w-full h-20 opacity-20 pointer-events-none select-none"
          >
            {/* Snowflakes */}
            <circle cx="24" cy="18" r="1.5" fill="#FBF6EE" />
            <circle cx="62" cy="10" r="1.2" fill="#FBF6EE" />
            <circle cx="152" cy="14" r="1.5" fill="#FBF6EE" />
            <circle cx="195" cy="24" r="1.2" fill="#FBF6EE" />
            <circle cx="95" cy="28" r="1" fill="#FBF6EE" />
            {/* Hanging wedding lantern */}
            <line x1="176" y1="0" x2="176" y2="18" stroke="#D4B475" strokeWidth="1.2" />
            <polygon points="168,18 184,18 188,26 164,26" fill="#D4B475" />
            <rect x="166" y="26" width="20" height="26" rx="3" fill="none" stroke="#D4B475" strokeWidth="1.5" />
            <ellipse cx="176" cy="39" rx="5" ry="7" fill="#D98A2B" opacity="0.8" />
            <polygon points="165,52 187,52 180,58 172,58" fill="#D4B475" />
            {/* Snowy hills */}
            <path d="M0 82 Q55 62 115 76 T220 72 L220 90 L0 90 Z" fill="#FBF6EE" opacity="0.5" />
          </svg>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar + Stepper */}
        <header className={cn("border-b border-ivory-300/90 bg-ivory-50/95 backdrop-blur-xs px-5 py-3.5 lg:px-8", screen !== "3d" ? "workspace-header" : "hall-screen-header")}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-navy-900 leading-tight">
                Winter Wedding Seating
              </h1>
              <div className="mt-0.5 text-xs text-navy-700/75">
                {guestCount} guests · {tableCount} tables · {totalCapacity} seats ·{" "}
                <span className="font-medium text-amberbrand-700">Demo data ({eventName})</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* 5-step Top Progress Stepper */}
              <nav aria-label="Planning progress" className="hidden md:flex items-center gap-2 text-xs">
                {STEPPER_ITEMS.map((step, idx) => {
                  const active = screen === step.id || (screen === "overview" && step.id === "venue");
                  const done = isStepDone(step.id);
                  return (
                    <React.Fragment key={step.id}>
                      <button
                        type="button"
                        onClick={() => onNavigate(step.id)}
                        className="group flex flex-col items-center gap-1 px-1.5"
                      >
                        <span
                          className={cn(
                            "flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold transition-colors",
                            active
                              ? "bg-amberbrand-600 text-white shadow-sm"
                              : done
                              ? "bg-sage-600 text-white"
                              : "border border-ivory-300 bg-white text-navy-700/75 group-hover:bg-ivory-200"
                          )}
                        >
                          {done && !active ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                        </span>
                        <span
                          className={cn(
                            "text-[11px] font-medium",
                            active ? "text-navy-900 font-semibold" : "text-navy-700/70"
                          )}
                        >
                          {step.label}
                        </span>
                      </button>
                      {idx < STEPPER_ITEMS.length - 1 && (
                        <span className="mb-4 h-px w-5 bg-ivory-300" />
                      )}
                    </React.Fragment>
                  );
                })}
              </nav>

              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full border border-ivory-300 bg-white px-2.5 py-1 text-[11px] font-medium text-navy-800">
                  <Cloud className="h-3 w-3 text-amberbrand-600" />
                  {isAmplify ? "Amplify" : "Local"}
                </span>
                <button
                  type="button"
                  aria-label="Toggle language between English and Hindi"
                  onClick={onToggleLang}
                  className="inline-flex items-center gap-1 rounded-lg border border-ivory-300 bg-white px-2 py-1 text-[11px] font-medium text-navy-800 hover:bg-ivory-100"
                >
                  <Globe className="h-3 w-3" />
                  {lang === "en" ? "EN" : "HI"}
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1 rounded-lg border border-ivory-300 bg-white px-2 py-1 text-[11px] font-medium text-navy-800 hover:bg-ivory-100"
                >
                  <LogOut className="h-3 w-3" />
                  {userEmail ? "Sign out" : "Login"}
                </button>
              </div>
            </div>
          </div>
        </header>

        <main className={cn("flex-1 w-full", screen === "3d" ? "p-0" : "workspace-main p-5 lg:p-8 max-w-[1560px] mx-auto")}>{children}</main>
      </div>
    </div>
  );
};
