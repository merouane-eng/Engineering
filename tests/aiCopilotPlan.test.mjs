// Copilot : plan d'action concret (réparations qui ont tenu), suivi « toujours en panne », classement, IA encadrée.
import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import {prepare,buildIndex} from "../server/ai/engines.js";
import {buildEvidence,deterministicAnswer,validateAnswer,validationContext} from "../server/ai/evidence.js";
import {asksRanking,ranking} from "../server/ai/plan.js";
import {stillBroken} from "../server/ai/copilot.js";
import {manualSteps,manualGroups} from "../server/ai/manuals.js";
import {registerAiRoutes,DEFAULT_AI_ADMIN_IDS} from "../server/ai/routes.js";

const TODAY="2026-12-29";
const machines=[
  {tag:"DSM-0001",designation:"Date stamp machine",marque:"VIDEOJET",modele:"1220",unite:"U3-2"},
  {tag:"TFM-0001",designation:"Tube filling machine",marque:"Marchesini",modele:"X",unite:"U3-2"},
  {tag:"BLS-0001",designation:"Blister machine",unite:"U4"}];
let id=100;const pannes=[];
const add=(date_panne,machine,unite,probleme,commentaire,downtime=60)=>pannes.push({id:++id,wo:String(8000+id),date_panne,machine,unite,probleme,commentaire,downtime,statut:"Close",technicien:"T"});
add("2026-06-28","TFM-0001","U3-2","Problème de la date (videojet)","Réglage et calibration de jet d'encre",180);
add("2026-09-18","TFM-0001","U3-2","Problème au niveau du dateur","Nettoyage de la tête d'impression",30);
for(const d of ["2026-08-01","2026-08-12","2026-08-25","2026-11-20","2026-12-01","2026-12-14"])add(d,"BLS-0001","U4","Chaîne cassée","Changement de la chaîne",90);
const raw={machines,pannes,operating:[],pm:[],pmReal:[],parts:[],critical:[]};
const data=prepare(raw),index=buildIndex(data);
const answer=(text,{lang="fr",memory={},suivi}={})=>{const ev=buildEvidence(data,index,{text,memory,today:TODAY,lang,suivi});return {ev,a:validateAnswer(deterministicAnswer(ev,{lang,safety:"SEC"}),validationContext(data,ev,{lang,safety:"SEC"}))};};

