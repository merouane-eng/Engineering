// AI Maintenance Intelligence : moteurs d'analyse déterministes sur les données réelles Engineering.
// Aucune donnée n'est inventée : chaque résultat renvoie aux WO (pannes) qui le justifient.
// Unités : downtime des pannes en minutes (temps d'intervention), heures de marche Operating Time en heures.
import {availabilityOf,coveredMonths,isCovered} from "../../client/src/stats/statsModel.js";
import {isClosedPanne} from "../../client/src/panneStatus.js";
import {localisationSite} from "../../client/src/locationModel.js";
import {analysePanne,conceptLabel,CONCEPT_BY_ID,jaccard,keywords,conceptsOf,norm} from "./text.js";
import {KNOWLEDGE,GENERIC} from "./knowledge.js";
import {localized} from "./knowledgeEn.js";

const DAY=86400000;
export const iso=v=>String(v||"").slice(0,10);
export const validDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&!Number.isNaN(Date.parse(d+"T12:00:00Z"));
const t=d=>Date.parse(d+"T12:00:00Z");
export const addDays=(d,n)=>new Date(t(d)+n*DAY).toISOString().slice(0,10);
const daysBetween=(a,b)=>Math.round((t(b)-t(a))/DAY);
const num=v=>{const x=Number(v);return Number.isFinite(x)?Math.max(0,x):0;};
const round=(v,d=1)=>v==null||!Number.isFinite(v)?null:Math.round(v*10**d)/10**d;
const median=xs=>{const s=xs.filter(Number.isFinite).sort((a,b)=>a-b);if(!s.length)return null;const m=Math.floor(s.length/2);return s.length%2?s[m]:(s[m-1]+s[m])/2;};
const countBy=(xs,f)=>{const m=new Map();for(const x of xs){for(const k of [].concat(f(x)??[])){if(k==null||k==="")continue;m.set(k,(m.get(k)||0)+1);}}return [...m].sort((a,b)=>b[1]-a[1]);};
export const LEVELS=["LOW","MEDIUM","HIGH","CRITICAL"];
const levelFor=(score,cuts=[20,40,60])=>score>=cuts[2]?"CRITICAL":score>=cuts[1]?"HIGH":score>=cuts[0]?"MEDIUM":"LOW";
const normStatus=s=>norm(s);
const isPMDone=p=>["realisee","realise","non conforme"].includes(normStatus(p.statut));
const isPMCancelled=p=>["annulee","annule"].includes(normStatus(p.statut));

/** Prépare les données brutes (une seule fois par chargement). */
export function prepare(raw){
  const machines=new Map();
  for(const m of raw.machines||[])if(m.tag)machines.set(m.tag,{tag:m.tag,designation:m.designation||"",unite:m.unite||"",site:m.site||localisationSite(m.unite)||"",marque:m.marque||"",modele:m.modele||"",
    date_mise_service:m.date_mise_service||"",actif:m.actif});
  const critical=new Set((raw.critical||[]).map(r=>r.machine_tag).filter(Boolean));
  const pannes=(raw.pannes||[]).filter(p=>validDate(iso(p.date_panne))).map(p=>{
    const m=machines.get(p.machine);
    return {id:p.id,wo:p.wo||"",date:iso(p.date_panne),heure:p.heure_panne||"",unite:p.unite||m?.unite||"",site:m?.site||localisationSite(p.unite)||"",
      machine:p.machine||"",designation:m?.designation||"",probleme:p.probleme||"",commentaire:p.commentaire||"",area:p.area||"",service:p.service||"",
      technicien:p.technicien||"",downtime:num(p.downtime),statut:p.statut||"",closed:isClosedPanne(p.statut),pieces:p.pieces_consommees||"",a:analysePanne(p)};
  }).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:(a.id-b.id));
  const operating=(raw.operating||[]).filter(o=>validDate(iso(o.date_jour))).map(o=>({machine:o.machine,date:iso(o.date_jour),run:num(o.heures_marche),planned:num(o.heures_planifiees),stop:num(o.heures_arret)}));
  const pm=(raw.pm||[]).map(p=>({id:p.id,machine:p.machine_tag,unite:p.unite,date:iso(p.date_prevue),statut:p.statut||"",frequence:p.frequence||"",tolerance:num(p.tolerance_jours),done:isPMDone(p),cancelled:isPMCancelled(p)}));
  const pmReal=(raw.pmReal||[]).map(r=>({id:r.id,pm:r.id_pm_prog,machine:r.machine_tag,unite:r.unite,date:iso(r.date_fin||r.date_debut||r.date_prevue),technicien:r.technicien||"",commentaire:r.commentaire||"",downtime:num(r.downtime)}));
  const parts=(raw.parts||[]).map(r=>({machine:r.machine,date:iso(r.date_utilisation||r.created_at),reference:r.reference||"",nom:r.nom||"",quantite:num(r.quantite)||1,wo:r.wo||"",source:r.source||""}));
  // MTBF : seules les pannes des mois avec relevés comptent (même règle que le module Statistiques).
  const covered=coveredMonths(operating.map(o=>({machine:o.machine,date_jour:o.date})));
  for(const p of pannes)p.mtbf=isCovered(covered,p.machine,p.date);
  return {machines,critical,pannes,operating,pm,pmReal,parts};
}

