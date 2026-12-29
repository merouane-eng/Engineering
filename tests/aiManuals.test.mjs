// Manuels techniques du module IA : recherche bilingue, sources vérifiées, droits, doublons, solutions des work orders.
import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import {manualGroups,excerpt,toPages,attachManuals,alarmCodes,docKey} from "../server/ai/manuals.js";
import {buildEvidence,validateAnswer,validationContext,deterministicAnswer} from "../server/ai/evidence.js";
import {workOrderSolutions} from "../server/ai/solutions.js";
import {sanitizeRca} from "../server/ai/assistant.js";
import {prepare,buildIndex} from "../server/ai/engines.js";
import {registerAiRoutes,DEFAULT_AI_ADMIN_IDS} from "../server/ai/routes.js";
import {confirmationKind} from "../client/src/saveConfirm/saveConfirmModel.js";

const TODAY="2026-12-16";
const machines=[{tag:"AIC-0002",designation:"Air compressor",unite:"U4"},{tag:"AIC-0009",designation:"Air compressor",unite:"U5"}];
const wo=(id,date,probleme,commentaire)=>({id,wo:String(7000+id),date_panne:date,machine:"AIC-0002",unite:"U4",probleme,commentaire,downtime:60,statut:"Clos"});
const pannes=[wo(1,"2026-03-01","Fuite pompe","Reset"),wo(2,"2026-03-10","Fuite pompe","Remplacement pompe"),wo(3,"2026-07-01","Fuite pompe","Remplacement pompe")];
const data=prepare({machines,pannes,operating:[],pm:[],pmReal:[],parts:[],critical:[]}),index=buildIndex(data);

