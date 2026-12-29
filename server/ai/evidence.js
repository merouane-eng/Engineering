// AI Technician Copilot : analyse AVANT réponse (déterministe, sans IA).
// 1. identifier l'équipement (TAG exact, désignation avec numéro / chiffre romain, synonymes français) ;
// 2. rechercher l'historique PERTINENT (filtres structurés équipement / composant / symptôme + recherche plein texte) ;
// 3. calculer des faits vérifiables (CALC-x) ; 4. détecter contradictions et anomalies ;
// 5. plafonner la confiance selon la quantité de preuves ; 6. valider la réponse avant affichage.
// Rien n'est inventé : chaque fait renvoie à des WO réels ou à un calcul sur ces WO.
import {norm,keywords,conceptsOf,CONCEPT_BY_ID,GENERIC_COMPONENTS,conceptLabel} from "./text.js";
import {search,rootCause} from "./engines.js";
import {KNOWLEDGE} from "./knowledge.js";
import {localized} from "./knowledgeEn.js";
import {buildPlan,headline,symptomChoices,frequentFailures} from "./plan.js";

const DAY=86400000;
const tt=d=>Date.parse(String(d).slice(0,10)+"T12:00:00Z");
const daysBetween=(a,b)=>Math.round((tt(b)-tt(a))/DAY);
const addDays=(d,n)=>new Date(tt(d)+n*DAY).toISOString().slice(0,10);
const short=(s,n=200)=>String(s||"").replace(/_x000D_/gi," ").replace(/\s+/g," ").trim().slice(0,n);
const median=xs=>{const s=xs.filter(Number.isFinite).sort((a,b)=>a-b);if(!s.length)return null;const m=Math.floor(s.length/2);return s.length%2?s[m]:(s[m-1]+s[m])/2;};
const woKey=p=>"WO-"+(p.wo||p.id);
const isComp=id=>CONCEPT_BY_ID[id]?.kind==="component";
const isSym=id=>CONCEPT_BY_ID[id]?.kind==="symptom";

// ------------------------------------------------------------------ langue des textes générés
// fr, en, ar (arabe et darija en lettres arabes), dl (darija en lettres latines, termes techniques en français).
const pick=(lang,o)=>lang==="en"?o.en:lang==="ar"||lang==="darija"?(lang==="darija"&&o.da?o.da:o.ar):lang==="darija_latin"?(o.dl||o.fr):o.fr;
export const INSUFFICIENT={fr:"Informations vérifiées insuffisantes.",en:"Insufficient verified information.",ar:"المعلومات المؤكدة غير كافية.",darija:"المعلومات المؤكدة ماشي كافية.",darija_latin:"Les informations vérifiées ma kafyinch (insuffisantes)."};
const insufficient=lang=>INSUFFICIENT[lang]||INSUFFICIENT.fr;
const lbl=(id,lang)=>conceptLabel(id,lang==="en"?"en":"fr");

// ------------------------------------------------------------------ 1. identification de l'équipement
// Synonymes (texte normalisé) → mot de famille présent dans les désignations Engineering.
const FAMILY=[
  ["blister",["blistereuse","blisteuse","blistreuse","blisteur","blistering","blisters","blister","بليستر","البليستر","بليسترز"]],
  ["cartoner",["encartonneuse","cartonneuse","etuyeuse","etuieuse","cartonner","cartonnig","cartonning","cartoning","cartoner","carton machine","encartonnage","كارتونر"]],
  ["compression",["comprimeuse","presse a comprimer","machine a comprimer","compresseuse","comprime","compression"]],
  ["de-duster",["depoussiereur","depoussiereuse","dedusteur","de duster","deduster","de-duster"]],
  ["labeling",["etiqueteuse","etiquetteuse","etiqueteur","lablling","labelling","labeling","labeler"]],
  ["metal detector",["detecteur de metaux","detecteur de metal","detecteur metaux","detecteur metal","metal detecteur","metal detector"]],
  ["filling",["remplisseuse","filling"]],
  ["blender",["melangeur","blender"]],
  ["coating",["pelliculeuse","pelliculage","drageifieuse","enrobeuse","coating"]],
  ["granulator",["granulateur","granulatrice","granulator"]],
  ["autoclave",["autoclave","sterilisateur a vapeur","steam sterilizer"]],
  ["deblistering",["deblistereuse","deblistering"]],
  ["capping",["capsuleuse","sertisseuse","capping"]],
  ["washing",["laveuse","washing"]],
  ["inspection",["mireuse","inspection"]]
];
const SYN=FAMILY.flatMap(([fam,list])=>list.map(s=>[norm(s),norm(fam)])).sort((a,b)=>b[0].length-a[0].length);
const DES_STOP=new Set(["machine","machines","system","systeme","unit","unite","the","de","du","la","le","des","for","and","et","a","n","no"]);
const ROMAN={i:1,ii:2,iii:3,iv:4,v:5,vi:6,vii:7,viii:8,ix:9,x:10};
const ORD={premiere:1,premier:1,"1ere":1,"1er":1,first:1,deuxieme:2,second:2,seconde:2,"2eme":2,"2e":2,troisieme:3,third:3,"3eme":3,"3e":3,quatrieme:4,fourth:4,"4eme":4,"4e":4};
const AR_NUM={"الأولى":1,"الاولى":1,"الأول":1,"الثانية":2,"الثاني":2,"الثالثة":3,"الثالث":3,"الرابعة":4,"الرابع":4,"واحد":1,"زوج":2,"جوج":2,"ثلاثة":3,"تلاتة":3,"ربعة":4};

function canon(text){let n=" "+norm(text)+" ";for(const [s,f] of SYN)n=n.split(" "+s+" ").join(" "+f+" ");
  // Fins de mots fréquentes : « blistereuses », « cartoneuse »…
  return n.replace(/ blister[a-z]+ /g," blister ").replace(/ carton[a-z]* machine /g," cartoner ").trim();}
function designationParts(des){
  const words=canon(des).split(" ").filter(Boolean);
  const nums=[],fam=[];let roman=false;
  for(const w of words){if(/^\d{1,2}$/.test(w))nums.push(Number(w));else if(ROMAN[w]&&words.length>1){nums.push(ROMAN[w]);roman=true;}else if(!DES_STOP.has(w)&&w.length>=3&&!/\d/.test(w))fam.push(w);}
  return {fam:[...new Set(fam)],num:nums.length?nums[nums.length-1]:null,roman};
}
// Numéros cités dans la question (hors TAG, WO, mesures).
function queryNumbers(raw,canonText){
  const out=new Set();const words=canonText.split(" ");
  words.forEach((w,i)=>{
    const prev=words[i-1]||"",next=words[i+1]||"";
    if(/^0?\d$/.test(w)&&!/^(min|mn|h|heures?|hours?|jours?|days?|j|bar|mm|cm|kg|g|v|a|kw|rpm|tr|fois|times|pannes?)$/.test(next)&&!/^(wo|ot|pm|alarme|alarm|code|defaut|erreur|error|e|u|n)$/.test(prev))out.add(Number(w));
    if(ROMAN[w]&&w!=="i"&&w!=="v"&&w!=="x"){out.add(ROMAN[w]);out.roman=true;}
    if(w==="i"&&/^(machine|blister|cartoner|blender|granulator|compression)$/.test(prev))out.add(1);
    if(ORD[w])out.add(ORD[w]);
  });
  for(const m of canonText.matchAll(/\b(?:n|no|numero|num|number)\s*(\d{1,2})\b/g))out.add(Number(m[1]));
  for(const [k,v] of Object.entries(AR_NUM))if(String(raw).includes(k))out.add(v);
  const list=[...out];list.roman=Boolean(out.roman);return list;
}
const tagKey=t=>{const m=String(t).toLowerCase().replace(/\s+/g,"").match(/^([a-z]{2,4})-?0*(\d{1,4})$/);return m?m[1]+Number(m[2]):null;};
function tagsIn(raw,data){
  const keys=new Map();for(const tag of data.machines.keys()){const k=tagKey(tag);if(k)keys.set(k,tag);}
  const found=[];const s=String(raw||"").toLowerCase();const n=" "+norm(raw)+" ";
  for(const tag of data.machines.keys())if(n.includes(" "+norm(tag)+" "))found.push(tag);
  for(const m of s.matchAll(/(?<![a-z0-9])([a-z]{3})\s*[-_ ]?\s*0*(\d{1,4})(?![0-9])/g)){const tag=keys.get(m[1]+Number(m[2]));if(tag&&!found.includes(tag))found.push(tag);}
  return found;
}
function unitsIn(raw,data){
  const n=" "+norm(raw)+" ";const out=[];
  for(const u of new Set([...data.machines.values()].map(m=>m.unite).filter(Boolean))){
    const v=[u,u.replace("-","/"),u.replace("-"," "),u.replace(/-/,"")];if(v.some(x=>n.includes(" "+norm(x)+" ")))out.push(u);}
  return out;
}
// Marque et modèle de la fiche machine : « videojet », « GA11 », « MB25 »…
const BRAND_STOP=new Set("machine machines china chine germany france italy italie india inde pharma pharmaceutical equipment equipement company group industrie industries technology technologies international systems systeme none inconnu unknown".split(" "));
export function brandWords(m){
  const brand=norm(m?.marque).split(/[ /.-]+/).filter(w=>w.length>=4&&!/\d/.test(w)&&!BRAND_STOP.has(w));
  const model=norm(m?.modele).split(/[ /]+/).filter(w=>w.length>=3&&/\d/.test(w)&&w!=="n/a");
  return {brand,model};
}
/** Machines dont la marque ou le modèle est écrit dans la question (modèle exact d'abord). */
function byBrand(raw,data){
  const words=new Set(norm(raw).split(/[ /.-]+/)),n=" "+norm(raw)+" ";
  const list=[...data.machines.values()].map(m=>{const {brand,model}=brandWords(m);
    return {tag:m.tag,b:brand.some(w=>words.has(w)),m:model.some(w=>n.includes(" "+w+" ")&&(/[a-z]/.test(w)||brand.some(x=>words.has(x))))};}).filter(x=>x.b||x.m);
  const exact=list.filter(x=>x.m);return {tags:(exact.length?exact:list).map(x=>x.tag),exact:exact.length>0};
}
const cand=(data,tag,counts)=>{const m=data.machines.get(tag);return {tag,designation:m?.designation||"",unite:m?.unite||"",pannes:counts?.get(tag)||0};};

