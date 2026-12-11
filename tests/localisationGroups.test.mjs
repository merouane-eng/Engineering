import test from "node:test";
import assert from "node:assert/strict";
import { groupLocalisations, localisationLabel } from "../client/src/locationModel.js";

test("Localisations regroupées dans l'ordre demandé", () => {
  const groups = groupLocalisations(["QC__S02", "TRAITEMENT_EAU__S02", "SG02", "U6", "U2", "ELECTRICIEN__S01", "U1", "MICROBIOLOGIE__S01",
    "CLIMATISATION__S01", "U3-1", "INSTRUMENTATIONS__S01", "U5", "U4", "SG01", "U3-2", "QC__S01"]);
  assert.deepEqual(groups.map(g => g.label), ["Stérile", "OSD", "Électricité", "Instrumentation", "Climatisation", "Services généraux", "Microbiologie", "QC", "Utilities"]);
  assert.deepEqual(groups[0].items, ["U1", "U4", "U5", "U6"]);
  assert.deepEqual(groups[1].items, ["U2", "U3-1", "U3-2"]);
  assert.deepEqual(groups[7].items, ["QC__S01", "QC__S02"]);
  assert.equal(localisationLabel("ELECTRICIEN__S01"), "Électricité");
  assert.equal(localisationLabel("SG02"), "Services généraux 02");
});
