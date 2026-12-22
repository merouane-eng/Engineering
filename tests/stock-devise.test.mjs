import test from "node:test";
import assert from "node:assert/strict";
import {convertir,tauxDepuisApi,createRateService} from "../server/stockDevise.js";

test("devise : conversion USD/EUR → DA et lecture du service de taux", async()=>{
  assert.equal(convertir(18.5,134.2),2482.7);
  assert.equal(convertir(-1,134),null);assert.equal(convertir(10,0),null);
  assert.deepEqual(tauxDepuisApi({rates:{USD:1,DZD:134,EUR:0.5}}),{USD:134,EUR:268});
  assert.equal(tauxDepuisApi({rates:{USD:1}}),null);
  const db=[];let calls=0;
  const get=async()=>db.map(r=>({...r}));
  const supabaseRequest=async(_t,{body})=>{for(const r of body){const i=db.findIndex(x=>x.devise===r.devise);i<0?db.push(r):db[i]=r;}};
  const fetchImpl=async()=>{calls++;return {ok:true,json:async()=>({rates:{DZD:134,EUR:0.9}})};};
  let t=Date.parse("2026-12-22T12:00:00Z");
  const rates=createRateService({get,supabaseRequest,fetchImpl,now:()=>t});
  assert.equal((await rates.tauxPour("USD")).taux,134);
  assert.equal((await rates.tauxPour("EUR")).taux,148.8889);
  assert.equal(calls,1); // gardé 6 h
  // Taux fixé à la main : jamais écrasé par l'automatique.
  db.find(r=>r.devise==="USD").source="manuel";db.find(r=>r.devise==="USD").taux=250;
  t+=7*3600*1000;
  assert.equal((await rates.tauxPour("USD")).taux,250);
  assert.equal(calls,2);
  assert.equal((await rates.tauxPour("DZD")).taux,1);
  // Service en panne : dernier taux connu.
  const down=createRateService({get,supabaseRequest,fetchImpl:async()=>{throw new Error("hors ligne");},now:()=>t+24*3600*1000});
  const r=await down.taux();assert.equal(r.taux.EUR.taux,148.8889);assert.match(r.erreur,/hors ligne/);
});
