// Gestion de projets : référentiels et calculs partagés entre React et l'API (aucun accès réseau ici).
import {uiLang,uiLocale} from "./projectI18n.js";

export const PROJECT_CATEGORIES=[
  ["installation","Installation d'équipement"],["modification","Modification machine"],["amelioration","Amélioration machine"],
  ["hvac","HVAC / CTA / Chiller"],["electricite","Projet électrique"],["automatisme","Automatisme"],["utilities","Utilities industrielles"],
  ["infrastructure","Infrastructure"],["capex","CAPEX"],["pm","Amélioration maintenance préventive"],["custom","Projet personnalisé"]
];
export const PROJECT_STATUSES=[
  ["brouillon","Brouillon","muted"],["planifie","Planifié","info"],["en_cours","En cours","accent"],["en_attente","En attente","warn"],
  ["termine","Terminé","ok"],["annule","Annulé","bad"]
];
export const TASK_STATUSES=[
  ["a_faire","À faire","muted"],["planifiee","Planifiée","info"],["en_cours","En cours","accent"],["en_attente","En attente","warn"],
  ["bloquee","Bloquée","bad"],["en_revue","En revue","violet"],["terminee","Terminée","ok"],["annulee","Annulée","muted"]
];
export const PRIORITIES=[["basse","Basse","muted"],["moyenne","Moyenne","info"],["haute","Haute","warn"],["critique","Critique","bad"]];
export const MILESTONE_STATUSES=[["a_venir","À venir","info"],["en_cours","En cours","accent"],["atteint","Atteint","ok"],["en_retard","En retard","bad"],["annule","Annulé","muted"]];
export const EXPENSE_CATEGORIES=[["pieces","Pièces de rechange"],["equipement","Équipement"],["main_oeuvre","Main-d'œuvre"],["services_externes","Services externes"],["autre","Autres dépenses"]];
export const EXPENSE_STATUSES=[["prevu","Prévu","muted"],["da","DA émise","info"],["bc","BC émis","accent"],["engage","Engagé","warn"],["paye","Payé","ok"],["annule","Annulé","bad"]];
export const RESOURCE_TYPES=[["equipement","Équipement"],["outil","Outil"],["piece","Pièce de rechange"],["materiel","Matériel"],["sous_traitant","Sous-traitant"],["humain","Ressource humaine"]];
export const RISK_STATUSES=[["ouvert","Ouvert","bad"],["surveille","Surveillé","warn"],["attenue","Atténué","info"],["clos","Clos","ok"]];
export const RISK_CATEGORIES=["Technique","Planning","Budget","Sécurité","Qualité / GMP","Fournisseur","Ressources","Réglementaire","Autre"];
export const ISSUE_STATUSES=[["ouvert","Ouvert","bad"],["en_cours","En cours","accent"],["resolu","Résolu","ok"],["clos","Clos","muted"]];
export const ISSUE_TYPES=[["technique","Problème technique"],["projet","Problème projet"]];
export const DOC_CATEGORIES=[["specifications","Spécifications techniques"],["devis","Devis"],["achats","Documents d'achat"],["plans_techniques","Plans techniques"],
  ["plans","Plans"],["procedures","Procédures"],["rapports","Rapports"],["pv_reunion","Comptes rendus de réunion"],["reception","Documents de réception"],["autre","Autres pièces jointes"]];
export const DEFAULT_STAGES=[["creation","Création"],["etude","Étude initiale"],["evaluation","Évaluation technique"],["approbation","Approbation"],["planification","Planification"],
  ["execution","Exécution"],["suivi","Suivi"],["essais","Essais et mise en service"],["reception","Réception"],["cloture","Clôture finale"]];
export const RECEPTION_TEMPLATE=["Essais fonctionnels réalisés et concluants","Documentation technique remise (plans, notices, schémas)","Formation des utilisateurs et techniciens",
  "Qualification / validation (QI, QO) si applicable","Plan de maintenance préventive créé dans SOPHAL GMAO","Pièces de rechange stratégiques identifiées","Sécurité et conformité vérifiées","PV de réception signé"];

export const labelOf=(list,value)=>list.find(x=>x[0]===value)?.[1]||value||"—";
export const toneOf=(list,value)=>list.find(x=>x[0]===value)?.[2]||"muted";
export const DONE_TASK=new Set(["terminee","annulee"]);
export const CLOSED_PROJECT=new Set(["termine","annule"]);

const DAY=86400000;
export const parseDay=v=>{const s=String(v||"").slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;const d=new Date(s+"T00:00:00Z");return isNaN(d)?null:d;};
export const isoDay=d=>d.toISOString().slice(0,10);
export const addDays=(v,n)=>{const d=parseDay(v);return d?isoDay(new Date(d.getTime()+n*DAY)):null;};
export const daysBetween=(a,b)=>{const x=parseDay(a),y=parseDay(b);return x&&y?Math.round((y-x)/DAY):null;};
const clamp=(v,min=0,max=100)=>Math.min(max,Math.max(min,v));
const num=v=>{const n=Number(v);return Number.isFinite(n)?n:0;};
const round=(v,d=1)=>v==null||!Number.isFinite(v)?null:Math.round(v*10**d)/10**d;

export const taskOverdue=(t,today)=>!DONE_TASK.has(t.statut)&&!!t.echeance&&String(t.echeance).slice(0,10)<today;
export const riskLevel=(p,i)=>{const s=num(p)*num(i);return s>=15?["critique",s]:s>=8?["eleve",s]:s>=4?["moyen",s]:["faible",s];};
export const RISK_LEVELS={faible:["Faible","ok"],moyen:["Moyen","warn"],eleve:["Élevé","bad"],critique:["Critique","bad"]};

