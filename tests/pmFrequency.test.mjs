import test from "node:test";
import assert from "node:assert/strict";
import { normalizePmFrequency,samePmFrequency } from "../server/pmFrequency.js";

test("Fréquence PM : casse, accents et espaces ignorés",()=>{
  assert.equal(normalizePmFrequency("  Hebdomadaire "),"hebdomadaire");
  assert.ok(samePmFrequency("Semestrielle","semestrielle"));
  assert.ok(samePmFrequency("Bi-mensuelle","bi-mensuelle"));
  assert.ok(samePmFrequency("Journalière","journaliere"));
  assert.ok(samePmFrequency("6  mois","6 mois"));
  assert.ok(!samePmFrequency("Mensuelle","Trimestrielle"));
  assert.ok(!samePmFrequency("Mensuelle",""));
});
