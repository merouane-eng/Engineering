import test from "node:test";
import assert from "node:assert/strict";
import {makeXlsx,readXlsx} from "../server/excel.js";
import {registerExcelRoutes} from "../server/bulkExcel.js";
import {pmMoment,PM_FIELDS} from "../server/pmExcel.js";

function harness(){
  const routes={},app={get:(p,...h)=>{routes["GET "+p]=h;},post:(p,...h)=>{routes["POST "+p]=h;}};
  const data={
    machines:[{tag:"M-1",designation:"Moteur",unite:"U4"},{tag:"M-2",designation:"Étuve",unite:"QC__S01"}],
    effectif:[{id:"a",role:"admin",actif:true}],
    pm_programmees:[
      {id:1,machine_tag:"M-1",unite:"U4",date_prevue:"2026-11-01",frequence:"MONTHLY",tolerance_jours:7,statut:"Planifiée",service_intervenant:"Maintenance",responsable:"CHEF Ali"},
      {id:2,machine_tag:"M-1",unite:"U4",date_prevue:"2026-12-02",frequence:"MONTHLY",tolerance_jours:7,statut:"Réalisée",service_intervenant:"Maintenance",valide_par:"CHEF Ali",date_validation:"2026-12-04 10:00:00"},
      // Machine déplacée depuis, sans service : cas réel des PM historiques.
      {id:3,machine_tag:"M-2",unite:"U4",date_prevue:"2026-05-02",frequence:"QUARTERLY",tolerance_jours:7,statut:"Réalisée",service_intervenant:null}],
    pm_realisees:[
      {id:20,id_pm_prog:2,date_debut:"2026-12-02 09:00",date_fin:"2026-12-02 10:30",downtime:90,technicien:"TECH Sam",ponctualite:"À l'heure",commentaire:"Joint changé",statut:"Réalisée"},
      {id:21,id_pm_prog:3,date_debut:"2026-05-03",date_fin:"2026-05-03",downtime:0,technicien:"FAE",ponctualite:"À l'heure",commentaire:"",statut:"Réalisée"}]
  };
  let next=100;const fail={table:null};
  const request=async(table,{method="GET",query="",body}={})=>{
    const id=query.match(/[?&]id=eq\.([^&]+)/)?.[1],statut=query.match(/statut=eq\.([^&]+)/)?.[1];
    const match=r=>(!id||String(r.id)===id)&&(!statut||r.statut===decodeURIComponent(statut));
    if(method==="GET")return data[table].filter(match);
    if(fail.table===table&&method===fail.method)throw new Error("panne simulée");
    if(method==="POST"){const rows=body.map(r=>({...r,id:next++}));data[table].push(...rows);return rows;}
    if(method==="PATCH"){const rows=data[table].filter(match);rows.forEach(r=>Object.assign(r,body));return rows;}
    data[table]=data[table].filter(r=>!match(r));return [];
  };
  registerExcelRoutes(app,{requireAuth:(q,s,n)=>n(),supabaseRequest:request,remoteEffectifWithUnits:async()=>[],localTimestamp:()=>"2026-12-22 09:00:00"});
  const run=async(method,action,body={},module="pm")=>{
    const res={statusCode:200,set(){return this;},status(v){this.statusCode=v;return this;},json(v){this.body=v;return this;},send(v){this.binary=v;return this;}};
    for(const h of routes[method+" /api/excel/:module/:action"]){let ok=false;await h({user:{role:"admin",id:"a"},params:{module,action},body},res,()=>{ok=true;});if(!ok)break;}
    return res;
  };
  const importFile=async(columns,rows)=>{
    const file=makeXlsx(columns,rows).toString("base64"),preview=await run("POST","preview",{file});
    if(preview.statusCode!==200||preview.body.errors.length)return {preview:preview.body};
    return {preview:preview.body,result:(await run("POST","import",{file,hash:preview.body.hash})).body};
  };
  return {data,run,importFile,fail};
}
const clone=x=>JSON.parse(JSON.stringify(x));