/** Applique les filtres (site, localisation, machine, période, type, criticité machine). */
export function applyFilters(data,f={}){
  const start=validDate(f.start)?f.start:"0000-01-01",end=validDate(f.end)?f.end:"9999-12-31";
  const keep=p=>(!f.site||p.site===f.site)&&(!f.unite||p.unite===f.unite)&&(!f.machine||p.machine===f.machine)&&
    (!f.critiques||data.critical.has(p.machine));
  const pannes=data.pannes.filter(p=>keep(p)&&p.date>=start&&p.date<=end&&(!f.type||p.a.category===f.type||p.a.components.includes(f.type)||p.a.symptoms.includes(f.type)));
  const machineOk=tag=>{const m=data.machines.get(tag);return (!f.site||m?.site===f.site)&&(!f.unite||m?.unite===f.unite)&&(!f.machine||tag===f.machine)&&(!f.critiques||data.critical.has(tag));};
  return {pannes,operating:data.operating.filter(o=>machineOk(o.machine)&&o.date>=start&&o.date<=end),
    pm:data.pm.filter(p=>machineOk(p.machine)&&p.date>=start&&p.date<=end),start,end,machineOk};
}

const rate=x=>{const v=availabilityOf(x);return v===null?null:round(v);};
/** Fiabilité par machine sur une sélection (MTBF h = heures de marche / pannes ; MTTR min = arrêt des WO clôturés / WO clôturés). */
export function reliabilityByMachine(data,pannes,operating){
  const rows=new Map();
  const get=tag=>{if(!rows.has(tag)){const m=data.machines.get(tag);rows.set(tag,{machine:tag,designation:m?.designation||"",unite:m?.unite||"",critique:data.critical.has(tag),pannes:0,pannesMtbf:0,downtime:0,closed:0,closedDowntime:0,run:0,planned:0});}return rows.get(tag);};
  for(const p of pannes){if(!p.machine)continue;const r=get(p.machine);r.pannes++;if(p.mtbf)r.pannesMtbf++;r.downtime+=p.downtime;if(p.closed){r.closed++;r.closedDowntime+=p.downtime;}}
  for(const o of operating){if(!rows.has(o.machine)&&!data.critical.has(o.machine))continue;const r=get(o.machine);r.run+=o.run;r.planned+=o.planned;}
  return [...rows.values()].map(r=>({...r,mttr:r.closed?round(r.closedDowntime/r.closed):null,mtbf:r.run>0&&r.pannesMtbf?round(r.run/r.pannesMtbf):null,
    availability:rate({run:r.run,pannes:r.pannesMtbf,closed:r.closed,closedMinutes:r.closedDowntime,readings:r.planned>0||r.run>0})}));
}

// --------------------------------------------------------------------------------------------
// Détection des pannes répétitives
// --------------------------------------------------------------------------------------------
function clusterKeywordGroup(items,threshold){
  const clusters=[];
  for(const p of items){
    const c=clusters.find(c=>c.items.some(q=>jaccard(p.a.keywords,q.a.keywords)>=threshold));
    if(c)c.items.push(p);else clusters.push({items:[p]});
  }
  return clusters;
}

export function repeatedFailures(data,pannes,opts={}){
  const minOcc=Math.max(2,Number(opts.minOccurrences)||3),threshold=Number(opts.similarity)||0.4,lang=opts.lang||"fr";
  const today=opts.today;
  const byMachine=new Map();
  for(const p of pannes){if(!p.machine)continue;if(!byMachine.has(p.machine))byMachine.set(p.machine,[]);byMachine.get(p.machine).push(p);}
  const out=[];
  for(const [tag,list] of byMachine){
    const byCat=new Map();
    for(const p of list){const k=p.a.category;if(!byCat.has(k))byCat.set(k,[]);byCat.get(k).push(p);}
    for(const [cat,items] of byCat){
      // Les pannes non classées ne sont regroupées que si leurs descriptions sont réellement proches.
      const groups=cat==="autre"?clusterKeywordGroup(items,Math.max(threshold,0.5)):[{items}];
      groups.forEach((g,i)=>{if(g.items.length>=minOcc)out.push(describeCluster(data,tag,cat,g.items,{lang,today,method:cat==="autre"?"keywords":"concept",index:i}));});
    }
  }
  // Augmentation anormale de la fréquence (machine entière, 90 j vs 270 j précédents).
  const anomalies=[];
  if(today){
    for(const [tag,list] of byMachine){
      const n90=list.filter(p=>p.date>addDays(today,-90)).length,prev=list.filter(p=>p.date<=addDays(today,-90)&&p.date>addDays(today,-360)).length;
      const rate=prev/3;
      if(n90>=3&&n90>=Math.max(2*rate,rate+3))anomalies.push({machine:tag,designation:data.machines.get(tag)?.designation||"",unite:data.machines.get(tag)?.unite||"",dernier90:n90,moyenne90:round(rate),ratio:rate?round(n90/rate):null});
    }
  }
  // Pièces remplacées fréquemment (historique pièces + champ pièces consommées).
  const partCounts=new Map();
  for(const r of data.parts){const k=r.machine+"|"+(r.reference||norm(r.nom));if(!r.machine||!k.split("|")[1])continue;const e=partCounts.get(k)||{machine:r.machine,reference:r.reference,nom:r.nom,fois:0,quantite:0,wos:[]};e.fois++;e.quantite+=r.quantite;if(r.wo)e.wos.push(r.wo);partCounts.set(k,e);}
  for(const p of pannes){if(!p.pieces)continue;for(const part of p.pieces.split(/[;,\n]+/).map(s=>s.trim()).filter(s=>s.length>2)){const k=p.machine+"|"+norm(part);const e=partCounts.get(k)||{machine:p.machine,reference:"",nom:part,fois:0,quantite:0,wos:[]};e.fois++;e.quantite++;if(p.wo)e.wos.push(p.wo);partCounts.set(k,e);}}
  const frequentParts=[...partCounts.values()].filter(e=>e.fois>=2).sort((a,b)=>b.fois-a.fois);
  out.sort((a,b)=>b.score-a.score);
  return {clusters:out,anomalies:anomalies.sort((a,b)=>b.dernier90-a.dernier90),frequentParts};
}

