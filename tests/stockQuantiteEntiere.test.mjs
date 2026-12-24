import test from "node:test";
import assert from "node:assert/strict";
import {quantitesDecimales} from "../server/stock.js";
import {uniteDecimale,quantiteValide,champQuantite} from "../client/src/stock/uniteMesure.js";
test("repère les quantités à virgule, laisse les prix libres",()=>{
  for(const b of [undefined,{},{quantite:3},{quantite:"12"},{quantite:"13.00"},{quantite:""},{stock_min:0,prix_unitaire:18.5,prix_devise:"2,75"},{lignes:[{id:1,quantite:2},{id:2,qte_comptee:null}]}])
    assert.equal(quantitesDecimales(b).length,0,JSON.stringify(b));
  for(const b of [{quantite:0.01},{quantite:"2,5"},{qte_initiale:"1.5"},{stock_min:2.2},{lignes:[{quantite:1},{quantite:"1.01"}]}])
    assert.equal(quantitesDecimales(b).length,1,JSON.stringify(b));
});
test("virgule selon l'unité de mesure",()=>{
  for(const u of ["Mètre","mètres","Litre","LITRES","Kg","kg.","m²","M3","Gramme","mètres linéaires","Tonne"])assert.equal(uniteDecimale(u),true,u);
  for(const u of ["Pièce","Kit","Set / Kit","Boîte","Paire","",null,undefined])assert.equal(uniteDecimale(u),false,String(u));
  assert.equal(quantiteValide("2,5","Litre"),true);assert.equal(quantiteValide(0.29,"Mètre"),true);assert.equal(quantiteValide(1.255,"Kg"),false);
  assert.equal(quantiteValide(2.5,"Pièce"),false);assert.equal(quantiteValide("abc","Litre"),false);
  assert.equal(champQuantite("Litre").step,"0.01");assert.equal(champQuantite("Pièce").step,"1");
});