test("recherche : question en français, termes anglais du manuel, code d'alarme sous toutes ses formes",()=>{
  const g=manualGroups({text:"fuite sur la pompe, alarme E-24"});
  const q=g.map(x=>x.q).join(" | ");
  assert.match(q,/leak:\*/);assert.match(q,/pump/);assert.match(q,/e24 \| \(e <-> 24\)/);
  assert.deepEqual(alarmCodes("défaut 104 puis alarme E 24"),["104","E 24"]);
  // La requête envoyée à la base ne contient que des lettres, chiffres et opérateurs prévus.
  for(const x of manualGroups({text:"moteur'; drop table x; -- (((",alarms:["1)|(2"]}))assert.match(x.q,/^[a-z0-9 :*|()<>-]+$/);
});
test("extrait : le passage utile, pas le début de la page",()=>{
  const e=excerpt("Introduction générale. ".repeat(80)+"Oil leakage: replace the gasket."+" Autre texte.".repeat(80),manualGroups({text:"fuite joint"}),300);
  assert.match(e,/Oil leakage/);assert.ok(e.length<=310);
});
test("pages : les pages peu pertinentes sont écartées",()=>{
  const rows=[{manuel_id:1,titre:"M",page:5,texte:"pump leak",note:6},{manuel_id:1,titre:"M",page:9,texte:"parts",note:2.1}];
  assert.deepEqual(toPages(rows,manualGroups({text:"fuite pompe"})).map(p=>p.cle),[docKey(1,5)]);
});
function evidence(pages){
  const ev=buildEvidence(data,index,{text:"AIC-0002 fuite pompe",memory:{},today:TODAY,lang:"fr"});
  attachManuals(ev,{documents:pages.length?[{id:1,titre:"Manuel A"}]:[],pages},"fr");return {ev,ctx:validationContext(data,ev,{lang:"fr",safety:"S"})};
}
const PAGE={cle:"DOC-1-p45",manuel_id:1,titre:"Manuel A",page:45,extrait:"x"};
test("contrôle : seule une page réellement lue peut être citée",()=>{
  const {ctx}=evidence([PAGE]);
  const a=validateAnswer({reponse:"Voir la page 45 du manuel. Voir aussi la page 99.",actions_correctives:[{action:"Remplacer le joint",sources:["DOC-1-p45"]},{action:"Régler",sources:["DOC-1-p46"]},{action:"Changer la pompe",sources:["WO-7003","DOC-1-p45"]}],
    causes_possibles:[{cause:"Joint usé",pourquoi:"DOC-9-p1 le dit",preuves:[],confiance:"elevee",verification:""}]},ctx);
  assert.match(a.reponse,/page 45/);assert.doesNotMatch(a.reponse,/99/);
  assert.deepEqual(a.actions_correctives.map(x=>[x.statut,x.sources.length]),[["manuel",1],["suggestion_a_verifier",0],["historique",2]]);
  assert.equal(a.causes_possibles.length,0);
});
test("contrôle : sans manuel, aucune référence de manuel n'est acceptée",()=>{
  const {ev,ctx}=evidence([]);
  assert.equal(validateAnswer({reponse:"Selon le manuel, serrer à fond. Vérifier la pompe."},ctx).reponse,"Vérifier la pompe.");
  assert.ok(ev.manquantes.some(x=>/Aucun manuel/.test(x)));
  assert.ok(!evidence([PAGE]).ev.manquantes.some(x=>/Aucun manuel/.test(x)));
  // Les réponses déterministes ne sont pas touchées par le contrôle.
  assert.equal(validateAnswer(deterministicAnswer(ev,{lang:"fr",safety:"S"}),ctx).controle.retires,0);
});
test("solutions des work orders : ce qui a tenu passe devant ce qui a échoué",()=>{
  const s=workOrderSolutions(data,data.pannes,{today:TODAY});
  assert.equal(s[0].id,"a_remplacement");assert.deepEqual([s[0].fois,s[0].tenues,s[0].recidives,s[0].taux_tenue],[2,2,0,100]);
  assert.deepEqual(s.find(x=>x.id==="a_reset").taux_tenue,0);assert.equal(s[0].exemples[0].cle,"WO-7003");
});
test("analyse des causes par IA : clés inventées retirées",()=>{
  const r=sanitizeRca({cinq_pourquoi:[{pourquoi:"p",reponse:"vu (WO-9999)",etaye_par:["WO-7001","WO-9999"]}],hypotheses:[],solutions:[{action:"A",pourquoi:"",sources:["DOC-1-p45","DOC-2-p1"]}]},["WO-7001","DOC-1-p45"]);
  assert.deepEqual(r.cinq_pourquoi[0],{pourquoi:"p",reponse:"vu",etaye_par:["WO-7001"]});assert.deepEqual(r.solutions[0].sources,["DOC-1-p45"]);
});

