import { isIP } from "node:net";
import { Router } from "express";
import pg from "pg";
import {supabaseDatabaseCa} from "./supabaseDatabaseCa.js";
import {answerStockTestQuestion} from "./stockTestAssistant.js";
import { isAdmin, machineInDepartment, permittedModule } from "../client/src/accessPolicy.js";
import { applyDemoAction, createStockProDemo, today } from "../client/src/stockProModel.js";
import { supportsStockProTest } from "../client/src/stockProAvailability.js";
import { recordPages } from "../client/src/stockProPages.js";
import { validateStockSettings } from "../client/src/stockProSettings.js";
import {mergeStockProjectReports} from "../client/src/stockProjectImport.js";

const table = "stock_pro_private.engineering_test_workspace";
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const scopeError = "Cette action n’est pas disponible dans l’espace Stock TEST.";

function fieldValue(field, value, state) {
  const label = field.label;
  if (field.optional && (value == null || value === "")) return "";
  if (field.type === "number") {
    if (!Number.isFinite(value) || value < (field.min ?? 0) || value > 1e9) throw new Error(label + " invalide.");
    return value;
  }
  if (typeof value !== "string" || !value.trim() || value.length > 160) throw new Error(label + " invalide.");
  const text = value.trim();
  if (field.type === "choice" && !field.values.some(choice => (Array.isArray(choice) ? choice[0] : choice) === text)) {
    throw new Error(label + " invalide.");
  }
  if (field.type === "date" && (!datePattern.test(text) || !Number.isFinite(Date.parse(text)) ||
    new Date(text).toISOString().slice(0, 10) !== text)) throw new Error(label + " invalide.");
  if (field.type === "relation" && !state[field.source]?.some(row => row.id === text)) throw new Error(label + " introuvable.");
  return text;
}

function cleanInput(spec, state, input) {
  if (!input || typeof input !== "object") throw new Error("Formulaire invalide.");
  const from = (fields, values) => Object.fromEntries(fields.map(field => [field.key, fieldValue(field, values?.[field.key], state)]));
  const record = from(spec.fields, input);
  if (spec.lines) {
    if (!Array.isArray(input.lines) || !input.lines.length || input.lines.length > 100) throw new Error("Ajoutez entre 1 et 100 lignes.");
    record.lines = input.lines.map(line => from(spec.lines, line));
  }
  return record;
}

function importStockTestProjects(state, input, author, operationId) {
  if (!Array.isArray(input) || !input.length || input.length > 15) throw new Error("Rapports de projets invalides.");
  const tidy = (row, keys) => Object.fromEntries(keys.map(key => {
    const value = row?.[key];
    if (typeof value === "string") return [key, value.trim().slice(0, 400)];
    if (Number.isFinite(value)) return [key, value];
    return [key, ""];
  }));
  const array = (rows, keys) => {
    if (!Array.isArray(rows) || rows.length > 2500) throw new Error("Lignes du rapport invalides.");
    return rows.map(row => tidy(row, keys));
  };
  const reports = input.map(row => {
    const project = tidy(row?.project, ["code", "name", "due", "status", "note", "sourceProgress", "sourceBudget", "sourceCost"]);
    if (typeof project.code !== "string" || !project.code || typeof project.name !== "string" || !project.name) {
      throw new Error("Le code et le nom du projet sont obligatoires.");
    }
    return {
      project,
      tasks: array(row.tasks, ["name", "assignee", "sourceResponsible", "start", "due", "status", "note"]),
      milestones: array(row.milestones, ["name", "due", "status", "note"]),
      risks: array(row.risks, ["name", "severity", "status", "note"])
    };
  });
  const {data, imported, skipped} = mergeStockProjectReports(state, reports);
  if (!imported) return {data: state, imported, skipped};
  data.activity = [{id: operationId, date: today(), module: "Projets", action: "Import", actor: author.name}, ...state.activity].slice(0, 250);
  return {data, imported, skipped};
}

