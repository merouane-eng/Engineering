import test from "node:test";
import assert from "node:assert/strict";
import {effectifAnnee} from "../client/src/effectifAnnee.js";

const rows=[
  {actif:true,type_contrat:"CDI",date_recrutement:"2019-03-01"},
  {actif:true,type_contrat:"CDD",date_recrutement:"2026-05-01",date_fin_contrat:"2027-04-30"},
  {actif:false,type_contrat:"CDD",date_recrutement:"2024-01-10",date_fin_contrat:"2026-01-09",date_depart:"2026-02-01"},
  {actif:false,type_contrat:"CDD",date_recrutement:"2024-01-10",date_fin_contrat:"2025-01-09",date_depart:"2025-06-30"},
  {actif:false,type_contrat:"APPRENTISSAGE",date_recrutement:"2024-11-17",date_fin_contrat:"2026-10-01"},
  {actif:false}
];
test("effectif 2026 : sans les départs de 2025 ni les inactifs sans date",()=>{
  assert.deepEqual(effectifAnnee(rows,"2026","2026-12-23"),{collaborateurs:4,actifs:2,sortis:2,cdd:2,cdi:1,echeances:1});
});
test("effectif 2025 : présents au 31 décembre, sans les recrutements de 2026",()=>{
  assert.deepEqual(effectifAnnee(rows,"2025","2026-12-23"),{collaborateurs:4,actifs:3,sortis:1,cdd:2,cdi:1,echeances:1});
});
