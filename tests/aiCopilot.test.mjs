// AI Technician Copilot : détection de langue, historique similaire / récidive, accès par droit, périmètre des données.
import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import {detectLanguage,recurrenceOf,similarCases} from "../server/ai/copilot.js";
import {prepare,buildIndex} from "../server/ai/engines.js";
import {registerAiRoutes,DEFAULT_AI_ADMIN_IDS} from "../server/ai/routes.js";

const TODAY="2026-12-16";
const ADMIN={id:DEFAULT_AI_ADMIN_IDS[0],supabase_id:DEFAULT_AI_ADMIN_IDS[0],role:"admin",actif:true,nom:"RACHEDI",prenom:"Merouane"};
const TECH_OK={id:"aaaaaaaa-0000-0000-0000-000000000001",supabase_id:"aaaaaaaa-0000-0000-0000-000000000001",role:"technicien",actif:true,nom:"TECH",prenom:"Un",copilot:true};
const TECH_NO={id:"aaaaaaaa-0000-0000-0000-000000000002",supabase_id:"aaaaaaaa-0000-0000-0000-000000000002",role:"technicien",actif:true,nom:"TECH",prenom:"Deux"};
const OTHER_ADMIN={id:"11111111-2222-3333-4444-555555555555",supabase_id:"11111111-2222-3333-4444-555555555555",role:"admin",actif:true};

function raw(){
  const pannes=[];let id=1;
  const add=(date,machine,unite,probleme,commentaire)=>pannes.push({id:id++,wo:String(7000+id),date_panne:date,machine,unite,probleme,commentaire,downtime:60,statut:"Clos",technicien:"T1"});
  add("2026-09-02","M1","U4","Bruit roulement moteur","Remplacement roulement");
  add("2026-09-20","M1","U4","Roulement bruyant moteur","Remplacement roulement");
  add("2026-11-25","M1","U4","Capteur de présence défectueux","Remplacement capteur");
  add("2026-10-10","M9","U5","Bruit roulement moteur pompe","Remplacement roulement");
  return {pannes,machines:[{tag:"M1",designation:"Remplisseuse",unite:"U4"},{tag:"M9",designation:"Pompe",unite:"U5"}]};
}

test("langue : français, anglais, arabe, darija (arabe et latin), mélange darija/français",()=>{
  assert.equal(detectLanguage("La machine s'arrête pendant le cycle avec un défaut"),"fr");
  assert.equal(detectLanguage("What checks should I do first for this motor overload?"),"en");
  assert.equal(detectLanguage("ما هي الأعطال المتكررة على هذه الآلة؟"),"ar");
  assert.equal(detectLanguage("راهي الماكينة تحبس بزاف واش ندير"),"darija");
  assert.equal(detectLanguage("Rahi l machine t7bes kol chwiya, wach ndir ?"),"darija_latin");
  assert.equal(detectLanguage("la machine rahi t7bes après le changement de format"),"darija_latin");
  assert.equal(detectLanguage("réponds en anglais : pourquoi le moteur chauffe"),"en");
});

test("historique : cas similaires du même équipement d'abord, récidive après réparation",()=>{
  const data=prepare(raw());const index=buildIndex(data);
  const sim=similarCases(data,index,"bruit roulement moteur",{machine:"M1",today:TODAY});
  assert.ok(sim.meme_equipement.length>=2);
  assert.ok(sim.meme_equipement.every(s=>s.machine==="M1"));
  assert.ok(sim.autres_equipements.some(s=>s.machine==="M9"));
  const first=data.pannes.find(p=>p.date==="2026-09-02");
  assert.deepEqual({s:recurrenceOf(data,first,TODAY).statut,j:recurrenceOf(data,first,TODAY).jours},{s:"recidive",j:18});
  const recent=data.pannes.find(p=>p.date==="2026-11-25");
  assert.equal(recurrenceOf(data,recent,TODAY).statut,"trop_recent");
});