/**
 * Équipement visé par le message.
 * statut : "tag" (TAG cité), "designation" (désignation unique), "reponse_clarification", "memoire",
 *          "plusieurs" (plusieurs TAG cités), "ambigu" (plusieurs candidats : demander), "aucun".
 */
export function resolveEquipment(text,data,memory={}){
  const raw=String(text||"");const counts=new Map();for(const p of data.pannes)counts.set(p.machine,(counts.get(p.machine)||0)+1);
  const tags=tagsIn(raw,data);
  if(tags.length===1)return {statut:"tag",machine:tags[0],machines:tags,candidats:[]};
  if(tags.length>1)return {statut:"plusieurs",machine:null,machines:tags,candidats:tags.map(t=>cand(data,t,counts))};
  const c=" "+canon(raw)+" ";const nums=queryNumbers(raw,c.trim());const units=unitsIn(raw,data);
  // Réponse à une demande de précision : choisir parmi les candidats proposés.
  const prev=(memory.candidats||[]).filter(t=>data.machines.has(t));
  if(prev.length){
    let pool=prev;
    if(units.length)pool=pool.filter(t=>units.includes(data.machines.get(t).unite));
    if(nums.length){const byNum=pool.filter(t=>nums.includes(designationParts(data.machines.get(t).designation).num));if(byNum.length)pool=byNum;
      if(nums.roman){const r=pool.filter(t=>designationParts(data.machines.get(t).designation).roman);if(r.length)pool=r;}}
    if(pool.length===1&&(units.length||nums.length))return {statut:"reponse_clarification",machine:pool[0],machines:[pool[0]],candidats:[]};
  }
  // Désignation : tous les mots de famille de la désignation présents dans la question.
  let matches=[];
  for(const m of data.machines.values()){
    const {fam,num}=designationParts(m.designation);if(!fam.length)continue;
    const ok=fam.every(w=>c.includes(" "+w+" ")||(w.length>=6&&c.includes(" "+w.slice(0,6))));
    if(ok)matches.push({tag:m.tag,num,roman:designationParts(m.designation).roman,unite:m.unite,len:fam.join(" ").length,fam});
  }
  // Désignation la plus précise d'abord (« blister machine » ne doit pas l'emporter sur « deblistering machine »).
  if(matches.length){const best=Math.max(...matches.map(x=>x.len));matches=matches.filter(x=>x.len===best);}
  if(units.length){const u=matches.filter(x=>units.includes(x.unite));if(u.length)matches=u;}
  if(nums.length){const withNum=matches.filter(x=>nums.includes(x.num));if(withNum.length)matches=withNum;
    // « II » écrit en chiffres romains : la désignation écrite de la même façon est la bonne.
    if(nums.roman){const r=matches.filter(x=>x.roman);if(r.length)matches=r;}}
  if(matches.length===1)return {statut:"designation",machine:matches[0].tag,machines:[matches[0].tag],candidats:[]};
  if(matches.length>1){
    const list=matches.map(x=>cand(data,x.tag,counts)).sort((a,b)=>b.pannes-a.pannes||a.tag.localeCompare(b.tag));
    // La machine de la conversation fait partie des candidats et rien ne la contredit : on la garde.
    if(memory.machine&&list.some(x=>x.tag===memory.machine)&&!nums.length&&!units.length)return {statut:"memoire",machine:memory.machine,machines:[memory.machine],candidats:[]};
    return {statut:"ambigu",machine:null,machines:[],candidats:list.slice(0,12),total_candidats:list.length};
  }
  // TAG écrit mais inconnu (ou hors du périmètre du compte) : on le dit, on ne le remplace pas par une autre machine.
  const unknown=[...String(raw).matchAll(/\b([A-Za-z]{2,4})\s?-\s?(\d{2,4})\b/g)].map(m=>m[1].toUpperCase()+"-"+m[2]).filter(t=>!/^(WO|OT|PM|KB|DIAG|DEM|U\d)$/.test(t.split("-")[0]));
  if(unknown.length)return {statut:"tag_inconnu",machine:null,machines:[],candidats:[],inconnus:[...new Set(unknown)]};
  const br=byBrand(raw,data);const mem=memory.machine&&data.machines.has(memory.machine);
  if(br.tags.length&&br.tags.length<=12&&!(mem&&(br.tags.includes(memory.machine)||!br.exact))){
    let tags=br.tags;if(units.length){const u=tags.filter(t=>units.includes(data.machines.get(t).unite));if(u.length)tags=u;}
    if(tags.length===1)return {statut:"marque",machine:tags[0],machines:tags,candidats:[]};
    return {statut:"ambigu",machine:null,machines:[],candidats:tags.map(t=>cand(data,t,counts)).sort((a,b)=>b.pannes-a.pannes||a.tag.localeCompare(b.tag)),total_candidats:tags.length};
  }
  if(mem)return {statut:"memoire",machine:memory.machine,machines:[memory.machine],candidats:[]};
  return {statut:"aucun",machine:null,machines:[],candidats:[]};
}

