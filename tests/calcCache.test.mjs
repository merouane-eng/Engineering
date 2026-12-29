import test from "node:test";
import assert from "node:assert/strict";
import {createCalcCache} from "../server/calcCache.js";

const setup=()=>{
  const s={t:0,versions:{pannes:1,machines:1},reads:0,runs:0,broken:false};
  s.cache=createCalcCache({now:()=>s.t,readVersions:async()=>{s.reads++;if(s.broken)throw new Error("x");return {...s.versions};}});
  s.get=(tables=["pannes"],key="k")=>s.cache.get(key,tables,async()=>++s.runs);
  return s;
};
test("Calcul réutilisé tant que les tables n'ont pas changé, même après des heures", async()=>{
  const s=setup();await s.get();
  s.t=30000;await s.get();assert.equal(s.reads,1);
  s.t=61000;assert.equal(await s.get(),1);assert.equal(s.reads,2);
  s.t=3*3600e3;assert.equal(await s.get(),1);assert.equal(s.runs,1);
});
test("Changement fait ailleurs : recalculé à la vérification suivante", async()=>{
  const s=setup();await s.get();s.versions.pannes++;s.t=61000;assert.equal(await s.get(),2);
});
test("Écriture sur ce serveur : recalculé tout de suite, seulement pour les tables concernées", async()=>{
  const s=setup();await s.get();await s.get(["machines"],"m");assert.equal(s.runs,2);
  s.cache.bump("pannes");await s.get();assert.equal(s.runs,3);
  await s.get(["machines"],"m");assert.equal(s.runs,3);
  s.cache.bump(null);await s.get(["machines"],"m");assert.equal(s.runs,4);
});
test("Écriture pendant le calcul : le résultat n'est pas gardé comme à jour", async()=>{
  const s=setup();const first=s.cache.get("k",["pannes"],async()=>{s.versions.pannes++;return ++s.runs;});
  await first;s.t=61000;assert.equal(await s.get(),2);
});
test("Demandes simultanées : un seul calcul", async()=>{
  const s=setup();await Promise.all([s.get(),s.get(),s.get()]);assert.equal(s.runs,1);
  s.t=61000;s.versions.pannes++;assert.deepEqual(await Promise.all([s.get(),s.get()]),[2,2]);assert.equal(s.runs,2);
});
test("Versions indisponibles : simple cache d'une minute ; une erreur de calcul n'est pas gardée", async()=>{
  const s=setup();s.broken=true;await s.get();s.t=30000;assert.equal(await s.get(),1);s.t=61000;assert.equal(await s.get(),2);
  await assert.rejects(s.cache.get("e",["pannes"],async()=>{throw new Error("panne");}));
  assert.equal(await s.cache.get("e",["pannes"],async()=>"ok"),"ok");
});