// Avancement planifié d'une tâche à une date (linéaire entre début et échéance).
export function plannedTaskPct(t,today){
  const s=t.debut||t.echeance,e=t.echeance||t.debut;
  if(!s||!e)return null;
  if(today<String(s).slice(0,10))return 0;
  if(today>=String(e).slice(0,10))return 100;
  const span=Math.max(1,daysBetween(s,e));
  return clamp(daysBetween(s,today)/span*100);
}

// Avancement d'une tâche mère = moyenne pondérée de ses sous-tâches (les tâches annulées sont ignorées).
export function rollupTasks(tasks){
  const kids=new Map();
  for(const t of tasks)if(t.parent_id){const k=String(t.parent_id);if(!kids.has(k))kids.set(k,[]);kids.get(k).push(t);}
  return tasks.map(t=>{
    const list=(kids.get(String(t.id))||[]).filter(k=>k.statut!=="annulee");
    if(!list.length)return t;
    const w=list.reduce((s,k)=>s+num(k.poids??1),0)||list.length;
    const pct=list.reduce((s,k)=>s+num(k.poids??1)*(k.statut==="terminee"?100:num(k.avancement)),0)/w;
    return {...t,avancement:round(pct,1),sous_taches:list.length};
  });
}

// Avancement du projet = moyenne des tâches de 1er niveau pondérée par leur poids (configurable par tâche).
export function projectProgress(tasks,today){
  const rolled=rollupTasks(tasks||[]);
  const top=rolled.filter(t=>!t.parent_id&&t.statut!=="annulee");
  if(!top.length)return {actual:null,planned:null,count:0};
  let w=0,a=0,pw=0,p=0;
  for(const t of top){
    const wt=num(t.poids??1)||0;
    w+=wt;a+=wt*(t.statut==="terminee"?100:num(t.avancement));
    const pl=plannedTaskPct(t,today);
    if(pl!=null){pw+=wt;p+=wt*pl;}
  }
  return {actual:w?round(a/w):0,planned:pw?round(p/pw):null,count:top.length};
}

// Indicateurs (formules de la valeur acquise) :
// BAC = budget approuvé (sinon estimé) ; EV = avancement réel × BAC ; PV = avancement planifié × BAC ; AC = coût réel.
// SPI = EV / PV ; CPI = EV / AC ; SV = EV − PV ; CV = EV − AC ; utilisation = AC / BAC.
export function projectKpis({project,tasks=[],today,actualCost}){
  const prog=projectProgress(tasks,today);
  const actual=project?.avancement_manuel?num(project.avancement):(prog.actual??num(project?.avancement));
  let planned=prog.planned;
  if(planned==null&&project?.debut_prevu&&project?.fin_prevue)planned=plannedTaskPct({debut:project.debut_prevu,echeance:project.fin_prevue},today);
  const bac=num(project?.budget_approuve)||num(project?.budget_estime)||0;
  const ac=num(actualCost??project?.cout_reel);
  const ev=bac*actual/100,pv=planned==null?null:bac*planned/100;
  const open=tasks.filter(t=>!DONE_TASK.has(t.statut));
  const overdue=open.filter(t=>taskOverdue(t,today)).length;
  const done=tasks.filter(t=>t.statut==="terminee"&&t.echeance);
  const onTime=done.filter(t=>t.terminee_le&&String(t.terminee_le).slice(0,10)<=String(t.echeance).slice(0,10)).length;
  const spi=planned?actual/planned:null;
  return {
    actual:round(actual),planned:round(planned),scheduleVariance:planned==null?null:round(actual-planned),
    spi:spi==null?null:round(spi,2),cpi:ac>0&&bac?round(ev/ac,2):null,
    sv:pv==null||!bac?null:round(ev-pv,0),cv:bac?round(ev-ac,0):null,
    bac,ac,ev:round(ev,0),budgetUse:bac?round(ac/bac*100):null,
    tasks:tasks.length,openTasks:open.length,overdue,overdueRate:open.length?round(overdue/open.length*100):0,
    onTimeRate:done.length?round(onTime/done.length*100):null,completed:tasks.filter(t=>t.statut==="terminee").length
  };
}

// Projet en retard : non clos et (date de fin prévue dépassée, ou avancement réel inférieur de plus de 10 points au planifié).
export function projectDelayed(project,kpi,today){
  if(CLOSED_PROJECT.has(project.statut)||project.statut==="brouillon")return false;
  if(project.fin_prevue&&String(project.fin_prevue).slice(0,10)<today)return true;
  return kpi?.scheduleVariance!=null&&kpi.scheduleVariance<-10;
}

// Dépendances : refuse un cycle (A dépend de B qui dépend de A…).
export function createsCycle(links,taskId,dependsOn){
  const next=new Map();
  for(const l of links){const k=String(l.tache_id);if(!next.has(k))next.set(k,[]);next.get(k).push(String(l.depend_de_id));}
  const stack=[String(dependsOn)],seen=new Set();
  while(stack.length){const cur=stack.pop();if(cur===String(taskId))return true;if(seen.has(cur))continue;seen.add(cur);stack.push(...(next.get(cur)||[]));}
  return false;
}

export const money=v=>v==null||v===""?"—":new Intl.NumberFormat(uiLocale(),{maximumFractionDigits:0}).format(Number(v))+" DA";
// Décimale selon la langue : 12,5 en français, 12.5 en anglais.
export const decimal=v=>uiLang()==="en"?String(v):String(v).replace(".",",");
export const pct=v=>v==null?"—":decimal(v)+" %";
export const fmtDay=v=>{const d=parseDay(v);return d?d.toLocaleDateString(uiLocale(),{timeZone:"UTC",day:"2-digit",month:"short",year:"numeric"}):"—";};