// ------------------------------------------------------------------ 2. recherche des preuves pertinentes
export function analyseQuery(text){
  const concepts=conceptsOf(text);
  const comps=concepts.filter(isComp);
  const specific=comps.filter(c=>!GENERIC_COMPONENTS.has(c));const kws=[...new Set(keywords(text))];
  return {concepts,components:comps,specific,generic:comps.filter(c=>GENERIC_COMPONENTS.has(c)),
    symptoms:concepts.filter(isSym),keywords:kws,componentWords:kws.filter(w=>w.length>=4&&conceptsOf(w).some(c=>specific.includes(c)))};
}
const problemConcepts=p=>p._pc||(p._pc=conceptsOf(p.probleme));
const problemWords=p=>p._pw||(p._pw=norm(p.probleme).split(" ").filter(w=>w.length>=4));
function lev(a,b){if(Math.abs(a.length-b.length)>2)return 9;const d=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){let prev=d[0];d[0]=i;for(let j=1;j<=b.length;j++){const t=d[j];d[j]=Math.min(d[j]+1,d[j-1]+1,prev+(a[i-1]===b[j-1]?0:1));prev=t;}}return d[b.length];}
// Le mot précis de l'organe (« tendeur », « goupille »…) est cité dans le problème, fautes de frappe comprises.
const namesPart=(p,q)=>q.componentWords.some(w=>problemWords(p).some(x=>x.startsWith(w)||w.startsWith(x)&&x.length>=5||(w.length>=6&&lev(w,x.slice(0,w.length+1))<=2)));
/** Pertinence d'un WO : 3 = même organe nommé, 2 = même composant dans le problème, 1 = composant dans l'action, 0 = non pertinent. */
function relevance(p,q,score,top){
  const comps=p.a.components;
  if(q.specific.length){
    const inProblem=q.specific.filter(c=>problemConcepts(p).includes(c)||p.a.category===c);
    if(inProblem.length)return namesPart(p,q)||q.generic.some(c=>problemConcepts(p).includes(c))?3:2;
    if(q.specific.some(c=>comps.includes(c)))return 1;
    return 0;
  }
  if(q.generic.length||q.symptoms.length){
    const shared=[...q.generic,...q.symptoms].filter(c=>comps.includes(c)||p.a.symptoms.includes(c));
    if(!shared.length)return 0;
    return score>=0.5*top?(shared.length>=2?2:1):score>=0.3*top?1:0;
  }
  if(!q.keywords.length)return 0;
  return score>=Math.max(2,0.5*top)?1:0;
}
function enrich(data,p,{today,rel,score,matched}){
  return {cle:woKey(p),id:p.id,wo:p.wo,date:p.date,machine:p.machine,designation:p.designation,unite:p.unite,
    probleme:short(p.probleme,220),action:short(p.commentaire,260),pieces:short(p.pieces,160),technicien:p.technicien,arret_min:p.downtime,statut:p.statut,
    composant:lbl(p.a.category),pertinence:rel>=2?"forte":"moyenne",score:score??null,correspondances:matched||[],recidive:recurrenceOf(data,p,today)};
}
export function recurrenceOf(data,p,today){
  if(!p)return null;
  const next=data.pannes.find(q=>q.machine===p.machine&&q.id!==p.id&&(q.date>p.date||(q.date===p.date&&q.id>p.id))&&
    (p.a.category!=="autre"?q.a.category===p.a.category:false));
  if(next){const d=daysBetween(p.date,next.date);if(d<=30)return {statut:"recidive",jours:d,wo:next.wo,id:next.id};}
  if(daysBetween(p.date,today)<30)return {statut:"trop_recent"};
  return {statut:"sans_recidive_30j"};
}
const prefixOf=tag=>String(tag||"").split("-")[0];
// Pour les calculs : le niveau de pertinence le plus précis qui compte au moins 3 pannes.
function focus(list){for(const t of [3,2]){const l=list.filter(x=>x.rel>=t);if(l.length>=3)return l.map(x=>x.p);}return list.map(x=>x.p);}
/** Texte de la question sans le nom de l'équipement (« détecteur de métaux » n'est pas un capteur en panne). */
export function withoutEquipmentWords(text,data,machines){
  if(!machines?.length)return String(text||"");
  const drop=new Set();for(const t of machines){const m=data.machines.get(t);if(m){for(const w of designationParts(m.designation).fam)drop.add(w);const b=brandWords(m);for(const w of [...b.brand,...b.model])drop.add(w);}}
  return canon(String(text||"").replace(/(?<![a-z0-9])[a-z]{3}\s*[-_ ]?\s*\d{1,4}(?![0-9])/gi," ")).split(" ").filter(w=>!drop.has(w)&&!(w.length>=6&&[...drop].some(d=>d.length>=6&&w.startsWith(d.slice(0,6))))).join(" ");
}

/** Preuves pertinentes : même équipement (filtrées par composant / symptôme), autres équipements (même famille de préférence). */
export function retrieveEvidence(data,index,{text,machines=[],today,limit=8}){
  const q=analyseQuery(text);const byId=new Map(data.pannes.map(p=>[p.id,p]));
  const targets=new Set(machines.filter(m=>data.machines.has(m)));
  const sameAll=[];
  for(const m of targets){
    const res=search(index,text,{machine:m,type:"WO"},{limit:200}).resultats;const top=res[0]?.score||0;
    for(const r of res){const p=byId.get(r.id);if(!p)continue;const rel=relevance(p,q,r.score,top);if(rel)sameAll.push({p,rel,score:r.score,matched:r.correspondances});}
    // Pannes du composant visé que le texte libre n'a pas remontées (filtre structuré).
    if(q.specific.length)for(const p of data.pannes){if(p.machine!==m||sameAll.some(x=>x.p.id===p.id))continue;
      if(q.specific.some(c=>p.a.category===c||problemConcepts(p).includes(c)))sameAll.push({p,rel:namesPart(p,q)||q.generic.some(c=>problemConcepts(p).includes(c))?3:2,score:0,matched:q.specific.map(c=>lbl(c))});}
  }
  sameAll.sort((a,b)=>b.rel-a.rel||b.score-a.score||(a.p.date<b.p.date?1:-1));
  const families=new Set([...targets].map(prefixOf));
  const res=search(index,text,{type:"WO"},{limit:200}).resultats.filter(r=>!targets.has(r.machine));
  const topO=res[0]?.score||0;const others=[];
  // Même appareil monté ailleurs : même marque, ou machine dont un WO cite cette marque (« videojet » sur la ligne tubes).
  // Ses pannes valent mieux que celles d'un autre type d'appareil qui partage seulement un mot.
  const brands=[...new Set([...targets].flatMap(t=>brandWords(data.machines.get(t)).brand))];const related=new Set();
  if(brands.length){for(const m of data.machines.values())if(!targets.has(m.tag)&&[...targets].some(t=>prefixOf(t)===prefixOf(m.tag))&&brandWords(m).brand.some(w=>brands.includes(w)))related.add(m.tag);
    for(const p of data.pannes)if(!targets.has(p.machine)&&!related.has(p.machine)){const n=norm(p.probleme+" "+p.commentaire);if(brands.some(b=>n.includes(b)))related.add(p.machine);}}
  const near=new Map();const wanted=[...q.specific,...(q.specific.length?[]:q.symptoms)];
  if(related.size&&wanted.length)for(const p of data.pannes)if(related.has(p.machine)&&wanted.some(c=>p.a.category===c||problemConcepts(p).includes(c))){
    const cite=brands.some(b=>norm(p.probleme+" "+p.commentaire).includes(b));near.set(p.id,{p,rel:3,score:(topO||5)*(cite?2:1.6),matched:q.specific.map(c=>lbl(c))});}
  for(const r of res){
    const p=byId.get(r.id);if(!p||near.has(p.id))continue;
    if(r.score<Math.max(2,0.35*topO))continue;
    // Autre équipement : il faut partager un composant précis (pas seulement « alarme », « casse » ou de la visserie).
    const shared=q.specific.filter(c=>p.a.category===c||problemConcepts(p).includes(c));
    if(q.specific.length&&!shared.length)continue;
    if(!q.specific.length&&!(families.has(prefixOf(p.machine))&&relevance(p,q,r.score,topO)))continue;
    const fam=families.has(prefixOf(p.machine));
    others.push({p,rel:shared.length?(namesPart(p,q)?3:2):1,score:r.score*(fam?1.5:1),matched:r.correspondances});
  }
  if(near.size>=2)others.length=0;others.push(...near.values());
  others.sort((a,b)=>b.score-a.score||(a.p.date<b.p.date?1:-1));
  const recent=[...targets].flatMap(m=>data.pannes.filter(p=>p.machine===m)).sort((a,b)=>a.date<b.date?1:-1).slice(0,3);
  return {query:q,
    meme_equipement:sameAll.slice(0,limit).map(x=>enrich(data,x.p,{today,...x})),
    autres_equipements:targets.size?others.slice(0,Math.ceil(limit/2)).map(x=>enrich(data,x.p,{today,...x})):others.slice(0,limit).map(x=>enrich(data,x.p,{today,...x})),
    pertinents:focus(sameAll),pertinentsAutres:focus(others),
    recents:recent.map(p=>({cle:woKey(p),id:p.id,wo:p.wo,date:p.date,machine:p.machine,probleme:short(p.probleme,160),action:short(p.commentaire,180)})),
    total_equipement:[...targets].reduce((a,m)=>a+data.pannes.filter(p=>p.machine===m).length,0)};
}

// ------------------------------------------------------------------ 3. faits calculés et niveau de preuve
export function evidenceLevel(nSame,nOther,identified){
  if(nSame>=3)return "suffisant";
  if(nSame>=1||nOther>=1)return "partiel";
  return identified?"insuffisant":"insuffisant";
}
export function confidenceCap(nSame){return nSame>=5?"elevee":nSame>=3?"moyenne":"faible";}
const CONF_ORDER=["faible","moyenne","elevee"];
export const capConfidence=(c,cap)=>CONF_ORDER[Math.min(Math.max(0,CONF_ORDER.indexOf(c)),CONF_ORDER.indexOf(cap))]||"faible";