function app(){
  const r=raw();const db={ai_conversations:[],ai_messages:[],ai_diagnostics:[],ai_connaissances:[],ai_usage:[]};let seq=1;const writes=[];
  const a=express();a.use(express.json());
  const users={admin:ADMIN,ok:TECH_OK,no:TECH_NO,other:OTHER_ADMIN};
  const requireAuth=(req,res,next)=>{const u=users[req.get("x-test-user")];if(!u)return res.status(401).json({error:"Session expirée"});req.user={...u};next();};
  const supabaseRequest=async(table,{method="GET",body,query=""}={})=>{
    if(method!=="GET")writes.push({table,method});
    if(table==="operating_machines_critiques")return [];
    if(!db[table])return [];
    // Comme PostgREST (PGRST102) : un insert multiple exige les mêmes clés dans chaque objet.
    if(method==="POST"&&Array.isArray(body)&&body.some(x=>Object.keys(x).sort().join()!==Object.keys(body[0]).sort().join()))throw new Error("All object keys must match");
    if(method==="POST"){const rows=(Array.isArray(body)?body:[body]).map(x=>({id:seq++,cree_le:new Date().toISOString(),maj_le:new Date().toISOString(),archive:false,...x}));db[table].push(...rows);return rows;}
    if(method==="PATCH"){const id=Number((query.match(/id=eq\.(\d+)/)||[])[1]);const row=db[table].find(x=>x.id===id);if(row)Object.assign(row,body);return row?[row]:[];}
    const id=(query.match(/[?&]id=eq\.(\d+)/)||[])[1];const eff=(query.match(/effectif_id=eq\.([^&]+)/)||[])[1];const conv=(query.match(/conversation_id=eq\.(\d+)/)||[])[1];
    return db[table].filter(x=>(!id||x.id===Number(id))&&(!eff||x.effectif_id===decodeURIComponent(eff))&&(!conv||x.conversation_id===Number(conv)));
  };
  const tables={pannes:r.pannes,machines:r.machines,operating_time:[],pm_programmees:[],pm_realisees:[],pieces_historique:[]};
  registerAiRoutes(a,{requireAuth,supabaseRequest,supabaseReadAll:async t=>tables[t]||[],today:()=>TODAY,scope:{
    permissionAllowed:(u,m)=>m==="ai_copilot"&&Boolean(u.copilot),
    allowedUnitsForUser:async()=>["U4"],
    visibleMachineRows:async()=>r.machines.filter(m=>m.unite==="U4"),
    panneInDepartment:()=>true,isLead:()=>false}});
  return {a,db,writes};
}
async function call(a,path,user,options={}){
  const server=a.listen(0);await new Promise(r=>server.once("listening",r));
  try{const res=await fetch("http://127.0.0.1:"+server.address().port+path,{...options,headers:{"content-type":"application/json",...(user?{"x-test-user":user}:{})}});
    return {status:res.status,body:await res.json().catch(()=>null)};}
  finally{server.close();}
}

test("accès : 404 sans le droit « AI Copilot » (même pour un autre admin), accès avec le droit et pour Admin",async()=>{
  const saved={ANTHROPIC_API_KEY:process.env.ANTHROPIC_API_KEY,CLOUDFLARE_AI_TOKEN:process.env.CLOUDFLARE_AI_TOKEN};
  delete process.env.ANTHROPIC_API_KEY;delete process.env.CLOUDFLARE_AI_TOKEN;
  try{
    const {a,writes}=app();
    assert.equal((await call(a,"/api/ai/copilot/conversations")).status,401);
    for(const who of ["no","other"]){
      assert.equal((await call(a,"/api/ai/copilot/conversations",who)).status,404,who);
      assert.equal((await call(a,"/api/ai/copilot/chat",who,{method:"POST",body:JSON.stringify({message:"bonjour"})})).status,404,who);
      assert.deepEqual((await call(a,"/api/ai/access",who)).body,{allowed:false,copilot:false});
    }
    assert.equal(writes.length,0,"aucune écriture pour un compte refusé");
    assert.deepEqual((await call(a,"/api/ai/access","ok")).body,{allowed:false,copilot:true});
    assert.equal((await call(a,"/api/ai/status","ok")).status,404,"le reste du module reste réservé à Admin / Admin2");
    assert.equal((await call(a,"/api/ai/copilot/machines","admin")).body.length,2);
  }finally{for(const [k,v] of Object.entries(saved))if(v!==undefined)process.env[k]=v;}
});

