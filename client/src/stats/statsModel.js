// Modèle de calcul du module Statistiques (sans dépendance React : testable en Node).
// Règles métier validées par Merouane (10 déc 2026) :
// - Disponibilité, MTBF et MTTR : uniquement sur les machines critiques (Operating Time).
// - Toute panne « Close / Clos / Clôturé… » est clôturée (voir panneStatus.js).
// - La durée d'une panne (downtime, en minutes) est le temps d'intervention.
// - Disponibilité = MTBF / (MTBF + MTTR) × 100 (demande du 23 déc 2026), MTTR converti en heures.
// - MTBF : seules les pannes d'un mois où la machine a au moins un relevé Operating Time sont comptées (28 déc 2026),
//   sinon on diviserait les heures de quelques mois par les pannes de toute l'année.
// - Comparaison avec la période de même durée juste avant.
import {isClosedPanne} from "../panneStatus.js";
import {localisationSite} from "../locationModel.js";
import {isPMOverdue} from "../pmCalendarModel.js";

/** @typedef {{start:string,end:string}} Range  dates ISO incluses (AAAA-MM-JJ) */
/** @typedef {{key:string,start:string,end:string,label:string}} Bucket */

export const PERIODS=[["7","7 j"],["30","30 j"],["90","90 j"],["365","12 mois"],["month","Mois"],["custom","Personnalisée"]];
const DAY=86400000;
export const num=v=>{const x=Number(v);return Number.isFinite(x)?Math.max(0,x):0;};
export const iso=v=>String(v||"").slice(0,10);
export const validDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&!Number.isNaN(Date.parse(d+"T12:00:00Z"));
const norm=t=>String(t||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().trim();
export const isPMDone=p=>["realisee","realise","non conforme"].includes(norm(p.statut));
export const isPMCancelled=p=>["annulee","annule"].includes(norm(p.statut));
export const punctuality=v=>{const x=norm(v).replace(/[’']/g,"'");
 if(x.includes("retard"))return "late";if(x.includes("avance"))return "early";if(x.includes("heure"))return "ontime";return "";};

const toDate=s=>new Date(s+"T12:00:00Z");
const toISO=d=>d.toISOString().slice(0,10);
export const addDays=(s,n)=>toISO(new Date(toDate(s).getTime()+n*DAY));
export const daysBetween=(a,b)=>Math.round((toDate(b)-toDate(a))/DAY)+1;
export const localToday=(now=new Date())=>{const d=new Date(now.getTime()-now.getTimezoneOffset()*60000);return d.toISOString().slice(0,10);};

/** Période courante et période précédente de même durée. */
export function resolveRanges(period,custom,today){
 let start,end=today;
 if(period==="month"){
  // Mois calendaire choisi ; comparaison avec le mois calendaire précédent complet.
  const ym=/^\d{4}-\d{2}$/.test(custom?.month||"")&&custom.month<=today.slice(0,7)?custom.month:today.slice(0,7);
  const y=+ym.slice(0,4),m=+ym.slice(5,7);
  start=ym+"-01";
  const last=toISO(new Date(Date.UTC(y,m,0,12)));end=last<today?last:today;
  const pStart=toISO(new Date(Date.UTC(y,m-2,1,12))),pEnd=toISO(new Date(Date.UTC(y,m-1,0,12)));
  return {current:{start,end},previous:{start:pStart,end:pEnd},days:daysBetween(start,end)};
 }
 if(period==="custom"&&validDate(custom?.start)&&validDate(custom?.end)){
  start=custom.start<=custom.end?custom.start:custom.end;end=custom.start<=custom.end?custom.end:custom.start;
 }else{
  if(period==="365"){
   // 12 mois calendaires : du 1er du mois, 11 mois en arrière, jusqu'à aujourd'hui.
   const y=+today.slice(0,4),m=+today.slice(5,7)-11;const d=new Date(Date.UTC(y,m-1,1,12));start=toISO(d);
  }else{const days=period==="custom"?30:Number(period)||365;start=addDays(today,-(days-1));}
 }
 const len=daysBetween(start,end);
 const previous={start:addDays(start,-len),end:addDays(start,-1)};
 return {current:{start,end},previous,days:len};
}
export const granularityFor=days=>days<=31?"day":days<=120?"week":"month";
const inRange=(d,r)=>{const t=iso(d);return validDate(t)&&t>=r.start&&t<=r.end;};

/** Découpe une période en intervalles (jour / semaine / mois). */
export function bucketsFor(range,granularity,lang="fr"){
 const locale=lang==="en"?"en-GB":"fr-FR";
 const fmt=(o)=>new Intl.DateTimeFormat(locale,{timeZone:"UTC",...o});
 const out=[];
 if(granularity==="day"){
  for(let d=range.start;d<=range.end;d=addDays(d,1))out.push({key:d,start:d,end:d,label:fmt({day:"2-digit",month:"short"}).format(toDate(d))});
 }else if(granularity==="week"){
  for(let d=range.start;d<=range.end;d=addDays(d,7)){
   const e=addDays(d,6)>range.end?range.end:addDays(d,6);
   out.push({key:d,start:d,end:e,label:fmt({day:"2-digit",month:"short"}).format(toDate(d))});
  }
 }else{
  let y=+range.start.slice(0,4),m=+range.start.slice(5,7);
  while(true){
   const first=`${y}-${String(m).padStart(2,"0")}-01`;
   if(first>range.end)break;
   const last=toISO(new Date(Date.UTC(y,m,0,12)));
   out.push({key:first.slice(0,7),start:first<range.start?range.start:first,end:last>range.end?range.end:last,
    label:fmt({month:"short",year:"2-digit"}).format(toDate(first))});
   m++;if(m>12){m=1;y++;}
  }
 }
 return out;
}
const bucketIndex=(buckets,d)=>{const t=iso(d);if(!validDate(t))return -1;
 for(let i=0;i<buckets.length;i++)if(t>=buckets[i].start&&t<=buckets[i].end)return i;return -1;};

/** Mois couverts par un relevé Operating Time, par machine : « TAG|AAAA-MM ». */
const monthKeyOf=(tag,d)=>tag+"|"+String(d||"").slice(0,7);
export const coveredMonths=operating=>new Set((operating||[]).map(o=>monthKeyOf(o.machine,o.date_jour)));
export const isCovered=(covered,tag,d)=>covered.has(monthKeyOf(tag,d));

/** Applique les filtres globaux (site, localisation, machine) une seule fois. */
export function scopeData(data,{site="",unit="",units:unitList=[],machine=""}={}){
 const list=(unitList||[]).filter(Boolean);
 const unitOK=u=>(!site||localisationSite(u)===site)&&(!unit||u===unit)&&(!list.length||list.includes(u));
 const units=new Set((data.units||[]).filter(unitOK));
 const assets=(data.machines||[]).filter(m=>unitOK(m.unite)&&(!machine||m.tag===machine));
 const tags=new Set(assets.map(m=>m.tag));
 const critical=new Set(assets.filter(m=>m.critique).map(m=>m.tag));
 const operating=(data.operating||[]).filter(o=>tags.has(o.machine));
 return {
  assets,critical,covered:coveredMonths(operating),
  pannes:(data.pannes||[]).filter(p=>units.has(p.unite)&&(!machine||p.machine===machine)),
  pm:(data.pm||[]).filter(p=>units.has(p.unite)&&(!machine||p.machine_tag===machine)),
  realisations:(data.realisations||[]).filter(r=>units.has(r.unite)&&(!machine||r.machine_tag===machine)),
  operating
 };
}

const sum=(xs,f)=>xs.reduce((a,x)=>a+num(f(x)),0);
const round1=v=>v===null?null:+v.toFixed(1);
const ratio=(a,b)=>b>0?a/b:null;

/**
 * Disponibilité (%) = MTBF / (MTBF + MTTR) × 100, avec MTBF = heures de marche / pannes (mois avec relevés)
 * et MTTR = minutes d'intervention des pannes clôturées / pannes clôturées.
 * Sans heure de marche ni panne, ou sans relevé : null. Marche sans panne : 100 %.
 */
export function availabilityOf({run,pannes,closed,closedMinutes,readings=run>0}){
 if(!readings)return null;
 if(!pannes)return run>0?100:null;
 if(!closed)return null;
 const mtbf=run/pannes,mttr=closedMinutes/closed/60;
 return mtbf+mttr>0?mtbf/(mtbf+mttr)*100:null;
}

/** Indicateurs de fiabilité (machines critiques uniquement). */
export function reliability(pannes,operating,critical,covered=coveredMonths(operating)){
 const ops=operating.filter(o=>critical.has(o.machine));
 const ps=pannes.filter(p=>critical.has(p.machine));
 const run=sum(ops,o=>o.heures_marche),planned=sum(ops,o=>o.heures_planifiees);
 const closed=ps.filter(p=>isClosedPanne(p.statut));
 const counted=ps.filter(p=>isCovered(covered,p.machine,p.date_panne)).length;
 return {
  run,planned,pannes:ps.length,pannesMtbf:counted,
  availability:availabilityOf({run,pannes:counted,closed:closed.length,closedMinutes:sum(closed,p=>p.downtime),readings:ops.length>0}),
  mtbf:counted&&ops.length?run/counted:null,
  mttr:closed.length?sum(closed,p=>p.downtime)/closed.length:null
 };
}

/** Tous les indicateurs d'une période. */
export function periodMetrics(scoped,range){
 const pannes=scoped.pannes.filter(p=>inRange(p.date_panne,range));
 const pm=scoped.pm.filter(p=>inRange(p.date_prevue,range));
 const ops=scoped.operating.filter(o=>inRange(o.date_jour,range));
 const real=scoped.realisations.filter(r=>inRange(r.date_fin||r.date_prevue,range));
 const closed=pannes.filter(p=>isClosedPanne(p.statut));
 const done=pm.filter(isPMDone),cancelled=pm.filter(isPMCancelled);
 const punct={ontime:0,late:0,early:0};
 for(const r of real){const k=punctuality(r.ponctualite);if(k)punct[k]++;}
 const punctTotal=punct.ontime+punct.late+punct.early;
 return {
  pannes,pm,ops,real,closed,open:pannes.length-closed.length,done,cancelled,
  intervention:sum(pannes,p=>p.downtime),
  pmRate:pm.length?done.length/pm.length*100:null,
  punct,punctRate:punctTotal?(punct.ontime+punct.early)/punctTotal*100:null,
  rel:reliability(pannes,ops,scoped.critical,scoped.covered)
 };
}

/** Séries chronologiques alignées sur les intervalles de la période. */
export function timeSeries(scoped,buckets){
 const n=buckets.length;
 const z=()=>Array.from({length:n},()=>0);
 const pannes=z(),minutes=z(),pmPlanned=z(),pmDone=z(),run=z(),planned=z(),critMtbf=z(),critClosed=z(),critMin=z();
 const late=z(),ontime=z(),early=z();
 for(const p of scoped.pannes){const i=bucketIndex(buckets,p.date_panne);if(i<0)continue;
  pannes[i]++;minutes[i]+=num(p.downtime);
  if(scoped.critical.has(p.machine)){if(isCovered(scoped.covered,p.machine,p.date_panne))critMtbf[i]++;if(isClosedPanne(p.statut)){critClosed[i]++;critMin[i]+=num(p.downtime);}}}
 for(const p of scoped.pm){const i=bucketIndex(buckets,p.date_prevue);if(i<0)continue;pmPlanned[i]++;if(isPMDone(p))pmDone[i]++;}
 for(const o of scoped.operating){if(!scoped.critical.has(o.machine))continue;const i=bucketIndex(buckets,o.date_jour);if(i<0)continue;
  run[i]+=num(o.heures_marche);planned[i]+=num(o.heures_planifiees);}
 for(const r of scoped.realisations){const i=bucketIndex(buckets,r.date_fin||r.date_prevue);if(i<0)continue;
  const k=punctuality(r.ponctualite);if(k==="late")late[i]++;else if(k==="early")early[i]++;else if(k==="ontime")ontime[i]++;}
 return buckets.map((b,i)=>({
  key:b.key,label:b.label,start:b.start,end:b.end,
  pannes:pannes[i],interventionH:+(minutes[i]/60).toFixed(1),
  pmPlanned:pmPlanned[i],pmDone:pmDone[i],pmRate:pmPlanned[i]?+(pmDone[i]/pmPlanned[i]*100).toFixed(1):null,
  availability:round1(availabilityOf({run:run[i],pannes:critMtbf[i],closed:critClosed[i],closedMinutes:critMin[i],readings:planned[i]>0||run[i]>0})),
  mtbf:critMtbf[i]&&run[i]?+(run[i]/critMtbf[i]).toFixed(1):null,
  mttr:critClosed[i]?+(critMin[i]/critClosed[i]).toFixed(1):null,
  ontime:ontime[i],late:late[i],early:early[i]
 }));
}

/** Fusionne la série courante et la précédente (même index) pour la comparaison. */
export function withPrevious(current,previous,keys){
 return current.map((row,i)=>{const prev=previous[i]||{};const out={...row};
  for(const k of keys)out["prev_"+k]=prev[k]??null;out.prevLabel=prev.label||"";return out;});
}

/** Variation en % (null si non calculable). */
export const variation=(cur,prev)=>cur===null||prev===null||prev===undefined||!Number.isFinite(prev)||prev===0?null:(cur-prev)/Math.abs(prev)*100;

/** Statistiques par machine (période courante). */
export function machineTable(scoped,m){
 const byTag=new Map();
 const get=tag=>{if(!byTag.has(tag)){const a=scoped.assets.find(x=>x.tag===tag)||{};
  byTag.set(tag,{tag,designation:a.designation||"",unite:a.unite||"",critique:Boolean(a.critique),pannes:0,pannesMtbf:0,minutes:0,closed:0,closedMin:0,run:0,planned:0});}return byTag.get(tag);};
 for(const p of m.pannes){if(!p.machine)continue;const r=get(p.machine);r.pannes++;if(isCovered(scoped.covered,p.machine,p.date_panne))r.pannesMtbf++;r.minutes+=num(p.downtime);if(isClosedPanne(p.statut)){r.closed++;r.closedMin+=num(p.downtime);}}
 for(const o of m.ops){const r=get(o.machine);r.run+=num(o.heures_marche);r.planned+=num(o.heures_planifiees);}
 return [...byTag.values()].map(r=>({...r,
  availability:availabilityOf({run:r.run,pannes:r.pannesMtbf,closed:r.closed,closedMinutes:r.closedMin,readings:r.planned>0||r.run>0}),
  mtbf:r.pannesMtbf&&r.run?r.run/r.pannesMtbf:null,
  mttr:r.closed?r.closedMin/r.closed:null}));
}

/** Synthèse par technicien (WO + réalisations PM). */
export function technicianTable(m){
 const map=new Map();
 const get=name=>{if(!map.has(name))map.set(name,{name,wo:0,minutes:0,pm:0,ontime:0,late:0,early:0});return map.get(name);};
 for(const p of m.pannes){const name=String(p.technicien||"").trim();if(!name)continue;const r=get(name);r.wo++;r.minutes+=num(p.downtime);}
 for(const x of m.real){const name=String(x.technicien||"").trim();if(!name)continue;const r=get(name);r.pm++;const k=punctuality(x.ponctualite);if(k)r[k]++;}
 return [...map.values()].map(r=>{const t=r.ontime+r.late+r.early;return {...r,avg:r.wo?r.minutes/r.wo:null,punctRate:t?(r.ontime+r.early)/t*100:null};});
}

/** PM dont la tolérance est dépassée (indépendant de la période). */
export const overduePM=(scoped,today)=>scoped.pm.filter(p=>isPMOverdue(p,today))
 .sort((a,b)=>iso(a.date_prevue).localeCompare(iso(b.date_prevue)));

/** Pareto des machines par temps d'arrêt (heures) avec pourcentage cumulé. */
export function paretoMachines(rows,n=15){
 const list=rows.filter(r=>r.minutes>0).sort((a,b)=>b.minutes-a.minutes);
 const total=list.reduce((a,r)=>a+r.minutes,0);
 let acc=0;
 return list.slice(0,n).map(r=>{acc+=r.minutes;return {name:r.tag,designation:r.designation,hours:+(r.minutes/60).toFixed(1),pannes:r.pannes,cumPct:total?+(acc/total*100).toFixed(1):0};});
}

/** Heure (0-23) d'une panne à partir de "HH:MM" (null si illisible). */
export const panneHour=v=>{const m=/^\s*(\d{1,2})[:hH.]?/.exec(String(v||""));if(!m)return null;const h=Number(m[1]);return h>=0&&h<24?h:null;};

/** Carte de chaleur : pannes par jour de la semaine (lundi = 0) et heure de la panne. */
export function panneHeatmap(pannes){
 const grid=Array.from({length:7},()=>Array(24).fill(0));
 let counted=0,skipped=0;
 for(const p of pannes){const d=iso(p.date_panne),h=panneHour(p.heure_panne);
  if(!validDate(d)||h===null){skipped++;continue;}
  const wd=(new Date(d+"T12:00:00Z").getUTCDay()+6)%7;grid[wd][h]++;counted++;}
 const max=Math.max(0,...grid.flat());
 return {grid,max,counted,skipped,
  byDay:grid.map(r=>r.reduce((a,b)=>a+b,0)),byHour:Array.from({length:24},(_,h)=>grid.reduce((a,r)=>a+r[h],0))};
}

/** Médiane (null si vide). */
export const median=xs=>{const v=xs.filter(x=>Number.isFinite(x)).sort((a,b)=>a-b);if(!v.length)return null;const m=Math.floor(v.length/2);return v.length%2?v[m]:(v[m-1]+v[m])/2;};
