// Solutions tirées des work orders réels : ce qui a été fait, combien de fois, et si la panne est revenue.
import {conceptLabel} from "./text.js";
import {recurrenceOf} from "./evidence.js";
const short=(s,n=220)=>String(s||"").replace(/\s+/g," ").trim().slice(0,n);
const median=a=>{const s=[...a].sort((x,y)=>x-y);return s.length?s.length%2?s[(s.length-1)/2]:Math.round((s[s.length/2-1]+s[s.length/2])/2):null;};

/** Actions réalisées, de la plus durable à la moins durable. Résultat observé, pas une preuve de la cause. */
export function workOrderSolutions(data,items,{today,lang="fr",limit=6}={}){
  const by=new Map();
  for(const p of items)for(const id of p.a.actions)by.set(id,[...(by.get(id)||[]),p]);
  return [...by].map(([id,list])=>{
    const seen=list.map(p=>({p,r:p.a.category==="autre"?null:recurrenceOf(data,p,today)}));
    const rec=seen.filter(x=>x.r?.statut==="recidive").length,ok=seen.filter(x=>x.r?.statut==="sans_recidive_30j").length,known=rec+ok;
    // Exemples : d'abord les réparations qui ont tenu, les plus récentes en premier.
    const ex=seen.filter(x=>short(x.p.commentaire)).sort((a,b)=>(b.r?.statut==="sans_recidive_30j")-(a.r?.statut==="sans_recidive_30j")||(a.p.date<b.p.date?1:-1)).slice(0,3);
    return {id,action:conceptLabel(id,lang),fois:list.length,tenues:ok,recidives:rec,taux_tenue:known?Math.round(ok/known*100):null,arret_median_min:median(list.map(p=>Number(p.downtime)).filter(x=>x>0)),
      exemples:ex.map(({p,r})=>({cle:"WO-"+(p.wo||p.id),id:p.id,wo:p.wo,date:p.date,probleme:short(p.probleme,140),action:short(p.commentaire),resultat:r?.statut||null,jours:r?.jours??null}))};
  }).filter(x=>x.exemples.length).sort((a,b)=>(b.taux_tenue??-1)*Math.min(b.fois,5)-(a.taux_tenue??-1)*Math.min(a.fois,5)||b.fois-a.fois).slice(0,limit);
}