export function applyStockTestChange(existing, body, actor, equipment, date = today()) {
  const {operationId, type, kind, id} = body ?? {};
  if (!uuid.test(operationId || "")) throw new Error("Identifiant d’opération invalide.");
  if (existing.activity.some(event => event.id === operationId)) return existing;
  if (type === "profile") {
    const saved = validateStockSettings(body.input);
    return {...existing, stockProfile: {company: saved.company, branding: saved.branding},
      activity: [{id: operationId, date, module: "Paramètres", action: "Modification", actor: actor.name}, ...existing.activity].slice(0, 250)};
  }
  if (!Object.hasOwn(recordPages, kind) || ["equipment", "members", "assignments", "sites", "teams"].includes(kind)) {
    throw new Error(scopeError);
  }
  if (id != null && (typeof id !== "string" || id.length > 160)) throw new Error(scopeError);
  if (!["save", "transition"].includes(type) || (type === "transition" && !id)) throw new Error(scopeError);
  const previous = {...existing, equipment};
  const input = type === "save" ? cleanInput(recordPages[kind], previous, body.input) : undefined;
  if (kind === "requests" && input) {
    if (input.reference && existing.requests.some(row => row.reference?.toUpperCase() === input.reference.toUpperCase())) {
      throw new Error("Cette référence de demande est déjà utilisée.");
    }
    input.requestedBy = actor.name;
    input.requestedById = actor.id;
    const machine = equipment.find(row => row.id === input.equipment);
    input.equipmentLabel = [machine?.code, machine?.name].filter(Boolean).join(" · ");
  }
  const next = applyDemoAction(previous, {type, kind, id, input, action: body.action, operationId, date});
  next.equipment = [];
  next.activity[0].actor = actor.name;
  if (kind === "requests" && type === "transition") {
    next.requests = next.requests.map(row => {
      if (row.id !== id) return row;
      if (body.action === "Approuver") return {...row, approvedBy: actor.name, approvedDate: date};
      if (body.action === "Distribuer") return {...row, issuedBy: actor.name, issuedDate: date};
      return row;
    });
  }
  return next;
}

function readConfig(databaseUrl) {
  try {
    const url = new URL(databaseUrl);
    if (url.protocol === "postgresql:" && url.hostname.endsWith(".pooler.supabase.com") &&
      url.username === "engineering_stock_test.ceetfduiikmnbahpmxbp" && url.password &&
      !isIP(url.hostname) && url.pathname === "/postgres" && !url.search && ["5432", "6543"].includes(url.port)) {
      return {connectionString: databaseUrl, ssl: {rejectUnauthorized: true, ca: supabaseDatabaseCa}, max: 2,
        connectionTimeoutMillis: 6000, idleTimeoutMillis: 15000};
    }
  } catch {}
  return null;
}

