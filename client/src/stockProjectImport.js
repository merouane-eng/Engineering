import { normAccess } from "./accessPolicy.js";

const label = value => normAccess(value).replace(/[\s_-]+/g, " ").trim();
const clean = (value, max = 180) => (value == null ? "" : String(value).trim().slice(0, max));
const codeKey = code => clean(code).normalize("NFKC").toUpperCase();
const MAX_ROWS = 4000;

function rowsOf(sheets, name, required = []) {
  const rows = sheets.get(label(name));
  if (!rows?.length) return [];
  if (rows.length > MAX_ROWS + 1) throw new Error(`La feuille « ${name} » dépasse ${MAX_ROWS} lignes.`);
  const [header, ...data] = rows;
  const columns = header.map(label);
  if (required.some(field => !columns.includes(label(field)))) {
    throw new Error(`La feuille « ${name} » ne contient pas les colonnes du rapport Gestion Stock Pro.`);
  }
  return data.filter(row => row.some(value => clean(value))).map(row => Object.fromEntries(columns.map((key, i) => [key, row[i]])));
}

function checkName(value, kind) {
  const name = clean(value);
  if (!name || name === "—") throw new Error(`Un nom manque dans les ${kind}.`);
  return name;
}

function asNumber(value) {
  if (value == null || !clean(value)) return null;
  const n = Number(String(value).trim().replace(/\s/g, "").replace(/%$/, "").replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function isoDate(value, field) {
  if (value == null || !clean(value) || clean(value) === "—") return "";
  const asText = clean(value);
  const iso = /^(\d{4}-\d{2}-\d{2})(?:T.*)?$/.exec(asText);
  const short = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(asText);
  const date = value instanceof Date && Number.isFinite(value.valueOf()) ? value.toISOString().slice(0, 10)
    : iso ? iso[1] : short ? short[3] + "-" + short[2].padStart(2, "0") + "-" + short[1].padStart(2, "0") : "";
  const parsed = date && Date.parse(date + "T00:00:00Z");
  if (!date || !Number.isFinite(parsed) || new Date(parsed).toISOString().slice(0, 10) !== date) {
    throw new Error(`Date invalide pour « ${field} ».`);
  }
  return date;
}

const completed = new Set(["done", "completed", "termine", "terminee", "realise", "realisee", "atteint"]);
const started = new Set(["in progress", "en cours", "review", "en revue", "blocked", "bloque", "bloquee"]);

export function parseStockProjectReport(workbook) {
  const sheets = new Map(workbook.map(({sheet, data}) => [label(sheet), data]));
  const summary = new Map(rowsOf(sheets, "Synthèse", ["Indicateur", "Valeur"]).map(row => [label(row.indicateur), row.valeur]));
  const name = clean(summary.get("projet"));
  const code = clean(summary.get("code"), 120);
  if (!name || !code || !sheets.has("taches")) {
    throw new Error("Le rapport doit contenir « Synthèse » (Projet et Code) et « Tâches ».");
  }

  const tasks = rowsOf(sheets, "Tâches", ["Projet", "Tâche", "Statut", "Début", "Échéance"]).map(row => {
    const taskName = checkName(row.tache, "tâches");
    const project = clean(row.projet);
    if (project && label(project) !== label(name)) throw new Error(`La tâche « ${taskName} » appartient à un autre projet.`);
    const start = isoDate(row.debut, taskName);
    const due = isoDate(row.echeance, taskName);
    if (start && due && due < start) throw new Error(`L’échéance précède le début pour « ${taskName} ».`);
    const status = label(row.statut);
    return {name: taskName, start, due, status: completed.has(status) ? "Terminé" : started.has(status) ? "En cours" : "À faire",
      sourceResponsible: clean(row.responsable), priority: clean(row.priorite, 40), sourceStatus: clean(row.statut, 40),
      sourceProgress: asNumber(row["avancement %"]), estimatedHours: asNumber(row["heures estimees"]), actualHours: asNumber(row["heures reelles"])};
  });
  const milestones = rowsOf(sheets, "Jalons", ["Jalon", "Statut", "Échéance"]).map(row => {
    const name = checkName(row.jalon, "jalons");
    return {name, due: isoDate(row.echeance, name), status: completed.has(label(row.statut)) ? "Atteint" : "Prévu",
      sourceStatus: clean(row.statut, 40), sourceResponsible: clean(row.responsable)};
  });
  const risks = rowsOf(sheets, "Risques", ["Risque", "Impact", "Statut"]).map(row => {
    const impact = asNumber(row.impact);
    return {name: checkName(row.risque, "risques"), severity: impact >= 4 ? "Fort" : impact >= 3 ? "Modéré" : "Faible",
      status: ["closed", "ferme", "cloture", "maitrise"].includes(label(row.statut)) ? "Maîtrisé" : "Ouvert",
      sourceStatus: clean(row.statut, 40), probability: asNumber(row.probabilite), impact, riskScore: asNumber(row.score),
      note: clean(row["plan de maitrise"], 4000)};
  });
  const sourceProgress = asNumber(summary.get("avancement"));
  const status = sourceProgress >= 100 || (tasks.length && tasks.every(task => task.status === "Terminé")) ? "Terminé"
    : sourceProgress > 0 || tasks.some(task => task.status !== "À faire") ? "En cours" : "À faire";
  return {project: {code, name, status, due: "", sourceProgress, sourceBudget: asNumber(summary.get("budget")),
    sourceCost: asNumber(summary.get("cout reel"))}, tasks, milestones, risks};
}

export function planStockProjectImport(existingProjects, batches) {
  const known = new Set(existingProjects.map(project => codeKey(project.code)));
  const accepted = [], skipped = [];
  for (const batch of batches) {
    const code = codeKey(batch.project.code);
    if (!code || known.has(code)) {
      skipped.push(batch.project.code);
      continue;
    }
    known.add(code);
    accepted.push(batch);
  }
  return {accepted, skipped};
}

export function mergeStockProjectReports(state, batches, nextId = () => crypto.randomUUID()) {
  const {accepted, skipped} = planStockProjectImport(state.projects, batches);
  const imported = {projects: [], tasks: [], milestones: [], risks: []};
  for (const batch of accepted) {
    const project = nextId();
    imported.projects.push({...batch.project, id: project});
    for (const section of ["tasks", "milestones", "risks"]) {
      imported[section].push(...batch[section].map(record => ({...record, id: nextId(), project})));
    }
  }
  const data = {...state};
  for (const section of Object.keys(imported)) data[section] = [...imported[section], ...state[section]];
  return {data, imported: imported.projects.length, skipped};
}
