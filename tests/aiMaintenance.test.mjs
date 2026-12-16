// AI Maintenance Intelligence : dictionnaire, moteurs statistiques, accès Admin/Admin2, paramètres et clé API.
import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import {analysePanne,conceptsOf} from "../server/ai/text.js";
import {prepare,applyFilters,repeatedFailures,riskAssessment,buildIndex,search,rootCause} from "../server/ai/engines.js";
import {sanitizeConfig,mergeConfig,encryptKey,decryptKey,maskKey,resolveCredentials,estimateCost,callStructured,estimateNeurons,aiErrorMessage} from "../server/ai/llm.js";
import {registerAiRoutes,isAiAdmin,DEFAULT_AI_ADMIN_IDS} from "../server/ai/routes.js";

const TODAY="2026-12-16";
const ADMIN={id:DEFAULT_AI_ADMIN_IDS[0],supabase_id:DEFAULT_AI_ADMIN_IDS[0],role:"admin",actif:true,nom:"RACHEDI",prenom:"Merouane"};
const ADMIN2={id:DEFAULT_AI_ADMIN_IDS[1],supabase_id:DEFAULT_AI_ADMIN_IDS[1],role:"admin",actif:true,nom:"GOUNANI",prenom:"Messaoud"};
const OTHER_ADMIN={id:"11111111-2222-3333-4444-555555555555",role:"admin",actif:true};
const TECH={id:DEFAULT_AI_ADMIN_IDS[0],role:"technicien",actif:true};

function raw(){
  const pannes=[];let id=1;
  const add=(date,machine,probleme,commentaire,downtime=60)=>pannes.push({id:id++,wo:String(5000+id),date_panne:date,machine,unite:"U4",probleme,commentaire,downtime,statut:"Clos",technicien:"T1"});
  // 4 pannes de roulement sur la même machine (répétitives) + 1 panne différente.
  add("2026-09-02","M1","Bruit roulement moteur","Remplacement roulement");
  add("2026-10-05","M1","Roulement bruyant côté moteur","Graissage roulement");
  add("2026-11-03","M1","Bruit anormal roulement","Remplacement roulement");
  add("2026-12-01","M1","Roulement HS vibration","Remplacement roulement",120);
  add("2026-11-20","M1","Capteur de présence défectueux","Remplacement capteur");
  // Machine avec une seule panne : données insuffisantes.
  add("2026-11-10","M2","Fuite vanne","Serrage");
  return {pannes,machines:[{tag:"M1",designation:"Remplisseuse",unite:"U4"},{tag:"M2",designation:"Autoclave",unite:"U4"}],
    operating:[{machine:"M1",date_jour:"2026-11-01",heures_marche:500,heures_planifiees:600,heures_arret:10}],pm:[],pmReal:[],parts:[],critical:[{machine_tag:"M1"}]};
}

test("dictionnaire : composants et symptômes reconnus, sans confondre des pannes différentes",()=>{
  const a=analysePanne({probleme:"Bruit roulement moteur",commentaire:"Remplacement roulement"});
  assert.equal(a.category,"roulement");
  assert.ok(a.symptoms.includes("bruit_vibration"));
  assert.notEqual(analysePanne({probleme:"Fuite vanne",commentaire:""}).category,"roulement");
  assert.ok(conceptsOf("capteur de présence").includes("capteur"));
});

test("pannes répétitives : regroupe les 4 pannes de roulement, pas la panne capteur",()=>{
  const data=prepare(raw());
  const sel=applyFilters(data,{});
  const r=repeatedFailures(data,sel.pannes,{minOccurrences:3,lang:"fr",today:TODAY});
  assert.equal(r.clusters.length,1);
  const c=r.clusters[0];
  assert.equal(c.machine,"M1");assert.equal(c.occurrences,4);
  assert.ok(["LOW","MEDIUM","HIGH","CRITICAL"].includes(c.criticite));
});

test("causes racines : hypothèses classées, jamais présentées comme confirmées",()=>{
  const data=prepare(raw());
  const items=data.pannes.filter(p=>p.machine==="M1"&&p.a.category==="roulement");
  const rca=rootCause(data,items,{lang:"fr",today:TODAY});
  assert.ok(rca.hypotheses.length>=1);
  assert.ok(rca.hypotheses.every((h,i)=>h.rang===i+1));
  assert.ok(rca.hypotheses.every(h=>h.statut!=="confirmee"));
});

