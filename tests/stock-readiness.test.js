import test from "node:test";
import assert from "node:assert/strict";
import { getStockReadiness } from "../server/stock-readiness.js";

const configuredEnv = {
  SUPABASE_URL: "https://engineering-project.supabase.co",
  ENGINEERING_DB_SERVICE_ROLE_KEY: "engineering-private-key-not-for-output",
  STOCK_PRO_SERVICE_ROLE_KEY: "stock-private-key-not-for-output",
  ENGINEERING_SSO_SHARED_SECRET: "shared-secret-value-that-is-long-enough-123456",
  STOCK_PRO_SSO_CALLBACK_URL: "https://gestion-stock-pro.vercel.app/auth/callback"
};

test("stock access stays blocked when required SSO server configuration is incomplete", () => {
  const result = getStockReadiness({});
  assert.equal(result.ready, false);
  assert.equal(result.state, "blocked");
  assert.equal(result.code, "STOCK_SSO_CONFIGURATION_INCOMPLETE");
  assert.ok(result.missing.length > 0);
  assert.match(result.message, /SSO/);
});

test("stock access reports configured server prerequisites without exposing credential values", () => {
  const result = getStockReadiness(configuredEnv);
  assert.equal(result.ready, true);
  assert.equal(result.state, "ready");
  assert.equal(result.code, "STOCK_SSO_SERVER_CONFIGURED");
  assert.deepEqual(result.missing, []);
  const serialized = JSON.stringify(result);
  for (const credential of [
    configuredEnv.ENGINEERING_DB_SERVICE_ROLE_KEY,
    configuredEnv.STOCK_PRO_SERVICE_ROLE_KEY,
    configuredEnv.ENGINEERING_SSO_SHARED_SECRET
  ]) {
    assert.equal(serialized.includes(credential), false);
  }
  assert.equal(serialized.includes(configuredEnv.STOCK_PRO_SSO_CALLBACK_URL), false);
});
