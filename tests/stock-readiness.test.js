import test from "node:test";
import assert from "node:assert/strict";
import { getStockReadiness } from "../server/stock-readiness.js";

test("stock access remains fail-closed until the SSO broker is implemented", () => {
  const result = getStockReadiness();
  assert.equal(result.ready, false);
  assert.equal(result.state, "blocked");
  assert.equal(result.code, "STOCK_SSO_NOT_IMPLEMENTED");
  assert.match(result.message, /SSO/);
});

test("readiness response does not expose credentials or identity data", () => {
  const result = getStockReadiness();
  for (const forbidden of ["token", "secret", "password", "service_role", "user_id", "company_id"]) {
    assert.equal(Object.keys(result).some(key => key.toLowerCase().includes(forbidden)), false);
    assert.equal(JSON.stringify(result).toLowerCase().includes(forbidden), false);
  }
});
