// Contrôle des indicateurs (28 déc. 2026) : ponctualité PM, MTBF, retards, retours de stock.
import test from "node:test";
import assert from "node:assert/strict";
import {pmPunctuality,realizationPunctuality,uniqueRealizations,isPMOverdue} from "../client/src/pmCalendarModel.js";
import {scopeData,periodMetrics,machineTable,timeSeries,bucketsFor} from "../client/src/stats/statsModel.js";
import {computeCosts,consumptionByPiece} from "../server/stock.js";
import {analyzePieces} from "../server/stockIntelligence.js";
import {machineKpis} from "../server/machineDossier.js";
import {prepare,reliabilityByMachine} from "../server/ai/engines.js";

test("ponctualité : fenêtre date prévue ± tolérance",()=>{
  const pm={date_prevue:"2026-11-20",tolerance_jours:7};
  assert.equal(pmPunctuality(pm,"2026-11-27 18:00"),"À l'heure");
  assert.equal(pmPunctuality(pm,"2026-11-28 00:10"),"En retard");
  assert.equal(pmPunctuality(pm,"2026-11-13"),"À l'heure");
  assert.equal(pmPunctuality(pm,"2026-11-12"),"En avance");
  assert.equal(pmPunctuality(pm,"4/19/2026"),"");
});
test("ponctualité relue : saisie web recalculée, import conservé",()=>{
  const pm={date_prevue:"2026-10-04",tolerance_jours:7},r={date_fin:"2026-11-25 14:39",ponctualite:"À l'heure"};
  assert.equal(realizationPunctuality({...r,source:"web"},pm),"En retard");
  assert.equal(realizationPunctuality({...r,source:"desktop"},pm),"À l'heure");
});
test("une PM réalisée deux fois par double envoi ne compte qu'une fois",()=>{
  const rows=uniqueRealizations([{id:1,id_pm_prog:5,date_fin:"2026-12-01"},{id:2,id_pm_prog:5,date_fin:"2026-12-01"},{id:3,id_pm_prog:6,date_fin:"2026-12-02"},{id:4,id_pm_prog:null}]);
  assert.deepEqual(rows.map(r=>r.id).sort(),[2,3,4]);
});
test("PM en retard : tolérance dépassée, ni réalisée ni annulée",()=>{
  const p={date_prevue:"2026-12-20",tolerance_jours:7,statut:"Planifiée"};
  assert.equal(isPMOverdue(p,"2026-12-27"),false);assert.equal(isPMOverdue(p,"2026-12-28"),true);
  assert.equal(isPMOverdue({...p,statut:"Réalisée"},"2026-12-28"),false);assert.equal(isPMOverdue({...p,statut:"Annulée"},"2026-12-28"),false);
});

const machines=[{tag:"M1",unite:"U4",critique:true}];
const panne=(d,downtime)=>({machine:"M1",unite:"U4",date_panne:d,statut:"Close",downtime});
const pannes=[panne("2026-10-05",60),panne("2026-11-03",60),panne("2026-12-04",60),panne("2026-12-06",60)];
const operating=[{machine:"M1",date_jour:"2026-12-01",heures_marche:20,heures_planifiees:24},{machine:"M1",date_jour:"2026-12-02",heures_marche:20,heures_planifiees:24}];
test("MTBF : les pannes des mois sans relevé ne sont pas comptées, le MTTR et le nombre de pannes si",()=>{
  const s=scopeData({units:["U4"],machines,pannes,operating,pm:[],realisations:[]});
  const range={start:"2026-10-01",end:"2026-12-31"},m=periodMetrics(s,range);
  assert.equal(m.pannes.length,4);assert.equal(m.rel.mttr,60);assert.equal(m.rel.mtbf,20);
  assert.ok(Math.abs(m.rel.availability-20/21*100)<1e-9);
  assert.equal(machineTable(s,m)[0].mtbf,20);
  const ts=timeSeries(s,bucketsFor(range,"month"));
  assert.deepEqual(ts.map(x=>x.mtbf),[null,null,20]);assert.equal(ts[0].availability,null);
});
test("le même MTBF et le même MTTR partout : Statistiques, fiche QR et module IA",()=>{
  const k=machineKpis(pannes,[],"2026-12-28",operating);
  assert.equal(k.mtbf_heures,20);assert.equal(k.mtbf_base,"marche");assert.equal(k.mttr_minutes,60);
  const d=prepare({machines:[{tag:"M1",unite:"U4"}],critical:[{machine_tag:"M1"}],pannes,operating});
  assert.equal(reliabilityByMachine(d,d.pannes,d.operating)[0].mtbf,20);
});
test("fiche QR sans relevé : MTBF calendaire signalé comme tel",()=>{
  const k=machineKpis(pannes,[],"2026-12-28");
  assert.equal(k.mtbf_base,"calendaire");assert.ok(k.mtbf_heures>400);
});

test("stock : un retour sur bon annule la consommation et le coût",()=>{
  const now=new Date(Date.UTC(2026,11,28,12)),t=d=>new Date(Date.UTC(2026,11,d,10)).toISOString();
  const pieces=[{id:1,reference:"P1",prix_unitaire:1000,stock_min:0}];
  const moves=[{type:"SORTIE",piece_id:1,quantite:-3,machine_tag:"M1",panne_id:9,cree_le:t(20)},{type:"RETOUR",piece_id:1,quantite:1,machine_tag:"M1",panne_id:9,cree_le:t(22)}];
  const c=computeCosts(pieces,moves,now);
  assert.equal(c.mois,2000);assert.equal(c.par_mois.at(-1).WO,2000);assert.deepEqual(c.par_machine,[{machine:"M1",cout:2000}]);
  assert.equal(consumptionByPiece(moves,now).get(1).last30,2);
  assert.equal(analyzePieces({pieces,totals:new Map([[1,{physique:5,disponible:5}]]),moves,today:now})[0].conso_90j,2);
});
