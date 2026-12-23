import test from "node:test";
import assert from "node:assert/strict";
import {filtrer,options,optionsLocalisation,rechercheOk} from "../client/src/effectifFiltres.js";
const R=[
 {id:1,matricule:"100",nom:"BENALI",prenom:"Réda",service:"Utilities",fonction:"Black Utilities Technicien 2",units:["U1"],actif:true},
 {id:2,matricule:"200",nom:"SAIDI",prenom:"Amine",service:"Utilities ",fonction:"Black utilities technicien 2",units:["U6"],actif:false},
 {id:3,matricule:"300",nom:"KACI",prenom:"Lina",service:"Électricité",fonction:"Electrical Supervisor",units:[],toutes_unites:true,actif:1},
 {id:4,matricule:"400",nom:"ZIANI",prenom:"Omar",service:"Maintenance",fonction:"Maintenance Technicien 1",units:["U1","U6"],actif:true},
 {id:5,matricule:"500",nom:"X",prenom:"Y",service:"Maintenance",fonction:"Apprenti",units:[],site:"Site 02",actif:false}];
const ids=f=>filtrer(R,f).map(r=>r.id);
test("chaque filtre agit seul",()=>{
 assert.deepEqual(ids({}),[1,2,3,4,5]);
 assert.deepEqual(ids({site:"Site 01"}),[1,3,4]);
 assert.deepEqual(ids({site:"Site 02"}),[2,3,4,5]);
 assert.deepEqual(ids({service:"Utilities"}),[1,2]);
 assert.deepEqual(ids({fonction:"Black Utilities Technicien 2"}),[1,2]);
 assert.deepEqual(ids({localisation:optionsLocalisation([R[1]],"")[0]}),[2,3,4]);
 assert.deepEqual(ids({statut:"active"}),[1,3,4]);
 assert.deepEqual(ids({statut:"inactive"}),[2,5]);
});
test("filtres combinés",()=>assert.deepEqual(ids({site:"Site 02",service:"Utilities",statut:"inactive",recherche:"amine"}),[2]));
test("recherche : ordre des mots, accents, espaces",()=>{
 assert.ok(rechercheOk(R[0],"reda benali"));assert.ok(rechercheOk(R[0]," BENALI  Réda "));assert.ok(!rechercheOk(R[0],"reda kaci"));
});
test("options sans doublon ni localisation d'un autre site",()=>{
 assert.equal(options(R.slice(0,2).map(r=>r.fonction)).length,1);
 assert.equal(optionsLocalisation([R[3]],"Site 01").length,1);
 assert.equal(optionsLocalisation([R[3]],"").length,2);
});
