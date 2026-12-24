import test from "node:test";
import assert from "node:assert/strict";
import {quantiteDecimale} from "../server/stock.js";
test("quantités entières acceptées, décimales refusées, prix libres",()=>{
  for(const b of [undefined,{},{quantite:3},{quantite:"12"},{quantite:"13.00"},{quantite:""},{stock_min:0,prix_unitaire:18.5,prix_devise:"2,75"},{lignes:[{id:1,quantite:2},{id:2,qte_comptee:null}]}])
    assert.equal(quantiteDecimale(b),false,JSON.stringify(b));
  for(const b of [{quantite:0.01},{quantite:"2,5"},{qte_initiale:"1.5"},{stock_min:2.2},{lignes:[{quantite:1},{quantite:"1.01"}]}])
    assert.equal(quantiteDecimale(b),true,JSON.stringify(b));
});