function monthly(items){const m=countBy(items,p=>p.date.slice(0,7));return m.sort((a,b)=>a[0]<b[0]?-1:1).map(([mois,n])=>({mois,n}));}

function describeCluster(data,tag,cat,items,{lang,today,method,index}){
  const m=data.machines.get(tag);
  const dates=items.map(p=>p.date);
  const intervals=[];for(let i=1;i<dates.length;i++)intervals.push(daysBetween(dates[i-1],dates[i]));
  const half=Math.floor(items.length/2);
  const firstHalfSpan=half>0?Math.max(1,daysBetween(dates[0],dates[half-1])):null;
  const meanFirst=median(intervals.slice(0,Math.max(1,Math.floor(intervals.length/2))));
  const meanLast=median(intervals.slice(Math.floor(intervals.length/2)));
  const trend=meanFirst!=null&&meanLast!=null?(meanLast<meanFirst*0.7?"hausse":meanLast>meanFirst*1.3?"baisse":"stable"):"stable";
  const downtime=items.reduce((a,p)=>a+p.downtime,0);
  const comps=countBy(items,p=>p.a.components),syms=countBy(items,p=>p.a.symptoms),acts=countBy(items,p=>p.a.actions);
  const recent=today?items.filter(p=>p.date>addDays(today,-90)).length:0;
  const meanInterval=median(intervals);
  const crit=data.critical.has(tag);
  const score=Math.min(100,items.length*7+Math.min(25,downtime/60*2)+(crit?12:0)+(trend==="hausse"?10:0)+(meanInterval!=null&&meanInterval<=14?10:0)+Math.min(12,recent*4));
  const confidence=method==="keywords"?"faible":items.every(p=>conceptsOf(p.probleme).includes(cat))?"elevee":"moyenne";
  return {
    id:[tag,cat,index].join("~"),machine:tag,designation:m?.designation||"",unite:m?.unite||items[0].unite,site:m?.site||"",critique:crit,
    categorie:cat,type:conceptLabel(cat,lang),occurrences:items.length,dates,premier:dates[0],dernier:dates.at(-1),
    wos:items.map(p=>({id:p.id,wo:p.wo,date:p.date})),downtime,downtimeHeures:round(downtime/60),
    composants:comps.filter(([k])=>CONCEPT_BY_ID[k]).map(([k,n])=>({id:k,label:conceptLabel(k,lang),n})),
    symptomes:syms.map(([k,n])=>({id:k,label:conceptLabel(k,lang),n})),
    actions:acts.map(([k,n])=>({id:k,label:conceptLabel(k,lang),n})),
    actionsPrecedentes:items.slice(-6).reverse().map(p=>({wo:p.wo,date:p.date,technicien:p.technicien,action:p.commentaire.slice(0,240)})),
    intervalles:intervals,intervalleMedian:meanInterval,tendance:trend,derniers90j:recent,evolution:monthly(items),
    score:round(score,0),criticite:levelFor(score,[25,45,65]),regroupement:method,confianceRegroupement:confidence,firstHalfSpan
  };
}

