import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {once} from "node:events";
import bcrypt from "bcryptjs";

test("connexion : compte au matricule limité par jour, compte normal non concerné, compteur rendu après succès",async()=>{
  const accounts=[
    {id:"1",username:"jamais.venu",matricule:"1234",nom:"A",prenom:"B",role:"technicien",actif:true,password_hash:bcrypt.hashSync("1234",4)},
    {id:"2",username:"compte.normal",matricule:"5678",nom:"C",prenom:"D",role:"technicien",actif:true,password_hash:bcrypt.hashSync("mot-de-passe-long",4)}];
  let dayWait=0;const rpc=[];
  const upstream=createServer(async(req,res)=>{
    const url=new URL(req.url,"http://x");let body="";for await(const c of req)body+=c;
    let out=[];
    if(url.pathname.endsWith("/effectif"))out=accounts.filter(a=>"ilike."+a.username===url.searchParams.get("username"));
    if(url.pathname.endsWith("/engineering_login_essai")){const keys=JSON.parse(body).p_cles;rpc.push(keys.length);out=keys.length===2?dayWait:0;}
    if(url.pathname.endsWith("/engineering_login_liberer")){rpc.push("rendu");out=null;}
    res.setHeader("Content-Type","application/json");res.end(JSON.stringify(out));
  }).listen(0,"127.0.0.1");
  await once(upstream,"listening");
  Object.assign(process.env,{VERCEL:"1",SUPABASE_URL:"http://127.0.0.1:"+upstream.address().port,SUPABASE_ANON_KEY:"sb_publishable_x",
    ENGINEERING_DB_SERVER_KEY:"sb_secret_fixture_only",SESSION_SECRET:"independent-test-signing-secret-not-for-deployment"});
  const {app}=await import("../server/server.js?test=login-matricule");
  const server=app.listen(0,"127.0.0.1");await once(server,"listening");
  const login=async(username,password)=>{const r=await fetch("http://127.0.0.1:"+server.address().port+"/api/auth/login",{method:"POST",
    headers:{"Content-Type":"application/json"},body:JSON.stringify({username,password})});return [r.status,await r.json()];};
  try{
    const [ok,first]=await login("jamais.venu","1234");
    assert.equal(ok,200);assert.equal(first.user.must_change_password,true);
    assert.deepEqual(rpc.splice(0),[3,2,"rendu"]);
    dayWait=40000;
    const [blocked,answer]=await login("jamais.venu","1234");
    assert.equal(blocked,429);assert.match(answer.error,/12 h/);
    rpc.length=0;
    const [normal,user]=await login("compte.normal","mot-de-passe-long");
    assert.equal(normal,200);assert.equal(user.user.must_change_password,false);
    assert.deepEqual(rpc,[3,"rendu"]);
    assert.equal((await login("jamais*","1234"))[0],401);
  }finally{server.close();upstream.close();server.closeAllConnections();upstream.closeAllConnections();}
});
