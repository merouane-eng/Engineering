// Affichage des nombres du module Production, selon la langue choisie.
const langue = () => { try { return localStorage.getItem("engineering_language") === "en" ? "en-GB" : "fr-FR"; } catch { return "fr-FR"; } };
export const nombre = (value, digits = 0) => (Number(value) || 0).toLocaleString(langue(), { maximumFractionDigits: digits });
export const pct = value => value === null || value === undefined ? "—" : (value * 100).toLocaleString(langue(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " %";
export function duree(minutes) {
  const total = Math.round(Number(minutes) || 0), signe = total < 0 ? "−" : "", n = Math.abs(total);
  return n < 60 ? signe + n + " min" : signe + nombre(Math.floor(n / 60)) + " h " + String(n % 60).padStart(2, "0");
}
const jour = date => new Date(date + "T12:00:00");
export const dateCourte = date => jour(date).toLocaleDateString(langue(), { day: "2-digit", month: "2-digit", year: "numeric" });
export const datePoint = (date, pas) => jour(date).toLocaleDateString(langue(), pas === "mois" ? { month: "short", year: "2-digit" } : { day: "2-digit", month: "2-digit" });
export const cadenceAffichee = row => Number(row.cadence_heure) / (row.cadence_base === "min" ? 60 : 1);
export const cadenceTexte = row => nombre(cadenceAffichee(row), 2);
export const maintenant = () => new Date().toLocaleString(langue());
export const langueCourte = () => langue().slice(0, 2);