// --------------------------------------------------------------------------------------------
// Analyse des causes probables (hypothèses classées, jamais confirmées)
// --------------------------------------------------------------------------------------------
export function rootCause(data,items,opts={}){
  const lang=opts.lang||"fr",n=items.length;
  if(!n)return {total:0,hypotheses:[],insuffisant:true};
  const frac=id=>items.filter(p=>p.a.components.includes(id)||p.a.symptoms.includes(id)||p.a.actions.includes(id)).length/n;
  const comps=countBy(items,p=>p.a.components),syms=countBy(items,p=>p.a.symptoms),acts=countBy(items,p=>p.a.actions);
  const pareto=(rows)=>{let cum=0;const tot=rows.reduce((a,[,v])=>a+v,0)||1;return rows.map(([k,v])=>{cum+=v;return {id:k,label:conceptLabel(k,lang),n:v,pct:round(v/tot*100),cumul:round(cum/tot*100)};});};
  const hyps=[];
  for(const [cid,cn] of comps){
    for(const [rang,brut] of (KNOWLEDGE[cid]||[]).entries()){const h=localized(cid,rang,brut,lang);
      const support=cn/n;
      const boostHits=h.boost.map(b=>({b,f:frac(b)})).filter(x=>x.f>0);
      const boost=Math.min(35,boostHits.reduce((a,x)=>a+x.f*20,0));
      let score=support*55+boost;
      const reglages=frac("a_reglage");
      if(h.m6==="Méthode"&&reglages>=0.4)score+=8; // réglages répétés : la méthode est en cause
      if(h.m6==="Machine"&&frac("casse_usure")>=0.3)score+=6;
      // Symptômes décrits par le technicien : la cause qui les explique passe devant.
      if(opts.asked?.includes(cid))score+=25;// organe nommé dans la question
      if(opts.symptoms)score+=12*h.boost.filter(b=>opts.symptoms.includes(b)).length;
      const evidence=items.filter(p=>p.a.components.includes(cid)&&(h.boost.length===0||h.boost.some(b=>p.a.components.includes(b)||p.a.symptoms.includes(b)||p.a.actions.includes(b)))).slice(-8);
      hyps.push({composant:cid,composantLabel:conceptLabel(cid,lang),cause:h.cause,m6:h.m6,explication:h.explication,verifications:h.verifier,confirmation:h.confirmer,
        score:round(Math.min(100,score),0),indices:boostHits.map(x=>({id:x.b,label:conceptLabel(x.b,lang),pct:round(x.f*100,0)})),
        support:round(support*100,0),sources:(evidence.length?evidence:items.filter(p=>p.a.components.includes(cid)).slice(-8)).map(p=>({id:p.id,wo:p.wo,date:p.date,probleme:p.probleme.slice(0,160)})),actions:h.actions});
    }
  }
  if(!hyps.length||items.every(p=>!p.a.components.length)){
    for(const [rang,brut] of GENERIC.entries()){const h=localized("generique",rang,brut,lang);const boost=h.boost.reduce((a,b)=>a+frac(b)*30,0);
      hyps.push({composant:null,composantLabel:"—",cause:h.cause,m6:h.m6,explication:h.explication,verifications:h.verifier,confirmation:h.confirmer,score:round(Math.min(60,15+boost),0),
        indices:h.boost.filter(b=>frac(b)>0).map(b=>({id:b,label:conceptLabel(b,lang),pct:round(frac(b)*100,0)})),support:null,sources:items.slice(-6).map(p=>({id:p.id,wo:p.wo,date:p.date,probleme:p.probleme.slice(0,160)})),actions:h.actions});}
  }
  hyps.sort((a,b)=>b.score-a.score);
  const top=hyps.slice(0,6).map((h,i)=>({...h,rang:i+1,confiance:n<3?"faible":h.score>=60&&n>=5?"elevee":h.score>=35?"moyenne":"faible",statut:"hypothese"}));
  // Ishikawa : classement 6M des indices observés.
  const M6={"Machine":["casse_usure","bruit_vibration","surchauffe","fuite"],"Méthode":["a_reglage","desalignement"],"Main-d'œuvre":[],"Matière":["impression","joint"],"Milieu":["a_nettoyage","eau_vapeur","dosage"],"Mesure":["capteur","vision","alarme"]};
  const ishikawa=Object.entries(M6).map(([m,ids])=>({m6:m,indices:ids.map(id=>({id,label:conceptLabel(id,lang),pct:round(frac(id)*100,0)})).filter(x=>x.pct>0),hypotheses:top.filter(h=>h.m6===m).map(h=>h.cause)}));
  const techs=countBy(items,p=>p.technicien||null);
  if(techs.length>=4)ishikawa.find(x=>x.m6==="Main-d'œuvre").indices.push({id:"techs",label:(lang==="en"?"Different technicians: ":"Techniciens différents : ")+techs.length,pct:null});
  // Efficacité des réparations : récidive dans les 30 jours après chaque type d'action.
  const effectiveness=[];
  for(const [aid] of acts){
    const done=items.filter(p=>p.a.actions.includes(aid));let rec=0;
    for(const p of done){const next=items.find(q=>q.date>p.date||(q.date===p.date&&q.id>p.id));if(next&&daysBetween(p.date,next.date)<=30)rec++;}
    effectiveness.push({id:aid,label:conceptLabel(aid,lang),fois:done.length,recidive30j:rec,taux:done.length?round(rec/done.length*100,0):null});
  }
  // Corrélations : concepts apparaissant ensemble, heures et jours.
  const pairs=new Map();
  for(const p of items){const ids=[...p.a.components,...p.a.symptoms];for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){const k=[ids[i],ids[j]].sort().join("+");pairs.set(k,(pairs.get(k)||0)+1);}}
  const correlations=[...pairs].filter(([,v])=>v>=2).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([k,v])=>({paire:k.split("+").map(x=>conceptLabel(x,lang)).join(" + "),n:v}));
  const hours=Array(24).fill(0);for(const p of items){const h=Number(String(p.heure).slice(0,2));if(Number.isInteger(h)&&h>=0&&h<24)hours[h]++;}
  return {total:n,pareto:{composants:pareto(comps),symptomes:pareto(syms),actions:pareto(acts)},hypotheses:top,ishikawa,efficacite:effectiveness,correlations,heures:hours,
    techniciens:techs.slice(0,8).map(([k,v])=>({nom:k,n:v})),insuffisant:n<3};
}

