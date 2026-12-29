// Plan d'action du Copilot (sans IA) : ce qu'il faut vérifier, réparer puis essayer, dans l'ordre, avec la preuve de chaque étape.
// Ordre des preuves : réparation d'un work order qui a tenu 30 jours, page du manuel, connaissance validée, puis règle de l'art.
import {conceptLabel,conceptsOf,norm} from "./text.js";
import {recurrenceOf} from "./evidence.js";
import {repeatedFailures} from "./engines.js";
import {workOrderSolutions} from "./solutions.js";

const short=(s,n=220)=>String(s||"").replace(/_x000D_/gi," ").replace(/\s+/g," ").trim().slice(0,n);
const woKey=p=>"WO-"+(p.wo||p.id);
const T=(lang,fr,en,ar,dl)=>lang==="en"?en:(lang==="ar"||lang==="darija")&&ar?ar:lang==="darija_latin"&&dl?dl:fr;
const day=d=>{const [y,m,j]=String(d).slice(0,10).split("-");return j+"/"+m+"/"+y;};
const median=a=>{const s=[...a].sort((x,y)=>x-y);return s.length?s.length%2?s[(s.length-1)/2]:Math.round((s[s.length/2-1]+s[s.length/2])/2):null;};
const empty=s=>!s||s==="—";
// Un commentaire qui dit seulement « problème résolu » n'explique aucune réparation.
const USELESS=/^(le )?(probleme|problem|panne)? ?(a ete |est |is |was |has been )?(resolu|regle|solved|fixed|ok|repare|done|termine|cloture)[a-z ]*(par l operateur)?\.?$|^(ok|ras|rien|r a s|nothing|done|na|n\/a)$|resolu par l operateur/;
export const usefulAction=c=>{const n=norm(c);return n.length>=6&&!USELESS.test(n);};

/** Réparations réelles, de la plus sûre à la moins sûre : celles qui ont tenu 30 jours d'abord. */
export function provenRepairs(data,items,{today,machine,limit=3,asked=[]}={}){
  const seen=new Set();const near=p=>{const c=conceptsOf(p.probleme);return asked.filter(x=>c.includes(x)).length;};
  return items.filter(p=>usefulAction(p.commentaire)).map(p=>({p,r:recurrenceOf(data,p,today)?.statut,n:near(p)}))
    .filter((x,_,l)=>x.r!=="recidive"&&x.n>=Math.max(...l.map(y=>y.n))-1)
    .sort((a,b)=>b.n-a.n||(b.r==="sans_recidive_30j")-(a.r==="sans_recidive_30j")||(b.p.machine===machine)-(a.p.machine===machine)||(a.p.date<b.p.date?1:-1))
    .filter(({p})=>{const k=norm(p.commentaire).slice(0,40);return !seen.has(k)&&seen.add(k);}).slice(0,limit)
    .map(({p,r})=>({cle:woKey(p),date:p.date,machine:p.machine,probleme:short(p.probleme,120),action:short(p.commentaire),tenu:r==="sans_recidive_30j",pieces:short(p.pieces,120)}));
}