test("risque : DONNÉES INSUFFISANTES sous 3 pannes, aucune date de panne prédite",()=>{
  const data=prepare(raw());
  const r=riskAssessment(data,{today:TODAY,lang:"fr"});
  const m2=r.machines.find(x=>x.machine==="M2");
  assert.equal(m2.niveau,"INSUFFICIENT_DATA");assert.equal(m2.score,null);
  const m1=r.machines.find(x=>x.machine==="M1");
  assert.ok(["LOW","MEDIUM","HIGH","CRITICAL"].includes(m1.niveau));
  assert.ok(!JSON.stringify(r).match(/date_panne_prevue|prochaine_panne/));
});

test("recherche historique : par sens (concept) et par numéro de WO",()=>{
  const data=prepare(raw());const index=buildIndex(data);
  const byMeaning=search(index,"vibration palier",{},{});
  assert.ok(byMeaning.resultats.some(x=>x.machine==="M1"));
  const wo=data.pannes[0].wo;
  const byWo=search(index,wo,{},{});
  assert.equal(byWo.resultats[0]?.ref,wo);assert.equal(byWo.resultats[0]?.type,"WO");
});

test("accès : seuls Admin et Admin2 (rôle admin + identifiant) sont autorisés",()=>{
  assert.equal(isAiAdmin(ADMIN),true);
  assert.equal(isAiAdmin(ADMIN2),true);
  assert.equal(isAiAdmin(OTHER_ADMIN),false);
  assert.equal(isAiAdmin(TECH),false,"bon identifiant mais rôle technicien");
  assert.equal(isAiAdmin({...ADMIN,actif:false}),false);
  assert.equal(isAiAdmin(null),false);
});

test("paramètres : valeurs bornées, clé chiffrée et masquée",()=>{
  const c=sanitizeConfig({fournisseur:"evil",effort:"ultra",modele:"claude-opus-5-5;drop",limites:{requetesJour:-5,coutMoisUsd:1e9,maxSources:1}},mergeConfig({}));
  assert.equal(c.fournisseur,"cloudflare","gratuit par défaut");assert.equal(c.effort,"medium");
  assert.equal(c.modele,"claude-opus-5-5drop");
  assert.equal(c.limites.requetesJour,0);assert.equal(c.limites.coutMoisUsd,10000);assert.equal(c.limites.maxSources,5);
  const key="sk-ant-api03-ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const blob=encryptKey(key);
  assert.ok(!blob.includes(key));assert.equal(decryptKey(blob),key);
  const [iv,tag,ct]=blob.split(".");const flip=x=>(x[0]==="A"?"B":"A")+x.slice(1);
  assert.equal(decryptKey([iv,flip(tag),ct].join(".")),"","étiquette modifiée : refus");
  assert.equal(decryptKey([iv,tag,flip(ct)].join(".")),"","chiffré modifié : refus");
  const masked=maskKey(key);assert.ok(!masked.includes(key.slice(8,-4)));
  const saved={ANTHROPIC_API_KEY:process.env.ANTHROPIC_API_KEY,AI_API_KEY:process.env.AI_API_KEY};
  delete process.env.ANTHROPIC_API_KEY;delete process.env.AI_API_KEY;
  try{
    assert.equal(resolveCredentials(mergeConfig({}),null).configured,false);
    const r=resolveCredentials(mergeConfig({fournisseur:"anthropic"}),{fournisseur:"anthropic",chiffre:blob});
    assert.equal(r.configured,true);assert.equal(r.model,"claude-opus-5-5");assert.equal(r.source,"parametres");
  }finally{for(const [k,v] of Object.entries(saved))if(v!==undefined)process.env[k]=v;}
  assert.equal(estimateCost(mergeConfig({}),"claude-opus-5-5",1e6,1e6),24);
});

