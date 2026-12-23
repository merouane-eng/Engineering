import test from "node:test";
import assert from "node:assert/strict";
import { countsByUnit, criticalChanges, criticalTags, filterMachines } from "../client/src/operating/criticalModel.js";
const machines = [
  { tag: "A-1", designation: "Géluleuse", unite: "U1", departement: "Maintenance", critique: true },
  { tag: "A-2", designation: "Presse", unite: "U1", departement: "Maintenance", critique: false },
  { tag: "B-1", designation: "Tunnel", unite: "U4", departement: "Maintenance", critique: true }
];
test("aucune modification au départ, puis seules les localisations touchées", () => {
  const selected = criticalTags(machines);
  assert.deepEqual(criticalChanges(machines, selected), { count: 0, units: [] });
  selected.add("A-2");
  assert.deepEqual(criticalChanges(machines, selected), { count: 1, units: ["U1"] });
  selected.delete("B-1");
  assert.deepEqual(criticalChanges(machines, selected), { count: 2, units: ["U1", "U4"] });
});
test("compteurs par localisation", () => {
  assert.deepEqual(countsByUnit(machines, criticalTags(machines)).get("U1"), { total: 2, critical: 1 });
});
test("recherche sans accents et vues", () => {
  const selected = criticalTags(machines), tags = o => filterMachines(machines, { unit: "U1", selected, ...o }).map(m => m.tag);
  assert.deepEqual(tags({ query: "geluleuse a-1" }), ["A-1"]);
  assert.deepEqual(tags({ view: "critical" }), ["A-1"]);
  assert.deepEqual(tags({ view: "other" }), ["A-2"]);
});
