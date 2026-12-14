import test from "node:test";
import assert from "node:assert/strict";
import {buildSkillWorkbook,skillRights} from "../server/skills.js";
import {readXlsx} from "../server/excel.js";
import {matrixStats,cellStatus,parseMatrixSheet,validLevel,skillGroupOf} from "../client/src/skills/skillModel.js";
import {defaultPermission,permissionAllowed} from "../client/src/accessPolicy.js";

const elements=[
  {id:1,code:"REMP-01",libelle:"Remplisseuse",type:"machine",machine_tag:"REMP-01",unite:"U1",niveau_requis:3,actif:true},
  {id:2,code:"C-LOTO",libelle:"Consignation LOTO",type:"competence",unite:null,categorie:"Sécurité",niveau_requis:2,actif:true},
  {id:3,code:"LYO-04",libelle:"Lyophilisateur",type:"machine",machine_tag:"LYO-04",unite:"U4",niveau_requis:3,actif:true}
];
const people=[
  {id:"a",matricule:"M001",nom:"ALPHA",prenom:"Ali",fonction:"Technicien",units:["U1"]},
  {id:"b",matricule:"M002",nom:"BETA",prenom:"Bilal",fonction:"Technicien",units:["U1","U4"]}
];
const evaluations=[{effectif_id:"a",element_id:1,niveau:3},{effectif_id:"a",element_id:2,niveau:1},{effectif_id:"b",element_id:3,niveau:4}];

test("niveaux, statuts et groupes",()=>{
  assert.equal(validLevel("3"),3);assert.equal(validLevel(""),null);assert.equal(validLevel("5"),undefined);assert.equal(validLevel("2,0"),2);
  assert.equal(cellStatus(elements[0],people[0],3),"ok");
  assert.equal(cellStatus(elements[0],people[0],2),"warn");
  assert.equal(cellStatus(elements[0],people[0],0),"bad");
  assert.equal(cellStatus(elements[2],people[0],4),"na");
  assert.equal(cellStatus(elements[1],people[1],undefined),"none");
  assert.equal(skillGroupOf("U4"),"sterile");assert.equal(skillGroupOf("U3-1"),"osd");
  assert.equal(skillGroupOf("ELECTRICITE__S02"),"electricite");assert.equal(skillGroupOf("QC__S01"),null);
});

test("couverture et éléments à risque",()=>{
  const s=matrixStats(elements,people,evaluations);
  assert.equal(s.byPerson.get("a").applicable,2);
  assert.equal(s.byPerson.get("a").pct,50);
  assert.equal(s.byPerson.get("b").applicable,3);
  assert.equal(s.byElement.get(3).qualified,1);
  assert.equal(s.risks.length,3);
  assert.equal(s.gaps,1);
});

test("export Excel relu à l'import (feuille Matrice en premier)",()=>{
  const buffer=buildSkillWorkbook({groupLabel:"Stérile",unitLabel:"",elements,people,evaluations,exportedBy:"Test"});
  const rows=readXlsx(buffer);
  const header=rows.find(r=>r[0]==="Matricule");
  assert.deepEqual(header.slice(5,8),["REMP-01","C-LOTO","LYO-04"]);
  const ali=rows.find(r=>r[0]==="M001");
  assert.equal(ali[5],3);assert.equal(ali[7],"—");
  ali[6]=3;
  const bilal=rows.find(r=>r[0]==="M002");bilal[5]="9";
  const parsed=parseMatrixSheet(rows,elements,people);
  assert.ok(parsed.changes.some(c=>c.effectif_id==="a"&&c.element_id===2&&c.niveau===3));
  assert.equal(parsed.errors.length,1);
  assert.match(parsed.errors[0],/n'est pas un niveau/);
});

test("droits par défaut : responsables évaluent, admin configure",()=>{
  const tech={role:"technicien"},sup={role:"superviseur"},admin={role:"admin"};
  assert.equal(defaultPermission(tech,"skills","view"),false);
  assert.equal(defaultPermission(sup,"skills","view"),true);
  assert.equal(defaultPermission(sup,"skills","create"),true);
  assert.equal(defaultPermission(sup,"skills","edit"),false);
  assert.equal(defaultPermission(admin,"skills","edit"),true);
  const shift={role:"superviseur",fonction:"Shift Leader"},manager={role:"technicien",fonction:"Maintenance Manager"};
  assert.equal(defaultPermission(shift,"skills","view"),false);
  assert.equal(defaultPermission(manager,"skills","view"),true);
  assert.equal(permissionAllowed({role:"technicien",fonction:"Technicien",permissions:{skills:{view:true}}},"skills","view"),false);
  const allow=(u,m,a)=>defaultPermission(u,m,a);
  assert.deepEqual(skillRights(sup,allow),{view:true,evaluate:true,configure:false,supprimer:false});
});
