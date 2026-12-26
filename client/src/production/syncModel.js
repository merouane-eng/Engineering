/* Production — synchronisation en LECTURE SEULE avec les autres modules.
 * Les pannes et les PM réalisées tombant pendant un poste deviennent des arrêts, recalculés à chaque
 * lecture : une panne corrigée ou déclarée plus tard met le TRS à jour. Rien n'est écrit ailleurs. */
import { isClosedPanne } from "../panneStatus.js";

export const HEURES_DEFAUT = { matin: "06:00", apres_midi: "14:00", nuit: "22:00", journee: "08:00" };
export const heureValide = value => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value || ""));
export const JOURS_AVANT = 14; // une panne longue peut avoir commencé bien avant le poste

const instant = value => {
  const m = String(value || "").match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/);
  const ms = m ? Date.parse(m[1] + "T" + m[2] + ":00Z") : NaN;
  return Number.isFinite(ms) ? ms : null;
};
const texte = value => String(value || "").replace(/\s+/g, " ").trim().slice(0, 160);

export function evenementPanne(p) {
  return { ref: "wo:" + p.id, type: "wo", motif: "panne", machine: p.machine, titre: /^wo/i.test(p.wo || "") ? p.wo : "WO " + (p.wo || p.id), detail: texte(p.probleme), jour: String(p.date_panne || "").slice(0, 10),
    debut: instant(p.date_debut) ?? instant(String(p.date_panne || "").slice(0, 10) + " " + String(p.heure_panne || "").slice(0, 5)), duree: Math.max(0, Math.round(Number(p.downtime) || 0)), ouvert: !isClosedPanne(p.statut) };
}
export function evenementPM(p) {
  return { ref: "pm:" + p.id, type: "pm", motif: "pm", machine: p.machine_tag, titre: "PM", detail: texte(p.commentaire), jour: String(p.date_debut || p.date_fin || "").slice(0, 10),
    debut: instant(p.date_debut), duree: Math.max(0, Math.round(Number(p.downtime) || 0)), ouvert: false };
}

export function fenetre(row) {
  const heure = heureValide(row.heure_debut) ? row.heure_debut : HEURES_DEFAUT[row.equipe] || "08:00";
  const debut = instant(row.date_jour + " " + heure);
  return { debut, fin: debut === null ? null : debut + (Number(row.minutes_ouverture) || 0) * 60000 };
}

/* Arrêts synchronisés d'une saisie. Seule la partie située dans le poste compte, et une minute
 * couverte par deux interventions n'est comptée qu'une fois. */
export function arretsAuto(row, evenements) {
  const { debut, fin } = fenetre(row);
  if (debut === null) return [];
  const exclus = new Set(row.exclus || []), out = [];
  let couvert = debut;
  for (const e of evenements.filter(x => x.machine === row.machine_tag).sort((a, b) => (a.debut ?? 0) - (b.debut ?? 0))) {
    const base = { ref: e.ref, type: e.type, motif: e.motif, titre: e.titre, detail: e.detail };
    if (e.debut === null || !e.duree) {
      // WO sans durée : signalé, jamais inventé. Une PM sans arrêt n'a pas d'effet.
      if (e.type === "wo" && (e.debut === null ? e.jour === row.date_jour : e.debut >= debut && e.debut < fin) && (e.ouvert || e.duree)) out.push({ ...base, minutes: 0, compte: false, inconnu: true });
      continue;
    }
    const a = Math.max(e.debut, debut), b = Math.min(e.debut + e.duree * 60000, fin);
    if (b <= a) continue;
    if (exclus.has(e.ref)) { out.push({ ...base, minutes: Math.round((b - a) / 60000), compte: false }); continue; }
    const minutes = Math.max(0, Math.round((b - Math.max(a, couvert)) / 60000));
    couvert = Math.max(couvert, b);
    out.push({ ...base, minutes, compte: true });
  }
  return out;
}