const RESULT={immediate:"Sécuriser l'équipement et reprendre la production",corrective:"Supprimer la cause probable",preventive:"Réduire la fréquence de récidive",controles:"Détecter la dérive avant la panne",pieces:"Disposer des pièces au bon moment",tests:"Valider l'efficacité de l'intervention",anti:"Éviter la répétition de la panne"};
const CAT_LABEL={immediate:"Action immédiate",corrective:"Action corrective",preventive:"Action préventive",controles:"Contrôle technique",pieces:"Pièces potentiellement nécessaires",tests:"Test après intervention",anti:"Mesure anti-récidive"};
/** Recommandations (tableau Action | Priorité | Justification | Résultat attendu) — validation humaine obligatoire. */
export function recommendations(rca,{criticite="MEDIUM",occurrences=0}={}){
  const rows=[];const seen=new Set();
  const basePrio=criticite==="CRITICAL"?0:criticite==="HIGH"?1:2;
  const PR=["Critique","Haute","Moyenne","Basse"];
  (rca.hypotheses||[]).slice(0,3).forEach((h,rank)=>{
    for(const k of Object.keys(CAT_LABEL)){
      const action=h.actions?.[k];if(!action||action==="—"||seen.has(action))continue;seen.add(action);
      const p=Math.min(3,basePrio+(k==="immediate"||k==="corrective"?0:1)+(rank>0?1:0));
      rows.push({categorie:k,categorieLabel:CAT_LABEL[k],action:k==="pieces"?"Prévoir : "+action:k==="controles"?"Contrôler : "+action:action,priorite:PR[p],
        justification:`Hypothèse n°${h.rang} (${h.cause}) — score ${h.score}/100, ${h.sources.length} WO à l'appui${occurrences?`, ${occurrences} occurrences`:""}. Hypothèse non confirmée.`,
        resultat:RESULT[k]+(k==="corrective"?" : "+h.cause.toLowerCase():"")});
    }
  });
  return rows;
}

