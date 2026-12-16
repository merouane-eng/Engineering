import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import {machineKpis,machineAlerts,registerMachineDossierRoutes} from "../server/machineDossier.js";
import {pmVisibility} from "../client/src/pmVisibility.js";

const pannes=[
  {id:1,date_debut:"2026-10-01 08:00",downtime:60,statut:"Close",probleme:"Bourrage alu",unite:"U2",machine:"M1"},
  {id:2,date_debut:"2026-11-01 08:00",downtime:120,statut:"Close",probleme:"Bourrage alu",unite:"U2",machine:"M1"},
  {id:3,date_debut:"2026-12-01 08:00",downtime:0,statut:"Open",probleme:"Bourrage alu",unite:"U2",machine:"M1"},
  {id:4,date_debut:"2026-12-05 08:00",downtime:30,statut:"Close",probleme:"x",unite:"U9",machine:"M1"}];
const pms=[{id:1,date_prevue:"2026-11-01",statut:"Réalisée",tolerance_jours:7},{id:2,date_prevue:"2026-12-01",statut:"Planifiée",tolerance_jours:7},{id:3,date_prevue:"2026-12-30",statut:"Planifiée",frequence:"Mensuelle"}];

test("indicateurs machine calculés sur les données réelles",()=>{
  const k=machineKpis(pannes.slice(0,3),pms,"2026-12-16");
  assert.equal(k.pannes,3);assert.equal(k.arret_minutes,180);assert.equal(k.mttr_minutes,90);
  assert.equal(k.wo_ouverts,1);assert.equal(k.pm_dues,2);assert.equal(k.pm_faites,1);assert.equal(k.conformite_pm,50);
  assert.equal(k.pm_en_retard,1);assert.equal(k.prochaine_pm.date,"2026-12-30");assert.equal(k.mois.length,12);
  assert.ok(k.mtbf_heures>700&&k.mtbf_heures<760);
});
test("aucun indicateur inventé sans données",()=>{
  const k=machineKpis([],[],"2026-12-16");
  assert.equal(k.mttr_minutes,null);assert.equal(k.mtbf_heures,null);assert.equal(k.conformite_pm,null);assert.deepEqual(machineAlerts(k,[]),[]);
});
test("route dossier : périmètre machine et unités respectés",async()=>{
  const app=express();
  registerMachineDossierRoutes(app,{requireAuth:(req,res,next)=>{req.user={id:1,role:"technicien",service:"Maintenance"};next();},
    supabaseRequest:async t=>t==="pannes"?pannes:t==="pm_programmees"?[]:[],visibleMachineRows:async()=>[{tag:"M1",unite:"U2"}],allowedUnitsForUser:async()=>["U2"],
    panneInDepartment:()=>true,pmLocationsForUser:(u,s)=>[...s],pmVisibility,isInstrumentation:()=>false,permittedModule:(u,m)=>m!=="pm",todayLocal:()=>"2026-12-16"});
  const server=app.listen(0);const port=server.address().port;
  try{
    const ok=await (await fetch(`http://127.0.0.1:${port}/api/machines/m1/dossier`)).json();
    assert.equal(ok.machine.tag,"M1");assert.equal(ok.pannes.length,3,"la panne d'une unité hors périmètre est exclue");
    assert.equal(ok.droits.pm,false);assert.deepEqual(ok.pm,{prevues:[],realisees:[]});
    const missing=await fetch(`http://127.0.0.1:${port}/api/machines/M2/dossier`);assert.equal(missing.status,404);
  }finally{server.close();}
});
