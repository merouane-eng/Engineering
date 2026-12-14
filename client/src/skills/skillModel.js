// Modèle partagé (client + serveur) de la Skill matrix : groupes, niveaux, couverture.
import {LOCALISATION_GROUPS,localisationGroup,canonicalLocalisationCode} from "../locationModel.js";

// Groupes proposés : chaque groupe a ses propres machines et compétences, et un seul métier (service de l'Effectif).
// Stérile et OSD = Maintenance seulement ; Électricité et Instrumentation interviennent sur toutes les unités de production.
export const SKILL_GROUP_IDS=["sterile","osd","electricite","instrumentation"];
const GROUP_RULES={
  sterile:{service:"maintenance",unitGroups:["sterile"]},
  osd:{service:"maintenance",unitGroups:["osd"]},
  electricite:{service:"electricite",unitGroups:["sterile","osd","electricite"]},
  instrumentation:{service:"instrumentation",unitGroups:["sterile","osd","instrumentation"]}
};
const SERVICE_LABEL={maintenance:"Maintenance",electricite:"Électricité",instrumentation:"Instrumentation"};
export const SKILL_GROUPS=SKILL_GROUP_IDS.map(id=>LOCALISATION_GROUPS.find(g=>g.id===id)).filter(Boolean)
  .map(g=>({id:g.id,label:g.label,service:SERVICE_LABEL[GROUP_RULES[g.id].service]}));
export const normService=v=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z]/g,"");
/** Le salarié fait-il partie du métier du groupe ? (Électricien et Électricité sont équivalents.) */
export const serviceMatchesGroup=(groupe,service)=>{
  const want=GROUP_RULES[groupe]?.service,got=normService(service);
  if(!want||!got)return false;
  if(want==="electricite")return got.startsWith("electric");
  if(want==="instrumentation")return got.startsWith("instrument");
  return got===want;
};
/** Unités d'un groupe parmi une liste de codes. */
export const unitsForGroup=(groupe,units)=>(units||[]).filter(u=>GROUP_RULES[groupe]?.unitGroups.includes(localisationGroup(canonicalLocalisationCode(u)).id));
export const skillGroupOf=unit=>{const g=localisationGroup(canonicalLocalisationCode(unit));return SKILL_GROUP_IDS.includes(g.id)?g.id:null;};

export const LEVELS=[
  {value:0,short:"0",label:"Non formé",desc:"Aucune formation sur cet élément."},
  {value:1,short:"1",label:"En formation",desc:"Connaît le principe, apprend avec un formateur."},
  {value:2,short:"2",label:"Sous supervision",desc:"Intervient avec l'aide ou le contrôle d'un collègue."},
  {value:3,short:"3",label:"Autonome",desc:"Intervient seul, en sécurité, dans les délais."},
  {value:4,short:"4",label:"Expert / formateur",desc:"Diagnostique les cas difficiles et forme les autres."}
];
export const levelLabel=v=>LEVELS.find(l=>l.value===Number(v))?.label||"Non évalué";
export const ELEMENT_TYPES={machine:"Machine",competence:"Compétence"};
export const COMPETENCE_CATEGORIES=["Mécanique","Électrique","Automatisme","Instrumentation","Pneumatique / hydraulique","Utilités","Qualité / BPF","Sécurité","Méthode","Autre"];
export const DEFAULT_REQUIRED=3;

export const validLevel=v=>{
  if(v===null||v===undefined||v==="")return null;
  const n=Number(String(v).trim().replace(",","."));
  return Number.isInteger(n)&&n>=0&&n<=4?n:undefined;
};

// Un élément d'une unité ne concerne que les personnes affectées à cette unité ; sans unité = tout le groupe.
export const applies=(element,person)=>!element.unite||(person.units||[]).includes(element.unite);

// Statut d'une case : ok (niveau ≥ requis), warn (1 niveau en dessous), bad (≥ 2 en dessous), none (non évalué), na.
export function cellStatus(element,person,level){
  if(!applies(element,person))return "na";
  if(level===null||level===undefined)return "none";
  const gap=Number(element.niveau_requis??DEFAULT_REQUIRED)-Number(level);
  return gap<=0?"ok":gap===1?"warn":"bad";
}

const key=(p,e)=>p+":"+e;
export function evaluationIndex(evaluations){
  const map=new Map();
  for(const ev of evaluations||[])map.set(key(ev.effectif_id,ev.element_id),ev);
  return map;
}

