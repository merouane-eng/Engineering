import test from "node:test";
import assert from "node:assert/strict";
import {kitFor,pmNeeds,analyzePieces,summarize,settingsFrom,DEFAULT_SETTINGS} from "../server/stockIntelligence.js";

const today=new Date("2026-12-15T10:00:00Z");
const ago=d=>new Date(today.getTime()-d*864e5).toISOString();

test("kit PM : les lignes de la fréquence remplacent les lignes « toutes fréquences »", () => {
  const kits=[{id:1,machine_tag:"M1",frequence:null,piece_id:10,quantite:1},{id:2,machine_tag:"M1",frequence:"Mensuelle",piece_id:10,quantite:3},
    {id:3,machine_tag:"M1",frequence:null,piece_id:11,quantite:2},{id:4,machine_tag:"M1",frequence:"Annuelle",piece_id:12,quantite:1},{id:5,machine_tag:"M2",frequence:null,piece_id:10,quantite:9}];
  const k=kitFor(kits,"M1","Mensuelle").sort((a,b)=>a.piece_id-b.piece_id);
  assert.deepEqual(k.map(x=>[x.piece_id,x.quantite]),[[10,3],[11,2]]);
});

test("besoins PM : disponibilité allouée par date, réservations déduites, statut", () => {
  const kits=[{machine_tag:"M1",frequence:null,piece_id:10,quantite:2}];
  const pms=[{id:1,machine_tag:"M1",frequence:"Mensuelle",date_prevue:"2026-12-20",statut:"Planifiée",unite:"U1"},
    {id:2,machine_tag:"M1",frequence:"Mensuelle",date_prevue:"2026-12-18",statut:"Planifiée",unite:"U1"},
    {id:3,machine_tag:"M1",frequence:"Mensuelle",date_prevue:"2027-03-01",statut:"Planifiée",unite:"U1"},
    {id:4,machine_tag:"M1",frequence:"Mensuelle",date_prevue:"2026-12-10",statut:"Réalisée",unite:"U1"}];
  const totals=new Map([[10,{physique:3,reservee:0,disponible:3}]]);
  const n=pmNeeds({pms,kits,totals,horizon:30,today});
  assert.deepEqual(n.map(x=>[x.pm_id,x.statut,x.manque]),[[2,"Couverte",0],[1,"Partielle",1]]);
  const reserved=pmNeeds({pms,kits,totals:new Map([[10,{physique:3,reservee:2,disponible:1}]]),horizon:30,today,reservations:new Map([[2,{id:9,numero:"RPM",lignes:[{piece_id:10,qte_reservee:2}]}]])});
  assert.equal(reserved[0].statut,"Réservée");
  assert.equal(reserved[1].statut,"Partielle");
});

test("analyse : couverture, date de rupture, réappro, classes ABC, dormante", () => {
  const pieces=[{id:1,reference:"A",designation:"a",criticite:"Haute",stock_min:2,stock_securite:0,point_commande:0,stock_max:null,cree_le:ago(400)},
    {id:2,reference:"B",designation:"b",criticite:"Basse",stock_min:0,stock_securite:0,point_commande:0,stock_max:5,cree_le:ago(400)},
    {id:3,reference:"C",designation:"c",criticite:"Moyenne",stock_min:0,stock_securite:0,point_commande:0,stock_max:null,cree_le:ago(400)}];
  const totals=new Map([[1,{physique:4,reservee:0,disponible:4}],[2,{physique:8,reservee:0,disponible:8}],[3,{physique:2,reservee:0,disponible:2}]]);
  const moves=[...Array(9)].map((_,i)=>({piece_id:1,type:"CONSO_WO",quantite:-1,cree_le:ago(i*10+1)}))
    .concat([{piece_id:3,type:"CONSO_PM",quantite:-1,cree_le:ago(20)}]);
  const rows=analyzePieces({pieces,totals,moves,needsByPiece:new Map([[1,1]]),settings:DEFAULT_SETTINGS,today});
  const a=rows.find(r=>r.piece_id===1),b=rows.find(r=>r.piece_id===2),c=rows.find(r=>r.piece_id===3);
  assert.equal(a.conso_90j,9);assert.equal(a.net,3);assert.equal(a.couverture_jours,30);assert.equal(a.date_rupture,"2027-01-14");
  assert.equal(a.classe,"A");assert.equal(c.classe,"B");assert.equal(b.classe,"—");
  assert.equal(a.min_suggere,3);assert.equal(a.max_suggere,6);
  assert.equal(a.sante,"ok");
  assert.equal(b.surstock,true);assert.equal(b.dormant,true);assert.equal(b.sante,"surstock");
  const s=summarize(rows,[]);assert.equal(s.taux_service_critiques,100);assert.equal(s.dormantes,1);
});

test("analyse : rupture et quantité à réapprovisionner", () => {
  const pieces=[{id:1,reference:"A",designation:"a",criticite:"Haute",stock_min:3,stock_max:6,cree_le:ago(10)}];
  const rows=analyzePieces({pieces,totals:new Map([[1,{physique:1,reservee:1,disponible:0}]]),moves:[],needsByPiece:new Map([[1,2]]),today});
  assert.equal(rows[0].sante,"rupture");assert.equal(rows[0].a_reapprovisionner,8);
});

test("paramètres d'analyse bornés", () => {
  assert.deepEqual(settingsFrom({horizon_pm_jours:1000,reservation_pm_jours:3,couverture_cible_jours:"90",jours_dormant:1}),{horizon_pm_jours:30,reservation_pm_jours:3,couverture_cible_jours:90,jours_dormant:180});
});

test("paramètres d'analyse absents : valeurs par défaut", () => {
  assert.deepEqual(settingsFrom(null),DEFAULT_SETTINGS);
});
