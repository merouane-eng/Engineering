import test from "node:test";
import assert from "node:assert/strict";
import {MODES_ACHAT,modeAchat} from "../server/stockDevise.js";
import {modesFor,modeLabel} from "../client/src/stock/modeAchat.js";

test("mode d'achat : mêmes choix côté client et serveur",()=>{
  for(const origine of ["Importée","Locale"])assert.deepEqual(modesFor(origine),MODES_ACHAT[origine]);
  assert.equal(modeAchat("Expédition","Importée"),"Expédition");
  assert.equal(modeAchat("Expédition","Locale"),null);
  assert.equal(modeAchat("Supply chain","Locale"),"Supply chain");
});

test("mode d'achat : l'ancienne valeur « Acheteur » suit l'origine de la pièce",()=>{
  assert.equal(modeAchat("Acheteur","Importée"),"Expédition");
  assert.equal(modeAchat("Acheteur","Locale"),"Supply chain");
  assert.equal(modeLabel("Acheteur","Importée"),"Par expédition");
  assert.equal(modeLabel("Acheteur","Locale"),"Par la supply chain");
});
