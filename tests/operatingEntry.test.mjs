import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { machineAllowedForEntry, postgrestInList } from "../server/operatingCritical.js";
import { permissionAllowed, resolvePermissions } from "../client/src/accessPolicy.js";
import { addToLine, clockDiff, clockMinutes, clockText, duplicateDates, lineHours, nextDate, parseLines, planEntries } from "../client/src/operating/entryModel.js";

const plan = (lines, extra = {}) => planEntries({ machine: "A", lines: parseLines(lines).lines, existing: [], pannes: [], operator: "Benk Leila", now: "N", uuid: () => "new", ...extra });
const line = (date_jour, heures_marche, extra = {}) => ({ date_jour, heures_marche, ...extra });

test("la ligne suivante propose le lendemain, jamais une date future", () => {
  assert.equal(nextDate([{ date_jour: "2026-11-30" }], "2026-12-26"), "2026-12-01");
  assert.equal(nextDate([{ date_jour: "2026-12-26" }], "2026-12-26"), "");
  assert.equal(nextDate([{ date_jour: "" }], "2026-12-26"), "");
  assert.equal(lineHours({ hours: "7", minutes: "30" }), 7.5);
});
test("lignes refusées : vide, date invalide, heures absentes ou hors 0-24, date en double", () => {
  assert.ok(parseLines([]).error);
  assert.ok(parseLines([line("2026-02-30", 5)]).error);
  for (const h of ["", null, -1, 25, "x"]) assert.ok(parseLines([line("2026-12-01", h)]).error);
  assert.ok(parseLines([line("2026-12-01", 5), line("2026-12-01", 6)]).error);
  assert.deepEqual(duplicateDates([{ date_jour: "" }, { date_jour: "" }]), []);
});
test("plusieurs jours : une ligne par date, arrêts du jour repris des pannes", () => {
  const { rows } = plan([line("2026-12-01", 8), line("2026-12-02", 10.5)], { pannes: [{ date_panne: "2026-12-02T08:00", downtime: 90 }] });
  assert.deepEqual(rows.map(r => [r.date_jour, r.heures_marche, r.heures_arret]), [["2026-12-01", 8, 0], ["2026-12-02", 10.5, 1.5]]);
});
test("marche + arrêt > 24 h : tout est refusé avec la date en cause", () => {
  const result = plan([line("2026-12-01", 8), line("2026-12-02", 23)], { pannes: [{ date_panne: "2026-12-02", downtime: 90 }] });
  assert.equal(result.rows, undefined);
  assert.match(result.error, /2026-12-02$/);
});
test("relevé existant : remplacé seulement si annoncé, identité et commentaire conservés", () => {
  const existing = [{ uuid: "old", date_jour: "2026-12-01", commentaire: "note", date_creation: "C" }];
  assert.equal(plan([line("2026-12-01", 8)], { existing }).status, 409);
  const [row] = plan([line("2026-12-01", 8, { remplacer: true })], { existing }).rows;
  assert.deepEqual([row.uuid, row.commentaire, row.date_creation, row.heures_marche], ["old", "note", "C", 8]);
});

// Route réelle extraite de server.js, base simulée.
const src = readFileSync(new URL("../server/server.js", import.meta.url), "utf8");
const from = src.indexOf("async function operatingEntryRefusal"), to = src.indexOf('app.post("/api/operating",', from);
function lot({ units = ["U1"], existing = [] } = {}) {
  const writes = [], reads = [];
  let handler;
  const machines = [{ tag: "A", unite: "U1", actif: 1 }, { tag: "B", unite: "U1", actif: 1 }];
  const context = createContext({
    app: { post: (_path, ...handlers) => { handler = handlers.at(-1); } }, requireAuth: null, requirePermission: (...args) => args,
    allowedUnitsForUser: async () => units, readCriticalTags: async () => new Set(["A"]), machineInDepartment: () => true,
    machineAllowedForEntry, postgrestInList, parseLines, planEntries, localTimestamp: () => "N", crypto: { randomUUID: () => "new" }, encodeURIComponent,
    supabaseReadAll: async table => table === "machines" ? machines : [],
    supabaseRequest: async (table, options) => {
      if (options.method === "POST") { writes.push(options); return options.body; }
      reads.push(options.query);
      return table === "machines" ? machines.filter(m => options.query.includes("tag=eq." + m.tag + "&")) : existing;
    }
  });
  runInContext(src.slice(from, to), context);
  return { writes, reads, call: async body => {
    const res = { code: 200, status(code) { this.code = code; return this; }, json(value) { this.body = value; return this; } };
    await handler({ user: { nom: "Benk", prenom: "Leila" }, body }, res);
    return res;
  } };
}
const lignes = [line("2026-12-01", 8), line("2026-12-02", 9)];