/** Constats utiles : gestes qui ne tiennent pas, gestes qui tiennent, pannes qui se rapprochent. */
export function insights(data,items,{today,lang}){
  const out=[];if(items.length<3)return out;
  const label=id=>conceptLabel(id,lang==="en"?"en":"fr");
  const sols=workOrderSolutions(data,items,{today,lang:lang==="en"?"en":"fr"}).filter(s=>s.tenues+s.recidives>=2);
  const bad=sols.filter(s=>s.recidives>=2&&s.taux_tenue<50).sort((a,b)=>b.recidives-a.recidives)[0];
  const good=sols.filter(s=>s.tenues>=2&&s.taux_tenue>=60&&s.id!==bad?.id)[0];
  const keys=(id,st)=>items.filter(p=>p.a.actions.includes(id)&&recurrenceOf(data,p,today)?.statut===st).slice(-3).map(woKey);
  const nb=s=>s.tenues+s.recidives;
  if(bad)out.push({ton:"warn",geste:bad.id,texte:T(lang,`« ${label(bad.id)} » ne règle pas le fond : la panne est revenue sous 30 jours dans ${bad.recidives} cas sur ${nb(bad)}.`,`"${label(bad.id)}" does not fix the root cause: the failure came back within 30 days in ${bad.recidives} cases out of ${nb(bad)}.`,`«${label(bad.id)}» لا يعالج السبب الأصلي: عاد العطل خلال 30 يوما في ${bad.recidives} من ${nb(bad)}.`,`« ${label(bad.id)} » ma y7elch le fond : la panne 3awdet f 30 jours ${bad.recidives} men ${nb(bad)}.`),sources:keys(bad.id,"recidive"),nombres:[bad.recidives,nb(bad)]});
  if(good)out.push({ton:"ok",texte:T(lang,`« ${label(good.id)} » tient mieux : pas de retour sous 30 jours dans ${good.tenues} cas sur ${nb(good)}.`,`"${label(good.id)}" holds better: no return within 30 days in ${good.tenues} cases out of ${nb(good)}.`,`«${label(good.id)}» يصمد أكثر: بدون عودة خلال 30 يوما في ${good.tenues} من ${nb(good)}.`,`« ${label(good.id)} » tched khir : ma 3awdetch f 30 jours ${good.tenues} men ${nb(good)}.`),sources:keys(good.id,"sans_recidive_30j"),nombres:[good.tenues,nb(good)]});
  const T0=Date.parse(today+"T12:00:00Z"),age=p=>(T0-Date.parse(p.date+"T12:00:00Z"))/86400000;
  const n1=items.filter(p=>age(p)<=90).length,n2=items.filter(p=>age(p)>90&&age(p)<=180).length;
  if(n1>=3&&n1>=2*Math.max(1,n2))out.push({ton:"crit",texte:T(lang,`Cette panne s'accélère : ${n1} fois en 90 jours, contre ${n2} sur les 90 jours d'avant.`,`This failure is speeding up: ${n1} times in 90 days, against ${n2} in the previous 90 days.`,`هذا العطل يتسارع: ${n1} خلال 90 يوما مقابل ${n2} في 90 يوما السابقة.`,`Had la panne rahi tzid : ${n1} f 90 jours, 9bel kanet ${n2}.`),sources:items.slice(-3).map(woKey),nombres:[n1,n2]});
  return out;
}

const partsOf=(data,items)=>{
  const wos=new Set(items.map(p=>String(p.wo||"")).filter(Boolean));const by=new Map();
  const add=(nom,ref,cle)=>{const n=short(nom||ref,60);if(n.length<3)return;const k=norm(ref||n);const e=by.get(k)||{nom:n,reference:short(ref,40),fois:0,sources:[]};e.fois++;if(!e.sources.includes(cle))e.sources.push(cle);by.set(k,e);};
  for(const p of items)for(const x of String(p.pieces||"").split(/[;,\n]+/).map(s=>s.replace(/\(x\s*\d+\)/i,"").trim()).filter(s=>s.length>2))add(x,"",woKey(p));
  for(const r of data.parts)if(wos.has(String(r.wo)))add(r.nom,r.reference,"WO-"+r.wo);
  return [...by.values()].sort((a,b)=>b.fois-a.fois).slice(0,5).map(e=>({...e,sources:e.sources.slice(0,3)}));
};