export function createStockTestWorkspace(requireAuth, requireStock, {visibleEquipment, sessionSecret, anonKey,
  databaseUrl = process.env.STOCK_TEST_DATABASE_URL, poolFactory = config => new pg.Pool(config)}) {
  const router = Router();
  const config = readConfig(databaseUrl);
  if (!config || typeof sessionSecret !== "string" || sessionSecret.length < 40 || sessionSecret === anonKey) return router;
  const pool = poolFactory(config);
  pool.on("error", () => {});
  const initialState = () => createStockProDemo();
  const snapshot = row => row ? {data: row.state, revision: Number(row.revision)} : {data: initialState(), revision: 0};
  const forUser = (result, user) => {
    if (isAdmin(user)) return result;
    const owner = String(user.supabase_id || user.id || "");
    const {data} = result;
    return {...result, data: {
      ...Object.fromEntries(Object.entries(initialState()).filter(([, value]) => Array.isArray(value)).map(([key]) => [key, []])),
      settings: data.settings,
      warehouses: data.warehouses.map(({id, code, name}) => ({id, code, name})),
      items: data.items.map(({id, code, name, unit, status}) => ({id, code, name, unit, status})),
      requests: data.requests.filter(row => row.requestedById === owner)
    }};
  };

  router.use((req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    if (!supportsStockProTest(req.hostname)) return res.sendStatus(404);
    next();
  });
  router.get("/status", async (_req, res) => {
    try {
      await pool.query(`select 1 from ${table} limit 1`);
      return res.json({ready: true});
    } catch (error) {
      console.warn("Stock TEST database unavailable", error?.code || "connection");
      return res.status(503).json({ready: false});
    }
  });
  router.use(requireAuth, requireStock, (req, res, next) => {
    if (!isAdmin(req.user) && (!req.user.supabase_id || !permittedModule(req.user, "machines"))) {
      return res.status(403).json({error: "Le périmètre Machines est requis pour demander des pièces."});
    }
    next();
  });

  router.get("/compatibility/:equipment", async (req, res) => {
    const id = req.params.equipment;
    if (!/^[1-9][0-9]{0,18}$/.test(id) || !permittedModule(req.user, "machines")) {
      return res.status(404).json({error: "Équipement introuvable."});
    }
    try {
      const machines = await visibleEquipment(req.user);
      if (!machines.some(row => String(row.id) === id && machineInDepartment(req.user, row))) {
        return res.status(404).json({error: "Équipement introuvable."});
      }
      const result = await pool.query(
        `select item from ${table} cross join lateral jsonb_array_elements(coalesce(state->'sourceCompatibility','[]')) item
          where singleton and item->>'equipment'=$1`, [id]);
      return res.json(result.rows.map(row => row.item));
    } catch {
      return res.status(503).json({error: "Les compatibilités Stock Pro sont temporairement indisponibles."});
    }
  });

  router.post("/assistant", async (req, res) => {
    const {question, language} = req.body || {};
    if (typeof question !== "string" || !question.trim() || question.length > 1000) {
      return res.status(400).json({error: "Saisis une question de 1 à 1 000 caractères."});
    }
    try {
      const result = await pool.query(`select state, revision from ${table} where singleton`);
      const {data} = forUser(snapshot(result.rows[0]), req.user);
      return res.json({mode: "local", answer: answerStockTestQuestion(data, question, {
        manager: isAdmin(req.user), language
      })});
    } catch {
      return res.status(503).json({error: "Les données de l’assistant Stock Pro sont indisponibles."});
    }
  });

  router.get("/", async (req, res) => {
    try {
      const result = await pool.query(`select state, revision from ${table} where singleton`);
      return res.json(forUser(snapshot(result.rows[0]), req.user));
    } catch {
      return res.status(503).json({error: "La base du magasin TEST est indisponible."});
    }
  });

  router.post("/action", async (req, res) => {
    const user = req.user;
    const body = req.body;
    if (!isAdmin(user) && !(body?.type === "save" && body.kind === "requests" && body.id == null)) {
      return res.status(403).json({error: "Seul un administrateur Engineering peut traiter les bons de sortie."});
    }
    if (!Number.isSafeInteger(body?.revision) || body.revision < 0 || !uuid.test(body.operationId || "")) return res.status(400).json({error: "Version de l’enregistrement invalide."});
    let client;
    try {
      let equipment = [];
      if (body.type === "save" && Object.hasOwn(recordPages, body.kind) && recordPages[body.kind].fields.some(field => field.source === "equipment")) {
        equipment = (await visibleEquipment(user)).map(row => ({id: String(row.id), code: row.tag, name: row.designation}));
      }
      const actor = {id: String(user.supabase_id || user.id || ""), name: [user.prenom, user.nom].filter(Boolean).join(" ") || user.username || "Engineering"};
      client = await pool.connect();
      await client.query("begin");
      await client.query(`insert into ${table}(singleton, state) values (true, $1) on conflict do nothing`, [initialState()]);
      const found = await client.query(`select state, revision from ${table} where singleton for update`);
      const current = snapshot(found.rows[0]);
      if (current.revision !== body.revision && !current.data.activity.some(event => event.id === body.operationId)) {
        await client.query("rollback");
        return res.status(409).json({error: "Un autre utilisateur a changé le magasin. Actualisez puis réessayez."});
      }
      let data;
      let importResult;
      try {
        if (body.type === "importProjects") {
          const {data: importedData, imported, skipped} = importStockTestProjects(current.data, body.input, actor, body.operationId);
          data = importedData;
          importResult = {imported, skipped};
        } else {
          data = applyStockTestChange(current.data, body, actor, equipment);
        }
      } catch (error) {
        await client.query("rollback");
        return res.status(422).json({error: error.message});
      }
      const result = data === current.data ? current : snapshot((await client.query(
        `update ${table} set state=$1, revision=revision+1, updated_at=now() where singleton returning state, revision`, [data]
      )).rows[0]);
      await client.query("commit");
      return res.json({...forUser(result, user), ...(importResult ? {importResult} : {})});
    } catch {
      if (client) await client.query("rollback").catch(() => {});
      return res.status(503).json({error: "L’opération du magasin TEST n’a pas pu être enregistrée."});
    } finally {
      client?.release();
    }
  });
  return router;
}
