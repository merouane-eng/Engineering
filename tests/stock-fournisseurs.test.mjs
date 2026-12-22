import test from "node:test";
import assert from "node:assert/strict";
import {fournisseurBody} from "../server/stockFournisseurs.js";

test("fournisseur : contrôle de la fiche", ()=>{
  const b=fournisseurBody({nom:"  SKF Algérie ",code:"skf",origine:"Local",delai_jours:"15",evaluation:"4",site_web:"skf.com",devise:"DZD"});
  assert.equal(b.nom,"SKF Algérie");assert.equal(b.code,"SKF");assert.equal(b.delai_jours,15);assert.equal(b.evaluation,4);assert.equal(b.site_web,"https://skf.com");
  assert.equal(fournisseurBody({nom:"X",origine:"Mars",devise:"GBP"}).origine,null);
  assert.throws(()=>fournisseurBody({nom:""}),/obligatoire/);
  assert.throws(()=>fournisseurBody({nom:"X",evaluation:9}),/1 et 5/);
  assert.throws(()=>fournisseurBody({nom:"X",email:"pas-un-mail"}),/e-mail/);
});
