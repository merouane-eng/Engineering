import test from "node:test";
import assert from "node:assert/strict";
import {createR2Cache,signR2Request} from "../server/r2Cache.js";

const env={R2_ACCOUNT_ID:"acc",R2_ACCESS_KEY_ID:"AK",R2_SECRET_ACCESS_KEY:"SK",R2_BUCKET:"b"};
function fakeR2(){
  const store=new Map(),calls=[];
  const fetchImpl=async(url,{method,body,headers})=>{
    calls.push(method+" "+url.replace("https://acc.r2.cloudflarestorage.com/b/",""));
    assert.match(headers.Authorization,/^AWS4-HMAC-SHA256 Credential=AK\/\d{8}\/auto\/s3\/aws4_request/);
    if(method==="GET")return store.has(url)?{ok:true,status:200,text:async()=>store.get(url)}:{ok:false,status:404};
    store.set(url,body);return {ok:true,status:200};
  };
  return {store,calls,fetchImpl};
}

test("sans variables R2 le cache est inactif",()=>{
  assert.equal(createR2Cache({}),null);
});

test("lecture : manquée puis servie par R2, relue après une écriture",async()=>{
  const r2=fakeR2();
  const cache=createR2Cache(env,{fetchImpl:r2.fetchImpl});
  let loads=0;
  const load=async()=>{loads++;return [{id:loads}];};
  assert.deepEqual(await cache.read("pannes","?select=*",load),[{id:1}]);
  await new Promise(r=>setTimeout(r,5));
  assert.deepEqual(await cache.read("pannes","?select=*",load),[{id:1}]);
  assert.equal(loads,1);
  await cache.invalidate("pannes");
  assert.deepEqual(await cache.read("pannes","?select=*",load),[{id:2}]);
  assert.deepEqual(cache.stats,{hits:1,misses:2,errors:0});
});

test("tables non suivies, relations et pannes R2 passent par la base",async()=>{
  const cache=createR2Cache(env,{fetchImpl:async()=>{throw new Error("réseau");}});
  assert.deepEqual(await cache.read("notifications_etat","?select=*",async()=>"base"),"base");
  assert.deepEqual(await cache.read("pannes","?select=id,machines(tag)",async()=>"base"),"base");
  assert.deepEqual(await cache.read("pannes","?select=*",async()=>"base"),"base");
  assert.equal(cache.stats.errors,1);
});

test("rpc stk_appliquer périme toutes les tables de stock suivies",async()=>{
  const r2=fakeR2();
  const cache=createR2Cache(env,{fetchImpl:r2.fetchImpl});
  await cache.invalidate("rpc/stk_appliquer");
  assert.ok(r2.calls.includes("PUT gmao/v/stk_soldes"));
  assert.ok(!r2.calls.some(c=>c.includes("v/pannes")));
});

test("signature v4 stable pour une date donnée",()=>{
  const h=signR2Request({method:"GET",url:"https://acc.r2.cloudflarestorage.com/b/gmao/v/pannes",accessKeyId:"AK",secretAccessKey:"SK",now:new Date("2026-12-24T10:00:00Z")});
  assert.equal(h["x-amz-date"],"20261224T100000Z");
  assert.match(h.Authorization,/SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/);
});