export function computeFacts(data,{machine,relevant,query,today,lang="fr"}){
  const facts=[];const add=(texte,sources,valeur)=>facts.push({cle:"CALC-"+(facts.length+1),texte,sources,valeur});
  if(!machine)return facts;
  const m=data.machines.get(machine);const all=data.pannes.filter(p=>p.machine===machine);
  const what=query.specific.length?query.specific.map(c=>lbl(c,lang)).join(", "):query.symptoms.length?query.symptoms.map(c=>lbl(c,lang)).join(", "):null;
  add(pick(lang,{fr:`${machine} (${m?.designation||"—"}, ${m?.unite||"—"}) : ${all.length} WO enregistrés dans SOPHAL GMAO`+(all.length?` du ${all[0].date} au ${all.at(-1).date}.`:"."),
    en:`${machine} (${m?.designation||"—"}, ${m?.unite||"—"}): ${all.length} work orders recorded in SOPHAL GMAO`+(all.length?` from ${all[0].date} to ${all.at(-1).date}.`:"."),
    ar:`${machine} (${m?.designation||"—"}، ${m?.unite||"—"}) : ${all.length} أمر عمل مسجل في SOPHAL GMAO`+(all.length?` من ${all[0].date} إلى ${all.at(-1).date}.`:"."),
    dl:`${machine} (${m?.designation||"—"}, ${m?.unite||"—"}) : ${all.length} WO msajlin f SOPHAL GMAO`+(all.length?` men ${all[0].date} l ${all.at(-1).date}.`:".")}),[],all.length);
  const rel=[...relevant].sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:a.id-b.id);
  if(!rel.length){
    if(what)add(pick(lang,{fr:`Aucune panne similaire (${what}) trouvée sur ${machine}.`,en:`No similar failure (${what}) found on ${machine}.`,ar:`لا يوجد عطل مماثل (${what}) على ${machine}.`,dl:`Ma kayench panne similaire (${what}) 3la ${machine}.`}),[],0);
    return facts;
  }
  const keys=rel.map(woKey);
  add(pick(lang,{fr:`${rel.length} panne(s) similaire(s)${what?" ("+what+")":""} sur ${machine} : première le ${rel[0].date}, dernière le ${rel.at(-1).date}.`,
    en:`${rel.length} similar failure(s)${what?" ("+what+")":""} on ${machine}: first on ${rel[0].date}, last on ${rel.at(-1).date}.`,
    ar:`${rel.length} عطل مماثل${what?" ("+what+")":""} على ${machine}: الأول في ${rel[0].date}، والأخير في ${rel.at(-1).date}.`,
    dl:`${rel.length} panne(s) similaire(s)${what?" ("+what+")":""} 3la ${machine} : lowla f ${rel[0].date}, l'akhra f ${rel.at(-1).date}.`}),keys.slice(-4),rel.length);
  const gaps=[];for(let i=1;i<rel.length;i++)gaps.push(daysBetween(rel[i-1].date,rel[i].date));
  const med=median(gaps);
  if(med!=null)add(pick(lang,{fr:`Intervalle médian entre ces pannes : ${med} jour(s).`,en:`Median interval between these failures: ${med} day(s).`,ar:`المدة الوسيطة بين هذه الأعطال: ${med} يوم.`,dl:`L'intervalle médian bin had les pannes : ${med} jour(s).`}),keys.slice(-4),med);
  const n90=rel.filter(p=>p.date>addDays(today,-90)).length;
  add(pick(lang,{fr:`Sur les 90 derniers jours : ${n90} panne(s) similaire(s).`,en:`Last 90 days: ${n90} similar failure(s).`,ar:`خلال آخر 90 يوما: ${n90} عطل مماثل.`,dl:`F les 90 derniers jours : ${n90} panne(s) similaire(s).`}),rel.filter(p=>p.date>addDays(today,-90)).map(woKey).slice(-4),n90);
  const acts=new Map();for(const p of rel)for(const a of p.a.actions)acts.set(a,(acts.get(a)||[]).concat(p));
  const topActs=[...acts].sort((a,b)=>b[1].length-a[1].length).slice(0,3);
  if(topActs.length)add(pick(lang,{fr:"Actions enregistrées le plus souvent : ",en:"Most frequently recorded actions: ",ar:"الإجراءات الأكثر تسجيلا: ",dl:"Les actions li tsajlou bezaf : "})+topActs.map(([a,l])=>`${lbl(a,lang)} (${l.length})`).join(", ")+".",topActs.flatMap(([,l])=>l.slice(-3).map(woKey)),topActs[0][1].length);
  const last=rel.at(-1);const since=daysBetween(last.date,today);
  const r=recurrenceOf(data,last,today);
  add(pick(lang,{fr:`Dernière intervention similaire : ${woKey(last)} le ${last.date} (« ${short(last.commentaire,120)} »). `+(r?.statut==="recidive"?`Nouvelle panne similaire ${r.jours} jour(s) après.`:since<30?`Trop récente (${since} j) pour juger l'efficacité.`:`Aucune nouvelle panne similaire enregistrée depuis ${since} jours (cela ne prouve pas la cause).`),
    en:`Last similar intervention: ${woKey(last)} on ${last.date} ("${short(last.commentaire,120)}"). `+(r?.statut==="recidive"?`New similar failure ${r.jours} day(s) later.`:since<30?`Too recent (${since} d) to judge effectiveness.`:`No new similar failure recorded for ${since} days (this does not prove the cause).`),
    ar:`آخر تدخل مماثل: ${woKey(last)} في ${last.date} («${short(last.commentaire,120)}»). `+(r?.statut==="recidive"?`عطل مماثل جديد بعد ${r.jours} يوم.`:since<30?`حديث جدا (${since} يوم) للحكم على الفعالية.`:`لم يُسجل عطل مماثل منذ ${since} يوما (وهذا لا يثبت السبب).`),
    dl:`Akher intervention similaire : ${woKey(last)} f ${last.date} (« ${short(last.commentaire,120)} »). `+(r?.statut==="recidive"?`Panne similaire jdida ${r.jours} jour(s) men ba3d.`:since<30?`Jdida bezaf (${since} j) bach nhekmou 3la l'efficacité.`:`Ma tsajlet hatta panne similaire men ${since} jours (hadi ma tprouvich la cause).`)}),[woKey(last),...(r?.statut==="recidive"?["WO-"+(r.wo||r.id)]:[])],since);
  const dt=rel.reduce((a,p)=>a+(p.downtime||0),0);
  add(pick(lang,{fr:`Arrêt cumulé enregistré pour ces pannes : ${Math.round(dt/6)/10} h.`,en:`Total recorded downtime for these failures: ${Math.round(dt/6)/10} h.`,ar:`مجموع التوقف المسجل لهذه الأعطال: ${Math.round(dt/6)/10} ساعة.`,dl:`L'arrêt cumulé ta3 had les pannes : ${Math.round(dt/6)/10} h.`}),keys.slice(-4),Math.round(dt/6)/10);
  return facts;
}

