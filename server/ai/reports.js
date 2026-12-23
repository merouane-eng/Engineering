// AI Report Generator : rapports construits uniquement à partir des données réelles et des moteurs d'analyse.
import {availabilityOf} from "../../client/src/stats/statsModel.js";
import {applyFilters,reliabilityByMachine,repeatedFailures,riskAssessment,rootCause,recommendations,addDays} from "./engines.js";
import {conceptLabel} from "./text.js";
const dispo=x=>{const v=availabilityOf(x);return v===null?"—":Math.round(v*10)/10;};

export const REPORT_TYPES=[
  ["mensuel","Monthly Maintenance Intelligence Report","Rapport mensuel d'intelligence maintenance"],
  ["repetitives","Repeated Failures Report","Rapport des pannes répétitives"],
  ["fiabilite","Equipment Reliability Report","Rapport de fiabilité des équipements"],
  ["causes","Root Cause Analysis Report","Rapport d'analyse des causes"],
  ["risque","Predictive Risk Assessment","Évaluation des risques de panne"],
  ["actions","Corrective Actions Report","Rapport des actions correctives"],
  ["pieces","Spare Parts Failure Analysis","Analyse pièces de rechange / défaillances"],
  ["unites","Unit Performance Comparison","Comparaison des performances par unité"]
];
const r1=v=>v==null?null:Math.round(v*10)/10;
const h=min=>r1(min/60);

