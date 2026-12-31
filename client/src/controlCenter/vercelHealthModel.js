// Règles de surveillance Vercel, partagées par le serveur et le Centre de contrôle.
import {levelOf,projectEgress} from "./supabaseHealthModel.js";

// Quotas du forfait Hobby sur 30 jours glissants (https://vercel.com/docs/plans/hobby).
// Mémoire en Mo × ms, comme la mesure : 360 Go-heures.
export const VERCEL_PLAN={name:"Hobby",cpu_ms:4*3600e3,appels:1e6,memoire_mo_ms:360*1024*3600e3,octets:10*1024**3,deployments_day:100};
export const USAGE_KEYS=["cpu_ms","appels","memoire_mo_ms","octets"];

const percentOf=(used,limit)=>Math.round(used/limit*1000)/10;

// Cumuls du jour et des 30 jours, projection au rythme des 7 derniers jours, et niveau du quota le plus tendu.
export function vercelUsage(raw,now=Date.now()){
  if(!raw?.since)return null;
  const days=raw.days||[],weekStart=new Date(now-6*86400000).toISOString().slice(0,10);
  const sum=(key,rows)=>rows.reduce((total,row)=>total+Number(row[key]||0),0);
  const week=days.filter(d=>d.jour>=weekStart),today=days.filter(d=>d.jour===raw.today);
  const quotas=USAGE_KEYS.map(id=>{
    const used=sum(id,days),projected=projectEgress({since:raw.since,bytes_7d:sum(id,week)},now);
    const percent=percentOf(used,VERCEL_PLAN[id]),projected_percent=projected===null?null:percentOf(projected,VERCEL_PLAN[id]);
    return {id,today:sum(id,today),used,projected,percent,projected_percent,level:levelOf(Math.max(percent,projected_percent||0))};
  });
  const worst=[...quotas].sort((a,b)=>Math.max(b.percent,b.projected_percent||0)-Math.max(a.percent,a.projected_percent||0))[0];
  // « ok » seulement après une journée de mesure : avant, le rythme n'est pas connu.
  const level=worst.level!=="ok"?worst.level:worst.projected===null?"unknown":"ok";
  return {since:raw.since,quotas,level,worst:worst.id,percent:Math.max(worst.percent,worst.projected_percent||0)};
}