function app(){
  const ids={admin:DEFAULT_AI_ADMIN_IDS[0],lead:"aaaaaaaa-0000-0000-0000-000000000001",tech:"aaaaaaaa-0000-0000-0000-000000000002",no:"aaaaaaaa-0000-0000-0000-000000000003"};
  const db={ai_manuels:[],ai_manuels_machines:[]},files=new Map(),pages=[];let seq=1;
  const a=express();a.use(express.json());
  const requireAuth=(req,res,next)=>{const u=req.get("x-test-user");req.user={id:ids[u],supabase_id:ids[u],role:u==="admin"?"admin":"technicien",actif:true,nom:u,copilot:u!=="no",lead:u==="lead"};next();};
  const supabaseRequest=async(table,{method="GET",body,query=""}={})=>{
    if(table==="rpc/ai_manuels_ecrire_pages"){pages.push(...body.p_pages);return body.p_pages.length;}
    if(!db[table])return [];
    const eq=k=>decodeURIComponent((query.match(new RegExp("[?&]"+k+"=eq\\.([^&]+)"))||[])[1]||"");
    const match=x=>["id","sha256","manuel_id","machine_tag"].every(k=>!eq(k)||String(x[k])===eq(k));
    if(method==="POST"){const rows=(Array.isArray(body)?body:[body]).map(x=>({...(table==="ai_manuels"?{id:seq++,statut:"envoi",archive:false,pages:0}:{}),...x}));db[table].push(...rows);return rows;}
    if(method==="PATCH"){const r=db[table].filter(match);r.forEach(x=>Object.assign(x,body));return r;}
    return db[table].filter(match);
  };
  const tables={pannes,machines};
  registerAiRoutes(a,{requireAuth,supabaseRequest,supabaseReadAll:async t=>tables[t]||[],today:()=>TODAY,scope:{permissionAllowed:u=>Boolean(u.copilot),allowedUnitsForUser:async()=>["U4"],
    visibleMachineRows:async()=>machines.filter(m=>m.unite==="U4"),panneInDepartment:()=>true,isLead:u=>u.lead,
    manualStorage:{signUpload:async p=>"up/"+p,signDownload:async p=>"down/"+p,size:async p=>files.get(p)||0}}});
  return {a,db,files,pages};
}
test("import : droits, périmètre, doublon, fichier absent, lecture limitée aux machines visibles",async()=>{
  const {a,db,files,pages}=app();const server=a.listen(0);await new Promise(r=>server.once("listening",r));
  const call=async(path,user,method="GET",body)=>{const r=await fetch("http://127.0.0.1:"+server.address().port+"/api/ai/copilot/manuels"+path,{method,headers:{"content-type":"application/json","x-test-user":user},body:body&&JSON.stringify(body)});return {status:r.status,body:await r.json()};};
  try{
    const sha="a".repeat(64),file={nom:"Manuel.pdf",taille:1000,sha256:sha,machines:["AIC-0002"]};
    assert.equal((await call("","no")).status,404);
    assert.equal((await call("/preparer","tech","POST",file)).status,403);
    assert.equal((await call("/preparer","lead","POST",{...file,machines:["AIC-0009"]})).status,400);
    assert.equal((await call("/preparer","lead","POST",{...file,taille:60*1024*1024})).status,400);
    assert.equal((await call("/preparer","lead","POST",{...file,machines:[]})).status,400);
    const p=await call("/preparer","lead","POST",file);assert.equal(p.status,201);
    assert.equal((await call("/1/pages","lead","POST",{pages:[{page:1,texte:"Pump leak"},{page:0,texte:"x"},{page:2,texte:" "}]})).body.pages,1);assert.equal(pages.length,1);
    const end={machines:["AIC-0002"],pages:2,pages_texte:1};
    assert.equal((await call("/1/terminer","lead","POST",end)).status,409,"fichier jamais arrivé");
    files.set(db.ai_manuels[0].storage_path,500);assert.equal((await call("/1/terminer","lead","POST",end)).status,409,"fichier incomplet");
    assert.equal((await call("","tech")).body.items.length,0,"invisible avant la fin");
    files.set(db.ai_manuels[0].storage_path,1000);assert.equal((await call("/1/terminer","lead","POST",end)).status,200);
    assert.deepEqual((await call("","tech")).body.items.map(x=>x.machines),[["AIC-0002"]]);
    assert.equal((await call("/1/lien","tech")).status,200);
    // Même contenu, autre nom : pas de second fichier.
    const d=await call("/preparer","admin","POST",{...file,nom:"Autre.pdf",machines:["AIC-0009"]});assert.equal(d.body.existant,true);assert.equal(db.ai_manuels.length,1);
    // Manuel d'une machine hors périmètre : introuvable.
    db.ai_manuels_machines=db.ai_manuels_machines.filter(l=>l.machine_tag==="AIC-0009");
    assert.equal((await call("/1/lien","tech")).status,404);
    assert.equal((await call("/1/archiver","tech","POST")).status,403);
    assert.equal((await call("/1/archiver","admin","POST")).status,200);assert.equal((await call("","admin")).body.items.length,0);
  }finally{server.close();}
});
test("import : une seule confirmation, à la fin",()=>{
  assert.equal(confirmationKind("POST","/api/ai/copilot/manuels/preparer"),null);
  assert.equal(confirmationKind("POST","/api/ai/copilot/manuels/4/pages"),null);
  assert.ok(confirmationKind("POST","/api/ai/copilot/manuels/4/terminer"));
});
