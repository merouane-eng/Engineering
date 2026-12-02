import assert from "node:assert/strict";
import {test} from "node:test";
import {applyStockTestChange, createStockTestWorkspace} from "../server/stockTestWorkspace.js";
import {balanceFor, createStockProDemo} from "../client/src/stockProModel.js";
import express from "express";

const operation = index => "00000000-0000-4000-8000-" + String(index).padStart(12, "0");
const date = "2026-12-01";
const equipment = [{id: "41", code: "CAM-41", name: "Pompe"}];
const draft = {
  type: "save", kind: "requests", operationId: operation(1), input: {
    date, equipment: "41", warehouse: "wh-1", priority: "Normale", reference: "BS-TEST",
    lines: [{item: "item-1", qty: 4}], requestedBy: "Faux utilisateur"
  }
};
const transition = (index, action) => ({type: "transition", kind: "requests", id: operation(1), operationId: operation(index), action});

test("The shared model records the authenticated requester, approver and issuer with exactly one stock issue", () => {
  const base = createStockProDemo();
  const requested = applyStockTestChange(base, draft, {name: "Demandeur Engineering"}, equipment, date);
  assert.equal(requested.requests[0].requestedBy, "Demandeur Engineering");
  assert.equal(requested.requests[0].equipmentLabel, "CAM-41 · Pompe");
  assert.equal(requested.requests[0].status, "En attente");
  assert.equal(balanceFor(requested, "item-1", "wh-1").onHand, 20);
  assert.throws(() => applyStockTestChange(requested, {...draft, operationId: operation(4)}, {name: "Autre"}, equipment, date), /référence/);
  const approved = applyStockTestChange(requested, transition(2, "Approuver"), {name: "Approbateur Engineering"}, [], date);
  assert.equal(approved.requests[0].approvedBy, "Approbateur Engineering");
  assert.deepEqual(balanceFor(approved, "item-1", "wh-1"), {item: "item-1", warehouse: "wh-1", onHand: 20, reserved: 4, available: 16});
  const issued = applyStockTestChange(approved, transition(3, "Distribuer"), {name: "Magasinier Engineering"}, [], date);
  assert.equal(issued.requests[0].issuedBy, "Magasinier Engineering");
  assert.equal(balanceFor(issued, "item-1", "wh-1").onHand, 16);
  assert.equal(balanceFor(issued, "item-1", "wh-1").reserved, 0);
  assert.equal(applyStockTestChange(issued, transition(3, "Distribuer"), {name: "Magasinier Engineering"}, [], date), issued);
  assert.throws(() => applyStockTestChange(issued, transition(4, "Distribuer"), {name: "Autre"}, [], date), /déjà/);
});

test("The server validates source rows and locks the shared revision before saving", async () => {
  let row;
  const requests = [];
  const query = async (sql, [value] = []) => {
    requests.push(sql.trim().toLowerCase());
    if (sql.includes("jsonb_array_elements")) return {rows: value === "41" ? [{item: {id: "c1", equipment: "41", name: "Filtre"}}] : []};
    if (sql.startsWith("insert") && !row) row = {state: value, revision: 0};
    if (sql.startsWith("update")) row = {state: value, revision: row.revision + 1};
    return {rows: row ? [row] : []};
  };
  const app = express();
  app.use(express.json());
  app.use("/workspace", createStockTestWorkspace((req, res, next) => {
    const account = req.get("authorization");
    if (!account) return res.sendStatus(401);
    req.user = account === "reader" ? {role: "technicien"} :
      account.startsWith("worker") ? {role: "technicien", supabase_id: account, prenom: account} :
      {role: "admin", prenom: account};
    next();
  }, (_req, _res, next) => next(), {
    databaseUrl: "postgresql://engineering_stock_test.ceetfduiikmnbahpmxbp:fixture@aws-0-eu-west-1.pooler.supabase.com:6543/postgres",
    sessionSecret: "fixture-session-secret".repeat(3),
    poolFactory: () => ({query, on() {}, connect: async () => ({query, release() {}})}),
    visibleEquipment: async () => [{id: "41", tag: "CAM-41", designation: "Pompe"}]
  }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  const origin = "http://127.0.0.1:" + server.address().port + "/workspace";
  const submit = (data, user) => fetch(origin + "/action", {
    method: "POST", headers: {Authorization: user, "Content-Type": "application/json"}, body: JSON.stringify(data)
  });
  const ask = (question, user) => fetch(origin + "/assistant", {
    method: "POST", headers: {"Content-Type": "application/json", ...(user ? {Authorization: user} : {})},
    body: JSON.stringify({question})
  });
  try {
    assert.equal((await fetch(origin)).status, 401);
    assert.equal((await fetch(origin, {headers: {Authorization: "reader"}})).status, 403);
    const scoped = {headers: {Authorization: "worker1"}};
    assert.equal((await fetch(origin + "/compatibility/42", scoped)).status, 404);
    assert.deepEqual(await (await fetch(origin + "/compatibility/41", scoped)).json(), [{id: "c1", equipment: "41", name: "Filtre"}]);
    assert.equal((await submit({...draft, revision: 0, input: {...draft.input, equipment: "invalide"}}, "Admin A")).status, 422);
    const first = await (await submit({...draft, revision: 0}, "Admin A")).json();
    assert.equal(first.revision, 1);
    assert.equal(first.data.requests[0].requestedBy, "Admin A");
    assert.equal((await submit({...transition(2, "Approuver"), revision: 0}, "Admin B")).status, 409);
    const approved = await (await submit({...transition(2, "Approuver"), revision: 1}, "Admin B")).json();
    assert.equal(approved.revision, 2);
    assert.equal(approved.data.requests[0].approvedBy, "Admin B");
    assert.equal((await submit({...transition(3, "Distribuer"), revision: 2}, "worker1")).status, 403);
    const own = await (await submit({...draft, operationId: operation(4), revision: 2,
      input: {...draft.input, reference: "BS-OWN"}}, "worker1")).json();
    assert.equal(own.data.requests[0].requestedBy, "worker1");
    assert.equal(own.data.requests.length, 1);
    assert.equal(own.data.items[0].cost, undefined);
    const other = await (await fetch(origin, {headers: {Authorization: "worker2"}})).json();
    assert.deepEqual(other.data.requests, []);
    assert.deepEqual(other.data.movements, []);
    assert.equal((await ask("demandes")).status, 401);
    assert.equal((await ask("demandes", "reader")).status, 403);
    assert.equal((await ask("a".repeat(1001), "worker1")).status, 400);
    const workerRequests = await (await ask("demandes", "worker1")).json();
    assert.equal(workerRequests.mode, "local");
    assert.match(workerRequests.answer, /BS-OWN/);
    assert.doesNotMatch(workerRequests.answer, /BS-TEST/);
    const code = first.data.items[0].code;
    assert.doesNotMatch((await (await ask(code, "worker1")).json()).answer, /disponible/);
    assert.match((await (await ask(code, "Admin A")).json()).answer, /disponible 16/);
    assert.ok(requests.some(sql => sql.includes("for update")));
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
