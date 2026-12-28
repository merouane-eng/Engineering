// Anglais propre aux rapports Excel. Les autres libellés viennent du dictionnaire des écrans.
import { translateValue } from "../i18nLookup.js";

export const EXCEL_EN = {
  "Synthèse": "Summary", "Statistiques de maintenance": "Maintenance statistics", "Rapport TRS de production": "Production OEE report", "Exporté le": "Exported on",
  "Période précédente": "Previous period", "Indicateur": "Indicator", "Variation": "Change", "Calcul": "Calculation", "Unité de mesure": "Unit",
  "MTBF / (MTBF + MTTR), machines critiques seulement": "MTBF / (MTBF + MTTR), critical machines only",
  "Heures de marche / pannes des mois avec relevés, machines critiques seulement": "Running hours / breakdowns in months with readings, critical machines only",
  "Durée moyenne d'intervention des pannes clôturées, machines critiques seulement": "Average intervention time of closed breakdowns, critical machines only",
  "Machines critiques seulement": "Critical machines only", "Toutes les machines du périmètre": "All machines in scope", "Réalisées à l'heure ou en avance": "Completed on time or early",
  "Ponctualité PM": "PM punctuality", "PM en retard aujourd'hui": "Overdue PM today", "Tolérance dépassée, non réalisées, quelle que soit la période": "Tolerance exceeded, not completed, whatever the period",
  "Une case vide signifie que l'indicateur ne peut pas être calculé (pas de relevé Operating Time ou pas de panne clôturée).": "An empty cell means the indicator cannot be calculated (no Operating Time reading or no closed breakdown).",
  "Par mois": "By month", "Heure": "Time", "Intervention (h)": "Intervention (h)",
  "Évolution": "Trend", "Équipes": "Shifts", "Produits": "Products", "Arrêts": "Stops", "Saisies": "Entries", "Jour": "Day", "Mois du": "Month of", "Lot": "Batch",
  "Écart : points entre le TRS et l’objectif": "Difference: points between OEE and target", "Disponibilité × performance × qualité": "Availability × performance × quality", "Hors du TRS": "Not counted in OEE",
  "Temps d’ouverture − arrêts planifiés": "Opening time − planned stops", "Temps requis − arrêts non planifiés": "Required time − unplanned stops",
  "Quantité totale ÷ cadence nominale": "Total quantity ÷ nominal rate", "Quantité bonne ÷ cadence nominale": "Good quantity ÷ nominal rate", "Quantité totale": "Total quantity",
  "Les écarts des pourcentages sont en points. Les cumuls additionnent les temps : ce ne sont pas des moyennes de pourcentages.": "Differences between percentages are in points. Totals add up times: they are not averages of percentages.",
  "Temps d’ouverture (h)": "Opening time (h)", "Temps d’ouverture (min)": "Opening time (min)", "Temps requis (h)": "Required time (h)", "Temps de marche (h)": "Running time (h)", "Temps de marche (min)": "Running time (min)",
  "Arrêts planifiés (min)": "Planned stops (min)", "Arrêts non planifiés (h)": "Unplanned stops (h)", "Arrêts non planifiés (min)": "Unplanned stops (min)", "Arrêt planifié": "Planned stop", "Arrêt non planifié": "Unplanned stop",
  "Durée (h)": "Duration (h)", "Nombre": "Count", "Part des arrêts": "Share of stops", "Cadence nominale (par heure)": "Nominal rate (per hour)"
};
/** Traducteur des rapports : en français, il donne aussi les libellés affichés (MONTHLY → Mensuelle). */
export const excelText = language => value => language === "en" && EXCEL_EN[value] || translateValue(value, language);
