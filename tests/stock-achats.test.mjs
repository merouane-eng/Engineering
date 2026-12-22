import test from "node:test";
import assert from "node:assert/strict";
import {commandeBody,prochainNumero} from "../server/stockAchats.js";

test("numéro de CA suivant du jour",()=>{
  const d=new Date("2026-12-22T10:00:00Z");
  assert.equal(prochainNumero([],d),"CA-261222-001");
  assert.equal(prochainNumero(["CA-261222-001","ca-261222-007","CA-261221-099"],d),"CA-261222-008");
});
test("commande d'achat : quantité, dates, prix selon le droit",()=>{
  assert.throws(()=>commandeBody({quantite:0}),/Quantité/);
  assert.throws(()=>commandeBody({quantite:1,date_commande:"2026-12-22",date_livraison_prevue:"2026-12-01"}),/avant/);
  const b=commandeBody({quantite:"2,5",prix_unitaire:"100",statut:"Envoyée",numero:"ca-x1"});
  assert.equal(b.quantite,2.5);assert.equal(b.statut,"Envoyée");assert.equal(b.numero,"CA-X1");assert.equal("prix_unitaire" in b,false);
  assert.equal(commandeBody({quantite:1,prix_unitaire:"100"},{prix:true}).prix_unitaire,100);
});
