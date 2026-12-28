/* Production — rapport Excel du TRS : saisies affichées (mêmes filtres), calculées par trsModel.js. */
import { summarySheet, tableSheet } from "../excel/workbook.js";
import { localisationName } from "../locationModel.js";
import { calculer, clePas, cumuler, equipeLabel, estPlanifie, grouper, motifLabel, pasCourbe, tousArrets } from "./trsModel.js";

const heures = minutes => minutes / 60;
const parTRS = (a, b) => (a.trs ?? 9) - (b.trs ?? 9);

// Tous les arrêts, planifiés ou non, du plus long au plus court.
export function arretsParMotif(rows) {
  const map = new Map();
  for (const row of rows) for (const arret of tousArrets(row)) {
    const item = map.get(arret.motif) || { motif: arret.motif, planifie: estPlanifie(arret.motif), minutes: 0, nombre: 0 };
    item.minutes += Number(arret.minutes) || 0; item.nombre++; map.set(arret.motif, item);
  }
  return [...map.values()].sort((a, b) => a.planifie - b.planifie || b.minutes - a.minutes);
}

export function trsSheets({ rows, avant, plage, objectif, nomMachine, filtres, exportedAt, t = v => v }) {
  const total = cumuler(rows), pas = pasCourbe(plage.du, plage.au), prec = avant?.ouverture > 0 ? avant : null;
  const col = (label, get, type, width) => [t(label), get, type, width];
  // Écart d'un pourcentage : en points, comme à l'écran. Écart d'un temps : en heures.
  const taux = (label, key, note) => [t(label), "%", "ratio", total[key], prec?.[key], total[key] !== null && prec?.[key] != null ? (total[key] - prec[key]) * 100 : null, "num1", t(note)];
  const temps = (label, key, note = "") => [t(label), "h", "num1", heures(total[key]), prec && heures(prec[key]), prec && heures(total[key] - prec[key]), "num1", t(note)];
  const mesures = [
    col("TRS", r => r.trs, "ratio", 11), col("Disponibilité", r => r.disponibilite, "ratio"), col("Performance", r => r.performance, "ratio"), col("Qualité", r => r.qualite, "ratio", 11),
    col("Temps d’ouverture (h)", r => heures(r.ouverture), "num1", 16), col("Temps requis (h)", r => heures(r.requis), "num1"), col("Temps de marche (h)", r => heures(r.marche), "num1", 16),
    col("Arrêts non planifiés (h)", r => heures(r.subi), "num1", 18), col("Saisies", r => r.rows.length, "num0", 11)
  ];
  const produits = grouper(rows, r => JSON.stringify([r.machine_tag, r.produit, r.unite_comptee])).sort(parTRS);
  const arrets = arretsParMotif(rows), minutesArrets = arrets.reduce((s, a) => s + a.minutes, 0);
  return [
    summarySheet({ name: t("Synthèse"), tab: "FF1F3A5F", title: t("Rapport TRS de production"),
      context: [t("Périmètre") + " : " + filtres, t("Période") + " : " + plage.du + " → " + plage.au, t("Exporté le") + " " + exportedAt],
      headers: ["Indicateur", "Unité de mesure", "Période", "Période précédente", "Écart", "Calcul"].map(t),
      items: [
        taux("TRS", "trs", "Disponibilité × performance × qualité"),
        [t("Objectif TRS"), "%", "ratio", objectif / 100, null, total.trs === null ? null : total.trs * 100 - objectif, "num1", t("Écart : points entre le TRS et l’objectif")],
        taux("Disponibilité", "disponibilite", "Temps de marche ÷ temps requis"), taux("Performance", "performance", "Vitesse réelle ÷ cadence nominale"), taux("Qualité", "qualite", "Quantité bonne ÷ quantité totale"),
        temps("Temps d’ouverture", "ouverture"), temps("Arrêts planifiés", "planifie", "Hors du TRS"), temps("Temps requis", "requis", "Temps d’ouverture − arrêts planifiés"),
        temps("Arrêts non planifiés", "subi"), temps("Temps de marche", "marche", "Temps requis − arrêts non planifiés"),
        temps("Temps net", "net", "Quantité totale ÷ cadence nominale"), temps("Temps utile", "utile", "Quantité bonne ÷ cadence nominale")
      ],
      notes: [t("Les écarts des pourcentages sont en points. Les cumuls additionnent les temps : ce ne sont pas des moyennes de pourcentages."),
        ...(total.performance > 1.005 ? [t("La performance dépasse 100 % : la cadence nominale d’au moins un produit est trop basse, ou une quantité est fausse.")] : [])] }),
    tableSheet({ name: t("Machines"), tab: "FF13998D", rows: grouper(rows, r => r.machine_tag).sort(parTRS), columns: [
      col("Machine", r => r.key, "bodyBold", 16), col("Désignation", r => nomMachine.get(r.key) || "", "body", 36), col("Localisation", r => t(localisationName(r.rows[0].unite)), "body", 18), ...mesures] }),
    tableSheet({ name: t("Évolution"), tab: "FF0F5F73", rows: grouper(rows, r => clePas(r.date_jour, pas)).sort((a, b) => a.key < b.key ? -1 : 1), columns: [
      col(pas === "jour" ? "Jour" : pas === "semaine" ? "Semaine du" : "Mois du", r => r.key, "date", 14), ...mesures] }),
    tableSheet({ name: t("Équipes"), tab: "FF64748B", rows: grouper(rows, r => r.equipe).sort(parTRS), columns: [col("Équipe", r => t(equipeLabel(r.key)), "bodyBold", 16), ...mesures] }),
    tableSheet({ name: t("Produits"), tab: "FF15803D", rows: produits, columns: [
      col("Produit", r => r.rows[0].produit, "bodyBold", 32), col("Machine", r => r.rows[0].machine_tag, "body", 16), ...mesures,
      col("Quantité totale", r => r.total, "num0", 15), col("Rebuts", r => r.rebut, "num0", 12), col("Unité comptée", r => t(r.rows[0].unite_comptee), "empty", 14)] }),
    tableSheet({ name: t("Arrêts"), tab: "FFB91C1C", rows: arrets, columns: [
      col("Motif", r => t(motifLabel(r.motif)), "bodyBold", 34), col("Type", r => t(r.planifie ? "Arrêt planifié" : "Arrêt non planifié"), "body", 20), col("Durée (h)", r => heures(r.minutes), "num1", 12),
      col("Nombre", r => r.nombre, "num0", 11), col("Part des arrêts", r => minutesArrets ? r.minutes / minutesArrets : null, "ratio", 14)] }),
    tableSheet({ name: t("Saisies"), tab: "FFB45309", rows: rows.map(row => ({ ...calculer(row), row })), columns: [
      col("Date", r => r.row.date_jour, "date", 13), col("Équipe", r => t(equipeLabel(r.row.equipe)), "empty", 13), col("Machine", r => r.row.machine_tag, "bodyBold", 16), col("Localisation", r => t(localisationName(r.row.unite)), "body", 18),
      col("Responsable", r => r.row.responsable, "body", 22), col("Produit", r => r.row.produit, "body", 30), col("Lot", r => r.row.lot, "body", 14),
      ...mesures.slice(0, 4), col("Temps d’ouverture (min)", r => r.ouverture, "num0", 16), col("Arrêts planifiés (min)", r => r.planifie, "num0", 16), col("Arrêts non planifiés (min)", r => r.subi, "num0", 18), col("Temps de marche (min)", r => r.marche, "num0", 16),
      col("Cadence nominale (par heure)", r => Number(r.row.cadence_heure), "num1", 18), col("Quantité totale", r => r.total, "num0", 15), col("Rebuts", r => r.rebut, "num0", 12), col("Unité comptée", r => t(r.row.unite_comptee), "empty", 14), col("Commentaire", r => r.row.commentaire, "text", 44)] })
  ];
}