export function buildPlan(data,ev,{today,lang="fr",kb=[]}){
  const machine=ev.equipement.machine;
  const items=ev.pertinents.length?ev.pertinents:ev.pertinentsAutres;
  const top=ev.hypotheses[0],next=ev.hypotheses[1];
  const repairs=provenRepairs(data,ev.pertinents.length?[...ev.pertinents,...ev.pertinentsAutres.slice(0,6)]:items,{today,machine,asked:[...ev.query.components,...ev.query.symptoms]});
  const manual=(ev.flou?[]:ev.manuels||[]).flatMap(p=>(p.etapes||[]).filter(e=>!/^(merci|contacte[rz]|contact|please contact|appele[rz])\b/i.test(e.texte||e.action||"")).map(e=>({...e,cle:p.cle}))).sort((a,b)=>b.score-a.score);
  const constats=insights(data,ev.pertinents,{today,lang});
  // Un geste qui revient presque toujours n'est pas une solution, même s'il a tenu une fois.
  const mauvais=constats.find(c=>c.geste)?.geste,parCle=new Map([...ev.pertinents,...ev.pertinentsAutres].map(p=>[woKey(p),p]));
  const utile=r=>{if(!mauvais)return true;const a=parCle.get(r.sources?.[0]||r.cle)?.a.actions||[];return r.tenu&&a.some(x=>x!==mauvais);};
  const etapes=[];const add=(type,action,o={})=>{if(!empty(action))etapes.push({type,action,detail:o.detail||"",attendu:empty(o.attendu)?"":o.attendu,sources:o.sources||[]});};
  // La consigne du fabricant d'abord : elle est propre à cette machine.
  for(const m of manual.slice(0,top?2:3))add("controle",m.texte,{sources:[m.cle]});
  if(top)add("controle",top.verification,{attendu:top.observation_attendue,detail:T(lang,"Cause visée : ","Targets: ","السبب المستهدف: ","La cause : ")+top.cause,sources:top.preuves.slice(-2)});
  if(next)add("controle",next.verification,{attendu:next.observation_attendue,detail:T(lang,"Si le premier contrôle est bon : ","If the first check is fine: ","إذا كان الفحص الأول سليما: ","Ila lowel mlih : ")+next.cause,sources:next.preuves.slice(-2)});
  for(const k of kb.slice(0,2))add("reparation",k.action,{detail:k.cause_confirmee,sources:[k.cle]});
  for(const r of repairs.filter(utile).slice(0,2))add("reparation",r.action,{detail:(r.machine!==machine?r.machine+" · ":"")+day(r.date)+" · "+(r.tenu?T(lang,"a tenu : pas de retour sous 30 jours","held: no return within 30 days","صمد: لا عودة خلال 30 يوما","chedet : ma 3awdetch f 30 jours"):T(lang,"trop récent pour savoir si cela tient","too recent to know if it holds","حديث جدا للحكم عليه","jdida, mazal ma na3arfouch")),sources:[r.cle]});
  if(top)add("reparation",top.actions?.corrective,{detail:T(lang,"Si le contrôle confirme cette cause","If the check confirms this cause","إذا أكد الفحص هذا السبب","Ila le contrôle confirma")});
  if(top)add("essai",top.actions?.tests);
  if(!etapes.length)return null;
  const down=items.map(p=>Number(p.downtime)).filter(x=>x>0&&x<=1440);
  return {etapes,constats,pieces:partsOf(data,items),
    pieces_a_prevoir:!empty(top?.actions?.pieces)?top.actions.pieces:"",duree_min:down.length>=2?median(down):null,
    prevention:!empty(top?.actions?.preventive)?top.actions.preventive:"",
    si_echec:next?T(lang,`Passez à la cause suivante : ${next.cause}.`,`Move on to the next cause: ${next.cause}.`,`انتقل إلى السبب التالي: ${next.cause}.`,`Rouh l la cause li men ba3d : ${next.cause}.`)
      :T(lang,"Arrêtez les essais, relevez le message exact de la machine et faites intervenir le superviseur ou le fabricant.","Stop testing, write down the exact machine message and call the supervisor or the manufacturer.","أوقف المحاولات، سجّل رسالة الآلة واتصل بالمشرف أو الصانع.","7bes les essais, sajel le message ta3 la machine w 3ayet l le superviseur wla le fabricant.")};
}

/** Phrase de tête : la cause la plus probable, le premier geste, la réparation qui a tenu. */
export function headline(ev,plan,lang){
  if(!plan)return "";
  const top=ev.hypotheses[0],rep=plan.etapes.find(e=>e.type==="reparation"&&e.sources.some(s=>s.startsWith("WO-")));const first=plan.etapes[0];
  const quote=s=>short(s,130).replace(/[.!?]+(\s|$)/g,", ").replace(/, $/,"");
  return [top&&T(lang,`Cause la plus probable : ${top.cause}.`,`Most likely cause: ${top.cause}.`,`السبب الأكثر احتمالا: ${top.cause}.`,`La cause li 9riba : ${top.cause}.`),
    first&&T(lang,`Commencez par : ${quote(first.action)}.`,`Start with: ${quote(first.action)}.`,`ابدأ بـ: ${quote(first.action)}.`,`Lazem tebda b : ${quote(first.action)}.`),
    rep&&T(lang,`Réparation déjà faite pour ce type de défaut (${rep.sources[0]}) : « ${quote(rep.action)} ».`,`Repair already done for this type of fault (${rep.sources[0]}): "${quote(rep.action)}".`,`إصلاح سبق تنفيذه لهذا العطل: «${quote(rep.action)}» (${rep.sources[0]}).`,`Réparation li derna-ha 9bel : « ${quote(rep.action)} » (${rep.sources[0]}).`)].filter(Boolean).join(" ");
}

