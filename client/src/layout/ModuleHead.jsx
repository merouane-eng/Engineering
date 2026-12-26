import React from "react";
import {
  Activity, CalendarClock, ClipboardList, ClipboardPlus, Factory, Gauge, GraduationCap, Settings, ShieldCheck, Users, Wrench
} from "lucide-react";
import "./moduleHead.css";

// Même icône et même couleur que l'entrée du menu (jetons --apx-mod-hi-*).
const ICONS = {
  machines: Wrench, effectif: Users, saisie: ClipboardPlus, liste: ClipboardList, pm: CalendarClock, operating: Gauge, production: Factory,
  stats: Activity, skills: GraduationCap, "control-center": ShieldCheck, parametres: Settings
};

/* Bandeau commun des modules : icône, titre, une ligne d'explication, actions à droite.
   Même dessin que Stock et Gestion de projets. */
export default function ModuleHead({ module, title, subtitle, children }) {
  const Icon = ICONS[module] || Activity;
  return <header className="modHead" style={{ "--mod-hi": "var(--apx-mod-hi-" + module + ")" }}>
    <span className="modHead-icon" aria-hidden="true"><Icon /></span>
    <div className="modHead-text"><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
    {children && <div className="modHead-side">{children}</div>}
  </header>;
}

/* Anneau de pourcentage pour le côté droit du bandeau. */
export function HeadRing({ value, label }) {
  const pct = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  return <div className="modHead-ring" role="img" aria-label={pct + " %"}><i style={{ "--v": pct }}><b>{pct}%</b></i>{label && <span>{label}</span>}</div>;
}