// --- Routes : 404 pour tout compte non autorisé, 401 sans session.
function app(){
  const a=express();a.use(express.json());
  const requireAuth=(req,res,next)=>{const who=req.get("x-test-user");const map={admin:ADMIN,admin2:ADMIN2,other:OTHER_ADMIN,tech:TECH};
    if(!map[who])return res.status(401).json({error:"Session expirée"});req.user={...map[who]};next();};
  const writes=[];
  const supabaseRequest=async(table,{method="GET",body}={})=>{if(method!=="GET")writes.push({table,method,body});return [];};
  registerAiRoutes(a,{requireAuth,supabaseRequest,supabaseReadAll:async()=>[],today:()=>TODAY});
  return {a,writes};
}
async function call(a,path,user,options={}){
  const server=a.listen(0);await new Promise(r=>server.once("listening",r));
  try{const res=await fetch("http://127.0.0.1:"+server.address().port+path,{...options,headers:{"content-type":"application/json",...(user?{"x-test-user":user}:{})}});
    return {status:res.status,body:await res.json().catch(()=>null)};}
  finally{server.close();}
}

test("routes : 401 sans session, 404 pour les autres comptes, accès pour Admin et Admin2",async()=>{
  const {a,writes}=app();
  assert.equal((await call(a,"/api/ai/status")).status,401);
  for(const who of ["other","tech"]){
    assert.equal((await call(a,"/api/ai/status",who)).status,404,who);
    assert.equal((await call(a,"/api/ai/parametres",who)).status,404,who);
    assert.equal((await call(a,"/api/ai/parametres/cle",who,{method:"PUT",body:JSON.stringify({fournisseur:"anthropic",cle:"x".repeat(30)})})).status,404,who);
    assert.deepEqual((await call(a,"/api/ai/access",who)).body,{allowed:false,copilot:false});
  }
  assert.equal(writes.length,0,"aucune écriture pour un compte refusé");
  for(const who of ["admin","admin2"]){
    assert.deepEqual((await call(a,"/api/ai/access",who)).body,{allowed:true,copilot:true});
    const p=await call(a,"/api/ai/parametres",who);
    assert.equal(p.status,200);assert.equal(typeof p.body.cle.presente,"boolean");
    assert.ok(!("chiffre" in p.body.cle),"la clé chiffrée n'est jamais renvoyée");
  }
  const st=await call(a,"/api/ai/status","admin");
  assert.equal(st.status,200);
});

test("routes : la clé enregistrée n'est renvoyée que masquée",async()=>{
  const {a,writes}=app();
  const key="sk-ant-api03-"+"Z".repeat(40);
  const r=await call(a,"/api/ai/parametres/cle","admin",{method:"PUT",body:JSON.stringify({fournisseur:"anthropic",cle:key})});
  assert.equal(r.status,200);assert.ok(!JSON.stringify(r.body).includes(key));
  const w=writes.find(x=>x.table==="ai_parametres");
  assert.ok(w&&!JSON.stringify(w.body).includes(key),"la clé est stockée chiffrée");
  assert.equal((await call(a,"/api/ai/parametres/cle","admin",{method:"PUT",body:JSON.stringify({fournisseur:"anthropic",cle:"court"})})).status,400);
});