// --------------------------------------------------------------------------------------------
// Risque de panne (statistique, pas de date de panne prédite)
// --------------------------------------------------------------------------------------------
export function riskAssessment(data,opts={}){
  const today=opts.today,lang=opts.lang||"fr",f=opts.filters||{};
  const scope=applyFilters(data,{...f,start:undefined,end:undefined});
  const machinesWithHistory=new Set(scope.pannes.map(p=>p.machine).filter(Boolean));
  for(const tag of data.critical)if(scope.machineOk(tag))machinesWithHistory.add(tag);
  // MTBF de référence : médiane des machines critiques sur 180 jours.
  const ref180=addDays(today,-180);
  const relAll=reliabilityByMachine(data,data.pannes.filter(p=>p.date>ref180&&p.date<=today),data.operating.filter(o=>o.date>ref180&&o.date<=today));
  const fleetMtbf=median(relAll.filter(r=>r.critique&&r.mtbf!=null).map(r=>r.mtbf));
  const byMachine=new Map();for(const p of data.pannes){if(!byMachine.has(p.machine))byMachine.set(p.machine,[]);byMachine.get(p.machine).push(p);}
  const pmByMachine=new Map();for(const p of data.pm){if(!pmByMachine.has(p.machine))pmByMachine.set(p.machine,[]);pmByMachine.get(p.machine).push(p);}
  const opByMachine=new Map();for(const o of data.operating){if(!opByMachine.has(o.machine))opByMachine.set(o.machine,[]);opByMachine.get(o.machine).push(o);}
  const rows=[];
  for(const tag of machinesWithHistory){
    const all=byMachine.get(tag)||[],m=data.machines.get(tag);
    const at=asOf=>{
      const hist=all.filter(p=>p.date<=asOf);
      const n90=hist.filter(p=>p.date>addDays(asOf,-90)).length,nPrev=hist.filter(p=>p.date>addDays(asOf,-180)&&p.date<=addDays(asOf,-90)).length;
      const n365=hist.filter(p=>p.date>addDays(asOf,-365)).length;
      const dt90=hist.filter(p=>p.date>addDays(asOf,-90)).reduce((a,p)=>a+p.downtime,0)/60;
      const recentCats=countBy(hist.filter(p=>p.date>addDays(asOf,-180)),p=>p.a.category).filter(([k,v])=>v>=3);
      const ops=(opByMachine.get(tag)||[]).filter(o=>o.date>addDays(asOf,-180)&&o.date<=asOf);
      const run=ops.reduce((a,o)=>a+o.run,0),n180=hist.filter(p=>p.mtbf&&p.date>addDays(asOf,-180)).length;
      const mtbf=run>0&&n180?run/n180:null;
      const factors=[];
      const add=(key,label,value,points)=>{if(points>0)factors.push({key,label,value,points:round(points,0)});};
      add("frequence",lang==="en"?"Failures in last 90 days":"Pannes sur 90 jours",n90,Math.min(30,n90*5));
      if(n90>nPrev&&n90>=2)add("tendance",lang==="en"?"Increasing failure frequency":"Fréquence des pannes en hausse",`${nPrev} → ${n90}`,Math.min(15,(n90-nPrev)*4));
      add("arret",lang==="en"?"Downtime last 90 days (h)":"Arrêt sur 90 jours (h)",round(dt90),Math.min(15,dt90*1.5));
      add("repetitives",lang==="en"?"Repeated failure families (180 d)":"Familles de pannes répétitives (180 j)",recentCats.map(([k,v])=>conceptLabel(k,lang)+" ×"+v).join(", "),Math.min(20,recentCats.length*10));
      if(mtbf!=null&&fleetMtbf)add("mtbf",lang==="en"?"MTBF below fleet median":"MTBF inférieur à la médiane des machines critiques",`${round(mtbf)} h / ${round(fleetMtbf)} h`,mtbf<fleetMtbf/2?10:mtbf<fleetMtbf?5:0);
      if(data.critical.has(tag))add("critique",lang==="en"?"Critical machine":"Machine critique","oui",10);
      const last=hist.at(-1);if(last&&daysBetween(last.date,asOf)<=7)add("recente",lang==="en"?"Failure in last 7 days":"Panne dans les 7 derniers jours",last.date,5);
      return {n90,nPrev,n365,dt90,mtbf,factors,score:Math.min(100,factors.reduce((a,x)=>a+x.points,0)),categories:recentCats};
    };
    const now=at(today);
    // PM en retard : planifiées, non réalisées, date + tolérance dépassée.
    const overdue=(pmByMachine.get(tag)||[]).filter(p=>!p.done&&!p.cancelled&&p.date&&addDays(p.date,p.tolerance||0)<today&&p.date>addDays(today,-365));
    if(overdue.length){now.factors.push({key:"pm",label:lang==="en"?"Overdue preventive maintenance":"PM en retard",value:overdue.length,points:Math.min(10,overdue.length*3)});now.score=Math.min(100,now.score+Math.min(10,overdue.length*3));}
    const ageYears=m?.date_mise_service&&validDate(iso(m.date_mise_service))?daysBetween(iso(m.date_mise_service),today)/365:null;
    if(ageYears!=null&&ageYears>=15){now.factors.push({key:"age",label:lang==="en"?"Equipment age (years)":"Âge de l'équipement (ans)",value:round(ageYears,0),points:5});now.score=Math.min(100,now.score+5);}
    const insufficient=all.length<3;
    const history=[];for(let i=5;i>=0;i--){const d=new Date(t(today));d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-i+1);d.setUTCDate(0);const asOf=i===0?today:d.toISOString().slice(0,10);const s=at(asOf).score;history.push({date:asOf,score:round(s,0),niveau:levelFor(s)});}
    const cats=now.categories.length?now.categories.map(([k])=>k):countBy(all.filter(p=>p.date>addDays(today,-365)),p=>p.a.category).slice(0,2).map(([k])=>k);
    const inspections=[],actions=[];
    for(const c of cats){const h=(KNOWLEDGE[c]||[])[0];if(h){inspections.push(conceptLabel(c,lang)+" : "+h.verifier);actions.push(h.actions.preventive);}}
    rows.push({machine:tag,designation:m?.designation||"",unite:m?.unite||"",site:m?.site||"",critique:data.critical.has(tag),
      score:insufficient?null:round(now.score,0),niveau:insufficient?"INSUFFICIENT_DATA":levelFor(now.score),facteurs:now.factors.sort((a,b)=>b.points-a.points),
      historique:history,pannesTotal:all.length,pannes365:now.n365,pannes90:now.n90,mtbf:round(now.mtbf),
      donnees:{pannes:all.length,premiere:all[0]?.date||null,derniere:all.at(-1)?.date||null,releves:(opByMachine.get(tag)||[]).length,pm:(pmByMachine.get(tag)||[]).length},
      inspection:inspections.slice(0,3),actionsPreventives:[...new Set(actions)].slice(0,3)});
  }
  rows.sort((a,b)=>(b.score??-1)-(a.score??-1));
  return {machines:rows,mtbfReference:round(fleetMtbf),date:today,
    methode:lang==="en"?"Statistical score (0-100) from failure history, trend, downtime, repeated failures, MTBF, overdue PM and criticality. Not a failure date prediction; no sensor (IoT) data is available.":
      "Score statistique (0-100) calculé sur l'historique des pannes, la tendance, l'arrêt, les pannes répétitives, le MTBF, les PM en retard et la criticité. Ce n'est pas une prédiction de date de panne ; aucune donnée capteur (IoT) n'existe."};
}

