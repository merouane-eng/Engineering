import test from "node:test";
import assert from "node:assert/strict";
import { calculer, clePas, cumuler, lireCadence, lireSaisie, pasCourbe, periode, pertesParMotif } from "../client/src/production/trsModel.js";
import { registerProductionRoutes } from "../server/production.js";
import { DEFAULT_AI_ADMIN_IDS } from "../server/ai/routes.js";

// 8 h d'ouverture, 60 min planifiées, 60 min subies, 100/min, 32 400 produits dont 324 rebuts.
const base = { machine_tag: "BLI-1", produit: "Produit A", cadence_heure: 6000, cadence_base: "min", unite_comptee: "blisters", date_jour: "2026-12-20", equipe: "matin", lot: "L1", minutes_ouverture: 480,
  arrets: [{ motif: "pause", minutes: 60 }, { motif: "panne", minutes: 45, wo: "WO-1" }, { motif: "reglage", minutes: 15 }], qte_totale: 32400, qte_rebut: 324 };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + " ≠ " + b);

test("TRS = disponibilité × performance × qualité = temps utile ÷ temps requis", () => {
  const r = calculer(base);
  assert.deepEqual([r.requis, r.marche, r.net], [420, 360, 324]);
  near(r.disponibilite, 360 / 420); near(r.performance, 0.9); near(r.qualite, 0.99);
  near(r.trs, r.disponibilite * r.performance * r.qualite); near(r.trs, 32076 / 6000 * 60 / 420);
});
test("plusieurs saisies : temps additionnés, pas de moyenne de pourcentages", () => {
  const court = { ...base, minutes_ouverture: 60, arrets: [], qte_totale: 0, qte_rebut: 0 };
  const r = cumuler([base, court]);
  near(r.trs, 320.76 / 480); near(r.trs, r.disponibilite * r.performance * r.qualite);
  assert.equal(calculer({ ...base, arrets: [{ motif: "sans_programme", minutes: 480 }], qte_totale: 0, qte_rebut: 0 }).trs, null);
  assert.equal(cumuler([]).trs, null);
});
test("arrêts planifiés exclus des pertes", () => assert.deepEqual(pertesParMotif([base, base]), [{ motif: "panne", minutes: 90, nombre: 2 }, { motif: "reglage", minutes: 30, nombre: 2 }]));
test("saisies incohérentes refusées", () => {
  assert.ok(lireSaisie(base, "2026-12-26").row);
  for (const bad of [{ date_jour: "2026-12-27" }, { date_jour: "2026-02-30" }, { equipe: "x" }, { machine_tag: "" }, { produit: " " }, { cadence_heure: 0 }, { cadence_heure: "" }, { minutes_ouverture: 0 }, { minutes_ouverture: 1441 },
    { arrets: [{ motif: "x", minutes: 5 }] }, { arrets: [{ motif: "panne", minutes: "" }] }, { arrets: [{ motif: "panne", minutes: 481 }] }, { qte_totale: "" }, { qte_rebut: 40000 }, { arrets: [{ motif: "panne", minutes: 480 }] }])
    assert.ok(lireSaisie({ ...base, ...bad }, "2026-12-26").error, JSON.stringify(bad));
  assert.equal(lireCadence({ ...base, unite_comptee: "<b>" }).row.unite_comptee, "unités");
});
test("périodes et pas de la courbe", () => {
  assert.deepEqual(periode("7j", "2026-12-26"), { du: "2026-12-20", au: "2026-12-26" });
  assert.equal(periode("perso", "2026-12-26", "2026-12-20", "2026-12-01"), null);
  assert.equal(pasCourbe("2026-12-01", "2026-12-26"), "jour");
  assert.equal(clePas("2026-12-27", "semaine"), "2026-12-21");
  assert.equal(clePas("2026-12-21", "semaine"), "2026-12-21");
});

// Routes réelles, base simulée.
function server(db) {
  const routes = {}, app = Object.fromEntries(["get", "post", "put", "delete"].map(m => [m, (path, ...h) => { routes[m + " " + path] = h; }]));
  const supabaseRequest = async (table, { method = "GET", query = "", body } = {}) => {
    db.calls.push([method, table, query, body]);
    if (method === "GET") return db[table] || [];
    if (db.fail) throw new Error(db.fail);
    return [{ id: 1, ...body }];
  };
  registerProductionRoutes(app, { requireAuth: (_q, _r, next) => next(), supabaseRequest, supabaseReadAll: (t, query) => supabaseRequest(t, { query }), readCriticalTags: async () => new Set(["BLI-1"]), today: () => "2026-12-26" });
  return async (route, req) => {
    let status = 200, out;
    const res = { set() {}, status(s) { status = s; return res; }, json(v) { out = v; } };
    const chain = routes[route], run = i => chain[i]?.({ query: {}, params: {}, body: {}, ...req }, res, () => run(i + 1));
    await run(0); await new Promise(r => setTimeout(r, 5));
    return { status, out };
  };
}
const admin = { id: DEFAULT_AI_ADMIN_IDS[1], role: "admin", nom: "Admin", prenom: "Deux" };
const db = extra => ({ calls: [], machines: [{ tag: "BLI-1", unite: "U2", actif: 1 }, { tag: "QC-1", unite: "QC__S01", actif: 1 }], ...extra });

test("module invisible (404) pour tout autre compte, même administrateur", async () => {
  const data = db(), call = server(data);
  for (const user of [{ id: "autre", role: "admin" }, { ...admin, role: "technicien" }, undefined])
    for (const [route, req] of [["get /api/production/context", {}], ["post /api/production/saisies", { body: base }], ["delete /api/production/saisies/:id", { params: { id: "1" } }]])
      assert.equal((await call(route, { user, ...req })).status, 404);
  assert.equal(data.calls.length, 0);
});
test("contexte : machines des unités de production seulement", async () => {
  const { out } = await server(db())("get /api/production/context", { user: admin });
  assert.deepEqual(out.machines.map(m => [m.tag, m.critique]), [["BLI-1", true]]);
  assert.equal(out.objectif, 85);
});
test("enregistrement : localisation prise de la machine, cadence mémorisée une seule fois", async () => {
  let data = db();
  let r = await server(data)("post /api/production/saisies", { user: admin, body: { ...base, unite: "PIRATE", memoriser: true } });
  assert.deepEqual([r.status, r.out.unite, r.out.cree_par], [201, "U2", "Admin Deux"]);
  assert.ok(data.calls.some(c => c[0] === "POST" && c[1] === "prd_cadences"));
  data = db({ prd_cadences: [{ produit: "PRODUIT A" }] });
  await server(data)("post /api/production/saisies", { user: admin, body: { ...base, memoriser: true } });
  assert.ok(!data.calls.some(c => c[0] === "POST" && c[1] === "prd_cadences"));
});
test("24 h par machine et par jour, doublon et identifiant invalide refusés", async () => {
  const plein = [{ id: 7, minutes_ouverture: 1000 }];
  assert.equal((await server(db({ prd_saisies: plein }))("post /api/production/saisies", { user: admin, body: base })).status, 400);
  assert.equal((await server(db({ prd_saisies: [{ ...plein[0], machine_tag: "BLI-1", unite: "U2" }] }))("put /api/production/saisies/:id", { user: admin, params: { id: "7" }, body: base })).status, 200);
  assert.equal((await server(db({ fail: 'duplicate key "prd_saisies_poste_uq"' }))("post /api/production/saisies", { user: admin, body: base })).status, 409);
  assert.equal((await server(db())("delete /api/production/saisies/:id", { user: admin, params: { id: "1 or 1" } })).status, 404);
});