test("périmètre : un technicien ne voit que les équipements et pannes de ses unités ; chat sans clé = données vérifiées",async()=>{
  const saved={ANTHROPIC_API_KEY:process.env.ANTHROPIC_API_KEY,CLOUDFLARE_AI_TOKEN:process.env.CLOUDFLARE_AI_TOKEN};
  delete process.env.ANTHROPIC_API_KEY;delete process.env.CLOUDFLARE_AI_TOKEN;
  try{
    const {a,db}=app();
    const m=await call(a,"/api/ai/copilot/machines","ok");
    assert.deepEqual(m.body.map(x=>x.tag),["M1"]);
    assert.equal((await call(a,"/api/ai/copilot/historique?machine=M9","ok")).status,404);
    const h=await call(a,"/api/ai/copilot/historique?q=roulement","ok");
    assert.ok([...h.body.meme_equipement,...h.body.autres_equipements].every(s=>s.unite==="U4"),"aucune panne hors périmètre");
    const c=await call(a,"/api/ai/copilot/chat","ok",{method:"POST",body:JSON.stringify({message:"Rahi M1 t7bes, bruit roulement, wach ndir ?"})});
    assert.equal(c.status,200,JSON.stringify(c.body).slice(0,300));
    assert.equal(c.body.mode,"donnees");assert.equal(c.body.langue,"darija_latin");
    assert.ok(c.body.reponse.informations_verifiees.length>0);
    assert.ok(c.body.reponse.informations_verifiees.every(f=>f.sources.length&&f.sources.every(s=>/^(WO|KB|CALC)-/.test(s))));
    assert.ok(["suffisant","partiel","insuffisant"].includes(c.body.reponse.niveau_preuve));
    assert.ok(!JSON.stringify(c.body).includes("M9"),"pas de donnée d'une autre unité");
    assert.equal(db.ai_messages.length,2);
    assert.equal(c.body.reponse.memoire.machine,"M1");
    // La conversation d'un autre compte n'est pas lisible.
    assert.equal((await call(a,"/api/ai/copilot/conversations/"+c.body.conversation_id,"admin")).status,404);
    // Diagnostic : hors périmètre refusé, puis validation explicite exigée.
    assert.equal((await call(a,"/api/ai/copilot/diagnostics","ok",{method:"POST",body:JSON.stringify({machine_tag:"M9",probleme:"bruit roulement"})})).status,400);
    const d=await call(a,"/api/ai/copilot/diagnostics","ok",{method:"POST",body:JSON.stringify({machine_tag:"M1",probleme:"bruit roulement moteur"})});
    assert.equal(d.status,201,JSON.stringify(d.body).slice(0,300));
    assert.ok(d.body.etat.analyse.hypotheses.every(x=>x.statut==="hypothèse"));
    await call(a,"/api/ai/copilot/diagnostics/"+d.body.id,"ok",{method:"PUT",body:JSON.stringify({resultat:"Réussie",verification:{actions:"Remplacement roulement",cause_confirmee:"Roulement usé"}})});
    assert.equal((await call(a,"/api/ai/copilot/diagnostics/"+d.body.id+"/valider","ok",{method:"POST",body:JSON.stringify({})})).status,400,"confirmation explicite exigée");
    const v=await call(a,"/api/ai/copilot/diagnostics/"+d.body.id+"/valider","ok",{method:"POST",body:JSON.stringify({confirmation:true})});
    assert.equal(v.body.statut,"Vérifié");
    assert.equal(db.ai_connaissances.length,1);assert.equal(db.ai_connaissances[0].statut??"Proposée","Proposée");
    assert.equal((await call(a,"/api/ai/copilot/connaissances/"+db.ai_connaissances[0].id+"/revue","ok",{method:"POST",body:JSON.stringify({decision:"approuver"})})).status,403,"revue réservée à Admin / Admin2");
    assert.equal((await call(a,"/api/ai/copilot/diagnostics/"+d.body.id+"/valider-superviseur","ok",{method:"POST"})).status,403);
  }finally{for(const [k,v] of Object.entries(saved))if(v!==undefined)process.env[k]=v;}
});
