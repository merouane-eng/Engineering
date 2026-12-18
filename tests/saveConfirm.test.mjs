import test from "node:test";
import assert from "node:assert/strict";
import { confirmationKind } from "../client/src/saveConfirm/saveConfirmModel.js";

test("enregistrements WO, PM et autres formulaires : confirmation", () => {
  assert.equal(confirmationKind("POST", "/api/pannes"), "save");
  assert.equal(confirmationKind("PUT", "/api/tables/pannes/12"), "save");
  assert.equal(confirmationKind("POST", "/api/pm"), "save");
  assert.equal(confirmationKind("PUT", "/api/pm/5/realisation"), "save");
  assert.equal(confirmationKind("post", "/api/pm/5/realiser"), "save");
  assert.equal(confirmationKind("POST", "/api/stock/demandes"), "save");
  assert.equal(confirmationKind("POST", "/api/excel/machines/import", "{}"), "save");
  assert.equal(confirmationKind("PUT", "/api/ai/parametres"), "save");
});

test("suppressions : confirmation « Supprimé »", () => {
  assert.equal(confirmationKind("DELETE", "/api/effectif/3"), "delete");
  assert.equal(confirmationKind("POST", "/api/pm/supprimer"), "delete");
  assert.equal(confirmationKind("POST", "/api/pannes/supprimer"), "delete");
});

test("lectures et appels techniques : aucune confirmation", () => {
  assert.equal(confirmationKind("GET", "/api/pannes"), null);
  assert.equal(confirmationKind(undefined, "/api/pm"), null);
  assert.equal(confirmationKind("POST", "/api/auth/login"), null);
  assert.equal(confirmationKind("POST", "/api/auth/logout"), null);
  assert.equal(confirmationKind("POST", "/api/notifications/lu"), null);
  assert.equal(confirmationKind("DELETE", "/api/notifications/push"), null);
  assert.equal(confirmationKind("POST", "/api/control-center/presence"), null);
  assert.equal(confirmationKind("POST", "/api/excel/pm/preview"), null);
  assert.equal(confirmationKind("POST", "/api/settings/restore/preview"), null);
  assert.equal(confirmationKind("POST", "/api/impression/details"), null);
  assert.equal(confirmationKind("POST", "/api/ai/copilot/chat"), null);
  assert.equal(confirmationKind("POST", "/api/ai/copilot/diagnostics/9/continuer"), null);
  assert.equal(confirmationKind("POST", "/api/skills/import", JSON.stringify({ apply: false })), null);
  assert.equal(confirmationKind("POST", "/api/skills/import", JSON.stringify({ apply: true })), "save");
  assert.equal(confirmationKind("POST", "https://ailleurs.example/api/pm"), null);
});
