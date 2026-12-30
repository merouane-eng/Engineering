import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createContext,runInContext} from "node:vm";
import * as policy from "../client/src/accessPolicy.js";
import {pmNeedsValidation} from "../client/src/pmCalendarModel.js";

const HVAC="Froid et Climatisation OSD",UNIT="CLIMATISATION_OSD__S01";
const base={actif:true,service:HVAC,fonction:"Civil Work Technicien 1",role:"technicien"};
const belati={...base,id:"p-belati",nom:"BELATI",prenom:"Abderrahmane",role:"magasinier"};
const aggab={...base,id:"p-aggab",nom:"AGGAB",prenom:"Test"};
const lead={...base,id:"p-lead",nom:"CHEF",prenom:"Maint",service:"Maintenance",fonction:"Maintenance Supervisor",role:"superviseur"};
const boss={...base,id:"p-admin",nom:"ADMIN",prenom:"Un",service:"Maintenance",role:"admin"};
const staff=[belati,aggab,lead,boss];
const rules=[{scope:"personne",subject:"p-belati",rules:{pm:{view:true,create:true,edit:true},pm_validation:{view:true}}}];
const withPerms=u=>({...u,permissions:policy.resolvePermissions(u,rules)});

const src=readFileSync(new URL("../server/server.js",import.meta.url),"utf8");
const cut=(a,b)=>{const x=src.indexOf(a),y=src.indexOf(b,x+a.length);assert.ok(x>=0&&y>x,a);return src.slice(x,y);};
const machine={tag:"AHU-0030",designation:"AHU",unite:UNIT,departement:HVAC,actif:1};
function server(){
  const db=[],routes={};
  const run=handlers=>async(req,res)=>{for(const h of handlers.slice(1)){let next=false;await h(req,res,()=>{next=true;});if(!next)return;}};
  const ctx=createContext({console,...policy,pmNeedsValidation,crypto:{randomUUID:()=>"u"},app:{post:(p,...h)=>{routes[p]=run(h);}},
    accessManager:{listRules:async()=>rules},requireAuth:null,localTimestamp:()=>"2026-12-30 12:00:00",samePmFrequency:(a,b)=>a===b,
    requireModule:()=>(q,s,n)=>n(),allowedUnitsForUser:async()=>[UNIT],
    requirePermission:(m,a)=>(q,s,n)=>policy.permissionAllowed(q.user,m,a)?n():s.status(403).json({error:"non"}),
    supabaseRequest:async(table,{method="GET",body}={})=>{
      if(table==="effectif")return staff;
      if(table==="machines")return [machine];
      if(table==="pm_realisees")return [{date_fin:"2026-12-30 11:00"}];
      if(method==="POST"){db.push({...body[0],id:1});return [db.at(-1)];}
      if(method==="PATCH"){Object.assign(db[0],body);return [db[0]];}
      return db.filter(r=>r.statut==="Réalisée");
    }});
  runInContext([cut("const normService","\n"),cut("const normPerson","\nfunction"),cut("async function pmResponsables","app.get("),
    cut('app.post("/api/pm",',"// Attribution explicite"),cut('app.post("/api/pm/:id/valider"',"// Activation explicite")].join("\n"),ctx);
  const call=async(path,user,body={})=>{const out={code:200};const res={status(c){out.code=c;return res;},json(b){out.body=b;return res;}};
    await routes[path]({user:withPerms(user),body,params:{id:"1"}},res);return out;};
  return {db,call};
}
const plan=responsable=>({unite:UNIT,machine_tag:"AHU-0030",date_prevue:"2026-12-30",frequence:"MONTHLY",responsable});

test("Droit de valider : responsables d'office, technicien seulement s'il est délégué",()=>{
  assert.equal(withPerms(lead).permissions.pm_validation.view,true);
  assert.equal(withPerms(aggab).permissions.pm_validation.view,false);
  assert.equal(withPerms(belati).permissions.pm_validation.view,true);
  assert.equal(policy.canPlanPM(withPerms(belati)),true);
  assert.equal(policy.canPlanPM(withPerms(aggab)),false);
  assert.equal(policy.isLead(belati),false);
});
test("Le délégué planifie, puis valide la PM de son service",async()=>{
  const {db,call}=server();
  const made=await call("/api/pm",belati,plan("BELATI Abderrahmane"));
  assert.equal(made.code,201,JSON.stringify(made.body));
  assert.equal(db[0].service_intervenant,HVAC);
  db[0].statut="Réalisée";
  assert.equal((await call("/api/pm/:id/valider",aggab)).code,403);
  assert.equal((await call("/api/pm/:id/valider",belati)).code,200);
  assert.equal(db[0].valide_par,"BELATI Abderrahmane");
});
test("Le délégué ne peut pas être valideur d'un autre service ; un non-délégué jamais",async()=>{
  const {call}=server();
  assert.equal((await call("/api/pm",boss,{...plan("BELATI Abderrahmane"),service_intervenant:"Maintenance"})).code,400);
  assert.equal((await call("/api/pm",boss,{...plan("BELATI Abderrahmane"),service_intervenant:HVAC})).code,201);
  assert.equal((await call("/api/pm",belati,plan("AGGAB Test"))).code,400);
  assert.equal((await call("/api/pm",boss,{...plan("CHEF Maint"),service_intervenant:"Maintenance"})).code,201);
});
