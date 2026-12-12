import test from "node:test";
import assert from "node:assert/strict";
import {pmNeedsValidation,pmValidatedBeforeRule} from "../client/src/pmCalendarModel.js";

test("PM réalisées avant décembre 2026 : considérées comme validées", () => {
  const old={statut:"Réalisée",date_prevue:"2026-11-20",realisation_date:"2026-11-21"};
  assert.equal(pmNeedsValidation(old),false);
  assert.equal(pmValidatedBeforeRule(old),true);
});
test("PM réalisées à partir de décembre 2026 : validation obligatoire", () => {
  assert.equal(pmNeedsValidation({statut:"Réalisée",date_prevue:"2026-11-28",realisation_date:"2026-12-02"}),true);
  assert.equal(pmNeedsValidation({statut:"Réalisée",date_prevue:"2026-12-04"}),true);
  assert.equal(pmNeedsValidation({statut:"Réalisée",date_prevue:"2026-10-01",validation_requise:true}),true);
});
test("PM validée ou non réalisée : rien à valider", () => {
  assert.equal(pmNeedsValidation({statut:"Réalisée",date_prevue:"2026-12-04",date_validation:"2026-12-05 10:00:00"}),false);
  assert.equal(pmNeedsValidation({statut:"Planifiée",date_prevue:"2026-12-04"}),false);
});
