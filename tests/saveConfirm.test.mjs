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

import { describeConfirmation } from "../client/src/saveConfirm/saveConfirmModel.js";

test("signal propre à chaque module (titre, module, son)", () => {
  const d = (m, p, b, l) => describeConfirmation(m, p, b, l);
  assert.equal(d("POST", "/api/pannes").title, "Work order enregistré");
  assert.equal(d("POST", "/api/pannes").sound, "wo");
  assert.equal(d("PUT", "/api/tables/pannes/4").title, "Work order mis à jour");
  assert.equal(d("POST", "/api/pannes/supprimer").title, "Work order supprimé");
  assert.equal(d("POST", "/api/pannes/supprimer").sound, "deleted");
  assert.equal(d("POST", "/api/pm").title, "PM planifiée");
  assert.equal(d("POST", "/api/pm/7/realiser").title, "PM réalisée");
  assert.equal(d("POST", "/api/pm/7/valider").title, "PM validée");
  assert.equal(d("POST", "/api/pm/7/realisation/supprimer").kind, "delete");
  assert.equal(d("PUT", "/api/pm/7").module, "pm");
  assert.equal(d("POST", "/api/tables/machines").module, "machines");
  assert.equal(d("DELETE", "/api/tables/machines/3").title, "Machine supprimée");
  assert.equal(d("POST", "/api/effectif").module, "effectif");
  assert.equal(d("POST", "/api/operating").sound, "operating");
  assert.equal(d("POST", "/api/stock/demandes").title, "Demande de pièces envoyée");
  assert.equal(d("PUT", "/api/skills/evaluation").module, "skills");
  assert.equal(d("PUT", "/api/settings/access").title, "Permissions enregistrées");
  assert.equal(d("POST", "/api/excel/machines/import", "{}").module, "excel");
  assert.equal(d("PUT", "/api/ai/parametres").module, "ia");
  assert.equal(d("POST", "/api/pm", undefined, "en").title, "PM scheduled");
  assert.equal(d("POST", "/api/auth/login"), null);
});

test("demandes de sortie : un libellé par étape", () => {
  const title = (method, path, lang) => describeConfirmation(method, path, "{}", lang).title;
  const b = "/api/stock/bons";
  assert.equal(title("POST", b, "en"), "Requested");
  assert.equal(title("POST", b + "/12/approuver", "en"), "Request approved");
  assert.equal(title("POST", b + "/12/servir", "en"), "Request issued");
  assert.equal(title("DELETE", b + "/12", "en"), "Request deleted");
  assert.equal(title("POST", b + "/12/servir", "fr"), "Sortie validée");
});
