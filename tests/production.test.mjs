import test from "node:test";
import assert from "node:assert/strict";
import { calculer, clePas, cumuler, lireCadence, lireSaisie, pasCourbe, periode, pertesParMotif } from "../client/src/production/trsModel.js";
import { arretsAuto, evenementPM, evenementPanne } from "../client/src/production/syncModel.js";
import { constats, controles } from "../client/src/production/analyse.js";
import { registerProductionRoutes } from "../server/production.js";
import { DEFAULT_AI_ADMIN_IDS } from "../server/ai/routes.js";

// 8 h d'ouverture, 60 min planifiées, 60 min subies, 100/min, 32 400 produits dont 324 rebuts.
const base = { machine_tag: "BLI-1", produit: "Produit A", cadence_heure: 6000, cadence_base: "min", unite_comptee: "blisters", date_jour: "2026-12-20", equipe: "matin", lot: "L1", minutes_ouverture: 480,
  arrets: [{ motif: "pause", minutes: 60 }, { motif: "panne", minutes: 45 }, { motif: "reglage", minutes: 15 }], qte_totale: 32400, qte_rebut: 324 };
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
  const production = registerProductionRoutes(app, { requireAuth: (_q, _r, next) => next(), supabaseRequest, supabaseReadAll: (t, query) => supabaseRequest(t, { query }), readCriticalTags: async () => new Set(["BLI-1"]), today: () => "2026-12-26" });
  const call = async (route, req) => {
    let status = 200, out;
    const res = { set() {}, status(s) { status = s; return res; }, json(v) { out = v; } };
    const chain = routes[route], run = i => chain[i]?.({ query: {}, params: {}, body: {}, ...req }, res, () => run(i + 1));
    await run(0); await new Promise(r => setTimeout(r, 5));
    return { status, out };
  };
  call.role = production.role;
  return call;
}
const admin = { id: DEFAULT_AI_ADMIN_IDS[1], role: "admin", nom: "Admin", prenom: "Deux" };
const AUTRE = "11111111-2222-4333-8444-555555555555", personne = { id: AUTRE, role: "technicien", nom: "Resp", prenom: "U2" };
const db = extra => ({ calls: [], machines: [{ tag: "BLI-1", unite: "U2", actif: 1 }, { tag: "QC-1", unite: "QC__S01", actif: 1 }], ...extra });

