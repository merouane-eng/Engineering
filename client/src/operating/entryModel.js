/* Operating Time — saisie de plusieurs jours pour une même machine.
 * Règles pures partagées par le formulaire et le serveur. */

export const MAX_LINES = 62;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const pad = n => String(n).padStart(2, "0");
const iso = date => `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;

export function validDate(value) {
  if (!DATE.test(String(value || ""))) return false;
  const date = new Date(value + "T00:00:00Z");
  return !Number.isNaN(date.getTime()) && iso(date) === value;
}

export function today(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// Date proposée pour la ligne suivante : lendemain de la dernière date saisie, vide au-delà d'aujourd'hui.
export function nextDate(lines, limit = today()) {
  const last = lines.map(line => line.date_jour).filter(validDate).sort().pop();
  if (!last) return "";
  const date = new Date(last + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + 1);
  return iso(date) <= limit ? iso(date) : "";
}

export const lineHours = line => Number(line.hours || 0) + Number(line.minutes || 0) / 60;

// Dates présentes sur plusieurs lignes (un seul relevé par machine et par jour).
export function duplicateDates(lines) {
  const seen = new Set(), twice = new Set();
  for (const { date_jour: date } of lines) if (date) (seen.has(date) ? twice : seen).add(date);
  return [...twice];
}

// Contrôle serveur des lignes reçues : { lines } ou { error }.
export function parseLines(input) {
  if (!Array.isArray(input) || !input.length) return { error: "Ajoutez au moins une ligne." };
  if (input.length > MAX_LINES) return { error: `${MAX_LINES} lignes maximum par enregistrement.` };
  const lines = [];
  for (const item of input) {
    const date = String(item?.date_jour || "");
    if (!validDate(date)) return { error: "Date obligatoire sur chaque ligne." };
    const raw = item.heures_marche, hours = Number(raw);
    if (raw === null || raw === undefined || raw === "" || !Number.isFinite(hours) || hours < 0 || hours > 24) return { error: "Heures de marche invalides : " + date };
    lines.push({ date_jour: date, heures_marche: hours, commentaire: String(item.commentaire || "").trim().slice(0, 2000), remplacer: item.remplacer === true });
  }
  const twice = duplicateDates(lines);
  if (twice.length) return { error: "Date saisie sur plusieurs lignes : " + twice.join(", ") };
  return { lines };
}

// Lignes à écrire dans operating_time : { rows } ou { error, status }. Tout est refusé si une ligne ne passe pas.
export function planEntries({ machine, lines, existing, pannes, operator, now, uuid }) {
  const stops = new Map();
  for (const panne of pannes) {
    const day = String(panne.date_panne || "").slice(0, 10);
    stops.set(day, (stops.get(day) || 0) + Number(panne.downtime || 0));
  }
  const saved = new Map(existing.map(row => [row.date_jour, row]));
  const taken = lines.filter(line => saved.has(line.date_jour) && !line.remplacer).map(line => line.date_jour);
  if (taken.length) return { status: 409, error: "Relevé déjà enregistré : " + taken.join(", ") };
  const tooLong = lines.filter(line => line.heures_marche * 60 + (stops.get(line.date_jour) || 0) > 1440.001).map(line => line.date_jour);
  if (tooLong.length) return { status: 400, error: "Le temps de marche et les arrêts dépassent 24 heures : " + tooLong.join(", ") };
  return {
    rows: lines.map(line => {
      const old = saved.get(line.date_jour);
      return {
        uuid: old?.uuid || uuid(), machine, date_jour: line.date_jour, heures_planifiees: 24,
        heures_marche: line.heures_marche, heures_arret: (stops.get(line.date_jour) || 0) / 60,
        // Un commentaire laissé vide n'efface pas celui déjà enregistré.
        commentaire: line.commentaire || old?.commentaire || "", saisi_par: operator, source: "web",
        date_creation: old?.date_creation || now, date_modification: now
      };
    })
  };
}

/* Calculatrice d'heures : début et fin en hh:mm, résultat en hh:mm. */

// Minutes depuis minuit, ou null. Accepte 15:00, 1500, 15h00, 7:30 et 24:00.
export function clockMinutes(value) {
  const match = /^(\d{1,2})[:hH](\d{2})$|^(\d{1,2})(\d{2})$/.exec(String(value || "").trim());
  if (!match) return null;
  const hours = Number(match[1] ?? match[3]), minutes = Number(match[2] ?? match[4]);
  if (minutes > 59 || hours > 24 || (hours === 24 && minutes)) return null;
  return hours * 60 + minutes;
}

export const clockText = minutes => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;

// Fin - début en minutes, ou null. Une fin plus petite que le début est le lendemain (22:00 → 06:00 = 08:00).
export function clockDiff(start, end) {
  const from = clockMinutes(start), to = clockMinutes(end);
  if (from === null || to === null) return null;
  return to >= from ? to - from : to + 1440 - from;
}

// Heures et minutes d'une ligne après ajout d'une durée ; null au-delà de 24 h.
export function addToLine(line, minutes) {
  const total = Math.round(lineHours(line) * 60) + minutes;
  return total > 1440 ? null : { hours: String(Math.floor(total / 60)), minutes: String(total % 60) };
}