// ------------------------------------------------------------------ 4. contradictions et anomalies
const NOT_SOLVED=/\b(pas|non|not|never|jamais)\s+(encore\s+)?(ete\s+)?(resolu|regle|repare|solved|fixed|resolved|repaired)|n est pas (resolu|regle|repare)|n a pas ete (resolu|regle|repare)|still (not|present|persist)|toujours (present|la|en panne)|persiste|persist|is not solved|isn t solved|not ok|ma tsegmetch|mazal/;
const SOLVED=/\b(is|was|has been|been|est|a ete|bien)\s+(solved|fixed|resolved|resolu|regle|repare)\b|probleme (est )?(resolu|regle)|problem (is )?(solved|fixed|resolved)|\b(works|working|fonctionne) (fine|well|properly|bien|normalement)\b|\bresolu\b|\bsolved\b/;
export function detectContradictions(data,items,{lang="fr"}={}){
  const out=[];const seen=new Set();
  for(const p of items){
    const pb=norm(p.probleme),cm=norm(p.commentaire);
    const ns=NOT_SOLVED.test(pb)||NOT_SOLVED.test(cm),sv=SOLVED.test(cm.replace(NOT_SOLVED,""))||SOLVED.test(pb.replace(NOT_SOLVED,""));
    if(ns&&sv&&!seen.has(p.id+"s")){seen.add(p.id+"s");
      out.push({type:"statut_contradictoire",sources:[woKey(p)],texte:pick(lang,{fr:`${woKey(p)} (${p.date}) se contredit : le problème indique « ${short(p.probleme,90)} » mais le commentaire indique « ${short(p.commentaire,90)} ». Résultat réel à vérifier auprès du technicien.`,
        en:`${woKey(p)} (${p.date}) is contradictory: the problem says "${short(p.probleme,90)}" but the comment says "${short(p.commentaire,90)}". Actual result to be checked with the technician.`,
        ar:`${woKey(p)} (${p.date}) متناقض: وصف المشكلة «${short(p.probleme,90)}» بينما التعليق «${short(p.commentaire,90)}». يجب التحقق من النتيجة الفعلية مع التقني.`,
        dl:`${woKey(p)} (${p.date}) fih contradiction : le problème y9oul « ${short(p.probleme,90)} » w le commentaire y9oul « ${short(p.commentaire,90)} ». Lazem tverifi m3a le technicien.`})});}
    if(sv&&p.a.category!=="autre"){
      const next=data.pannes.find(q=>q.machine===p.machine&&q.id!==p.id&&q.date>=p.date&&q.a.category===p.a.category&&(q.date>p.date||q.id>p.id));
      if(next&&daysBetween(p.date,next.date)<=7&&!seen.has(p.id+"r")){seen.add(p.id+"r");
        out.push({type:"recidive_apres_resolution",sources:[woKey(p),woKey(next)],texte:pick(lang,{fr:`${woKey(p)} déclare le problème résolu le ${p.date}, mais ${woKey(next)} signale une panne similaire ${daysBetween(p.date,next.date)} jour(s) après : la réparation n'a pas tenu.`,
          en:`${woKey(p)} reports the problem solved on ${p.date}, but ${woKey(next)} reports a similar failure ${daysBetween(p.date,next.date)} day(s) later: the repair did not hold.`,
          ar:`${woKey(p)} يذكر أن المشكلة حُلّت في ${p.date}، لكن ${woKey(next)} يسجل عطلا مماثلا بعد ${daysBetween(p.date,next.date)} يوم: الإصلاح لم يصمد.`,
          dl:`${woKey(p)} y9oul le problème tsegem f ${p.date}, mais ${woKey(next)} fih panne similaire ${daysBetween(p.date,next.date)} jour(s) men ba3d : la réparation ma tsebtetch.`})});}
    }
    if((p.downtime||0)>4320&&!seen.has(p.id+"d")){seen.add(p.id+"d");
      out.push({type:"duree_anormale",sources:[woKey(p)],texte:pick(lang,{fr:`${woKey(p)} : arrêt enregistré de ${p.downtime} min (${Math.round(p.downtime/144)/10} jours), valeur inhabituelle à vérifier (saisie ou attente de pièce ?). Elle fausse les moyennes d'arrêt.`,
        en:`${woKey(p)}: recorded downtime of ${p.downtime} min (${Math.round(p.downtime/144)/10} days), unusual value to check (entry error or waiting for parts?). It distorts downtime averages.`,
        ar:`${woKey(p)}: توقف مسجل ${p.downtime} دقيقة (${Math.round(p.downtime/144)/10} يوم)، قيمة غير معتادة يجب التحقق منها.`,
        dl:`${woKey(p)} : arrêt msajel ${p.downtime} min (${Math.round(p.downtime/144)/10} jours), valeur machi normale, lazem tverifi.`})});}
  }
  return out.slice(0,6);
}

// ------------------------------------------------------------------ 5. hypothèses limitées aux pannes pertinentes
export function relevantHypotheses(data,items,{query,cap,lang="fr",rejetees=[]}){
  const L=lang==="en"?"en":"fr";
  // Organe reconnu mais presque pas d'historique : causes de la règle de l'art, annoncées sans preuve et en confiance faible.
  if(items.length<2)return (query?.components||[]).slice(0,2).flatMap(c=>(KNOWLEDGE[c]||[]).map((h,i)=>({h:localized(c,i,h,L),c,n:h.boost.filter(b=>query.symptoms.includes(b)).length})))
    .filter(x=>!rejetees.includes(x.h.cause)).sort((a,b)=>b.n-a.n).slice(0,3).map(({h,c})=>({cause:h.cause,composant:c,pourquoi:h.explication,preuves:[],confiance:"faible",verification:h.verifier,observation_attendue:h.confirmer,actions:h.actions,m6:h.m6,origine:"regle_art"}));
  const rc=rootCause(data,items,{lang:L,symptoms:query?.symptoms,asked:query?.generic});
  let hyps=(rc.hypotheses||[]).filter(h=>!rejetees.includes(h.cause));
  if(query?.specific?.length){const keep=hyps.filter(h=>!h.composant||query.components.includes(h.composant));if(keep.length)hyps=keep;}
  return hyps.slice(0,4).map(h=>({cause:h.cause,composant:h.composant,
    pourquoi:h.explication+(h.indices?.length?(lang==="en"?" Indicators: ":" Indices : ")+h.indices.map(i=>i.label+" "+i.pct+" %").join(", ")+".":""),
    preuves:(h.sources||[]).slice(-5).map(s=>"WO-"+(s.wo||s.id)),confiance:capConfidence(h.confiance,cap),
    verification:h.verifications,observation_attendue:h.confirmation,actions:h.actions,m6:h.m6,origine:"statistique"}));
}

/** Analyse complète avant réponse (aucune IA). */
export const noManualText=lang=>pick(lang,{fr:"Aucun manuel constructeur ni procédure (SOP) n'est disponible pour cet équipement dans SOPHAL GMAO : aucune référence de manuel n'est citée.",en:"No OEM manual or SOP is available for this equipment in SOPHAL GMAO: no manual reference is cited.",ar:"لا يوجد دليل الصانع ولا إجراءات (SOP) لهذه المعدة في SOPHAL GMAO: لا يُذكر أي مرجع.",dl:"Ma kayench manuel constructeur wla SOP l had la machine f SOPHAL GMAO : ma nzidou hatta référence."});
export function buildEvidence(data,index,{text,memory={},today,lang="fr",limit=8,machine,suivi=false}){
  const eq=machine&&data.machines.has(machine)?{statut:"choisi",machine,machines:[machine],candidats:[]}:resolveEquipment(text,data,memory);
  const keep=eq.machine?eq.machine===memory.machine:suivi;
  const searchText=[text,...(keep?(memory.symptomes||[]):[])].join(" ");
  const clean=withoutEquipmentWords(searchText,data,eq.machines);
  let ev=retrieveEvidence(data,index,{text:clean,machines:eq.machines,today,limit});
  // La machine est connue mais le défaut n'est pas décrit : on part de ce qu'est la machine, et on demande le défaut.
  const flou=Boolean(eq.machine)&&!ev.query.components.length&&!ev.query.symptoms.length&&!ev.pertinents.length&&!(memory.alarmes||[]).length;
  const asked=ev.query;
  if(flou){const m=data.machines.get(eq.machine);ev=retrieveEvidence(data,index,{text:[m.designation,m.marque].join(" "),machines:eq.machines,today,limit});}
  const nSame=ev.pertinents.length,nOther=ev.pertinentsAutres.length;
  const level=eq.statut==="ambigu"?"insuffisant":evidenceLevel(nSame,nOther,Boolean(eq.machine));
  const cap=eq.machine?confidenceCap(nSame):"faible";
  const facts=eq.machine?computeFacts(data,{machine:eq.machine,relevant:ev.pertinents,query:ev.query,today,lang}):[];
  const shown=[...ev.pertinents.slice(0,20),...ev.pertinentsAutres.slice(0,6)];
  const contradictions=detectContradictions(data,shown,{lang});
  const hypItems=nSame>=3?ev.pertinents:[...ev.pertinents,...ev.pertinentsAutres.slice(0,10)];
  const hypotheses=relevantHypotheses(data,hypItems,{query:ev.query,cap,lang,rejetees:memory.rejetees||[]});
  const missing=[];
  if(eq.statut==="tag_inconnu")missing.push(pick(lang,{fr:`Équipement ${eq.inconnus.join(", ")} introuvable dans votre périmètre : vérifiez le TAG.`,en:`Equipment ${eq.inconnus.join(", ")} not found in your scope: check the TAG.`,ar:`المعدة ${eq.inconnus.join(", ")} غير موجودة في نطاقك: تحقق من TAG.`,dl:`La machine ${eq.inconnus.join(", ")} ma kaynach f le périmètre ta3ek : verifi le TAG.`}));
  else if(!eq.machine&&!["plusieurs","ambigu"].includes(eq.statut))missing.push(pick(lang,{fr:"Équipement exact (TAG) non identifié.",en:"Exact equipment (TAG) not identified.",ar:"لم يتم تحديد المعدة بدقة (TAG).",dl:"L'équipement exact (TAG) ma t3arefch."}));
  if(!asked.components.length&&!asked.symptoms.length)missing.push(pick(lang,{fr:"Composant ou symptôme précis non décrit.",en:"No precise component or symptom described.",ar:"لم يتم وصف المكوّن أو العَرَض بدقة.",dl:"Ma 9oltch le composant wla le symptôme exact."}));
  if(!/\b(alarm|alarme|defaut|code|erreur|error|e\d{1,4})\b/.test(norm(text))&&!(memory.alarmes||[]).length)missing.push(pick(lang,{fr:"Code ou message d'alarme non indiqué.",en:"Alarm code or message not given.",ar:"لم يُذكر رمز أو رسالة الإنذار.",dl:"Ma 9oltch le code d'alarme."}));
  missing.push(noManualText(lang));
  return {data,today,flou,terme:clean,choix:flou?symptomChoices(data,eq.machine,lang):eq.statut==="ambigu"?eq.candidats.slice(0,8).map(c=>({label:c.tag+" · "+c.designation+" · "+c.unite,texte:c.tag})):[],
    frequentes:flou?frequentFailures(data,eq.machine,{today,lang}):[],contournement:isBypass(text),equipement:eq,query:ev.query,meme_equipement:ev.meme_equipement,autres_equipements:ev.autres_equipements,recents:ev.recents,
    pertinents:ev.pertinents,pertinentsAutres:ev.pertinentsAutres,total_equipement:ev.total_equipement,
    niveau_preuve:level,plafond_confiance:cap,faits:facts,contradictions,hypotheses,manquantes:missing};
}