test("la marque suffit à trouver la machine ; sans symptôme, des choix sont proposés",()=>{
  const {ev,a}=answer("J'ai un problème a videojet");
  assert.equal(ev.equipement.machine,"DSM-0001");assert.equal(ev.flou,true);assert.ok(ev.choix.length>=2);
  assert.ok(!/insuffisantes/i.test(a.reponse));
});
test("plan d'action : contrôle, réparation réelle qui a tenu avec son WO, essai",()=>{
  const {a}=answer("DSM-0001 : la date est mal imprimée");
  const types=a.plan.etapes.map(e=>e.type);
  assert.equal(types[0],"controle");assert.ok(types.includes("essai"));
  const rep=a.plan.etapes.find(e=>e.type==="reparation"&&e.statut==="historique");
  assert.ok(rep);assert.match(rep.sources[0],/^WO-/);assert.match(rep.detail,/tenu/);
});
test("une réparation qui revient toujours est signalée, pas recommandée comme solution",()=>{
  const {a}=answer("BLS-0001 chaîne cassée");
  assert.ok(a.plan.constats.some(c=>c.ton==="warn"&&/fond/.test(c.texte)));
  assert.ok(!a.plan.etapes.some(e=>e.statut==="historique"&&/Changement de la chaîne/.test(e.action)));
});
test("question en anglais : le plan n'est pas en français",()=>{
  const {a}=answer("DSM-0001 the date printing is not readable",{lang:"en"});
  const own=a.plan.etapes.filter(e=>e.statut==="regle_art").map(e=>[e.action,e.detail,e.attendu].join(" ")).join(" ")+a.reponse+a.plan.si_echec;
  assert.ok(!/\b(Contrôler|Vérifier|réparation|Commencez|défaut|cause suivante)\b/i.test(own),own);
});
test("« toujours en panne » : reconnu, et la cause déjà essayée ne revient pas en tête",()=>{
  for(const x of ["Toujours en panne après ces étapes.","ça n'a pas marché","still down after these steps","it didn't work","mazal"])assert.ok(stillBroken(x),x);
  assert.ok(!stillBroken("la chaîne casse"));
  const first=answer("BLS-0001 chaîne cassée").ev.hypotheses[0].cause;
  const next=answer("Toujours en panne après ces étapes.",{suivi:true,memory:{machine:"BLS-0001",symptomes:["Chaîne"],rejetees:[first]}});
  assert.equal(next.ev.equipement.machine,"BLS-0001");assert.ok(!next.ev.hypotheses.some(h=>h.cause===first));
});
test("classement des pannes répétitives",()=>{
  assert.ok(asksRanking("Quelles pannes se répètent dans mon unité ?"));assert.ok(!asksRanking("BLS-0001 chaîne cassée"));
  const r=ranking(data,{today:TODAY,lang:"fr"});
  assert.equal(r[0].machine,"BLS-0001");assert.equal(r[0].fois,6);assert.equal(r[0].arret_h,9);
});
test("manuel : seules les phrases d'action qui concernent la question deviennent des étapes",()=>{
  const steps=manualSteps("7-4 Dépannage\nVous devez vérifier les dépôts d'encre sur la tête d'impression. Consulter le chapitre 6.\nManuel de Videojet 1220",manualGroups({text:"impression floue",concepts:["impression"]}));
  const list=steps.map(s=>s.texte||s);assert.ok(list.some(x=>/^Vérifier les dépôts d'encre/.test(x)),JSON.stringify(steps));
  assert.ok(!list.some(x=>/^Manuel de/.test(x)));
});

// ------------------------------------------------------------------ route
function app(){
  const db={ai_conversations:[],ai_messages:[],ai_connaissances:[],ai_usage:[],ai_parametres:[]};let seq=1;
  const ADMIN={id:DEFAULT_AI_ADMIN_IDS[0],supabase_id:DEFAULT_AI_ADMIN_IDS[0],role:"admin",actif:true,nom:"A",prenom:"B"};
  const a=express();a.use(express.json());
  const supabaseRequest=async(table,{method="GET",body,query=""}={})=>{
    if(!db[table])return [];
    if(method==="POST"){const rows=(Array.isArray(body)?body:[body]).map(x=>({id:seq++,cree_le:new Date().toISOString(),...x}));db[table].push(...rows);return rows;}
    if(method==="PATCH"){const n=Number((query.match(/id=eq\.(\d+)/)||[])[1]);const row=db[table].find(x=>x.id===n);if(row)Object.assign(row,body);return row?[row]:[];}
    const n=(query.match(/[?&]id=eq\.(\d+)/)||[])[1],c=(query.match(/conversation_id=eq\.(\d+)/)||[])[1],k=(query.match(/[?&]cle=eq\.([^&]+)/)||[])[1];
    return db[table].filter(x=>(!n||x.id===Number(n))&&(!c||x.conversation_id===Number(c))&&(!k||x.cle===k));
  };
  const tables={pannes,machines,operating_time:[],pm_programmees:[],pm_realisees:[],pieces_historique:[]};
  registerAiRoutes(a,{requireAuth:(req,res,next)=>{req.user={...ADMIN};next();},supabaseRequest,supabaseReadAll:async t=>tables[t]||[],today:()=>TODAY,
    scope:{permissionAllowed:()=>true,allowedUnitsForUser:async()=>[],visibleMachineRows:async()=>machines,panneInDepartment:()=>true,isLead:()=>true}});
  return {a,db};
}
async function chat(a,message,conversation_id){
  const server=a.listen(0);await new Promise(r=>server.once("listening",r));const real=globalThis.fetch;
  try{const r=await REAL("http://127.0.0.1:"+server.address().port+"/api/ai/copilot/chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({message,conversation_id})});const b=await r.json();assert.equal(r.status,200,JSON.stringify(b));return b;}finally{server.close();}
}
const REAL=globalThis.fetch;
const ENV=["ANTHROPIC_API_KEY","CLOUDFLARE_AI_TOKEN","CLOUDFLARE_ACCOUNT_ID"];
async function withEnv(values,fn){const saved=ENV.map(k=>process.env[k]);ENV.forEach(k=>delete process.env[k]);Object.assign(process.env,values);try{return await fn();}finally{globalThis.fetch=REAL;ENV.forEach((k,i)=>{if(saved[i]===undefined)delete process.env[k];else process.env[k]=saved[i];});}}

test("chat sans IA : accueil, classement, diagnostic puis « toujours en panne » change de cause",()=>withEnv({},async()=>{
  const {a}=app();
  assert.equal((await chat(a,"Bonjour")).mode,"accueil");
  const c=await chat(a,"Quelles pannes se répètent ?");assert.equal(c.mode,"classement");assert.equal(c.reponse.classement[0].machine,"BLS-0001");
  const one=await chat(a,"BLS-0001 chaîne cassée");assert.equal(one.mode,"donnees");assert.ok(one.reponse.plan.etapes.length>=3);
  assert.ok(one.reponse.memoire.derniere_cause);
  const two=await chat(a,"Toujours en panne après ces étapes.",one.conversation_id);
  assert.deepEqual(two.reponse.memoire.rejetees,[one.reponse.memoire.derniere_cause]);
  assert.notEqual(two.reponse.causes_possibles[0]?.cause,one.reponse.causes_possibles[0].cause);
}));
test("chat avec IA : le texte du modèle est gardé, l'inventé est retiré et la réparation réelle reste dans le plan",()=>withEnv({CLOUDFLARE_ACCOUNT_ID:"0".repeat(32),CLOUDFLARE_AI_TOKEN:"jeton-de-test-0123456789"},async()=>{
  const {a}=app();let sent="";
  globalThis.fetch=async(url,opt)=>{sent=String(opt.body);return new Response(JSON.stringify({success:true,result:{response:{
    reponse:"Le réglage du jet est la piste la plus probable. Voir aussi WO-9999.",analyse:"La date illisible vient de la tête.",
    causes_possibles:[{cause:"Tête d'impression encrassée",confiance:"elevee",pourquoi:"date illisible",preuves:[],verification:"Regarder la tête"}],
    etapes:[{type:"controle",action:"Regarder la tête d'impression",detail:"",attendu:"Pas d'encre sèche",sources:[]},{type:"reparation",action:"Remplacer la carte selon WO-9999",detail:"",attendu:"",sources:["WO-9999"]},{type:"controle",action:"Imprimer un test",detail:"",attendu:"",sources:[]},{type:"essai",action:"Imprimer 10 dates",detail:"",attendu:"Lisibles",sources:[]}],
    si_echec:"Contrôler le capteur.",questions:[],observations:["date illisible"]},usage:{prompt_tokens:10,completion_tokens:10}}}),{status:200,headers:{"content-type":"application/json"}});};
  const r=await chat(a,"DSM-0001 : la date est illisible");
  assert.equal(r.mode,"ia",JSON.stringify(r.reponse.erreur_ia));
  assert.match(sent,/plan_systeme/);
  assert.match(r.reponse.reponse,/réglage du jet/);assert.ok(!JSON.stringify(r.reponse.plan).includes("9999"));
  assert.ok(r.reponse.plan.etapes.some(e=>e.statut==="historique"));
  assert.notEqual(r.reponse.causes_possibles[0].confiance,"elevee");
  assert.ok(r.reponse.memoire.observations.includes("date illisible"));
}));