// ------------------------------------------------------------------ choix proposés (boutons)
const SYMPTOMS={
  impression:[["Impression floue ou illisible","Blurred or unreadable print"],["Impression décalée","Print shifted"],["Rien ne s'imprime","Nothing is printed"]],
  scellage:[["Mauvais scellage","Poor sealing"],["Température instable","Unstable temperature"]],
  etiquetage:[["Étiquettes décalées","Shifted labels"],["Étiquettes manquantes","Missing labels"]],
  pompe:[["Débit ou pression faible","Low flow or pressure"],["Fuite","Leak"]],
  hvac:[["Température trop élevée","Temperature too high"],["Pression faible","Low pressure"],["Fuite","Leak"]]
};
const COMMON=[["Ne démarre pas","Does not start"],["Alarme affichée","Alarm displayed"],["Bruit ou vibration anormale","Abnormal noise or vibration"],["Défaut sur le produit","Product defect"],["S'arrête pendant le cycle","Stops during the cycle"]];
export function symptomChoices(data,machine,lang){
  const m=data.machines.get(machine);if(!m)return [];
  const i=lang==="en"?1:0;const ids=conceptsOf([m.designation,m.marque].join(" "));
  const list=[...ids.flatMap(id=>SYMPTOMS[id]||[]),...COMMON].slice(0,6);
  return list.map(x=>({label:x[i],texte:`${machine} : ${x[i]}`}));
}
/** Pannes les plus fréquentes de la machine sur un an, pour une question sans défaut précis. */
export function frequentFailures(data,machine,{today,lang}){
  const since=new Date(Date.parse(today+"T12:00:00Z")-365*86400000).toISOString().slice(0,10);const by=new Map();
  for(const p of data.pannes)if(p.machine===machine&&p.date>=since&&p.a.category!=="autre")by.set(p.a.category,[...(by.get(p.a.category)||[]),p]);
  return [...by].filter(([,l])=>l.length>=2).sort((a,b)=>b[1].length-a[1].length).slice(0,4).map(([id,l])=>({type:conceptLabel(id,lang==="en"?"en":"fr"),fois:l.length,derniere:l.at(-1).date,cle:woKey(l.at(-1))}));
}

// ------------------------------------------------------------------ « quelles pannes se répètent ? »
const REPEAT=/\b(repet\w*|recurr\w*|recidiv\w*|repeat\w*|reviennent|plus (souvent|frequent\w*)|most (frequent|common)|les plus (de|d) pannes|top (pannes|machines|failures)|pires? machines?|worst machines?)\b|المتكرر|تتكرر/;
export const asksRanking=text=>REPEAT.test(norm(text))||REPEAT.test(String(text||""));
export function ranking(data,{machines=[],unites=[],today,lang}){
  const M=new Set(machines),U=new Set(unites);
  const since=new Date(Date.parse(today+"T12:00:00Z")-365*86400000).toISOString().slice(0,10);
  const items=data.pannes.filter(p=>p.date>=since&&(!M.size||M.has(p.machine))&&(!U.size||U.has(p.unite)));
  const byId=new Map(items.map(p=>[p.id,p]));
  return repeatedFailures(data,items,{today,lang:lang==="en"?"en":"fr"}).clusters.slice(0,6).map(c=>{
    const list=c.wos.map(w=>byId.get(w.id)).filter(Boolean);const best=provenRepairs(data,list,{today,machine:c.machine,limit:1})[0];
    return {machine:c.machine,designation:c.designation,unite:c.unite,type:c.type,fois:c.occurrences,arret_h:c.downtimeHeures,intervalle_j:c.intervalleMedian,derniere:list.at(-1)?.date||"",
      solution:best?.tenu?best.action:"",source:best?.tenu?best.cle:"",derniere_cle:list.length?woKey(list.at(-1)):""};
  });
}
