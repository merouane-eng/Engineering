// Rapport Excel des Statistiques : reprend les valeurs déjà calculées pour l'écran (mêmes filtres, mêmes règles).
import {summarySheet,tableSheet} from "../excel/workbook.js";
import {localisationName} from "../locationModel.js";
import {isClosedPanne} from "../panneStatus.js";
import {iso,punctuality,variation} from "./statsModel.js";

const PONCTUALITE={ontime:"À l'heure",early:"En avance",late:"En retard"};
const ratio=v=>v===null||v===undefined?null:v/100;

/**
 * @param {{ranges:any,cur:any,prev:any,monthly:any[],machines:any[],techs:any[]|null,overdue:any[],realByPm:Map<string,any>,
 *   scopeText:string,exportedAt:string,t?:(v:string)=>string}} report  techs = null : compte sans accès aux techniciens
 */
export function statsSheets({ranges,cur,prev,monthly,machines,techs,overdue,realByPm,scopeText,exportedAt,t=v=>v}){
 const loc=u=>u?t(localisationName(u,{withSite:true})):"";
 const heures=m=>({intervention:m.intervention/60,open:m.open,closed:m.closed.length});
 const c=heures(cur),p=heures(prev);
 const item=(label,unit,type,now,before,note)=>[t(label),unit,type,type==="ratio"?ratio(now):now,type==="ratio"?ratio(before):before,ratio(variation(now,before)),"ratio",note?t(note):""];
 const col=(label,get,type,width)=>[t(label),get,type,width];
 const critique="Machines critiques seulement";
 const sheets=[
  summarySheet({name:t("Synthèse"),tab:"FF1F3A5F",title:t("Statistiques de maintenance"),
   context:[t("Périmètre")+" : "+scopeText,t("Période")+" : "+ranges.current.start+" → "+ranges.current.end,
    t("Période précédente")+" : "+ranges.previous.start+" → "+ranges.previous.end,t("Exporté le")+" "+exportedAt],
   headers:["Indicateur","Unité de mesure","Période","Période précédente","Variation","Calcul"].map(t),
   items:[
    item("Disponibilité","%","ratio",cur.rel.availability,prev.rel.availability,"MTBF / (MTBF + MTTR), machines critiques seulement"),
    item("MTBF","h","num1",cur.rel.mtbf,prev.rel.mtbf,"Heures de marche / pannes des mois avec relevés, machines critiques seulement"),
    item("MTTR","min","num1",cur.rel.mttr,prev.rel.mttr,"Durée moyenne d'intervention des pannes clôturées, machines critiques seulement"),
    item("Heures de marche","h","num1",cur.rel.run,prev.rel.run,critique),
    item("Heures planifiées","h","num1",cur.rel.planned,prev.rel.planned,critique),
    item("Pannes","WO","num0",cur.pannes.length,prev.pannes.length,"Toutes les machines du périmètre"),
    item("Pannes clôturées","WO","num0",c.closed,p.closed),
    item("Pannes ouvertes","WO","num0",c.open,p.open),
    item("Temps d'intervention cumulé","h","num1",c.intervention,p.intervention,"Somme des durées des pannes"),
    item("PM planifiées","PM","num0",cur.pm.length,prev.pm.length),
    item("PM réalisées","PM","num0",cur.done.length,prev.done.length),
    item("Taux de réalisation PM","%","ratio",cur.pmRate,prev.pmRate,"PM réalisées / PM planifiées"),
    item("Ponctualité PM","%","ratio",cur.punctRate,prev.punctRate,"Réalisées à l'heure ou en avance"),
    [t("PM en retard aujourd'hui"),"PM","num0",overdue.length,null,null,"ratio",t("Tolérance dépassée, non réalisées, quelle que soit la période")]
   ],
   notes:[t("Une case vide signifie que l'indicateur ne peut pas être calculé (pas de relevé Operating Time ou pas de panne clôturée).")]}),
  tableSheet({name:t("Par mois"),tab:"FF0F5F73",rows:monthly,columns:[
   col("Mois",r=>r.label,"bodyBold",14),col("Pannes",r=>r.pannes,"num0"),col("Temps d'intervention (h)",r=>r.interventionH,"num1",18),
   col("Disponibilité",r=>ratio(r.availability),"ratio",15),col("MTBF (h)",r=>r.mtbf,"num1"),col("MTTR (min)",r=>r.mttr,"num1"),
   col("PM planifiées",r=>r.pmPlanned,"num0"),col("PM réalisées",r=>r.pmDone,"num0"),col("Taux de réalisation PM",r=>ratio(r.pmRate),"ratio",18),
   col("À l'heure",r=>r.ontime,"num0"),col("En avance",r=>r.early,"num0"),col("En retard",r=>r.late,"num0")]}),
  tableSheet({name:t("Machines"),tab:"FF13998D",rows:[...machines].sort((a,b)=>b.pannes-a.pannes),columns:[
   col("Machine",r=>r.tag,"bodyBold",16),col("Désignation",r=>r.designation,"body",38),col("Localisation",r=>loc(r.unite),"body",24),
   col("Critique",r=>t(r.critique?"Oui":"Non"),"empty",11),col("Pannes",r=>r.pannes,"num0",11),col("Temps d'intervention (h)",r=>r.minutes/60,"num1",18),
   // Comme à l'écran : la fiabilité n'est donnée que pour les machines critiques.
   col("Disponibilité",r=>r.critique?ratio(r.availability):null,"ratio",15),col("MTBF (h)",r=>r.critique?r.mtbf:null,"num1"),
   col("MTTR (min)",r=>r.critique?r.mttr:null,"num1"),col("Heures de marche",r=>r.run,"num1",16),col("Heures planifiées",r=>r.planned,"num1",16)]}),
  tableSheet({name:t("Pannes"),tab:"FFB45309",rows:[...cur.pannes].sort((a,b)=>String(b.date_panne).localeCompare(String(a.date_panne))),columns:[
   col("WO",r=>r.wo,"bodyBold",13),col("Date",r=>iso(r.date_panne),"date",13),col("Heure",r=>String(r.heure_panne||"").slice(0,5),"empty",9),
   col("Machine",r=>r.machine,"body",16),col("Localisation",r=>loc(r.unite),"body",24),col("Technicien",r=>r.technicien,"body",24),
   col("Durée (min)",r=>Number(r.downtime)||0,"num0",12),col("Statut",r=>t(isClosedPanne(r.statut)?"Clôturée":"Ouverte"),"empty",12),col("Problème",r=>r.probleme,"text",60)]}),
  tableSheet({name:t("Maintenance préventive"),tab:"FF15803D",rows:[...cur.pm].sort((a,b)=>iso(b.date_prevue).localeCompare(iso(a.date_prevue))),columns:pmColumns()}),
  tableSheet({name:t("PM en retard"),tab:"FFB91C1C",rows:overdue,columns:pmColumns().slice(0,6)})
 ];
 if(techs)sheets.push(tableSheet({name:t("Techniciens"),tab:"FF64748B",rows:[...techs].sort((a,b)=>b.wo-a.wo),columns:[
  col("Technicien",r=>r.name,"bodyBold",30),col("WO",r=>r.wo,"num0",10),col("Intervention (h)",r=>r.minutes/60,"num1",16),
  col("Durée moy. (min)",r=>r.avg,"num0",16),col("PM réalisées",r=>r.pm,"num0"),col("Ponctualité PM",r=>ratio(r.punctRate),"ratio",16)]}));
 return sheets;

 function pmColumns(){return [
  col("Machine",r=>r.machine_tag,"bodyBold",16),col("Localisation",r=>loc(r.unite),"body",24),col("Date prévue",r=>iso(r.date_prevue),"date",13),
  col("Fréquence",r=>t(r.frequence||""),"empty",18),col("Service",r=>t(r.service_intervenant||""),"body",20),col("Statut",r=>t(r.statut||""),"empty",14),
  col("Date de réalisation",r=>iso(realByPm.get(String(r.id))?.date_fin),"date",16),
  col("Ponctualité",r=>t(PONCTUALITE[punctuality(realByPm.get(String(r.id))?.ponctualite)]||""),"empty",14)];}
}