test("routes : tous les moteurs répondent sur des données réelles simulées, sans clé API",async()=>{
  const saved={ANTHROPIC_API_KEY:process.env.ANTHROPIC_API_KEY,AI_API_KEY:process.env.AI_API_KEY};
  delete process.env.ANTHROPIC_API_KEY;delete process.env.AI_API_KEY;
  const r=raw();const tables={pannes:r.pannes,machines:r.machines,operating_time:r.operating.map((o,i)=>({id:i+1,...o})),pm_programmees:[],pm_realisees:[],pieces_historique:[]};
  const a=express();a.use(express.json());
  const requireAuth=(req,res,next)=>{req.user={...ADMIN};next();};
  const supabaseRequest=async(table,{method="GET",body}={})=>{
    if(table==="operating_machines_critiques")return r.critical;
    if(table==="pannes"&&method==="GET")return r.pannes.slice(0,1);
    if(method==="POST"&&table==="ai_analyses")return [{id:1,...body}];
    return [];};
  registerAiRoutes(a,{requireAuth,supabaseRequest,supabaseReadAll:async t=>tables[t]||[],today:()=>TODAY});
  try{
    for(const path of ["/api/ai/status","/api/ai/filtres","/api/ai/dashboard","/api/ai/repetitives","/api/ai/causes?machine=M1","/api/ai/risque","/api/ai/recherche?q=roulement","/api/ai/usage","/api/ai/analyses","/api/ai/recommandations","/api/ai/journal"]){
      const res=await call(a,path,"admin");assert.equal(res.status,200,path+" "+JSON.stringify(res.body).slice(0,200));
    }
    const st=await call(a,"/api/ai/status","admin");assert.equal(st.body.moteur.configure,false);
    const rep=await call(a,"/api/ai/repetitives","admin");assert.equal(rep.body.clusters.length,1);
    // Sans clé : l'assistant répond avec les données vérifiées et signale « non configuré ».
    const as=await call(a,"/api/ai/assistant","admin",{method:"POST",body:JSON.stringify({question:"Quelles sont les pannes répétitives de M1 ?"})});
    assert.equal(as.status,200,JSON.stringify(as.body).slice(0,300));
    const ia=await call(a,"/api/ai/causes/ia","admin",{method:"POST",body:JSON.stringify({machine:"M1"})});
    assert.ok([200,400,409,503].includes(ia.status));assert.match(JSON.stringify(ia.body),/configur/i);
    for(const type of ["mensuel","repetitives","fiabilite","causes","risque","actions","pieces","unites"]){
      const rp=await call(a,"/api/ai/rapport","admin",{method:"POST",body:JSON.stringify({type,start:"2026-09-01",end:"2026-12-16"})});
      assert.equal(rp.status,200,type+" "+JSON.stringify(rp.body).slice(0,200));assert.ok(rp.body.report||rp.body.sections||rp.body.titre);
    }
  }finally{for(const [k,v] of Object.entries(saved))if(v!==undefined)process.env[k]=v;}
});

test("Cloudflare Workers AI : appel gratuit, JSON, quota et clé masquée",async()=>{
  const account="0123456789abcdef0123456789abcdef",token="cf_"+"t".repeat(37);
  const saved={id:process.env.CLOUDFLARE_ACCOUNT_ID,tk:process.env.CLOUDFLARE_AI_TOKEN};delete process.env.CLOUDFLARE_ACCOUNT_ID;delete process.env.CLOUDFLARE_AI_TOKEN;
  const creds=resolveCredentials(mergeConfig({modele:"claude-opus-5-5"}),{fournisseur:"cloudflare",chiffre:encryptKey(account+":"+token)});
  assert.equal(creds.configured,true);assert.equal(creds.model,"@cf/meta/llama-3.3-70b-instruct-fp8-fast","un modèle Claude est ignoré avec Cloudflare");
  const realFetch=globalThis.fetch;let seen;
  try{
    globalThis.fetch=async(url,opt)=>{seen={url,opt};return new Response(JSON.stringify({success:true,result:{response:{ok:true},usage:{prompt_tokens:6000,completion_tokens:1500}}}),{status:200});};
    const out=await callStructured(creds,mergeConfig({}),{system:"s",messages:[{role:"user",content:"q"}],schema:{type:"object"}});
    assert.deepEqual(out.json,{ok:true});assert.equal(out.usage.in,6000);
    assert.equal(seen.url,`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/@cf/meta/llama-3.3-70b-instruct-fp8-fast`);
    assert.equal(seen.opt.headers.Authorization,"Bearer "+token);
    const body=JSON.parse(seen.opt.body);assert.equal(body.response_format.type,"json_schema");assert.ok(body.max_tokens<=4096);
    globalThis.fetch=async()=>new Response(JSON.stringify({success:false,errors:[{code:4006,message:"you have used up your daily free allocation of 10,000 neurons"}]}),{status:429});
    await assert.rejects(callStructured(creds,mergeConfig({}),{system:"s",messages:[],schema:{type:"object"}}),/Quota gratuit Cloudflare/);
  }finally{globalThis.fetch=realFetch;if(saved.id)process.env.CLOUDFLARE_ACCOUNT_ID=saved.id;if(saved.tk)process.env.CLOUDFLARE_AI_TOKEN=saved.tk;}
  assert.equal(estimateNeurons("@cf/meta/llama-3.3-70b-instruct-fp8-fast",6000,1500),468);
  assert.ok(!aiErrorMessage(new Error("bad "+account+":"+token)).includes(token));
});
