/* Production — calcul du TRS (taux de rendement synthétique, norme NF E60-182).
 * Règles pures partagées par les écrans, le serveur et les tests.
 *
 *   Temps d'ouverture − arrêts planifiés     = temps requis
 *   Temps requis      − arrêts non planifiés = temps de marche
 *   Temps net   = quantité totale ÷ cadence nominale
 *   Temps utile = quantité bonne  ÷ cadence nominale
 *   Disponibilité = marche ÷ requis · Performance = net ÷ marche · Qualité = utile ÷ net
 *   TRS = Disponibilité × Performance × Qualité = utile ÷ requis
 */
import { validDate } from "../operating/entryModel.js";
import { HEURES_DEFAUT, heureValide } from "./syncModel.js";

export const EQUIPES = [["matin", "Matin"], ["apres_midi", "Après-midi"], ["nuit", "Nuit"], ["journee", "Journée"]];
export const UNITES_COMPTEES = ["unités", "comprimés", "gélules", "blisters", "étuis", "boîtes", "flacons", "ampoules", "seringues", "sachets", "tubes", "kg", "litres"];
// Arrêts planifiés : hors du TRS. Tous les autres le font baisser (disponibilité).
export const MOTIFS = [
  ["pause", "Pause", true],
  ["pm", "Maintenance préventive", true],
  ["nettoyage", "Nettoyage planifié", true],
  ["sans_programme", "Pas de production prévue", true],
  ["essais", "Essais et qualification", true],
  ["reunion", "Réunion ou formation", true],
  ["panne", "Panne machine", false],
  ["format", "Changement de format ou de lot", false],
  ["reglage", "Réglage", false],
  ["matiere", "Attente matière ou articles", false],
  ["personnel", "Manque de personnel", false],
  ["qualite", "Attente qualité", false],
  ["utilites", "Manque d’énergie ou d’utilités", false],
  ["micro", "Micro-arrêts", false],
  ["autre", "Autre arrêt", false]
];
const MOTIF = new Map(MOTIFS.map(([code, label, planifie]) => [code, { label, planifie }]));
export const motifLabel = code => MOTIF.get(code)?.label || "Autre arrêt";
export const estPlanifie = code => MOTIF.get(code)?.planifie === true;
export const equipeLabel = code => EQUIPES.find(([id]) => id === code)?.[1] || code;
export const MAX_ARRETS = 40;

const num = value => Number(value) || 0;
const ratio = (a, b) => b > 0 ? a / b : null;

// Arrêts saisis à la main + pannes et PM synchronisées (row.auto, voir syncModel.js).
export const tousArrets = row => [...(row.arrets || []), ...(row.auto || []).filter(a => a.compte && a.minutes > 0)];

// Temps (en minutes) et quantités d'une saisie.
export function tempsSaisie(row) {
  const ouverture = num(row.minutes_ouverture), cadence = num(row.cadence_heure);
  let planifie = 0, subi = 0;
  for (const arret of tousArrets(row)) if (estPlanifie(arret.motif)) planifie += num(arret.minutes); else subi += num(arret.minutes);
  const total = num(row.qte_totale), rebut = num(row.qte_rebut), bons = Math.max(0, total - rebut);
  planifie = Math.min(planifie, ouverture);
  const requis = ouverture - planifie;
  subi = Math.min(subi, requis);
  const marche = requis - subi;
  return { ouverture, planifie, requis, subi, marche, total, rebut, bons,
    net: cadence > 0 ? total / cadence * 60 : 0, utile: cadence > 0 ? bons / cadence * 60 : 0 };
}

const taux = t => ({ ...t, disponibilite: ratio(t.marche, t.requis), performance: ratio(t.net, t.marche), qualite: ratio(t.utile, t.net), trs: ratio(t.utile, t.requis) });

export const calculer = row => taux(tempsSaisie(row));

// Plusieurs saisies : on additionne les temps (jamais une moyenne de pourcentages).
export function cumuler(rows) {
  const somme = { ouverture: 0, planifie: 0, requis: 0, subi: 0, marche: 0, total: 0, rebut: 0, bons: 0, net: 0, utile: 0 };
  for (const row of rows) { const t = tempsSaisie(row); for (const key in somme) somme[key] += t[key]; }
  return taux(somme);
}

export function grouper(rows, keyOf) {
  const groups = new Map();
  for (const row of rows) { const key = keyOf(row); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(row); }
  return [...groups].map(([key, list]) => ({ key, rows: list, ...cumuler(list) }));
}

// Arrêts non planifiés par motif, du plus long au plus court.
export function pertesParMotif(rows) {
  const map = new Map();
  for (const row of rows) for (const arret of tousArrets(row)) {
    if (estPlanifie(arret.motif)) continue;
    const item = map.get(arret.motif) || { motif: arret.motif, minutes: 0, nombre: 0 };
    item.minutes += num(arret.minutes); item.nombre++; map.set(arret.motif, item);
  }
  return [...map.values()].sort((a, b) => b.minutes - a.minutes);
}