test("Export PM : prévues et réalisées, technicien, vérificateur, commentaire ; ancien module accepté",async()=>{
  const h=harness();
  for(const module of ["pm","pm_planification"]){
    const rows=readXlsx((await h.run("GET","export",{},module)).binary),col=name=>rows[0].indexOf(name);
    assert.equal(rows.length,4);
    const done=rows.find(r=>r[col("date_prevue")]==="2026-12-02");
    assert.equal(done[col("date_debut_realisation")],"2026-12-02 09:00");
    assert.equal(done[col("technicien")],"TECH Sam");
    assert.equal(done[col("verificateur")],"CHEF Ali");
    assert.equal(done[col("commentaire_realisation")],"Joint changé");
  }
});
test("Le fichier exporté se réimporte tel quel, sur la même base et sur une base vide",async()=>{
  const h=harness(),before=clone(h.data);
  const file=(await h.run("GET","export")).binary.toString("base64");
  let p=(await h.run("POST","preview",{file})).body;
  assert.deepEqual([p.creations,p.updates,p.duplicates,p.errors],[0,0,3,[]]);
  h.data.pm_programmees=[];h.data.pm_realisees=[];
  p=(await h.run("POST","preview",{file})).body;
  assert.deepEqual([p.creations,p.errors],[3,[]]);
  const r=(await h.run("POST","import",{file,hash:p.hash})).body;
  assert.equal(r.imported,3);
  for(const old of before.pm_programmees){
    const now=h.data.pm_programmees.find(x=>x.date_prevue===old.date_prevue);
    for(const key of ["machine_tag","unite","statut","frequence","service_intervenant","valide_par","date_validation","responsable"])
      assert.equal(String(now[key]??"").slice(0,16),String(old[key]??"").slice(0,16),key);
    const a=before.pm_realisees.find(x=>x.id_pm_prog===old.id),b=h.data.pm_realisees.find(x=>x.id_pm_prog===now.id);
    assert.equal(Boolean(a),Boolean(b));
    if(a)for(const key of ["date_debut","date_fin","downtime","technicien","ponctualite","commentaire"])assert.equal(b[key],a[key],key);
  }
});
const PLANNING=["/","Name of equipment","Equipment ID","Task List Number","Frequency","Plan Date","Start Date & Time","End Date & Time","Done By","COMMENT"];
test("Planning du mois passé : titre au-dessus, dates Excel, fréquence avec tolérance",async()=>{
  const h=harness();
  const {preview,result}=await h.importFile(["PLANNING NOVEMBRE"],[PLANNING,
    [1,"MOTEUR","M-1","FRM","MONTHLY-/+7","46327","46331.9375","46331.993055555555","TECH Sam ","aiguille cassée"],
    [2,"ETUVE","M-2","FRM","QUARTELY-/+7","46336","46344.5","46344.52","TECH Sam","NA"]]);
  assert.deepEqual(preview.errors,[]);
  assert.deepEqual([preview.creations,preview.updates],[1,1]);
  assert.deepEqual([result.imported,result.updated,result.errors],[1,1,[]]);
  const first=h.data.pm_realisees.find(r=>r.id_pm_prog===1);
  assert.deepEqual([first.date_debut,first.date_fin,first.downtime,first.commentaire],["2026-11-05 22:30","2026-11-05 23:50",80,"aiguille cassée"]);
  assert.equal(h.data.pm_programmees[0].statut,"Réalisée");
  assert.equal(h.data.pm_programmees[0].responsable,"CHEF Ali");
  const second=h.data.pm_programmees.at(-1);
  assert.deepEqual([second.unite,second.frequence,second.tolerance_jours,second.validation_requise],["QC__S01","QUARTERLY",7,false]);
  assert.equal(h.data.pm_realisees.at(-1).ponctualite,"En retard");
});
test("Erreurs claires, avec le vrai numéro de ligne Excel, sans écriture",async()=>{
  const h=harness(),before=clone(h.data);
  const base=["M-1","Mensuelle","2026-11-10"],cols=["machine_tag","frequence","date_prevue","statut","date_debut_realisation","date_fin_realisation","technicien","verificateur","unite"];
  const cases=[[["INCONNU","Mensuelle","2026-11-10","Réalisée","2026-11-10","","T","",""],/Machine inconnue/],
    [[...base,"Réalisée","","","T","",""],/date de réalisation obligatoire/],
    [[...base,"Réalisée","2026-11-10","","","",""],/technicien obligatoire/],
    [[...base,"Réalisée","2026-11-12 10:00","2026-11-12 09:00","T","",""],/antérieure/],
    [[...base,"Planifiée","2026-11-12","","T","",""],/incompatible/],
    [[...base,"Planifiée","","","","",""],/Service intervenant obligatoire/],
    [[...base,"Réalisée","2026-12-02","","T","CHEF Ali",""],/Date de vérification obligatoire/],
    [[...base,"Planifiée","","","","","U1"],/Localisation incohérente/]];
  for(const [row,expected] of cases){
    const {preview}=await h.importFile(["Titre"],[cols,row]);
    assert.equal(preview.errors[0]?.line,3);
    assert.match(preview.errors[0].message,expected);
  }
  assert.deepEqual(h.data,before);
});
test("Une PM déjà réalisée n'est jamais modifiée",async()=>{
  const h=harness(),before=clone(h.data);
  const {preview}=await h.importFile(["machine_tag","frequence","date_prevue","date_debut_realisation","technicien"],[["M-1","monthly","02/12/2026","03/12/2026","AUTRE"]]);
  assert.equal(preview.duplicates,1);assert.deepEqual(h.data,before);
});
test("Échec à mi-chemin : aucune PM ni réalisation incomplète ne reste",async()=>{
  for(const [table,method,date] of [["pm_realisees","POST","2026-11-10"],["pm_programmees","PATCH","2026-11-01"]]){
    const h=harness(),before=clone(h.data);h.fail.table=table;h.fail.method=method;
    const {result}=await h.importFile(["machine_tag","frequence","date_prevue","date_debut_realisation","technicien"],[["M-1","MONTHLY",date,date,"T"]]);
    assert.equal(result.errors.length,1);assert.deepEqual(h.data,before);
  }
});
test("Plus de 1 000 PM : export complet réimportable, limite à 5 000",async()=>{
  const h=harness(),cols=["machine_tag","frequence","date_prevue","date_debut_realisation","technicien"];
  const day=i=>new Date(Date.UTC(2000,0,1+i)).toISOString().slice(0,10),rows=n=>Array.from({length:n},(_,i)=>["M-1","Mensuelle",day(i),day(i),"T"]);
  assert.equal((await h.importFile(cols,rows(1500))).preview.creations,1500);
  assert.match((await h.importFile(cols,rows(5001))).preview.error,/Maximum 5000 lignes/);
});
test("Dates PM : formats acceptés",()=>{
  assert.equal(pmMoment("15/11/2026 14:30"),"2026-11-15 14:30");
  assert.equal(pmMoment("4/19/2026"),"2026-04-19");
  assert.equal(pmMoment("2026-12-04 10:00:00"),"2026-12-04 10:00");
  assert.throws(()=>pmMoment("31/02/2026"),/inexistant/);
  assert.ok(PM_FIELDS.includes("verificateur"));
});
