import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { createServer, get } from "node:http";
import { test } from "node:test";
import { joinCompatibleParts, matchStockEquipment, resolveStockCompatibility } from "../client/src/stockRelations.js";

test("Equipment tags only match when the standardized tag identifies one record", () => {
  const a = {id: "a", equipment_tag: "P-100"};
  const b = {id: "b", equipment_tag: "P100"};
  assert.deepEqual(matchStockEquipment(" p–100 ", [a, b]), {status: "matched", equipment: a});
  assert.deepEqual(matchStockEquipment("P-101", [a, b]), {status: "missing"});
  assert.deepEqual(matchStockEquipment("P-100", [a, {...a, id: "duplicate"}]), {status: "ambiguous"});
});


test("Compatibility follows the source equipment ID or the tag on standalone declarations", () => {
  const equipment = {id: "source", equipment_tag: "CAM-0007"};
  const rows = [
    {id: "by-id", equipment_id: "source", equipment_tag: "old-tag"},
    {id: "by-tag", equipment_id: null, equipment_tag: " cam–0007 "},
    {id: "different-equipment", equipment_id: "another", equipment_tag: "CAM-0007"}
  ];
  assert.deepEqual(resolveStockCompatibility("CAM-0007", [equipment], rows).rows.map(row => row.id), ["by-id", "by-tag"]);
  assert.deepEqual(resolveStockCompatibility("CAM-0007", [], rows.slice(0, 2)).rows.map(row => row.id), ["by-tag"]);
  assert.equal(resolveStockCompatibility("CAM-0007", [], [
    {...rows[0], equipment_tag: "CAM-0007"}, rows[2]
  ]).status, "ambiguous");
  assert.equal(resolveStockCompatibility("CAM-0007", [], [rows[2]]).rows[0].id, "different-equipment");
  assert.equal(resolveStockCompatibility("CAM-9999", [], rows).status, "missing");
});

test("Compatible parts retain free references and only link to an exact unambiguous Engineering reference", () => {
  const catalog = [{id: "product-1", sku: "REF-1", name: "Joint", is_active: true}];
  const rows = [
    {id: "link-1", product_id: "product-1", is_critical: true, quantity_per_equipment: 2},
    {id: "link-2", part_reference: "EX-1", part_designation: "Filtre de réserve"},
    {id: "link-3", part_reference: "DUP"}
  ];
  const links = [
    {id: 1, reference: "ref–1", name: "Joint d’atelier"},
    {id: 2, reference: "DUP"},
    {id: 3, reference: "DUP"}
  ];
  const parts = joinCompatibleParts(rows, catalog, links);
  assert.equal(parts[0].engineeringLink.id, 1);
  assert.equal(parts[0].quantity, 2);
  assert.equal(parts[0].critical, true);
  assert.equal(parts[1].name, "Filtre de réserve");
  assert.equal(parts[1].reference, "EX-1");
  assert.equal(parts[1].engineeringLink, null);
  assert.equal(parts[2].ambiguous, true);
});

test("The Engineering endpoint checks scope and reads only the selected machine’s catalogue links", async () => {
  const admin = {id: "11111111-1111-4111-8111-111111111111", role: "admin", actif: true};
  const tech = {id: "22222222-2222-4222-8222-222222222222", role: "technicien", service: "Maintenance", site: "Site 01", actif: true};
  const data = {
    effectif: [admin, tech],
    effectif_unites: [{effectif_id: tech.id, unite: "U1"}],
    machines: [
      {id: 11, tag: "P-11", unite: "U1", departement: "Maintenance"},
      {id: 12, tag: "P-12", unite: "U6", departement: "Maintenance"},
      {id: 13, tag: "AMB-13", unite: "U1", departement: "Maintenance"},
      {id: 14, tag: "amb–13", unite: "U6", departement: "Maintenance"}
    ],
    machine_pieces: [{id: 8, piece_id: 9, machine: "P-11", reference: "Ancienne", nom: "Joint"}],
    pieces: [{id: 9, reference: "RF-1", nom: "Joint catalogue"}]
  };
  const requests = [];
  const upstream = createServer((req, res) => {
    const {pathname, searchParams} = new URL(req.url, "http://localhost");
    const relation = pathname.replace("/rest/v1/", "");
    const read = relation === "rpc/engineering_permissions_rpc" || req.method === "GET";
    requests.push({method: req.method, relation, read});
    res.setHeader("Content-Type", "application/json");
    let rows = data[relation] || [];
    for (const [field, value] of searchParams) {
      if (value.startsWith("eq.")) rows = rows.filter(row => String(row[field]) === value.slice(3));
      if (value.startsWith("in.(")) rows = rows.filter(row => value.slice(4, -1).split(",").includes(String(row[field])));
    }
    return res.end(JSON.stringify(rows));
  });
  await new Promise(resolve => upstream.listen(0, "127.0.0.1", resolve));
  process.env.VERCEL = "1";
  process.env.SUPABASE_URL = "http://127.0.0.1:" + upstream.address().port;
  process.env.SUPABASE_ANON_KEY = "test";
  process.env.SESSION_SECRET = "stock-relations-fixture";
  const {app} = await import("../server/server.js");
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  const origin = "http://127.0.0.1:" + server.address().port;
  const result = (id, user) => {
    const headers = {};
    if (user) {
      const payload = Buffer.from(JSON.stringify({user, exp: Date.now() + 60_000})).toString("base64url");
      const signature = createHmac("sha256", process.env.SESSION_SECRET).update(payload).digest("base64url");
      headers.Authorization = "Bearer " + payload + "." + signature;
    }
    return fetch(origin + "/api/machines/" + id + "/stock-compatibility", {headers});
  };
  try {
    assert.equal((await result("11")).status, 401);
    const production = await new Promise((resolve, reject) => {
      get(origin + "/api/machines/11/stock-compatibility", {headers: {Host: "engineering-1rb3.vercel.app"}}, response => {
        response.resume();
        resolve(response.statusCode);
      }).on("error", reject);
    });
    assert.equal(production, 404);
    assert.equal((await result("12", tech)).status, 404);
    assert.equal((await result("01", admin)).status, 404);
    assert.deepEqual(await (await result("13", tech)).json(), {matchable: false, parts: []});
    const response = await result("11", admin);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Cache-Control"), "private, no-store");
    assert.deepEqual(await response.json(), {matchable: true, parts: [{id: 8, reference: "RF-1", name: "Joint catalogue"}]});
    assert.equal(requests.filter(item => item.relation === "machine_pieces").length, 1);
    assert.ok(requests.every(item => item.read), "no database writes");
  } finally {
    await new Promise(resolve => server.close(resolve));
    await new Promise(resolve => upstream.close(resolve));
  }
});