/* ---------- Dates et périodes ---------- */
const pad = n => String(n).padStart(2, "0");
export const isoLocal = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function decaler(date, jours) {
  const d = new Date(date + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + jours); return d.toISOString().slice(0, 10);
}
export const nbJours = (du, au) => Math.round((Date.parse(au + "T00:00:00Z") - Date.parse(du + "T00:00:00Z")) / 86400000) + 1;
export function periode(id, aujourdhui, du, au) {
  if (id === "jour") return { du: aujourdhui, au: aujourdhui };
  if (id === "7j") return { du: decaler(aujourdhui, -6), au: aujourdhui };
  if (id === "mois") return { du: aujourdhui.slice(0, 8) + "01", au: aujourdhui };
  if (id === "12m") return { du: decaler(aujourdhui, -364), au: aujourdhui };
  if (id === "perso" && validDate(du) && validDate(au) && du <= au && nbJours(du, au) <= 366) return { du, au };
  if (id === "perso") return null;
  return { du: decaler(aujourdhui, -29), au: aujourdhui };
}
// Point de la courbe : jour, semaine (lundi) ou mois selon la longueur de la période.
export function pasCourbe(du, au) { const n = nbJours(du, au); return n <= 45 ? "jour" : n <= 190 ? "semaine" : "mois"; }
export function clePas(date, pas) {
  if (pas === "mois") return date.slice(0, 7) + "-01";
  if (pas === "semaine") return decaler(date, -((new Date(date + "T00:00:00Z").getUTCDay() + 6) % 7));
  return date;
}

/* ---------- Contrôle des données reçues ---------- */
const txt = (value, max) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const nombre = value => value === "" || value === null || value === undefined ? NaN : Number(value);

export function lireCadence(input) {
  const machine_tag = txt(input?.machine_tag, 120), produit = txt(input?.produit, 160), cadence_heure = nombre(input?.cadence_heure);
  if (!machine_tag) return { error: "Choisissez une machine dans la liste." };
  if (!produit) return { error: "Produit obligatoire." };
  if (!Number.isFinite(cadence_heure) || cadence_heure <= 0 || cadence_heure > 1e8) return { error: "La cadence nominale doit être supérieure à zéro." };
  return { row: { machine_tag, produit, cadence_heure, cadence_base: input.cadence_base === "min" ? "min" : "h",
    unite_comptee: UNITES_COMPTEES.includes(input.unite_comptee) ? input.unite_comptee : "unités" } };
}

export function lireSaisie(input, aujourdhui) {
  const cadence = lireCadence(input);
  if (cadence.error) return cadence;
  if (!validDate(input.date_jour)) return { error: "Date obligatoire." };
  if (aujourdhui && input.date_jour > aujourdhui) return { error: "La date ne peut pas être dans le futur." };
  if (!EQUIPES.some(([id]) => id === input.equipe)) return { error: "Équipe obligatoire." };
  const minutes_ouverture = nombre(input.minutes_ouverture);
  if (!Number.isInteger(minutes_ouverture) || minutes_ouverture < 1 || minutes_ouverture > 1440) return { error: "Le temps d’ouverture doit être compris entre 1 minute et 24 heures." };
  if (input.arrets !== undefined && !Array.isArray(input.arrets)) return { error: "Liste des arrêts invalide." };
  if ((input.arrets || []).length > MAX_ARRETS) return { error: "Trop d’arrêts dans une seule saisie." };
  const arrets = [];
  for (const item of input.arrets || []) {
    const minutes = nombre(item?.minutes);
    if (!MOTIF.has(item?.motif)) return { error: "Choisissez le motif de chaque arrêt." };
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) return { error: "Indiquez la durée de chaque arrêt en minutes entières." };
    arrets.push({ motif: item.motif, minutes });
  }
  const qte_totale = nombre(input.qte_totale), qte_rebut = input.qte_rebut === "" || input.qte_rebut == null ? 0 : Number(input.qte_rebut);
  if (!Number.isFinite(qte_totale) || qte_totale < 0 || qte_totale > 1e10) return { error: "Quantité totale obligatoire." };
  if (!Number.isFinite(qte_rebut) || qte_rebut < 0) return { error: "Quantité rebutée invalide." };
  if (qte_rebut > qte_totale) return { error: "Les rebuts dépassent la quantité totale." };
  if (input.heure_debut && !heureValide(input.heure_debut)) return { error: "Heure de début du poste invalide." };
  const exclus = [...new Set((Array.isArray(input.exclus) ? input.exclus : []).map(String).filter(ref => /^(wo|pm):\d{1,15}$/.test(ref)))].slice(0, 100);
  const row = { ...cadence.row, responsable: txt(input.responsable, 120), heure_debut: input.heure_debut || HEURES_DEFAUT[input.equipe], exclus, date_jour: input.date_jour, equipe: input.equipe, lot: txt(input.lot, 80), minutes_ouverture, arrets, qte_totale, qte_rebut, commentaire: String(input.commentaire ?? "").trim().slice(0, 2000) };
  const t = tempsSaisie(row);
  if (t.planifie + t.subi > minutes_ouverture) return { error: "Les arrêts dépassent le temps d’ouverture." };
  if (qte_totale > 0 && t.marche === 0) return { error: "Une quantité est saisie alors que la machine n’a pas de temps de marche." };
  return { row };
}
