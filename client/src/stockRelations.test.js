import test from "node:test";
import assert from "node:assert/strict";
import {
  stockRelationsTestHost,
  matchStockEquipment,
  resolveStockCompatibility,
  joinCompatibleParts,
  eligibleStockProductsForEquipment
} from "./stockRelations.js";

test("stock integration stays disabled on unknown hosts", () => {
  assert.equal(stockRelationsTestHost("engineering.example.com"), false);
});

test("stock integration allows only explicitly configured preview hosts", () => {
  assert.equal(stockRelationsTestHost("engineering-preview.pages.dev", ["engineering-preview.pages.dev"]), true);
  assert.equal(stockRelationsTestHost("evil-engineering-preview.pages.dev"), false);
});

test("equipment matching normalizes case and dash variants", () => {
  const result = matchStockEquipment("eq–001", [{id: "1", equipment_tag: "EQ-001"}]);
  assert.equal(result.status, "matched");
  assert.equal(result.equipment.id, "1");
});

test("equipment matching refuses ambiguous tags", () => {
  const result = matchStockEquipment("EQ-001", [
    {id: "1", equipment_tag: "EQ-001"},
    {id: "2", equipment_tag: "eq-001"}
  ]);
  assert.equal(result.status, "ambiguous");
});

test("compatibility rows are resolved by equipment id and tag", () => {
  const result = resolveStockCompatibility("EQ-001",
    [{id: "equipment-1", equipment_tag: "EQ-001"}],
    [
      {id: "part-1", equipment_id: "equipment-1", equipment_tag: "EQ-001"},
      {id: "part-2", equipment_id: "equipment-2", equipment_tag: "EQ-002"}
    ]
  );
  assert.equal(result.status, "matched");
  assert.deepEqual(result.rows.map(row => row.id), ["part-1"]);
});

test("compatible parts preserve OEM, criticality and quantity metadata", () => {
  const [part] = joinCompatibleParts(
    [{id: "compat-1", product_id: "product-1", part_reference: "P-100", oem_reference: "OEM-9", quantity_per_equipment: 2, is_critical: true, unit_of_measure: "pcs"}],
    [{id: "product-1", sku: "P-100", name: "Bearing", unit: "pcs", is_active: true}],
    []
  );
  assert.equal(part.name, "Bearing");
  assert.equal(part.oemReference, "OEM-9");
  assert.equal(part.quantity, 2);
  assert.equal(part.critical, true);
});

import {resolvePermissions, permissionAllowed} from "./accessPolicy.js";

test("stock modules are denied to non-admin users until explicitly assigned", () => {
  const user = {id: "employee-1", role: "technicien", fonction: "technicien"};
  const defaults = resolvePermissions(user);
  assert.equal(defaults.stockParts.view, false);
  assert.equal(defaults.stockRequests.view, false);
  assert.equal(permissionAllowed(user, "stockParts"), false);
});

test("stock module permissions can be assigned by an administrator", () => {
  const user = {id: "employee-1", role: "technicien", fonction: "technicien"};
  const assigned = resolvePermissions(user, [
    {scope: "personne", subject: "employee-1", rules: {stockParts: {view: true}}}
  ]);
  assert.equal(assigned.stockParts.view, true);
  assert.equal(assigned.stockRequests.view, false);
});

test("Stock Pro request creation remains denied until an Engineering admin assigns it", () => {
  const user = {id: "employee-2", role: "technicien", fonction: "technicien"};
  const defaults = resolvePermissions(user);
  assert.equal(defaults.stockRequests.create, false);
  assert.equal(permissionAllowed(user, "stockRequests", "create"), false);
  const assigned = resolvePermissions(user, [
    {scope: "personne", subject: "employee-2", rules: {stockRequests: {view: true, create: true}}}
  ]);
  assert.equal(assigned.stockRequests.view, true);
  assert.equal(assigned.stockRequests.create, true);
  assert.equal(permissionAllowed({...user, permissions: assigned}, "stockRequests", "create"), true);
});


test("request catalog includes parts assigned to the unit or directly compatible with the selected equipment", () => {
  const equipment = {id: "equipment-1", equipment_tag: "EQ-001", unit_id: "unit-1"};
  const ids = eligibleStockProductsForEquipment(equipment,
    [
      {equipment_id: "equipment-1", equipment_tag: "EQ-001", product_id: "compatible-part"},
      {equipment_id: "equipment-2", equipment_tag: "EQ-002", product_id: "other-equipment-part"}
    ],
    [
      {unit_id: "unit-1", product_id: "unit-part"},
      {unit_id: "unit-2", product_id: "other-unit-part"}
    ]
  );
  assert.deepEqual([...ids].sort(), ["compatible-part", "unit-part"]);
});

test("request catalog returns no products for an unknown or unassigned equipment", () => {
  assert.equal(eligibleStockProductsForEquipment(null, [{product_id: "part"}]).size, 0);
  assert.equal(eligibleStockProductsForEquipment(
    {id: "equipment-1", equipment_tag: "EQ-001", unit_id: "unit-1"},
    [{equipment_id: "equipment-2", equipment_tag: "EQ-002", product_id: "other-part"}],
    [{unit_id: "unit-2", product_id: "other-unit-part"}]
  ).size, 0);
});