test("route : tous les jours en une seule écriture, au nom de l'utilisateur connecté", async () => {
  const db = lot();
  const res = await db.call({ unite: "U1", machine: "A", lignes });
  assert.equal(res.code, 201);
  assert.equal(db.writes.length, 1);
  assert.match(db.writes[0].query, /on_conflict=machine,date_jour/);
  assert.deepEqual([...db.writes[0].body].map(r => [r.machine, r.date_jour, r.saisi_par]), [["A", "2026-12-01", "Benk Leila"], ["A", "2026-12-02", "Benk Leila"]]);
});
test("route : localisation interdite, machine non critique ou relevé existant : rien n'est écrit", async () => {
  for (const [options, body, code] of [
    [{ units: ["U2"] }, { unite: "U1", machine: "A", lignes }, 403],
    [{}, { unite: "U1", machine: "B", lignes }, 403],
    [{ existing: [{ uuid: "old", date_jour: "2026-12-02" }] }, { unite: "U1", machine: "A", lignes }, 409],
    [{}, { unite: "U1", machine: "A", lignes: [] }, 400]
  ]) {
    const db = lot(options), res = await db.call(body);
    assert.equal(res.code, code);
    assert.equal(db.writes.length, 0);
  }
});
test("calculatrice : fin - début en hh:mm, passage de minuit, formats invalides", () => {
  assert.equal(clockText(clockDiff("15:00", "22:00")), "07:00");
  assert.equal(clockText(clockDiff("22:00", "06:00")), "08:00");
  assert.equal(clockText(clockDiff("7:45", "1610")), "08:25");
  assert.equal(clockText(clockDiff("00:00", "24:00")), "24:00");
  assert.equal(clockDiff("15:00", ""), null);
  for (const value of ["", "15", "25:00", "24:30", "12:60", "abc"]) assert.equal(clockMinutes(value), null);
});
test("calculatrice : la durée s'ajoute à la ligne, jamais au-delà de 24 h", () => {
  assert.deepEqual(addToLine({ hours: "", minutes: "" }, 420), { hours: "7", minutes: "0" });
  assert.deepEqual(addToLine({ hours: "4", minutes: "45" }, 210), { hours: "8", minutes: "15" });
  assert.equal(addToLine({ hours: "20", minutes: "0" }, 300), null);
});
test("calculatrice : admins, et personnes choisies par l'admin seulement", () => {
  assert.match(readFileSync(new URL("../client/src/main.jsx", import.meta.url), "utf8"), /<OperatingEntry [^\n]*showCalculator=\{permissionAllowed\(user,"operating_calculatrice"\)\}/);
  const rules = [{ scope: "personne", subject: "p1", rules: { operating_calculatrice: { view: true } } }];
  const seen = user => permissionAllowed({ ...user, permissions: resolvePermissions(user, rules) }, "operating_calculatrice");
  const base = { role: "technicien", fonction: "Maintenance Shift Leader", service: "Maintenance" };
  assert.equal(seen({ ...base, id: "p1" }), true);
  assert.equal(seen({ ...base, id: "p2" }), false);
  assert.equal(seen({ id: "p3", role: "superviseur" }), false);
  assert.equal(seen({ id: "a", role: "admin" }), true);
  // Le droit donné ne change rien d'autre.
  const strip = ({ operating_calculatrice, ...rest }) => rest;
  assert.deepEqual(strip(resolvePermissions({ ...base, id: "p1" }, rules)), strip(resolvePermissions({ ...base, id: "p2" }, rules)));
});