// Indicateurs : couverture par personne, par élément, risques (moins de 2 personnes qualifiées).
export function matrixStats(elements,people,evaluations){
  const index=evaluations instanceof Map?evaluations:evaluationIndex(evaluations);
  const byPerson=new Map(),byElement=new Map();
  let applicable=0,qualified=0,gaps=0,missing=0;
  for(const e of elements)byElement.set(e.id,{applicable:0,qualified:0,experts:0,evaluated:0});
  for(const p of people){
    const s={applicable:0,qualified:0,gaps:0,evaluated:0};
    for(const e of elements){
      if(!applies(e,p))continue;
      const level=index.get(key(p.id,e.id))?.niveau;
      const st=cellStatus(e,p,level),es=byElement.get(e.id);
      s.applicable++;es.applicable++;applicable++;
      if(st==="none"){missing++;continue;}
      s.evaluated++;es.evaluated++;
      if(st==="ok"){s.qualified++;es.qualified++;qualified++;}else{s.gaps++;gaps++;}
      if(Number(level)===4)es.experts++;
    }
    s.pct=s.applicable?Math.round(100*s.qualified/s.applicable):null;
    byPerson.set(p.id,s);
  }
  for(const es of byElement.values())es.pct=es.applicable?Math.round(100*es.qualified/es.applicable):null;
  const risks=elements.filter(e=>{const es=byElement.get(e.id);return es.applicable>0&&es.qualified<2;});
  return {byPerson,byElement,applicable,qualified,gaps,missing,risks,
    pct:applicable?Math.round(100*qualified/applicable):null};
}

export const normKey=v=>String(v??"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/\s+/g," ").trim();

// Lecture de la feuille « Matrice » : ligne d'en-tête commençant par « Matricule », un code d'élément par colonne.
export function parseMatrixSheet(rows,elements,people){
  const headerIndex=rows.findIndex(r=>normKey(r?.[0])==="matricule");
  if(headerIndex<0)throw new Error("Ligne d'en-tête « Matricule » introuvable dans la première feuille.");
  const header=rows[headerIndex].map(v=>String(v??"").trim());
  const byCode=new Map(elements.map(e=>[normKey(e.code),e]));
  const columns=[],unknownCodes=[];
  header.forEach((h,i)=>{
    if(i<5||!h)return;
    if(["couverture","couverture %","% couverture"].includes(normKey(h)))return;
    const el=byCode.get(normKey(h));
    if(el)columns.push([i,el]);else unknownCodes.push(h);
  });
  const byMatricule=new Map(people.filter(p=>p.matricule).map(p=>[normKey(p.matricule),p]));
  const byName=new Map();
  for(const p of people){const k=normKey(p.nom+" "+p.prenom);byName.set(k,byName.has(k)?null:p);}
  const changes=[],errors=[],seen=new Set();
  for(let r=headerIndex+1;r<rows.length;r++){
    const row=rows[r]||[];
    const mat=String(row[0]??"").trim(),nom=String(row[1]??"").trim(),prenom=String(row[2]??"").trim();
    if(!mat&&!nom)continue;
    if(["type","niveau requis"].includes(normKey(mat)))continue;
    const person=(mat&&byMatricule.get(normKey(mat)))||byName.get(normKey(nom+" "+prenom));
    if(!person){errors.push("Ligne "+(r+1)+" : personne introuvable dans ce groupe ("+(mat||nom+" "+prenom)+").");continue;}
    if(seen.has(person.id)){errors.push("Ligne "+(r+1)+" : "+person.nom+" "+person.prenom+" apparaît deux fois.");continue;}
    seen.add(person.id);
    for(const [i,el] of columns){
      const raw=row[i];
      if(raw===undefined||raw===null||String(raw).trim()===""||String(raw).trim()==="—"||String(raw).trim()==="-")continue;
      const level=validLevel(raw);
      if(level===undefined){errors.push("Ligne "+(r+1)+", "+el.code+" : « "+raw+" » n'est pas un niveau de 0 à 4.");continue;}
      if(!applies(el,person)){errors.push("Ligne "+(r+1)+", "+el.code+" : "+person.nom+" n'est pas affecté(e) à "+el.unite+".");continue;}
      changes.push({effectif_id:person.id,element_id:el.id,niveau:level});
    }
  }
  return {changes,errors,unknownCodes,columns:columns.length};
}
