/* Production — analyse automatique du TRS. Règles fixes et vérifiables, sans IA ni service extérieur :
 * chaque constat est calculé sur les saisies affichées. Les phrases sont dans AnalyseTRS.jsx. */
import { calculer, cumuler, grouper, pertesParMotif, tousArrets } from "./trsModel.js";
import { fenetre } from "./syncModel.js";

// TRS si ces minutes d'arrêt avaient été des minutes de marche, à performance et qualité égales.
const trsSans = (t, minutes) => t.marche > 0 && t.requis > 0 ? t.utile / t.marche * (t.marche + minutes) / t.requis : null;

export function constats(rows, avant, { objectif, pmRetard = [] }) {
  const t = cumuler(rows), out = [];
  if (t.trs === null) return out;
  const motifs = pertesParMotif(rows), cadence = Math.max(0, t.marche - t.net), rebuts = Math.max(0, t.net - t.utile);
  const pertes = [...motifs.map(m => ({ genre: "arret", motif: m.motif, minutes: m.minutes, gain: trsSans(t, m.minutes) })),
    { genre: "cadence", minutes: cadence, gain: t.net > 0 ? t.trs * t.marche / t.net : null }, { genre: "rebut", minutes: rebuts, gain: t.utile > 0 ? t.trs * t.net / t.utile : null }]
    .filter(p => p.minutes >= 1 && p.gain !== null).sort((a, b) => b.gain - a.gain);
  if (pertes[0]) out.push({ id: "perte", ...pertes[0], trs: t.trs });

  const machines = grouper(rows, r => r.machine_tag).filter(m => m.trs !== null).sort((a, b) => a.trs - b.trs);
  if (machines.length > 1 && machines[0].trs * 100 < objectif) out.push({ id: "machine", machine: machines[0].key, trs: machines[0].trs, motif: pertesParMotif(machines[0].rows)[0]?.motif || null });
  for (const m of machines) {
    const wo = new Map();
    for (const r of m.rows) for (const a of r.auto || []) if (a.type === "wo" && a.compte) wo.set(a.ref, (wo.get(a.ref) || 0) + a.minutes);
    const retard = pmRetard.filter(p => p.machine_tag === m.key).length;
    if (wo.size >= 3 || (wo.size && retard)) out.push({ id: "pannes", machine: m.key, nombre: wo.size, minutes: [...wo.values()].reduce((s, v) => s + v, 0), retard });
  }
  const equipes = grouper(rows, r => r.equipe).filter(e => e.trs !== null && e.rows.length >= 2).sort((a, b) => a.trs - b.trs);
  if (equipes.length > 1 && equipes.at(-1).trs - equipes[0].trs >= 0.05) out.push({ id: "equipe", bas: equipes[0].key, trsBas: equipes[0].trs, haut: equipes.at(-1).key, trsHaut: equipes.at(-1).trs });
  if (avant?.trs != null && Math.abs(t.trs - avant.trs) >= 0.03) {
    const facteurs = ["disponibilite", "performance", "qualite"].filter(k => t[k] !== null && avant[k] !== null).map(k => [k, t[k] - avant[k]]);
    const sens = Math.sign(t.trs - avant.trs);
    out.push({ id: "tendance", ecart: t.trs - avant.trs, facteur: facteurs.sort((a, b) => sens * (b[1] - a[1]))[0]?.[0] });
  }
  if (t.trs * 100 < objectif) out.push({ id: "objectif", minutes: objectif / 100 * t.requis - t.utile, objectif });
  const pannes = out.filter(c => c.id === "pannes").sort((a, b) => b.minutes - a.minutes).slice(0, 2);
  return out.filter(c => c.id !== "pannes" || pannes.includes(c)).slice(0, 6);
}

const minuit = 86400000;
export function controles(rows, { operating = [], suivies = new Set() } = {}) {
  const out = [], jours = new Map(), nuits = new Set();
  for (const row of rows) {
    const c = calculer(row), auto = row.auto || [], manuel = row.arrets || [];
    if (c.performance > 1.005) out.push({ id: "performance", row, valeur: c.performance });
    if (tousArrets(row).reduce((s, a) => s + Number(a.minutes), 0) > row.minutes_ouverture) out.push({ id: "depasse", row });
    if (c.marche === 0 && c.total > 0) out.push({ id: "sans_marche", row });
    for (const a of auto) if (a.inconnu) out.push({ id: "wo_sans_duree", row, titre: a.titre });
    if (manuel.some(a => a.motif === "panne") && auto.some(a => a.type === "wo" && a.compte)) out.push({ id: "double_panne", row });
    if (manuel.some(a => a.motif === "pm") && auto.some(a => a.type === "pm" && a.compte)) out.push({ id: "double_pm", row });
    const key = row.machine_tag + "|" + row.date_jour, f = fenetre(row);
    jours.set(key, [...(jours.get(key) || []), { row, marche: c.marche, ...f }]);
    const lendemain = Date.parse(row.date_jour + "T00:00:00Z") + minuit;
    if (f.fin > lendemain) { nuits.add(key); nuits.add(row.machine_tag + "|" + new Date(lendemain).toISOString().slice(0, 10)); }
  }
  for (const list of jours.values()) {
    list.sort((a, b) => a.debut - b.debut);
    for (let i = 1; i < list.length; i++) if (list[i].debut < list[i - 1].fin) { out.push({ id: "chevauche", row: list[i].row }); break; }
  }
  for (const o of operating) {
    const key = o.machine + "|" + o.date_jour, list = jours.get(key), minutes = Math.round(Number(o.heures_marche) * 60);
    if (!list) { if (minutes >= 30 && suivies.has(o.machine) && !nuits.has(key)) out.push({ id: "manquante", machine: o.machine, date: o.date_jour, minutes }); }
    // Un poste de nuit est à cheval sur deux jours : la comparaison par jour n'aurait pas de sens.
    else if (!nuits.has(key)) { const marche = list.reduce((s, x) => s + x.marche, 0); if (Math.abs(marche - minutes) >= 60) out.push({ id: "operating", row: list[0].row, marche, minutes }); }
  }
  return out;
}