test("module invisible (404) pour tout autre compte, même administrateur", async () => {
  const data = db(), call = server(data);
  for (const user of [{ id: "autre", role: "admin" }, { id: AUTRE, role: "admin" }, { ...admin, role: "technicien" }, undefined])
    for (const [route, req] of [["get /api/production/context", {}], ["post /api/production/saisies", { body: base }], ["delete /api/production/saisies/:id", { params: { id: "1" } }]])
      assert.equal((await call(route, { user, ...req })).status, 404);
  assert.ok(data.calls.every(c => c[1] === "prd_acces")); // aucune donnée lue avant le contrôle du droit
  assert.equal(await call.role({ id: AUTRE, role: "technicien" }), false);
  assert.equal(await call.role(admin), "admin");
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

test("accès nominatif : responsable limité à ses unités, lecture seule, paramètres réservés aux admins du module", async () => {
  const acces = (role, unites) => db({ prd_acces: [{ effectif_id: AUTRE, role, unites }], prd_saisies: [{ id: 7, machine_tag: "BLI-1", unite: "U2", minutes_ouverture: 100 }] });
  const post = d => server(d)("post /api/production/saisies", { user: personne, body: base });
  assert.equal((await post(acces("responsable", ["U2"]))).status, 201);
  assert.equal((await post(acces("responsable", []))).status, 201);
  assert.equal((await post(acces("responsable", ["U4"]))).status, 403);
  assert.equal((await post(acces("lecture", []))).status, 403);
  assert.equal((await server(acces("responsable", ["U4"]))("delete /api/production/saisies/:id", { user: personne, params: { id: "7" } })).status, 404);
  assert.deepEqual((await server(acces("lecture", ["U4"]))("get /api/production/context", { user: personne })).out.machines, []);
  assert.deepEqual((await server(acces("lecture", ["U4"]))("get /api/production/saisies", { user: personne, query: { du: "2026-12-01", au: "2026-12-26" } })).out.saisies, []);
  for (const route of ["get /api/production/reglages", "put /api/production/reglages", "put /api/production/acces/:pid", "delete /api/production/acces/:pid", "put /api/production/objectif"])
    assert.equal((await server(acces("responsable", []))(route, { user: personne, params: { pid: AUTRE } })).status, 403, route);
  assert.equal((await server(db())("put /api/production/acces/:pid", { user: admin, params: { pid: "x" }, body: { role: "lecture" } })).status, 404);
  const ok = db({ effectif: [{ id: AUTRE, role: "technicien", actif: true }] });
  assert.equal((await server(ok)("put /api/production/acces/:pid", { user: admin, params: { pid: AUTRE }, body: { role: "lecture", unites: ["U2"] } })).status, 200);
  assert.equal((await server(ok)("put /api/production/acces/:pid", { user: admin, params: { pid: AUTRE }, body: { role: "lecture", unites: ["QC__S01"] } })).status, 400);
});
test("synchronisation : aucun écrit dans les autres modules", async () => {
  const data = db({ prd_saisies: [{ ...base, id: 7, unite: "U2" }], pannes: [{ id: 5, wo: "WO-5", machine: "BLI-1", date_panne: "2026-12-20", heure_panne: "07:00", date_debut: "2026-12-20 07:00", downtime: 30, statut: "Close" }] });
  const { out } = await server(data)("get /api/production/saisies", { user: admin, query: { du: "2026-12-01", au: "2026-12-26" } });
  assert.deepEqual(out.saisies[0].auto.map(a => [a.ref, a.minutes, a.compte]), [["wo:5", 30, true]]);
  await server(data)("post /api/production/saisies", { user: admin, body: base });
  assert.ok(data.calls.every(c => c[0] === "GET" || c[1].startsWith("prd_")));
});

const wo = (id, debut, downtime, statut = "Close") => evenementPanne({ id, wo: "WO-" + id, machine: "BLI-1", date_panne: debut.slice(0, 10), heure_panne: debut.slice(11), date_debut: debut, downtime, statut });
const poste = { ...base, heure_debut: "06:00", arrets: [] };
test("pannes et PM : seule la partie dans le poste compte, jamais deux fois", () => {
  const minutes = (row, ...e) => arretsAuto(row, e).map(a => a.compte ? a.minutes : "-" + a.minutes);
  assert.deepEqual(minutes(poste, wo(1, "2026-12-20 05:30", 60)), [30]);
  assert.deepEqual(minutes(poste, wo(1, "2026-12-20 13:30", 600)), [30]);
  assert.deepEqual(minutes(poste, wo(1, "2026-12-18 10:00", 6000)), [480]);
  assert.deepEqual(minutes(poste, wo(1, "2026-12-20 14:00", 60)), []);
  assert.deepEqual(minutes(poste, wo(1, "2026-12-20 07:00", 60), wo(2, "2026-12-20 07:30", 60)), [60, 30]);
  assert.deepEqual(minutes({ ...poste, exclus: ["wo:1"] }, wo(1, "2026-12-20 07:00", 60), wo(2, "2026-12-20 07:30", 60)), ["-60", 60]);
  assert.deepEqual(minutes({ ...poste, equipe: "nuit", heure_debut: "22:00" }, wo(1, "2026-12-21 01:00", 45)), [45]);
  assert.equal(arretsAuto(poste, [wo(1, "2026-12-20 07:00", 0, "Open")])[0].inconnu, true);
  const pm = evenementPM({ id: 3, machine_tag: "BLI-1", date_debut: "2026-12-20 08:00", downtime: 60 });
  const r = calculer({ ...poste, auto: arretsAuto(poste, [pm, wo(1, "2026-12-20 10:00", 60)]) });
  assert.deepEqual([r.planifie, r.subi, r.marche], [60, 60, 360]);
});
test("analyse : première perte, gain estimé et contrôles", () => {
  const row = { ...poste, id: 1, arrets: [{ motif: "format", minutes: 120 }] }, liste = constats([row], null, { objectif: 95 });
  assert.deepEqual([liste[0].id, liste[0].motif], ["perte", "format"]);
  near(liste[0].gain, calculer(row).trs * 480 / 360);
  assert.deepEqual(constats([], null, { objectif: 85 }), []);
  const ids = (rows, x) => controles(rows, x).map(c => c.id);
  assert.deepEqual(ids([row], { operating: [{ machine: "BLI-1", date_jour: "2026-12-20", heures_marche: 6 }] }), []);
  assert.deepEqual(ids([row], { operating: [{ machine: "BLI-1", date_jour: "2026-12-20", heures_marche: 12 }] }), ["operating"]);
  assert.deepEqual(ids([row], { suivies: new Set(["BLI-1"]), operating: [{ machine: "BLI-1", date_jour: "2026-12-19", heures_marche: 5 }, { machine: "X", date_jour: "2026-12-19", heures_marche: 5 }] }), ["manquante"]);
  assert.deepEqual(ids([row, { ...row, id: 2, heure_debut: "13:00" }]), ["chevauche"]);
});