export function buildReport(data,type,filters,{today,lang="fr",settings={},savedRecommendations=[],requester=""}={}){
  const def=REPORT_TYPES.find(t=>t[0]===type);if(!def)throw new Error("Type de rapport inconnu.");
  const f={...filters};
  if(type==="mensuel"&&!f.start){f.start=today.slice(0,8)+"01";f.end=today;}
  if(!f.start)f.start=addDays(today,-364);if(!f.end)f.end=today;
  const sel=applyFilters(data,f);
  const rel=reliabilityByMachine(data,sel.pannes,sel.operating);
  const opts={minOccurrences:settings.minOccurrences,similarity:settings.similarity,lang,today};
  const report={type,titre:def[1],sousTitre:def[2],periode:{debut:f.start,fin:f.end},perimetre:[f.site,f.unite,f.machine].filter(Boolean).join(" · ")||"Toutes localisations",
    genereLe:new Date().toISOString(),demandeur:requester,
    sources:[{table:"pannes",lignes:sel.pannes.length},{table:"operating_time",lignes:sel.operating.length},{table:"pm_programmees",lignes:sel.pm.length},{table:"machines",lignes:data.machines.size},{table:"pieces_historique",lignes:data.parts.length}],
    indicateurs:[],graphiques:[],sections:[],analyse:[],recommandations:[]};
  const totalDt=sel.pannes.reduce((a,p)=>a+p.downtime,0);
  const crit=sel.pannes.filter(p=>data.critical.has(p.machine)),critClosed=crit.filter(p=>p.closed);
  const run=sel.operating.reduce((a,o)=>a+o.run,0),planned=sel.operating.reduce((a,o)=>a+o.planned,0);
  const base=[["Interventions (WO)",sel.pannes.length],["Arrêt cumulé (h)",h(totalDt)],["Machines concernées",new Set(sel.pannes.map(p=>p.machine)).size],
    ["MTBF machines critiques (h)",run>0&&crit.length?r1(run/crit.length):"—"],["MTTR machines critiques (min)",critClosed.length?r1(critClosed.reduce((a,p)=>a+p.downtime,0)/critClosed.length):"—"],
    ["Disponibilité (%)",dispo({run,pannes:crit.length,closed:critClosed.length,closedMinutes:critClosed.reduce((a,p)=>a+p.downtime,0),readings:planned>0||run>0})]];
  const rep=()=>repeatedFailures(data,sel.pannes,opts);
  const topTable=(n=15)=>({titre:"Équipements les plus défaillants",colonnes:["Machine","Désignation","Localisation","Pannes","Arrêt (h)","MTBF (h)","MTTR (min)"],
    lignes:[...rel].sort((a,b)=>b.pannes-a.pannes).slice(0,n).map(r=>[r.machine,r.designation,r.unite,r.pannes,h(r.downtime),r.mtbf??"—",r.mttr??"—"])});
  const repTable=list=>({titre:"Pannes répétitives détectées",colonnes:["Machine","Type de panne","Occurrences","Arrêt (h)","Intervalle médian (j)","Tendance","Criticité","WO"],
    lignes:list.map(c=>[c.machine+" "+c.designation,c.type,c.occurrences,c.downtimeHeures,c.intervalleMedian??"—",c.tendance,c.criticite,c.wos.map(w=>w.wo).filter(Boolean).slice(-8).join(", ")])});
  const monthly=()=>{const m=new Map();for(const p of sel.pannes){const k=p.date.slice(0,7);const e=m.get(k)||{n:0,dt:0};e.n++;e.dt+=p.downtime;m.set(k,e);}return [...m].sort((a,b)=>a[0]<b[0]?-1:1);};
  if(type==="mensuel"||type==="fiabilite"){
    report.indicateurs=base;
    report.graphiques.push({titre:"Pannes par machine (top 10)",donnees:[...rel].sort((a,b)=>b.pannes-a.pannes).slice(0,10).map(r=>({label:r.machine,valeur:r.pannes}))});
    const cats=new Map();for(const p of sel.pannes)cats.set(p.a.category,(cats.get(p.a.category)||0)+1);
    report.graphiques.push({titre:"Pareto des types de panne",donnees:[...cats].sort((a,b)=>b[1]-a[1]).slice(0,10).map(([k,v])=>({label:conceptLabel(k,lang),valeur:v}))});
    if(type==="fiabilite")report.graphiques.push({titre:"Pannes par mois",donnees:monthly().map(([k,e])=>({label:k,valeur:e.n}))});
    report.sections.push(topTable(type==="fiabilite"?30:15));
    if(type==="fiabilite")report.sections.push({titre:"Machines critiques : MTBF / MTTR",colonnes:["Machine","Désignation","Pannes","Heures de marche","MTBF (h)","MTTR (min)","Disponibilité (%)"],
      lignes:rel.filter(r=>r.critique).sort((a,b)=>(a.mtbf??1e9)-(b.mtbf??1e9)).map(r=>[r.machine,r.designation,r.pannes,r1(r.run),r.mtbf??"—",r.mttr??"—",r.availability??"—"])});
    const rp=rep();
    if(type==="mensuel"){report.sections.push(repTable(rp.clusters.slice(0,10)));report.indicateurs.push(["Pannes répétitives",rp.clusters.length]);}
    const top=[...rel].sort((a,b)=>b.downtime-a.downtime)[0];
    if(top)report.analyse.push(`L'équipement ${top.machine} (${top.designation}) cumule le plus d'arrêt : ${h(top.downtime)} h pour ${top.pannes} intervention(s).`);
    if(rp.clusters[0])report.analyse.push(`Famille répétitive principale : ${rp.clusters[0].type} sur ${rp.clusters[0].machine} (${rp.clusters[0].occurrences} occurrences, criticité ${rp.clusters[0].criticite}).`);
    if(rp.anomalies[0])report.analyse.push(`Hausse anormale de fréquence : ${rp.anomalies.slice(0,3).map(a=>a.machine+" ("+a.dernier90+" pannes en 90 j)").join(", ")}.`);
  }
  if(type==="repetitives"){
    const rp=rep();report.indicateurs=[["Familles répétitives",rp.clusters.length],["Critiques",rp.clusters.filter(c=>c.criticite==="CRITICAL").length],["Hausses anormales",rp.anomalies.length],["Interventions analysées",sel.pannes.length]];
    report.graphiques.push({titre:"Occurrences par famille (top 10)",donnees:rp.clusters.slice(0,10).map(c=>({label:c.machine+" · "+c.type,valeur:c.occurrences}))});
    report.sections.push(repTable(rp.clusters.slice(0,40)));
    if(rp.anomalies.length)report.sections.push({titre:"Augmentation anormale de la fréquence",colonnes:["Machine","Désignation","Pannes 90 j","Moyenne 90 j précédente","Ratio"],lignes:rp.anomalies.map(a=>[a.machine,a.designation,a.dernier90,a.moyenne90,a.ratio??"—"])});
    for(const c of rp.clusters.slice(0,5)){const rca=rootCause(data,sel.pannes.filter(p=>c.wos.some(w=>w.id===p.id)),{lang});
      report.recommandations.push(...recommendations(rca,{criticite:c.criticite,occurrences:c.occurrences}).filter(r=>["corrective","preventive"].includes(r.categorie)).slice(0,2).map(r=>({...r,action:c.machine+" — "+r.action})));}
  }
  if(type==="causes"){
    const rp=rep();const target=f.cluster?rp.clusters.find(c=>c.id===f.cluster):rp.clusters[0];
    if(!target){report.analyse.push("Aucune panne répétitive sur la période : données insuffisantes pour une analyse des causes.");}
    else{
      const items=sel.pannes.filter(p=>target.wos.some(w=>w.id===p.id));const rca=rootCause(data,items,{lang});
      report.perimetre=target.machine+" "+target.designation+" — "+target.type;
      report.indicateurs=[["Occurrences",target.occurrences],["Arrêt (h)",target.downtimeHeures],["Intervalle médian (j)",target.intervalleMedian??"—"],["Criticité",target.criticite]];
      report.graphiques.push({titre:"Pareto des composants",donnees:rca.pareto.composants.slice(0,8).map(x=>({label:x.label,valeur:x.n}))});
      report.sections.push({titre:"Causes probables classées (hypothèses non confirmées)",colonnes:["Rang","Cause probable","6M","Score","Confiance","Vérifications","Confirmation"],lignes:rca.hypotheses.map(x=>[x.rang,x.cause,x.m6,x.score,x.confiance,x.verifications,x.confirmation])});
      report.sections.push({titre:"Efficacité des actions passées",colonnes:["Action","Fois","Récidive < 30 j","Taux (%)"],lignes:rca.efficacite.map(e=>[e.label,e.fois,e.recidive30j,e.taux??"—"])});
      report.sections.push({titre:"Interventions sources",colonnes:["WO","Date","Problème","Action","Technicien","Arrêt (min)"],lignes:items.map(p=>[p.wo,p.date,p.probleme,p.commentaire,p.technicien,p.downtime])});
      report.recommandations=recommendations(rca,{criticite:target.criticite,occurrences:target.occurrences});
      report.analyse.push(`${rca.hypotheses.length} hypothèses classées. Aucune n'est confirmée : appliquer les vérifications proposées avant toute conclusion.`);
    }
  }
  if(type==="risque"){
    const risk=riskAssessment(data,{today,lang,filters:{site:f.site,unite:f.unite,machine:f.machine}});
    const by=l=>risk.machines.filter(r=>r.niveau===l).length;
    report.periode={debut:addDays(today,-365),fin:today};
    report.indicateurs=[["CRITICAL",by("CRITICAL")],["HIGH",by("HIGH")],["MEDIUM",by("MEDIUM")],["LOW",by("LOW")],["Données insuffisantes",by("INSUFFICIENT_DATA")]];
    report.graphiques.push({titre:"Score de risque (top 15)",donnees:risk.machines.filter(r=>r.score!=null).slice(0,15).map(r=>({label:r.machine,valeur:r.score}))});
    report.sections.push({titre:"Classement des équipements",colonnes:["Machine","Désignation","Localisation","Niveau","Score","Facteurs","Inspection recommandée"],
      lignes:risk.machines.slice(0,50).map(r=>[r.machine,r.designation,r.unite,r.niveau==="INSUFFICIENT_DATA"?"INSUFFICIENT DATA FOR RELIABLE PREDICTION":r.niveau,r.score??"—",r.facteurs.map(x=>x.label+" ("+x.value+")").join(" ; "),r.inspection.join(" ; ")])});
    report.analyse.push(risk.methode);
  }
  if(type==="actions"){
    const list=savedRecommendations.filter(r=>!f.machine||r.machine===f.machine);
    const by=s=>list.filter(r=>r.statut===s).length;
    report.indicateurs=[["Recommandations",list.length],["Acceptées",by("acceptee")],["Modifiées",by("modifiee")],["Rejetées",by("rejetee")],["À valider",by("proposee")]];
    report.sections.push({titre:"Recommandations enregistrées",colonnes:["Date","Machine","Catégorie","Action","Priorité","Statut","Validé par","Justification"],
      lignes:list.map(r=>[String(r.cree_le||"").slice(0,10),r.machine||"",r.categorie||"",r.action,r.priorite||"",r.statut,r.modifie_par||"",r.justification||""])});
  }
  if(type==="pieces"){
    const rp=rep();
    const parts=data.parts.filter(r=>r.date>=f.start&&r.date<=f.end&&(!f.machine||r.machine===f.machine));
    report.indicateurs=[["Sorties / pièces tracées",parts.length],["Pièces remplacées plusieurs fois",rp.frequentParts.length],["WO avec pièces consommées",sel.pannes.filter(p=>p.pieces).length]];
    report.sections.push({titre:"Pièces remplacées fréquemment",colonnes:["Machine","Référence / pièce","Fois","Quantité","WO"],lignes:rp.frequentParts.map(p=>[p.machine,p.reference||p.nom,p.fois,p.quantite,p.wos.slice(-8).join(", ")])});
    const comp=new Map();for(const p of sel.pannes)if(p.a.actions.includes("a_remplacement"))for(const c of p.a.components)comp.set(c,(comp.get(c)||0)+1);
    report.graphiques.push({titre:"Remplacements de pièces par famille de composant",donnees:[...comp].sort((a,b)=>b[1]-a[1]).slice(0,10).map(([k,v])=>({label:conceptLabel(k,lang),valeur:v}))});
    report.analyse.push("Les pièces sont tracées depuis l'historique pièces et le champ « pièces consommées » des WO ; les remplacements cités seulement dans le commentaire sont comptés par famille de composant.");
    if(data.parts.length<20)report.analyse.push("Historique pièces encore court : interpréter les fréquences avec prudence.");
  }
  if(type==="unites"){
    const units=new Map();
    for(const p of sel.pannes){const u=p.unite||"—";const e=units.get(u)||{pannes:0,dt:0,machines:new Set(),crit:0,critClosed:0,critDt:0};e.pannes++;e.dt+=p.downtime;e.machines.add(p.machine);if(data.critical.has(p.machine)){e.crit++;if(p.closed){e.critClosed++;e.critDt+=p.downtime;}}units.set(u,e);}
    const runBy=new Map();for(const o of sel.operating){const u=data.machines.get(o.machine)?.unite||"—";const e=runBy.get(u)||{run:0,planned:0};e.run+=o.run;e.planned+=o.planned;runBy.set(u,e);}
    const rows=[...units].map(([u,e])=>{const r=runBy.get(u)||{run:0,planned:0};return [u,e.pannes,h(e.dt),e.machines.size,r.run>0&&e.crit?r1(r.run/e.crit):"—",e.critClosed?r1(e.critDt/e.critClosed):"—",dispo({run:r.run,pannes:e.crit,closed:e.critClosed,closedMinutes:e.critDt,readings:r.planned>0||r.run>0})];}).sort((a,b)=>b[1]-a[1]);
    report.indicateurs=base.slice(0,3);
    report.graphiques.push({titre:"Pannes par unité",donnees:rows.map(r=>({label:r[0],valeur:r[1]}))});
    report.sections.push({titre:"Comparaison par unité",colonnes:["Unité","Pannes","Arrêt (h)","Machines","MTBF critiques (h)","MTTR critiques (min)","Disponibilité (%)"],lignes:rows});
    report.analyse.push("MTBF, MTTR et disponibilité sont calculés sur les machines critiques uniquement (règle du module Statistiques). Une unité sans relevé Operating Time affiche « — ».");
  }
  return report;
}

/** Feuilles Excel d'un rapport. */
export function reportSheets(report){
  const tabs=[{name:"Synthèse",headers:["Rubrique","Valeur"],rows:[["Rapport",report.titre],["Période",report.periode.debut+" → "+report.periode.fin],["Périmètre",report.perimetre],["Généré le",report.genereLe],["Demandeur",report.demandeur],
    ...report.indicateurs.map(([k,v])=>[k,v]),...report.sources.map(s=>["Source "+s.table,s.lignes+" lignes"]),...report.analyse.map((a,i)=>["Analyse "+(i+1),a])]}];
  report.sections.forEach((s,i)=>tabs.push({name:(String(i+1)+" "+s.titre).replace(/[\\/?*[\]:]/g," ").slice(0,31),headers:s.colonnes,rows:s.lignes.map(l=>l.map(v=>v??""))}));
  if(report.recommandations.length)tabs.push({name:"Recommandations",headers:["Catégorie","Action","Priorité","Justification","Résultat attendu"],rows:report.recommandations.map(r=>[r.categorieLabel||r.categorie,r.action,r.priorite,r.justification,r.resultat])});
  return tabs.slice(0,20);
}
