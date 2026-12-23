import test from "node:test";
import assert from "node:assert/strict";
import { withLiveStops } from "../server/operatingStops.js";

const row = (extra = {}) => ({ id: 1, machine: "A", date_jour: "2026-12-01", heures_marche: 10, heures_arret: 0, source: "web", ...extra });

test("une panne déclarée après le relevé est comptée", () => {
  const [r] = withLiveStops([row()], [{ machine: "A", date_panne: "2026-12-01", downtime: 90 }, { machine: "A", date_panne: "2026-12-01T08:00:00", downtime: "30" }]);
  assert.equal(r.heures_arret, 2);
  assert.equal(r.heures_marche, 10);
});
test("autre machine ou autre jour : non compté", () => {
  const [r] = withLiveStops([row()], [{ machine: "B", date_panne: "2026-12-01", downtime: 60 }, { machine: "A", date_panne: "2026-12-02", downtime: 60 }]);
  assert.equal(r.heures_arret, 0);
});
test("panne supprimée : l'arrêt figé d'une saisie web disparaît", () => {
  assert.equal(withLiveStops([row({ heures_arret: 3 })], [])[0].heures_arret, 0);
});
test("arrêt importé sans panne : conservé", () => {
  assert.equal(withLiveStops([row({ heures_arret: 3, source: "excel" })], [])[0].heures_arret, 3);
});