// --------------------------------------------------------------------------------------------
// Recherche dans l'historique (BM25 + concepts : recherche par sens, pas seulement par mot)
// --------------------------------------------------------------------------------------------
export function buildIndex(data){
  const docs=[];
  for(const p of data.pannes)docs.push({type:"WO",id:p.id,ref:p.wo,date:p.date,machine:p.machine,designation:p.designation,unite:p.unite,site:p.site,
    titre:p.probleme,texte:p.commentaire,technicien:p.technicien,downtime:p.downtime,statut:p.statut,
    terms:[...keywords([p.probleme,p.commentaire,p.pieces,p.machine,p.designation,p.area].join(" ")),...[...p.a.components,...p.a.symptoms,...p.a.actions].map(c=>"c:"+c)]});
  for(const r of data.pmReal){if(!r.commentaire)continue;const m=data.machines.get(r.machine);
    docs.push({type:"PM",id:r.id,ref:"PM "+(r.pm||r.id),date:r.date,machine:r.machine,designation:m?.designation||"",unite:r.unite||m?.unite||"",site:m?.site||"",titre:"Réalisation PM",texte:r.commentaire,technicien:r.technicien,downtime:r.downtime,
      terms:[...keywords([r.commentaire,r.machine].join(" ")),...conceptsOf(r.commentaire).map(c=>"c:"+c)]});}
  for(const r of data.parts){const m=data.machines.get(r.machine);
    docs.push({type:"PIECE",id:r.reference+r.date,ref:r.wo||r.reference,date:r.date,machine:r.machine,designation:m?.designation||"",unite:m?.unite||"",site:m?.site||"",titre:"Pièce : "+[r.reference,r.nom].filter(Boolean).join(" — "),texte:"Quantité "+r.quantite+(r.source?" · "+r.source:""),
      terms:[...keywords([r.reference,r.nom,r.machine].join(" ")),...conceptsOf(r.nom).map(c=>"c:"+c)]});}
  const df=new Map();let total=0;
  for(const d of docs){d.len=d.terms.length;total+=d.len;d.tf=new Map();for(const x of d.terms)d.tf.set(x,(d.tf.get(x)||0)+1);for(const x of d.tf.keys())df.set(x,(df.get(x)||0)+1);}
  return {docs,df,avg:docs.length?total/docs.length:1};
}

