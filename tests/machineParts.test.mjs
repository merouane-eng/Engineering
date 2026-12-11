import test from "node:test";
import assert from "node:assert/strict";
import { partKey, excelDate, summarizeHistory, planReferentiel } from "../server/machineParts.js";

test("partKey : référence prioritaire, NA ignoré, accents et casse normalisés", () => {
  assert.equal(partKey("R220", "Résistance"), partKey(" r220 ", "autre"));
  assert.equal(partKey("NA", "Boulon"), partKey("", "boulon"));
  assert.equal(partKey("", "Résistance  chauffante"), "nom:resistance chauffante");
});

test("excelDate : numéro de série Excel, ISO et JJ/MM/AAAA", () => {
  assert.equal(excelDate(46000), "2025-12-09");
  assert.equal(excelDate("2026-03-04 10:00"), "2026-03-04");
  assert.equal(excelDate("4/3/2026"), "2026-03-04");
  assert.equal(excelDate("n'importe quoi"), "");
});

test("summarizeHistory regroupe par machine et pièce", () => {
  const rows = summarizeHistory([
    { machine: "M1", nom: "Roulement", reference: "6204", quantite: 2, date_utilisation: "2026-01-02" },
    { machine: "M1", nom: "roulement", reference: "6204 ", quantite: 1, date_utilisation: "2026-03-01" },
    { machine: "M2", nom: "Roulement", reference: "6204", quantite: 1, date_utilisation: "2026-02-01" }
  ]);
  assert.equal(rows.length, 2);
  const m1 = rows.find(r => r.machine === "M1");
  assert.equal(m1.utilisations, 2);
  assert.equal(m1.quantite, 3);
  assert.equal(m1.derniere_utilisation, "2026-03-01");
});

test("planReferentiel : réutilise le catalogue, ignore les doublons", () => {
  const plan = planReferentiel(
    [{ machine: "M1", nom: "Roulement", reference: "6204" }, { machine: "M1", nom: "Courroie", reference: "" },
     { machine: "M1", nom: "courroie", reference: "" }, { machine: "M2", nom: "Joint", reference: "J1" }],
    [{ id: 1, nom: "Roulement", reference: "6204", actif: true }],
    [{ machine: "M2", nom: "Joint", reference: "J1", piece_id: 9 }]
  );
  assert.equal(plan.newPieces.length, 1);
  assert.equal(plan.newPieces[0].nom, "Courroie");
  assert.equal(plan.newLinks.length, 2);
  assert.equal(plan.newLinks[0].piece_id, 1);
  assert.equal(plan.skipped.length, 2);
});
