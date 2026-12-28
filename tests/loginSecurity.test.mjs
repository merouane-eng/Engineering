import test from "node:test";
import assert from "node:assert/strict";
import {gunzipSync} from "node:zlib";
import {createLoginGuard,createRateLimit,clientIp,waitMessage,LOGIN_LIMITS} from "../server/loginSecurity.js";
import {createBackups} from "../server/sauvegarde.js";

test("adresse du client : en-têtes inventés ignorés sur Vercel",()=>{
  const req={headers:{"cf-connecting-ip":"9.9.9.9","x-forwarded-for":"8.8.8.8","x-real-ip":"1.2.3.4"},socket:{}};
  assert.equal(clientIp(req,{VERCEL:"1"}),"1.2.3.4");
  assert.equal(clientIp(req,{}),"9.9.9.9");
});

test("essais : clés par personne, compte et IP ; limite du matricule ; libération",async()=>{
  const calls=[];
  const guard=createLoginGuard({secret:"s",supabaseRequest:async(name,{body})=>{calls.push([name,body]);return 0;}});
  const attempt=guard.start("nom.prenom","1.1.1.1");
  assert.equal(await attempt.check(),0);
  assert.deepEqual(calls[0][1].p_cles.map(c=>c.limite),[LOGIN_LIMITS.personne,LOGIN_LIMITS.compte,LOGIN_LIMITS.ip]);
  assert.ok(!JSON.stringify(calls).includes("nom.prenom")&&!JSON.stringify(calls).includes("1.1.1.1"));
  await attempt.checkMatricule();
  assert.deepEqual(calls[1][1].p_cles.map(c=>c.secondes),[86400,86400]);
  await attempt.success();
  assert.deepEqual([calls[2][1].p_effacer.length,calls[2][1].p_rendre.length],[2,3]);
  await guard.unlock("NOM.prenom");
  assert.equal(calls[3][1].p_compte,calls[0][1].p_cles[0].compte);
});

test("compteur en panne : la connexion reste possible",async()=>{
  const guard=createLoginGuard({secret:"s",supabaseRequest:async()=>{throw new Error("panne");}});
  assert.equal(await guard.start("a","b").check(),0);
});

test("message d'attente et limite des suggestions",()=>{
  assert.match(waitMessage(880),/15 min/);
  assert.match(waitMessage(80000),/23 h/);
  let t=0;const allow=createRateLimit({max:2,windowMs:1000,now:()=>t});
  assert.deepEqual([allow("a"),allow("a"),allow("a"),allow("b")],[true,true,false,true]);
  t=1000;assert.equal(allow("a"),true);
});

test("sauvegarde : une par jour, 30 conservées, refus si données incomplètes",async()=>{
  const files=Array.from({length:30},(_,i)=>({name:"sauvegarde-2026-11-"+String(i+1).padStart(2,"0")+".json.gz",metadata:{size:1}}));
  const sent=[];let tables={machines:[{id:1}],effectif:[{id:2}]};
  const fetchImpl=async(url,{method,body})=>{
    if(url.includes("/object/list/"))return new Response(JSON.stringify(files));
    sent.push([method,url,body]);
    if(method==="POST")files.push({name:url.split("/").at(-1),metadata:{size:body.length}});
    return new Response("{}");
  };
  const backups=createBackups({supabaseRequest:async()=>tables,supabaseUrl:"http://x",key:"sb_k",today:()=>"2026-12-01",fetchImpl});
  assert.equal((await backups.run()).creee,true);
  assert.deepEqual(JSON.parse(gunzipSync(sent[0][2])).tables,tables);
  assert.deepEqual(JSON.parse(sent[1][2]).prefixes,["sauvegarde-2026-11-01.json.gz"]);
  assert.equal((await backups.run()).creee,false);
  assert.equal(backups.valid("../projets/x"),false);
  tables={machines:[],effectif:[]};
  await assert.rejects(createBackups({supabaseRequest:async()=>tables,supabaseUrl:"http://x",key:"sb_k",today:()=>"2026-12-02",fetchImpl}).run());
});
