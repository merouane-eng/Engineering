// Gestion de projets : chaque libellé français des écrans a une traduction anglaise.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {parse} from "@babel/parser";
import {PROJECT_EN,lookupProject,tr,fromUi} from "../client/src/projects/projectI18n.js";

const DIR=new URL("../client/src/projects/",import.meta.url);
const clean=s=>s.replace(/\s+/g," ").trim();
const TEXT_KEYS=new Set(["placeholder","title","aria-label","label","hint","note","subtitle","emptyText","empty","checkLabel","confirm","name"]);
const looksFrench=s=>/[A-Za-zÀ-ÿ]{2}/.test(s)&&(/[À-ÿ’«]/.test(s)||/^[A-Z][a-zà-ÿ]+( |$)/.test(s));

function labels(file){
  const ast=parse(readFileSync(new URL(file,DIR),"utf8"),{sourceType:"module",plugins:["jsx"]}),out=new Set();
  const walk=(node,ctx)=>{
    if(!node||typeof node!=="object")return;
    if(Array.isArray(node)){node.forEach(n=>walk(n,ctx));return;}
    if(node.type==="ImportDeclaration")return;
    if(node.type==="JSXText"){const t=clean(node.value);if(/[A-Za-zÀ-ÿ]{2}/.test(t))out.add(t);return;}
    if(node.type==="JSXAttribute"){
      const name=node.name.name;
      if(name==="className"||name==="data-i18n-skip")return;
      if(node.value?.type==="StringLiteral"){if(TEXT_KEYS.has(name))out.add(clean(node.value.value));return;}
    }
    // Morceaux d'un texte composé ("Tâche " + référence) : couverts par les modèles, testés plus bas.
    if(node.type==="BinaryExpression"&&node.operator==="+")return;
    if(node.type==="StringLiteral"&&looksFrench(node.value))out.add(clean(node.value));
    for(const k of Object.keys(node))if(!["loc","start","end","extra","leadingComments","trailingComments","innerComments"].includes(k))walk(node[k],ctx);
  };
  walk(ast.program);
  return out;
}
// Mots identiques dans les deux langues, unités, noms propres et abréviations gérées dans le code.
const SAME=new Set(["Lun","Mar","Mer","Jeu","Ven","Sam","Dim","Mon","Tue","Wed","Thu","Fri","Sat","Sun","Months","Escape","Enter","Backspace","Bearer","Authorization","Content-Type","DELETE","Stock","WO"]);

test("tous les libellés du module Gestion de projets sont traduits",()=>{
  const missing=[];
  for(const f of readdirSync(DIR).filter(f=>/\.(jsx|js)$/.test(f)&&f!=="projectI18n.js"))
    for(const t of labels(f))if(!SAME.has(t)&&lookupProject(t)===null)missing.push(f+" : "+t);
  assert.deepEqual(missing,[]);
});
test("messages d'erreur du serveur traduits",()=>{
  const src=readFileSync(new URL("../../../server/projects.js",DIR),"utf8");
  const missing=[...src.matchAll(/(?:bad\(|return |error:)"([^"\\]*(?:\\.[^"\\]*)*)"(?!\+)/g)].map(m=>JSON.parse('"'+m[1]+'"')).filter(t=>/[a-zà-ÿ]{3} /.test(t)&&lookupProject(t)===null);
  assert.deepEqual(missing,[]);
});
test("textes composés",()=>{
  const cases={
    "Statut : En cours → Terminé":"Status: In progress → Completed","Étape : Création → Étude initiale":"Stage: Creation → Initial study",
    "Tâche T-001 : À faire → Terminée":"Task T-001: To do → Completed","Sous-tâche créée : T-002 Câblage":"Subtask created: T-002 Câblage",
    "Jalon ajouté : Livraison":"Milestone added: Livraison","Points de contrôle":null,"Ajouter · Jalons":"Add · Milestones",
    "Planifié 45,5 %":"Planned 45,5 %","Champ obligatoire : Date prévue.":"Required field: Planned date.","Supprimer la tâche T-001 et ses 2 sous-tâche(s) ?":"Delete task T-001 and its 2 subtask(s)?",
    "Champ obligatoire manquant : date prevue.":"Required field missing: Date prevue."
  };
  for(const [fr,en] of Object.entries(cases))assert.equal(lookupProject(fr),en,fr);
});
test("le français et les textes saisis restent intacts",()=>{
  assert.equal(tr("Tâches","fr"),"Tâches");
  assert.equal(tr("Remplacement pompe U4","en"),"Remplacement pompe U4");
  assert.equal(tr("constructor","en"),"constructor");
  assert.equal(fromUi("Autre",["Autre"]),"Autre");
  for(const [k,v] of Object.entries(PROJECT_EN))assert.ok(k&&v,k);
});