export function search(index,q,filters={},opts={}){
  const limit=Math.min(200,Number(opts.limit)||50);
  const raw=String(q||"").trim().slice(0,300);
  const qTerms=[...new Set(keywords(raw))];
  const qConcepts=[...new Set(conceptsOf(raw))].map(c=>"c:"+c);
  const woRef=raw.match(/^(?:wo|ot|#)?\s*(\d{2,7})$/i)?.[1];
  const N=index.docs.length,k1=1.2,b=0.75;
  const idf=x=>{const n=index.df.get(x)||0;return Math.log(1+(N-n+0.5)/(n+0.5));};
  const start=validDate(filters.start)?filters.start:"0000",end=validDate(filters.end)?filters.end:"9999";
  const results=[];
  for(const d of index.docs){
    if(filters.type&&filters.type!==d.type)continue;
    if(filters.machine&&d.machine!==filters.machine)continue;if(filters.unite&&d.unite!==filters.unite)continue;if(filters.site&&d.site!==filters.site)continue;
    if(d.date<start||d.date>end)continue;
    let score=0;const matched=[];
    if(woRef&&String(d.ref).replace(/\D/g,"")===woRef){score+=100;matched.push("WO "+woRef);}
    for(const x of qTerms){
      let tf=d.tf.get(x)||0;
      // Début de mot (ex. « roulem » trouve « roulement ») avec un poids réduit.
      if(!tf&&x.length>=4){for(const [term,c] of d.tf)if(term.startsWith(x)&&!term.startsWith("c:")){tf+=c*0.6;}}
      if(tf){score+=idf(x)*(tf*(k1+1))/(tf+k1*(1-b+b*d.len/index.avg));matched.push(x);}
    }
    for(const c of qConcepts){const tf=d.tf.get(c)||0;if(tf){score+=idf(c)*1.3;matched.push(conceptLabel(c.slice(2)));}}
    if(!raw)score=1;
    if(score>0)results.push({type:d.type,id:d.id,ref:d.ref,date:d.date,machine:d.machine,designation:d.designation,unite:d.unite,titre:d.titre,texte:String(d.texte||"").slice(0,300),
      technicien:d.technicien||"",downtime:d.downtime??null,statut:d.statut||"",score:round(score,2),correspondances:[...new Set(matched)]});
  }
  results.sort((a,b)=>b.score-a.score||(a.date<b.date?1:-1));
  return {total:results.length,resultats:results.slice(0,limit),concepts:qConcepts.map(c=>conceptLabel(c.slice(2))),termes:qTerms};
}

// --------------------------------------------------------------------------------------------
// Tableau de bord
// --------------------------------------------------------------------------------------------
export function dashboard(data,filters,{today,lang="fr",settings={}}={}){
  const sel=applyFilters(data,filters);
  const rel=reliabilityByMachine(data,sel.pannes,sel.operating);
  const rep=repeatedFailures(data,sel.pannes,{minOccurrences:settings.minOccurrences,similarity:settings.similarity,lang,today});
  const risk=riskAssessment(data,{today,lang,filters});
  const riskRows=filters.criticite?risk.machines.filter(r=>r.niveau===filters.criticite):risk.machines;
  const topMachines=[...rel].sort((a,b)=>b.pannes-a.pannes||b.downtime-a.downtime).slice(0,10).map(r=>({machine:r.machine,designation:r.designation,unite:r.unite,pannes:r.pannes,heures:round(r.downtime/60)}));
  let cum=0;const cats=countBy(sel.pannes,p=>p.a.category);const totalCats=cats.reduce((a,[,v])=>a+v,0)||1;
  const pareto=cats.slice(0,12).map(([k,v])=>{cum+=v;return {id:k,label:conceptLabel(k,lang),n:v,cumul:round(cum/totalCats*100)};});
  const months=countBy(sel.pannes,p=>p.date.slice(0,7)).sort((a,b)=>a[0]<b[0]?-1:1);
  const dtByMonth=new Map();for(const p of sel.pannes)dtByMonth.set(p.date.slice(0,7),(dtByMonth.get(p.date.slice(0,7))||0)+p.downtime);
  const evolution=months.map(([mois,n])=>({mois,pannes:n,heures:round((dtByMonth.get(mois)||0)/60)}));
  const units=countBy(sel.pannes,p=>p.unite||"—").map(([u,n])=>({unite:u,pannes:n,heures:round(sel.pannes.filter(p=>(p.unite||"—")===u).reduce((a,p)=>a+p.downtime,0)/60)}));
  const mtbfMttr=rel.filter(r=>r.critique&&(r.mtbf!=null||r.mttr!=null)).map(r=>({machine:r.machine,designation:r.designation,mtbf:r.mtbf,mttr:r.mttr,pannes:r.pannes})).sort((a,b)=>(a.mtbf??1e9)-(b.mtbf??1e9)).slice(0,25);
  const levelCounts=Object.fromEntries([...LEVELS,"INSUFFICIENT_DATA"].map(l=>[l,riskRows.filter(r=>r.niveau===l).length]));
  const riskHistory=(risk.machines[0]?.historique||[]).map((h,i)=>({date:h.date,eleve:risk.machines.filter(r=>r.score!=null&&["HIGH","CRITICAL"].includes(r.historique[i]?.niveau)).length,critique:risk.machines.filter(r=>r.score!=null&&r.historique[i]?.niveau==="CRITICAL").length}));
  const criticityMap=riskRows.filter(r=>r.score!=null).slice(0,60).map(r=>({machine:r.machine,designation:r.designation,unite:r.unite,score:r.score,niveau:r.niveau}));
  const causes=new Set();for(const c of rep.clusters.slice(0,30)){for(const h of KNOWLEDGE[c.categorie]||[])if(c.symptomes.some(s=>h.boost.includes(s.id))||c.actions.some(a=>h.boost.includes(a.id)))causes.add(h.cause);}
  return {
    periode:{debut:sel.start==="0000-01-01"?null:sel.start,fin:sel.end==="9999-12-31"?null:sel.end},
    kpi:{interventions:sel.pannes.length,repetitives:rep.clusters.length,risqueEleve:levelCounts.HIGH+levelCounts.CRITICAL,causesProbables:causes.size,
      alertesCritiques:levelCounts.CRITICAL+rep.clusters.filter(c=>c.criticite==="CRITICAL").length,arretHeures:round(sel.pannes.reduce((a,p)=>a+p.downtime,0)/60),machines:new Set(sel.pannes.map(p=>p.machine)).size},
    topMachines,pareto,evolution,unites:units,mtbfMttr,niveaux:levelCounts,carteCriticite:criticityMap,historiqueRisque:riskHistory,
    topRepetitives:rep.clusters.slice(0,8),anomalies:rep.anomalies.slice(0,8)
  };
}

/** Liste des types de panne (catégories) présents, pour les filtres. */
export function categoriesPresent(data,lang="fr"){return countBy(data.pannes,p=>p.a.category).map(([id,n])=>({id,label:conceptLabel(id,lang),n}));}