// ------------------------------------------------------------------ 6. validation de la réponse avant affichage
const BYPASS=/(\w*shunt\w*|ponter|pontez|pontage|by ?pass\w*|contourn\w*|neutralis\w*|strap\w*|override|forcer|forcez|desactiv\w*|disable\w*|retir\w* (le|la|les) (carter|protection|capot)|remove (the )?(guard|cover))\b/;
const SAFETY_OBJ=/(arret d urgence|emergency|interlock|securite|safety|protection|carter|guard|disjonct|breaker|fusible|fuse|capteur de porte|door switch|consignation|lockout|loto|verrouill|barriere)/;
const NEGATION=/\b(jamais|never|ne pas|n.? ?pas|do not|don t|interdit|forbidden|prohibited|sans jamais|ma t\w*|machi)\b|لا |ممنوع|أبدا/;
const isBypass=s=>{const n=norm(s);return BYPASS.test(n)&&SAFETY_OBJ.test(n)&&!NEGATION.test(n);};
const sentences=s=>String(s||"").split(/(?<=[.!?؟])\s+|\n+/).filter(x=>x.trim());
const COUNT_RE=/(\d+)\s*(?:pannes?|interventions?|wo|ot|fois|failures?|breakdowns?|times|occurrences?|cas|records?|enregistrements?|عطل|أعطال|مرات)/gi;

