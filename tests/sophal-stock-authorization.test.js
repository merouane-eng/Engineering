import test from "node:test";
import assert from "node:assert/strict";
import { authorizeSophalStockAccess, SOPHAL_COMPANY_ID } from "../server/sophal-stock-authorization.js";

const identity = {
  engineeringUserId: "eng-user-1",
  stockAuthUserId: "stock-user-1",
  companyId: SOPHAL_COMPANY_ID,
  active: true
};
const membership = {
  company_id: SOPHAL_COMPANY_ID,
  user_id: "stock-user-1",
  is_active: true,
  role: "manager"
};
const permission = {
  company_id: SOPHAL_COMPANY_ID,
  user_id: "stock-user-1",
  module_key: "spareParts",
  can_view: true,
  can_create: true,
  can_edit: true,
  can_delete: false,
  can_approve: true,
  can_issue: true,
  can_receive: true,
  can_transfer: true,
  can_inventory: true
};
const warehouseAccess = [{
  company_id: SOPHAL_COMPANY_ID,
  user_id: "stock-user-1",
  warehouse_id: "warehouse-1",
  can_view: true,
  can_issue: true
}];

test("permits an active mapped SOPHAL member with module permission and warehouse scope", () => {
  assert.deepEqual(authorizeSophalStockAccess({
    identity, membership, permission, warehouseAccess,
    moduleKey: "spareParts", action: "issue", warehouseId: "warehouse-1"
  }), { allowed: true, reason: "AUTHORIZED" });
});

test("rejects another company even when all other checks pass", () => {
  assert.equal(authorizeSophalStockAccess({
    identity: { ...identity, companyId: "another-company" },
    membership, permission, warehouseAccess,
    moduleKey: "spareParts", action: "view"
  }).reason, "TENANT_NOT_ALLOWED");
});

test("rejects inactive or missing SOPHAL membership", () => {
  assert.equal(authorizeSophalStockAccess({
    identity, membership: { ...membership, is_active: false }, permission,
    warehouseAccess, moduleKey: "spareParts", action: "view"
  }).reason, "MEMBERSHIP_INACTIVE_OR_MISSING");
});

test("rejects actions not granted by the module permission row", () => {
  assert.equal(authorizeSophalStockAccess({
    identity, membership, permission, warehouseAccess,
    moduleKey: "spareParts", action: "delete"
  }).reason, "ACTION_NOT_PERMITTED");
});

test("rejects a warehouse operation without a matching warehouse scope", () => {
  assert.equal(authorizeSophalStockAccess({
    identity, membership, permission, warehouseAccess: [],
    moduleKey: "spareParts", action: "issue", warehouseId: "warehouse-2"
  }).reason, "WAREHOUSE_SCOPE_MISSING");
});

test("rejects an unknown action and an unlinked identity", () => {
  assert.equal(authorizeSophalStockAccess({
    identity, membership, permission, warehouseAccess,
    moduleKey: "spareParts", action: "admin_all"
  }).reason, "UNKNOWN_ACTION");
  assert.equal(authorizeSophalStockAccess({
    identity: null, membership, permission, warehouseAccess,
    moduleKey: "spareParts", action: "view"
  }).reason, "IDENTITY_NOT_LINKED");
});

test("rejects a disabled Engineering identity even when the Stock Pro account is active", () => {
  assert.equal(authorizeSophalStockAccess({
    identity: { ...identity, active: false },
    membership, permission, warehouseAccess,
    moduleKey: "spareParts", action: "view"
  }).reason, "IDENTITY_NOT_LINKED");
});
