import React, { useEffect, useState } from "react";
import { ArrowRight, Map, Sparkles, X } from "lucide-react";

interface SaathiWelcomeProps {
  onTourHall: () => void;
  onHowItWorks: () => void;
  onExploreDemo: () => void;
}

export const SaathiWelcome: React.FC<SaathiWelcomeProps> = ({
  onTourHall,
  onHowItWorks,
  onExploreDemo,
}) => {
  const [phase, setPhase] = useState<"waiting" | "walking" | "greeting">("waiting");
  const [dismissed, setDismissed] = useState(() => {
    try { return sessionStorage.getItem("shaadi-saathi-dismissed") === "yes"; } catch { return false; }
  });
  const [scrolledAway, setScrolledAway] = useState(false);

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setPhase("greeting");
      return;
    }
    const entrance = window.setTimeout(() => setPhase("walking"), 900);
    const greeting = window.setTimeout(() => setPhase("greeting"), 2850);
    return () => { window.clearTimeout(entrance); window.clearTimeout(greeting); };
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolledAway(window.scrollY > 620);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const close = () => {
    setDismissed(true);
    try { sessionStorage.setItem("shaadi-saathi-dismissed", "yes"); } catch { /* storage may be unavailable */ }
  };

  if (dismissed || scrolledAway) {
    return (
      <button
        type="button"
        className="saathi-launcher"
        onClick={() => { setDismissed(false); setScrolledAway(false); setPhase("greeting"); try { sessionStorage.removeItem("shaadi-saathi-dismissed"); } catch { /* storage may be unavailable */ } }}
        aria-label="Open Shaadi Saathi guide"
        title="Need a hand? Meet Shaadi Saathi"
      >
        <img src="/mascot/saathi-namaste.png" alt="" />
      </button>
    );
  }

  return (
    <aside className="saathi-widget" aria-label="Shaadi Saathi welcome guide">
      {phase !== "waiting" && (
        <div className="saathi-bubble" role="status">
          <button type="button" onClick={close} className="saathi-close" aria-label="Close Shaadi Saathi greeting"><X className="h-4 w-4" /></button>
          <p className="saathi-eyebrow"><Sparkles className="h-3 w-3" /> YOUR SEATING GUIDE</p>
          <h2>Namaste ji!</h2>
          <p>Let’s make room for everyone. Where shall we begin?</p>
          <div className="saathi-actions">
            <button type="button" onClick={onTourHall}><Map className="h-3.5 w-3.5" /> Tour the hall</button>
            <button type="button" onClick={onHowItWorks}>How it works <ArrowRight className="h-3.5 w-3.5" /></button>
          </div>
          <button type="button" className="saathi-demo" onClick={onExploreDemo}>Explore the demo</button>
        </div>
      )}
      {phase !== "waiting" && <img
        src={phase === "walking" ? "/mascot/saathi-walking.png" : "/mascot/saathi-namaste.png"}
        alt={phase === "walking" ? "Shaadi Saathi walking in to welcome you" : "Shaadi Saathi greeting you with Namaste"}
        className={`saathi-character ${phase === "walking" ? "saathi-character-walking" : "saathi-character-greeting"}`}
      />}
    </aside>
  );
};
