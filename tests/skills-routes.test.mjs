// Parcours API de la Skill matrix avec une base PostgREST simulée en mémoire.
import test from "node:test";
import assert from "node:assert/strict";
import {registerSkillRoutes,buildSkillWorkbook} from "../server/skills.js";
import {permissionAllowed,isAdmin,sameDepartment} from "../client/src/accessPolicy.js";

function fakeDb(seed){
  const db=JSON.parse(JSON.stringify(seed));let seq=100;
  const parse=v=>{v=decodeURIComponent(v);const m=v.match(/^(eq|in)\.(.*)$/);if(!m)throw new Error("filtre "+v);
    return m[1]==="in"?{op:"in",val:m[2].slice(1,-1).split(",").map(x=>x.replace(/^"|"$/g,""))}:{op:"eq",val:m[2]};};
  const match=(r,fs)=>fs.every(([k,f])=>f.op==="eq"?String(r[k])===f.val:f.val.includes(String(r[k])));
  async function request(table,{method="GET",query="",body}={}){
    const params=new URLSearchParams(query.slice(1)),filters=[];
    for(const [k,v] of params)if(!["select","order","limit","on_conflict"].includes(k))filters.push([k,parse(v)]);
    const rows=db[table]||(db[table]=[]);
    if(method==="GET")return rows.filter(r=>match(r,filters)).map(r=>({...r}));
    if(method==="POST"){const keys=params.get("on_conflict")?.split(",");
      return (Array.isArray(body)?body:[body]).map(b=>{
        const hit=keys&&rows.find(r=>keys.every(k=>String(r[k])===String(b[k])));
        if(hit){Object.assign(hit,b);return hit;}
        if(table==="skm_elements"&&rows.some(r=>r.groupe===b.groupe&&r.code.toLowerCase()===b.code.toLowerCase()))throw new Error("duplicate key skm_elements_groupe_code_uq");
        const r={...(table!=="skm_evaluations"?{id:++seq}:{}),...b};rows.push(r);return r;});}
    if(method==="PATCH"){const hit=rows.filter(r=>match(r,filters));hit.forEach(r=>Object.assign(r,body));return hit.map(r=>({...r}));}
    if(method==="DELETE"){db[table]=rows.filter(r=>!match(r,filters));return null;}
  }
  return {db,request};
}

function harness(seed){
  const routes={get:{},post:{},put:{},patch:{},delete:{}};
  const app=Object.fromEntries(Object.keys(routes).map(m=>[m,(path,...h)=>{routes[m][path]=h;}]));
  const f=fakeDb(seed);
  const units={sup:["U1"],admin:["U1","U4","U2"],elec:["ELECTRICITE__S01"]};
  registerSkillRoutes(app,{requireAuth:(r,s,n)=>n(),supabaseRequest:f.request,supabaseReadAll:(t,q)=>f.request(t,{query:q}),
    permissionAllowed,isAdmin,sameDepartment,allowedUnitsForUser:async u=>units[u.id]||[]});
  async function call(method,path,user,{params={},body={},query={}}={}){
    const handlers=routes[method][path];assert.ok(handlers,"route "+method+" "+path);
    let status=200,payload;
    const res={status(c){status=c;return res;},json(p){payload=p;return res;},send(p){payload=p;return res;},setHeader(){}};
    let i=0;const next=async()=>{const h=handlers[i++];if(h)await h({user,params,body,query},res,next);};
    await next();return {status,body:payload};
  }
  return {call,f};
}
const seed={
  machines:[{id:1,tag:"FIL-1",designation:"Remplisseuse",unite:"U1",actif:true},{id:2,tag:"LYO-4",designation:"Lyophilisateur",unite:"U4",actif:true},{id:3,tag:"BL-2",designation:"Blistéreuse",unite:"U2",actif:true}],
  effectif:[
    {id:"a",matricule:"M1",nom:"ALPHA",prenom:"Ali",fonction:"Technicien",service:"Maintenance",actif:true},
    {id:"b",matricule:"M2",nom:"BETA",prenom:"Bilal",fonction:"Technicien",service:"Maintenance",actif:true},
    {id:"c",matricule:"M3",nom:"GONE",prenom:"Parti",fonction:"Technicien",service:"Maintenance",actif:true,date_depart:"2026-01-01"},
    {id:"e",matricule:"M5",nom:"APP",prenom:"Ren",fonction:"Apprenti",service:"Maintenance",actif:true},
    {id:"f",matricule:"M6",nom:"INSTR",prenom:"Ivan",fonction:"Instrumentation Technician 2",service:"Instrumentation",actif:true},
    {id:"d",matricule:"M4",nom:"ELEC",prenom:"Eddy",fonction:"Électricien",service:"Electricite",actif:true}],
  effectif_unites:[{effectif_id:"a",unite:"U1"},{effectif_id:"b",unite:"U4"},{effectif_id:"b",unite:"U1"},{effectif_id:"c",unite:"U1"},{effectif_id:"d",unite:"U1"},{effectif_id:"e",unite:"U1"}],
  skm_elements:[],skm_evaluations:[],skm_historique:[]
};
const admin={id:"admin",role:"admin",nom:"ADMIN",prenom:"A"},sup={id:"sup",role:"superviseur",nom:"SUP",prenom:"S",service:"Maintenance"},tech={id:"tech",role:"technicien",nom:"T"};

