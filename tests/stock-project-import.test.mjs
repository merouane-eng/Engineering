import test from "node:test";
import assert from "node:assert/strict";
import { parseStockProjectReport, mergeStockProjectReports, planStockProjectImport } from "../client/src/stockProjectImport.js";
import { createStockProDemo } from "../client/src/stockProModel.js";

const report = (code = "PROJ-41") => [
  {sheet:"Synthèse", data:[["Indicateur","Valeur"],["Projet","Modernisation"],["Code",code],["Avancement","60%"],["Budget",200_000],["Coût réel",55_000]]},
  {sheet:"Tâches", data:[["Projet","Tâche","Statut","Priorité","Responsable","Début","Échéance","Avancement %","Heures estimées","Heures réelles"],
    ["Modernisation","Étude","done","high","Responsable source","01/12/2026",new Date("2026-12-05T00:00:00Z"),100,8,7],
    ["Modernisation","Montage","in_progress","medium",null,"2026-12-05","2026-12-12",60,20,12]]},
  {sheet:"Jalons", data:[["Jalon","Statut","Échéance","Responsable"],["Démarrage","completed",null,"Responsable source"]]},
  {sheet:"Risques", data:[["Risque","Probabilité","Impact","Score","Statut","Plan de maîtrise"],["Livraison",2,4,8,"open","Valider la première réception"]]}
];

test("Lit les feuilles du rapport Stock Pro et préserve les montants, dates et responsables source", () => {
  const result = parseStockProjectReport(report());
  assert.deepEqual(result.project, {code:"PROJ-41", name:"Modernisation", status:"En cours", due:"", sourceProgress:60, sourceBudget:200_000, sourceCost:55_000});
  assert.equal(result.tasks[0].start, "2026-12-01");
  assert.equal(result.tasks[0].due, "2026-12-05");
  assert.equal(result.tasks[0].status, "Terminé");
  assert.equal(result.tasks[0].sourceResponsible, "Responsable source");
  assert.equal(result.tasks[0].assignee, undefined);
  assert.equal(result.milestones[0].status, "Atteint");
  assert.equal(result.risks[0].severity, "Fort");
});

test("Un projet réimporté et les doublons d’un lot sont ignorés", () => {
  const data = createStockProDemo();
  let id = 0;
  const next = () => "import-" + ++id;
  const batch = parseStockProjectReport(report());
  const duplicate = parseStockProjectReport(report("proj-41"));
  const result = mergeStockProjectReports(data, [batch, duplicate], next);
  assert.equal(result.imported, 1);
  assert.deepEqual(result.skipped, ["proj-41"]);
  assert.equal(result.data.projects.length, data.projects.length + 1);
  assert.equal(result.data.tasks.length, data.tasks.length + 2);
  assert.equal(result.data.milestones[0].project, result.data.projects[0].id);
  assert.equal(result.data.risks[0].project, result.data.projects[0].id);
  assert.equal(result.data.movements, data.movements);
  assert.equal(planStockProjectImport(result.data.projects, [batch]).accepted.length, 0);
});

test("Rejette les lignes d’un autre projet, les dates invalides et les rapports incomplets", () => {
  const invalidProject = report();
  invalidProject[1].data[1][0] = "Autre projet";
  assert.throws(() => parseStockProjectReport(invalidProject), /autre projet/);
  const invalidDate = report();
  invalidDate[1].data[1][5] = "2026-02-30";
  assert.throws(() => parseStockProjectReport(invalidDate), /Date invalide/);
  assert.throws(() => parseStockProjectReport(report().slice(0, 1)), /Synthèse/);
});
