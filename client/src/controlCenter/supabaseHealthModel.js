// Règles de surveillance Supabase, partagées par le serveur et le Centre de contrôle.
const DAY_MS=86400000;
export const WATCH_PERCENT=60, ALERT_PERCENT=80;

export const levelOf=percent=>percent===null||percent===undefined?"unknown":percent>=ALERT_PERCENT?"bad":percent>=WATCH_PERCENT?"warn":"ok";
const percentOf=(used,limit)=>limit?Math.round((Number(used)||0)/limit*1000)/10:null;

// Lecture du format Prometheus renvoyé par la Metrics API de Supabase.
export function parseMetrics(text){
  const cpus=new Set(),values={};
  let total=0,idle=0;
  for(const line of String(text||"").split("\n")){
    const match=/^(node_[a-zA-Z0-9_]+)(?:\{([^}]*)\})?\s+(\S+)/.exec(line);
    if(!match)continue;
    const value=Number(match[3]);
    if(!Number.isFinite(value))continue;
    if(match[1]==="node_cpu_seconds_total"){
      const mode=/(?:^|,)\s*mode="([^"]+)"/.exec(match[2]||"")?.[1],cpu=/(?:^|,)\s*cpu="([^"]+)"/.exec(match[2]||"")?.[1];
      if(!mode||mode==="guest"||mode==="guest_nice")continue; // déjà comptés dans user / nice
      cpus.add(cpu);total+=value;
      if(mode==="idle"||mode==="iowait")idle+=value;
    }else if(["node_load1","node_load5","node_load15","node_memory_MemTotal_bytes","node_memory_MemAvailable_bytes"].includes(match[1]))values[match[1]]=value;
  }
  if(!cpus.size)return null;
  const memTotal=values.node_memory_MemTotal_bytes??null,memFree=values.node_memory_MemAvailable_bytes??null;
  return {
    cores:cpus.size,cpu_total_seconds:total,cpu_busy_seconds:total-idle,
    load1:values.node_load1??null,load5:values.node_load5??null,load15:values.node_load15??null,
    memory_total_bytes:memTotal,memory_used_bytes:memTotal===null||memFree===null?null:memTotal-memFree
  };
}

// Pourcentage CPU entre deux relevés ; null si le second n'est pas plus récent (relevé en cache, base redémarrée).
export function cpuBetween(previous,current){
  if(!previous||!current)return null;
  const total=current.cpu_total_seconds-previous.cpu_total_seconds,busy=current.cpu_busy_seconds-previous.cpu_busy_seconds;
  if(!(total>0)||busy<0)return null;
  return Math.min(100,Math.round(busy/total*1000)/10);
}

// Projection sur 30 jours au rythme des 7 derniers jours. Sans une journée de mesure, pas de projection.
export function projectEgress(egress,now=Date.now()){
  const since=Date.parse(egress?.since||"");
  if(!Number.isFinite(since)||now-since<DAY_MS)return null;
  const today=new Date(now);
  const windowStart=Date.UTC(today.getUTCFullYear(),today.getUTCMonth(),today.getUTCDate()-6);
  const days=(now-Math.max(since,windowStart))/DAY_MS;
  return Math.round(Number(egress.bytes_7d||0)/days*30);
}

// Risque de blocage du forfait : chaque quota est jugé séparément, le plus tendu donne le niveau général.
export function blockingRisk({capacity,egress,plan},now=Date.now()){
  const projected=projectEgress(egress,now);
  const items=[
    {id:"egress",percent:egress?percentOf(Math.max(Number(egress.bytes_30d||0),projected||0),plan?.egress_bytes):null},
    {id:"database",percent:capacity?percentOf(capacity.database_bytes,plan?.database_bytes):null},
    {id:"storage",percent:capacity?percentOf(capacity.storage_bytes,plan?.storage_bytes):null}
  ].map(item=>({...item,level:levelOf(item.percent)}));
  const known=items.filter(item=>item.percent!==null).sort((a,b)=>b.percent-a.percent);
  const worst=known[0]||null;
  // « ok » seulement quand la sortie a pu être projetée : avant, on ne sait pas encore.
  const level=worst&&worst.level!=="ok"?worst.level:!worst||projected===null?"unknown":"ok";
  return {level,worst:worst?.id||null,percent:worst?.percent??null,projected_bytes:projected,items,upgrade:level==="bad"&&plan?.name==="Free"};
}