test("configuration par l'admin puis évaluation par le superviseur, historique tracé",async()=>{
  const {call,f}=harness(seed);
  let r=await call("post","/api/skills/elements",sup,{body:{groupe:"sterile",items:[{type:"competence",code:"C-1",libelle:"LOTO"}]}});
  assert.equal(r.status,403);
  r=await call("post","/api/skills/elements",admin,{body:{groupe:"sterile",items:[
    {type:"machine",machine_tag:"FIL-1",code:"FIL-1",libelle:"Remplisseuse"},{type:"machine",machine_tag:"LYO-4",code:"LYO-4",libelle:"Lyo"},
    {type:"competence",code:"c-loto",libelle:"Consignation",niveau_requis:2}]}});
  assert.equal(r.status,201);assert.equal(r.body[0].unite,"U1");assert.equal(r.body[2].code,"C-LOTO");assert.equal(r.body[2].unite,null);
  r=await call("post","/api/skills/elements",admin,{body:{groupe:"sterile",items:[{type:"machine",machine_tag:"BL-2",code:"BL-2",libelle:"x"}]}});
  assert.equal(r.status,400,"machine OSD refusée dans Stérile");
  r=await call("post","/api/skills/elements",admin,{body:{groupe:"sterile",items:[{type:"competence",code:"C-LOTO",libelle:"x"}]}});
  assert.match(r.body.error,/existe déjà/);

  r=await call("get","/api/skills/matrix",sup,{query:{groupe:"sterile"}});
  assert.equal(r.status,200);
  assert.deepEqual(r.body.units,["U1"]);
  assert.deepEqual(r.body.people.map(p=>p.id),["a","b"],"partis et autres services exclus");
  assert.deepEqual(r.body.people.find(p=>p.id==="b").units,["U1"],"unités limitées à celles du superviseur");
  assert.deepEqual(r.body.elements.map(e=>e.code),["FIL-1","C-LOTO"],"machine U4 masquée au superviseur U1");
  const fil=r.body.elements[0];

  r=await call("put","/api/skills/evaluation",sup,{body:{groupe:"sterile",effectif_id:"a",element_id:fil.id,niveau:3,commentaire:"Formé en novembre"}});
  assert.equal(r.status,200);
  r=await call("put","/api/skills/evaluation",sup,{body:{groupe:"sterile",effectif_id:"a",element_id:fil.id,niveau:4}});
  assert.equal(f.db.skm_evaluations.length,1);assert.equal(f.db.skm_evaluations[0].niveau,4);
  assert.deepEqual(f.db.skm_historique.map(h=>[h.ancien_niveau,h.nouveau_niveau]),[[null,3],[3,4]]);
  r=await call("put","/api/skills/evaluation",sup,{body:{groupe:"sterile",effectif_id:"d",element_id:fil.id,niveau:2}});
  assert.equal(r.status,404,"électricien hors service du superviseur maintenance");
  r=await call("put","/api/skills/evaluation",sup,{body:{groupe:"sterile",effectif_id:"a",element_id:fil.id,niveau:7}});
  assert.equal(r.status,400);
  r=await call("put","/api/skills/evaluation",sup,{body:{groupe:"sterile",effectif_id:"a",element_id:fil.id,niveau:null}});
  assert.equal(f.db.skm_evaluations.length,0);
  r=await call("get","/api/skills/matrix",admin,{query:{groupe:"sterile"}});
  assert.ok(!r.body.people.some(p=>p.id==="d"),"Stérile = Maintenance seulement, même pour l'admin");
  r=await call("get","/api/skills/matrix",admin,{query:{groupe:"electricite"}});
  assert.deepEqual(r.body.people.map(p=>p.id),["d"],"Électricité = électriciens affectés aux unités de production");
  r=await call("get","/api/skills/matrix",admin,{query:{groupe:"instrumentation"}});
  assert.deepEqual(r.body.people.map(p=>p.id),["f"],"instrumentiste sans unité rattaché à tout le groupe");
  assert.deepEqual(r.body.people[0].units,r.body.units);
  r=await call("post","/api/skills/elements",admin,{body:{groupe:"sterile",items:[{type:"competence",code:"C-X",libelle:"X"}]}});
  await call("put","/api/skills/evaluation",admin,{body:{groupe:"sterile",effectif_id:"a",element_id:r.body[0].id,niveau:2}});
  r=await call("delete","/api/skills/elements/:id",admin,{params:{id:r.body[0].id}});
  assert.equal(r.body.evaluations_supprimees,1);
  assert.ok(!f.db.skm_elements.some(e=>e.code==="C-X"));
  r=await call("post","/api/skills/exclusions",sup,{body:{groupe:"sterile",effectif_id:"b"}});
  assert.equal(r.status,403,"seul l'admin retire une personne");
  r=await call("post","/api/skills/exclusions",admin,{body:{groupe:"sterile",effectif_id:"b"}});
  assert.equal(r.status,200);
  r=await call("get","/api/skills/matrix",admin,{query:{groupe:"sterile"}});
  assert.deepEqual(r.body.people.map(p=>p.id),["a"]);assert.deepEqual(r.body.exclus.map(p=>p.id),["b"]);
  await call("delete","/api/skills/exclusions",admin,{query:{groupe:"sterile",effectif_id:"b"}});
  r=await call("get","/api/skills/matrix",admin,{query:{groupe:"sterile"}});
  assert.deepEqual(r.body.people.map(p=>p.id),["a","b"]);
  r=await call("get","/api/skills/matrix",tech,{query:{groupe:"sterile"}});
  assert.equal(r.status,403);
});