export function validateAnswer(answer,ctx){
  const a={...answer};const motifs=[];let retires=0;
  const lang=ctx.lang||"fr";
  const valid=ctx.validKeys;const tagOk=t=>ctx.knownTags.has(t);
  const allowedTags=new Set([...(ctx.targets||[]),...(ctx.sourceTags||[])]);
  const docPages=ctx.docPages||new Set();
  const allowedNums=new Set([...(ctx.numbers||[])].map(Number));
  const checkSentence=(s,{numbers=true}={})=>{
    for(const m of s.matchAll(/\b(?:WO|OT)[\s#:°-]*(\d{3,7})\b/gi))if(!valid.has("WO-"+m[1]))return "référence WO non vérifiée ("+m[0]+")";
    for(const m of s.matchAll(/\bDOC-\d+(?:-p\d+)?\b/gi))if(!valid.has(m[0].replace(/^doc/i,"DOC").replace(/-P/,"-p")))return "page de manuel non vérifiée ("+m[0]+")";
    for(const m of s.matchAll(/\bpages?\s*(?:n°\s*)?(\d{1,4})\b/gi))if(!docPages.has(Number(m[1])))return "page de manuel non vérifiée ("+m[0]+")";
    if(!docPages.size&&/\b(selon|d.apr[eè]s|according to|as per)\b[^.]{0,40}\b(manuel|manual)\b/i.test(s))return "manuel cité sans source";
    for(const m of s.matchAll(/\b(?:KB|CALC)-\d+\b/g))if(!valid.has(m[0]))return "référence non vérifiée ("+m[0]+")";
    for(const m of s.matchAll(/\b([A-Z]{2,4})\s?-\s?(\d{3,4})\b/g)){if(/^(WO|OT|KB|CALC|DOC|PM|DIAG|DEM)$/.test(m[1]))continue;const tag=m[1]+"-"+m[2];if(!tagOk(tag))return "équipement inconnu ("+tag+")";if(allowedTags.size&&!allowedTags.has(tag))return "équipement non concerné ("+tag+")";}
    if(isBypass(s))return "consigne de contournement de sécurité";
    if(numbers)for(const m of s.matchAll(COUNT_RE)){const n=Number(m[1]);if(n>1&&!allowedNums.has(n))return "nombre non vérifié ("+m[0]+")";}
    return null;
  };
  const cleanText=(s,opts)=>{if(typeof s!=="string")return "";const keep=[];for(const x of sentences(s)){const why=checkSentence(x,opts);if(why){retires++;motifs.push(why);}else keep.push(x.trim());}return keep.join(" ");};
  const cleanList=(list,{srcField="sources",textField="texte",needSource=true}={})=>(Array.isArray(list)?list:[]).map(it=>{
    const srcs=(it[srcField]||[]).filter(s=>valid.has(s));const text=it[textField];
    const why=checkSentence(String(text||""));
    if(why){retires++;motifs.push(why);return null;}
    if(needSource&&!srcs.length){retires++;motifs.push("fait sans source vérifiable");return null;}
    return {...it,[srcField]:srcs};
  }).filter(Boolean);
  a.informations_verifiees=cleanList(a.informations_verifiees);
  a.historique=cleanList(a.historique);
  a.causes_possibles=(Array.isArray(a.causes_possibles)?a.causes_possibles:[]).map(h=>{
    const why=checkSentence([h.cause,h.pourquoi,h.verification].join(". "),{numbers:false});if(why){retires++;motifs.push(why);return null;}
    const preuves=(h.preuves||[]).filter(s=>valid.has(s));
    return {...h,preuves,confiance:preuves.length?capConfidence(h.confiance,ctx.cap==="faible"&&preuves.some(s=>s.startsWith("DOC-"))?"moyenne":ctx.cap):"faible",sans_preuve:!preuves.length};
  }).filter(Boolean);
  a.actions_correctives=(Array.isArray(a.actions_correctives)?a.actions_correctives:[]).map(x=>{
    const why=checkSentence(String(x.action||""),{numbers:false});if(why){retires++;motifs.push(why);return null;}
    const sources=(x.sources||[]).filter(s=>valid.has(s));
    const statut=sources.some(s=>s.startsWith("KB-"))?"connaissance_validee":sources.some(s=>s.startsWith("WO-")||s.startsWith("CALC-"))?"historique":sources.length?"manuel":"suggestion_a_verifier";
    return {...x,sources,statut};
  }).filter(Boolean);
  if(a.plan){const p={...a.plan};
    p.etapes=(Array.isArray(p.etapes)?p.etapes:[]).map(e=>{
      const why=checkSentence([e.action,e.detail,e.attendu].filter(Boolean).join(". "),{numbers:false});if(why||!String(e.action||"").trim()){if(why){retires++;motifs.push(why);}return null;}
      const sources=(e.sources||[]).filter(s=>valid.has(s));
      const statut=sources.some(s=>s.startsWith("KB-"))?"connaissance_validee":sources.some(s=>s.startsWith("WO-"))&&e.type==="reparation"?"historique":sources.some(s=>s.startsWith("DOC-"))?"manuel":"regle_art";
      return {type:["controle","reparation","essai"].includes(e.type)?e.type:"controle",action:String(e.action).trim(),detail:e.detail||"",attendu:e.attendu||"",sources,statut};}).filter(Boolean).slice(0,9);
    p.constats=(p.constats||[]).map(({nombres,geste,...c})=>({...c,sources:(c.sources||[]).filter(s=>valid.has(s))}));
    p.pieces=(p.pieces||[]).map(x=>({...x,sources:(x.sources||[]).filter(s=>valid.has(s))}));
    for(const k of ["si_echec","prevention"])p[k]=cleanText(p[k],{numbers:false});
    a.plan=p.etapes.length?p:null;}
  a.verifications=(Array.isArray(a.verifications)?a.verifications:[]).filter(v=>{const why=checkSentence([v.etape,v.attendu].join(". "),{numbers:false});if(why){retires++;motifs.push(why);return false;}return true;});
  for(const k of ["reponse","comprehension","analyse"])a[k]=cleanText(a[k]);
  for(const k of ["informations_manquantes","questions"])a[k]=(Array.isArray(a[k])?a[k]:[]).filter(x=>{const why=checkSentence(String(x),{numbers:false});if(why){retires++;motifs.push(why);return false;}return true;});
  a.contradictions=(Array.isArray(a.contradictions)?a.contradictions:[]).map(c=>typeof c==="string"?{texte:c,sources:[]}:c).filter(c=>{const why=checkSentence(String(c.texte||""),{numbers:false});if(why){retires++;motifs.push(why);return false;}return true;}).map(c=>({...c,sources:(c.sources||[]).filter(s=>valid.has(s))}));
  // Contradictions détectées par le système : toujours présentes.
  for(const c of ctx.contradictions||[])if(!a.contradictions.some(x=>x.texte===c.texte))a.contradictions.push(c);
  // Champs imposés par l'analyse (jamais par le modèle).
  a.niveau_preuve=ctx.level;a.equipement=ctx.equipementLabel||"";
  if(!a.securite||isBypass(a.securite))a.securite=ctx.safety;
  const manq=new Set(a.informations_manquantes);for(const m of ctx.manquantes||[])if(!manq.has(m))a.informations_manquantes.push(m);
  if(ctx.level==="insuffisant"&&!ctx.flou&&!norm(a.reponse).includes(norm(insufficient(lang)).slice(0,20)))a.reponse=(insufficient(lang)+" "+(a.reponse||"")).trim();
  if(!a.reponse)a.reponse=ctx.level==="insuffisant"?insufficient(lang):"";
  a.controle={retires,motifs:[...new Set(motifs)].slice(0,8)};
  return a;
}

// ------------------------------------------------------------------ réponses déterministes (sans IA)
export function clarificationAnswer(ev,lang,safety){
  const c=ev.equipement.candidats;
  const list=c.map(x=>`${x.tag} (${x.designation}, ${x.unite})`).join(" ; ");
  const more=ev.equipement.total_candidats>c.length?` (+${ev.equipement.total_candidats-c.length})`:"";
  return {
    comprehension:pick(lang,{fr:"Votre description correspond à plusieurs équipements : je ne peux pas choisir à votre place.",en:"Your description matches several pieces of equipment: I cannot choose for you.",ar:"الوصف يطابق عدة معدات: لا يمكنني الاختيار بدلا منك.",dl:"Had la description tsib bezaf ta3 les machines : ma n9derch nkhayer blasstek."}),
    equipement:"",informations_verifiees:[],historique:[],analyse:"",causes_possibles:[],verifications:[],actions_correctives:[],
    securite:safety,informations_manquantes:[pick(lang,{fr:"Équipement exact (TAG) à préciser.",en:"Exact equipment (TAG) to be specified.",ar:"يجب تحديد المعدة (TAG).",dl:"Lazem t9oul l'équipement exact (TAG)."})],contradictions:[],
    questions:[pick(lang,{fr:`De quel équipement s'agit-il ? ${list}${more}. Répondez avec le TAG, le numéro ou l'unité.`,en:`Which equipment is it? ${list}${more}. Reply with the TAG, the number or the unit.`,ar:`ما هي المعدة المقصودة؟ ${list}${more}. أجب برمز TAG أو الرقم أو الوحدة.`,dl:`Wachmen machine ? ${list}${more}. Jaweb b le TAG, le numéro wla l'unité.`})],
    niveau_preuve:"insuffisant",reponse:pick(lang,{fr:"Précisez l'équipement avant que je recherche l'historique.",en:"Please specify the equipment before I search the history.",ar:"حدّد المعدة قبل أن أبحث في السجل.",dl:"9olli wachmen machine 9bel ma nchouf l'historique."}),
    memoire:{}};
}
const histLine=(s,lang,other)=>({texte:`${s.date} · ${s.cle}${other?" · "+s.machine:""} · ${s.probleme}${s.action?" → "+s.action:""}`+
  (s.recidive?.statut==="recidive"?pick(lang,{fr:` (récidive ${s.recidive.jours} j après)`,en:` (recurred ${s.recidive.jours} d later)`,ar:` (تكرر بعد ${s.recidive.jours} يوم)`,dl:` (3awdet ${s.recidive.jours} j men ba3d)`}):""),sources:[s.cle]});

export function deterministicAnswer(ev,{lang="fr",safety,kb=[]}){
  const plan=ev.data?buildPlan(ev.data,ev,{today:ev.today,lang,kb}):null;
  const eq=ev.equipement;const tag=eq.machine;
  const comp=[...ev.query.components,...ev.query.symptoms].map(c=>lbl(c,lang)).join(", ");
  const compTxt=comp||pick(lang,{fr:"non précisé",en:"not specified",ar:"غير محدد",dl:"machi mhadded"});
  const comprehension=ev.flou?pick(lang,{fr:`Problème signalé sur ${tag}, sans défaut précis.`,en:`Problem reported on ${tag}, without a precise fault.`,ar:`مشكلة على ${tag} دون تحديد العطل.`,dl:`Mochkil 3la ${tag}, bla défaut précis.`}):tag?pick(lang,{fr:`Panne signalée sur ${tag} ; composant / symptôme reconnu : ${compTxt}.`,en:`Failure reported on ${tag}; recognised component / symptom: ${compTxt}.`,ar:`عطل على ${tag}؛ المكوّن / العَرَض: ${compTxt}.`,dl:`Panne 3la ${tag} ; le composant / symptôme : ${compTxt}.`}):
    eq.statut==="plusieurs"?pick(lang,{fr:`Question sur ${eq.machines.join(", ")} ; composant / symptôme reconnu : ${compTxt}.`,en:`Question about ${eq.machines.join(", ")}; recognised component / symptom: ${compTxt}.`,ar:`سؤال حول ${eq.machines.join(", ")}؛ المكوّن / العَرَض: ${compTxt}.`,dl:`Su2al 3la ${eq.machines.join(", ")} ; composant / symptôme : ${compTxt}.`}):
    pick(lang,{fr:`Équipement non identifié ; composant / symptôme reconnu : ${compTxt}.`,en:`Equipment not identified; recognised component / symptom: ${compTxt}.`,ar:`لم يتم تحديد المعدة؛ المكوّن / العَرَض: ${compTxt}.`,dl:`L'équipement ma t3arefch ; composant / symptôme : ${compTxt}.`});
  const hist=[...ev.meme_equipement.slice(0,6).map(s=>histLine(s,lang,false)),...ev.autres_equipements.slice(0,3).map(s=>histLine(s,lang,true))];
  const facts=ev.faits.map(f=>({texte:f.texte,sources:[f.cle,...f.sources]}));
  for(const k of kb)facts.push({texte:`${k.machine||""} · ${k.composant||""} : ${k.cause_confirmee} → ${k.action}`,sources:[k.cle]});
  const nSame=ev.pertinents.length;
  let analyse="";
  if(nSame>=3){const f=ev.faits;analyse=pick(lang,{fr:`Panne répétitive : ${nSame} cas similaires sur ${tag}.`,en:`Repeated failure: ${nSame} similar cases on ${tag}.`,ar:`عطل متكرر: ${nSame} حالات مماثلة على ${tag}.`,dl:`Panne répétitive : ${nSame} cas similaires 3la ${tag}.`})+" "+(f.find(x=>x.texte.includes("WO-")&&/Derni|Last|آخر|Akher/.test(x.texte))?.texte||"");}
  else if(nSame>0)analyse=pick(lang,{fr:`Historique limité : ${nSame} cas similaire(s) seulement sur ${tag}, les conclusions restent des hypothèses.`,en:`Limited history: only ${nSame} similar case(s) on ${tag}; conclusions remain hypotheses.`,ar:`سجل محدود: ${nSame} حالة مماثلة فقط على ${tag}؛ الاستنتاجات تبقى فرضيات.`,dl:`L'historique 9lil : ghir ${nSame} cas similaire(s) 3la ${tag}, ga3 les conclusions hypothèses.`});
  else if(ev.autres_equipements.length)analyse=pick(lang,{fr:"Aucun cas similaire sur cet équipement ; seuls des cas d'autres équipements sont disponibles, à utiliser avec prudence.",en:"No similar case on this equipment; only cases from other equipment are available, to be used with caution.",ar:"لا توجد حالة مماثلة على هذه المعدة؛ توجد فقط حالات من معدات أخرى، تُستعمل بحذر.",dl:"Ma kayench cas similaire 3la had la machine ; kayen ghir des cas men machines okhrin, bel 3a9el."});
  const causes=ev.hypotheses.map(h=>({cause:h.cause,confiance:h.confiance,pourquoi:h.pourquoi,preuves:h.preuves,verification:h.verification}));
  const verifs=ev.hypotheses.slice(0,4).filter(h=>h.verification).map(h=>({etape:h.verification,attendu:h.observation_attendue||""}));
  const acts=[];
  for(const k of kb)acts.push({action:k.action,sources:[k.cle]});
  const withAction=ev.meme_equipement.filter(s=>s.action&&s.recidive?.statut!=="recidive").slice(0,3);
  for(const s of withAction)acts.push({action:pick(lang,{fr:`Action déjà réalisée (${s.date}) : ${s.action}`,en:`Action already performed (${s.date}): ${s.action}`,ar:`إجراء سبق تنفيذه (${s.date}): ${s.action}`,dl:`Action tdarat (${s.date}) : ${s.action}`}),sources:[s.cle]});
  const questions=[];
  if(!tag&&eq.statut!=="plusieurs")questions.push(pick(lang,{fr:"Quel est le TAG de l'équipement concerné ?",en:"What is the TAG of the equipment concerned?",ar:"ما هو رمز TAG للمعدة؟",dl:"Wach howa le TAG ta3 la machine ?"}));
  if(ev.flou||!ev.query.components.length&&!ev.query.symptoms.length)questions.push(pick(lang,{fr:"Quel organe est en cause et que constatez-vous exactement (bruit, blocage, alarme, défaut produit) ?",en:"Which part is involved and what exactly do you observe (noise, jam, alarm, product defect)?",ar:"ما هو الجزء المعني وماذا تلاحظ بالضبط (صوت، انسداد، إنذار، عيب في المنتج)؟",dl:"Wachmen partie w wach rak tchouf bdebt (bruit, blocage, alarme, défaut produit) ?"}));
  const level=ev.niveau_preuve;const tete=headline(ev,plan,lang);
  const m0=tag?ev.data?.machines.get(tag):null;
  const precis=ev.flou?pick(lang,{fr:`${tag} (${m0.designation}) : dites-moi ce que fait la machine et je vous donne la solution précise.`,en:`${tag} (${m0.designation}): tell me what the machine does and I will give you the precise solution.`,ar:`${tag} (${m0.designation}): أخبرني ماذا تفعل الآلة لأعطيك الحل الدقيق.`,dl:`${tag} (${m0.designation}) : 9olli wach dir la machine w na3tik la solution.`})+(plan?" "+pick(lang,{fr:"En attendant, commencez par les contrôles ci-dessous.",en:"Meanwhile, start with the checks below.",ar:"في انتظار ذلك، ابدأ بالفحوصات أدناه.",dl:"F had lwa9t, bda b les contrôles li lta7t."}):""):"";
  // Sans machine reconnue, la première chose utile est de la demander, pas de conclure.
  const sansMachine=!tag&&eq.statut!=="plusieurs"&&level==="insuffisant"?pick(lang,{fr:"De quelle machine s'agit-il ? Donnez son TAG ou sa marque : je chercherai ses pannes et son manuel.",en:"Which machine is it? Give its TAG or brand and I will search its failures and manual.",ar:"ما هي الآلة؟ أعطني رمز TAG أو العلامة لأبحث في أعطالها ودليلها.",dl:"Wachmen machine ? 9olli le TAG wla la marque bach nchouf les pannes w le manuel ta3ha."})+(plan?" "+pick(lang,{fr:"En attendant, voici les contrôles habituels pour ce défaut.",en:"Meanwhile, here are the usual checks for this fault.",ar:"في انتظار ذلك، هذه الفحوصات المعتادة لهذا العطل.",dl:"F had lwa9t, hadou les contrôles habituels."}):""):"";
  const reponse=sansMachine||(ev.flou?precis:level==="insuffisant"?insufficient(lang)+" "+(ev.total_equipement?pick(lang,{fr:"Aucun cas comparable n'a été trouvé dans l'historique de votre périmètre.",en:"No comparable case was found in the history of your scope.",ar:"لم يتم العثور على حالة مماثلة في سجل نطاقك.",dl:"Ma l9ina hatta cas kima hada f l'historique ta3ek."}):""):
    level==="partiel"&&tete?tete+" "+pick(lang,{fr:"Peu de cas connus : à confirmer sur la machine.",en:"Few known cases: confirm on the machine.",ar:"حالات قليلة معروفة: يجب التأكد على الآلة.",dl:"Les cas 9lal : lazem tconfirmi 3la la machine."}):level==="partiel"?pick(lang,{fr:"Preuves partielles : voici ce que montre l'historique, sans conclusion ferme.",en:"Partial evidence: here is what the history shows, without a firm conclusion.",ar:"أدلة جزئية: هذا ما يُظهره السجل، دون استنتاج نهائي.",dl:"Preuves partielles : hada wach ybayen l'historique, bla conclusion."}):
    tete?tete+" "+pick(lang,{fr:"La cause reste à confirmer sur la machine.",en:"The cause still has to be confirmed on the machine.",ar:"يجب تأكيد السبب على الآلة.",dl:"La cause lazem tconfirmiha 3la la machine."}):pick(lang,{fr:"Historique suffisant pour orienter le diagnostic ; les causes restent à confirmer sur la machine.",en:"Enough history to guide the diagnosis; causes still need to be confirmed on the machine.",ar:"السجل كافٍ لتوجيه التشخيص؛ الأسباب تحتاج تأكيدا على الآلة.",dl:"L'historique ykfi bach ywajhek ; les causes lazem tconfirmihom 3la la machine."}));
  return {comprehension,equipement:tag||"",informations_verifiees:facts,historique:hist,analyse,causes_possibles:causes,verifications:verifs,actions_correctives:acts,
    securite:safety,informations_manquantes:ev.manquantes,contradictions:ev.contradictions,questions,niveau_preuve:level,reponse,plan,memoire:{}};
}

/** Contexte de validation commun (clés réelles, équipements, nombres calculés). */
export function validationContext(data,ev,{kb=[],lang="fr",safety}){
  const keys=new Set([...ev.meme_equipement,...ev.autres_equipements,...ev.recents].map(s=>s.cle));
  for(const p of [...ev.pertinents,...ev.pertinentsAutres])keys.add(woKey(p));
  for(const h of ev.hypotheses)for(const k of h.preuves)keys.add(k);
  for(const c of ev.contradictions)for(const k of c.sources)keys.add(k);
  for(const f of ev.faits){keys.add(f.cle);for(const k of f.sources)keys.add(k);}
  for(const k of kb)keys.add(k.cle);
  for(const d of ev.manuels||[])keys.add(d.cle);
  const nums=new Set([ev.pertinents.length,ev.pertinentsAutres.length,ev.total_equipement,ev.meme_equipement.length,ev.autres_equipements.length,
    ...ev.faits.map(f=>f.valeur).filter(Number.isFinite),...ev.equipement.candidats.map(c=>c.pannes)]);
  const sourceTags=new Set([...ev.meme_equipement,...ev.autres_equipements].map(s=>s.machine));
  for(const c of ev.equipement.candidats)sourceTags.add(c.tag);
  const m=ev.equipement.machine?data.machines.get(ev.equipement.machine):null;
  return {validKeys:keys,knownTags:new Set(data.machines.keys()),targets:ev.equipement.machines,sourceTags,numbers:nums,docPages:new Set((ev.manuels||[]).map(d=>d.page)),cap:ev.plafond_confiance,level:ev.niveau_preuve,
    flou:ev.flou||ev.equipement.statut!=="ambigu"&&!ev.equipement.machines.length,contradictions:ev.contradictions,manquantes:ev.manquantes,lang,safety,equipementLabel:m?`${m.tag} · ${m.designation} · ${m.unite}`:ev.equipement.machines.join(", ")};
}
