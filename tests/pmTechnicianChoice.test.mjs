import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createContext,runInContext} from "node:vm";
import * as policy from "../client/src/accessPolicy.js";
import {pmTechnicianChoices} from "../client/src/pmVisibility.js";

const sup={id:"s",nom:"CHEF",prenom:"Unite",role:"superviseur",service:"Maintenance",fonction:"Maintenance Supervisor"};
const tech={id:"t",nom:"TECH",prenom:"Deux",role:"technicien",service:"Maintenance",fonction:"Maintenance Technicien 2"};
const team=[{name:"CHEF Unite",units:["U2"]},{name:"TECH Deux",units:["U2"]},{name:"AUTRE Quatre",units:["U4"]}];

test("Le superviseur choisit parmi les techniciens de la localisation de la PM",()=>{
  assert.deepEqual(pmTechnicianChoices(sup,team,"U2").map(t=>t.name),["CHEF Unite","TECH Deux"]);
  assert.equal(pmTechnicianChoices(tech,team,"U2"),null);
  assert.equal(pmTechnicianChoices({role:"admin"},team,"U2").length,3);
});

const src=readFileSync(new URL("../server/server.js",import.meta.url),"utf8");
const start=src.indexOf('app.post("/api/pm/:id/realiser"');
const route=src.slice(start,src.indexOf("\n});",start)+4);
async function realize(user,technicien){
  let handler;const saved=[];
  const ctx=createContext({console,...policy,crypto:{randomUUID:()=>"u"},app:{post:(p,...h)=>{handler=h.at(-1);}},
    requireAuth:null,requirePermission:()=>null,localTimestamp:()=>"2026-12-30 12:00:00",pmPunctuality:()=>"À l'heure",
    allowedUnitsForUser:async()=>["U2"],notifications:{sweep:async()=>{}},stock:{requestForPM:async()=>[]},machineParts:{},
    remoteEffectifWithUnits:async()=>[{nom:"CHEF",prenom:"Unite",units:["U2"]},{nom:"TECH",prenom:"Deux",units:["U2"]},{nom:"AUTRE",prenom:"Quatre",units:["U4"]}],
    supabaseRequest:async(table,{method="GET",body}={})=>{
      if(table==="machines")return [{tag:"M1",unite:"U2",departement:null}];
      if(table==="pm_realisees"){saved.push(body[0]);return body;}
      return method==="PATCH"?[{id:1}]:[{id:1,machine_tag:"M1",unite:"U2",statut:"Planifiée",service_intervenant:"Maintenance",date_prevue:"2026-12-30"}];
    }});
  runInContext(route,ctx);
  let code=200;const res={status(c){code=c;return res;},json(){return res;}};
  await handler({user,params:{id:"1"},body:{technicien,date_debut:"2026-12-30T08:00",date_fin:"2026-12-30T09:00"}},res);
  return {code,saved};
}
test("L'API enregistre le technicien choisi et refuse les autres localisations",async()=>{
  const ok=await realize(sup,"TECH Deux");
  assert.equal(ok.code,201);assert.equal(ok.saved[0].technicien,"TECH Deux");
  assert.equal((await realize(sup,"AUTRE Quatre")).code,403);
  assert.equal((await realize(tech,"CHEF Unite")).code,403);
});