test("import Excel : aperçu puis enregistrement",async()=>{
  const {call,f}=harness(seed);
  await call("post","/api/skills/elements",admin,{body:{groupe:"sterile",items:[{type:"machine",machine_tag:"FIL-1",code:"FIL-1",libelle:"Remplisseuse"},{type:"competence",code:"C-LOTO",libelle:"LOTO"}]}});
  const m=(await call("get","/api/skills/matrix",admin,{query:{groupe:"sterile"}})).body;
  const buffer=buildSkillWorkbook({groupLabel:"Stérile",unitLabel:"",elements:m.elements,people:m.people,evaluations:[],exportedBy:"x"});
  // Modifie le classeur exporté : on remplace deux cellules vides par des niveaux en réécrivant le XML de la feuille.
  const {readXlsx}=await import("../server/excel.js");
  const rows=readXlsx(buffer);assert.equal(rows.find(r=>r[0]==="Matricule")[5],"FIL-1");
  const file=Buffer.from(buffer).toString("base64");
  let r=await call("post","/api/skills/import",sup,{body:{groupe:"sterile",file}});
  assert.equal(r.status,200);assert.equal(r.body.changements,0);assert.equal(r.body.applique,false);
  const {makeStyledXlsx}=await import("../server/excel.js");
  const edited=makeStyledXlsx([{name:"Matrice",rows:[["Matricule","Nom","Prénom","Fonction","Unités","FIL-1","C-LOTO","INCONNU"],["M1","ALPHA","Ali","","",3,"2",""],["","BETA","Bilal","","","x",4,""]]}]);
  r=await call("post","/api/skills/import",sup,{body:{groupe:"sterile",file:edited.toString("base64")}});
  assert.equal(r.body.changements,3);assert.equal(r.body.nb_erreurs,1);assert.deepEqual(r.body.codes_inconnus,["INCONNU"]);
  r=await call("post","/api/skills/import",sup,{body:{groupe:"sterile",file:edited.toString("base64"),apply:true}});
  assert.equal(r.status,400,"erreurs à confirmer");
  r=await call("post","/api/skills/import",sup,{body:{groupe:"sterile",file:edited.toString("base64"),apply:true,ignorer_erreurs:true}});
  assert.equal(r.status,200);assert.equal(r.body.modifies,3);
  assert.equal(f.db.skm_evaluations.length,3);
  assert.ok(f.db.skm_historique.every(h=>h.source==="excel"));
});
