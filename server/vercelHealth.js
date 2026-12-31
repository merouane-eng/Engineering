// Mesures Vercel du Centre de contrôle. Le total officiel sur 30 jours n'est pas lisible par API en forfait Hobby :
// le serveur mesure donc sa propre consommation, et lit les 30 dernières minutes officielles si un jeton est fourni.
import {keepAlive} from "./supabaseHealth.js";

const FLUSH_MS=60*1000, OFFICIAL_TTL_MS=60*1000, API="https://api.vercel.com";

// CPU du processus (sans le démarrage, que Vercel ne compte pas : voir start), appels, mémoire réservée × durée active et octets échangés.
export function createUsageMeter({save,memoryMb=2048,cpuUsage=()=>process.cpuUsage(),now=Date.now,keep=keepAlive}){
  let cpuSent=0,appels=0,octets=0,activeMs=0,inflight=0,activeSince=0,lastFlush=-Infinity,running=null;
  const cpuNow=()=>{const c=cpuUsage();return (c.user+c.system)/1000;};
  const settle=()=>{if(inflight){const t=now();activeMs+=t-activeSince;activeSince=t;}};
  function flush(force=false){
    if(running)return running;
    if(!force&&now()-lastFlush<FLUSH_MS)return null;
    settle();
    const cpu=cpuNow(),sent={cpu_ms:Math.round(cpu-cpuSent),appels,memoire_mo_ms:Math.round(activeMs*memoryMb),octets};
    if(!sent.appels&&!sent.cpu_ms)return null;
    const active=activeMs;
    cpuSent+=sent.cpu_ms;appels=0;octets=0;activeMs=0;lastFlush=now();
    running=Promise.resolve().then(()=>save(sent))
      .catch(()=>{cpuSent-=sent.cpu_ms;appels+=sent.appels;octets+=sent.octets;activeMs+=active;})
      .finally(()=>{running=null;});
    return running;
  }
  return {
    flush,
    // À appeler une fois le serveur chargé : le CPU déjà utilisé n'est pas compté.
    start(){cpuSent=cpuNow();},
    middleware(req,res,next){
      if(!inflight++)activeSince=now();
      appels++;
      // L'enregistrement part après la réponse : l'utilisateur n'attend pas.
      keep(new Promise(done=>{
        let ended=false;
        const end=()=>{
          if(ended)return;
          ended=true;settle();inflight--;
          octets+=(Number(req.headers["content-length"])||0)+(Number(res.getHeader("content-length"))||0);
          Promise.resolve(flush()).then(done);
        };
        res.once("finish",end);res.once("close",end); // « close » seul si le client coupe
      }));
      next();
    }
  };
}

// Chiffres officiels Vercel : fonctions sur les 29 dernières minutes (limite du forfait Hobby) et déploiements sur 24 h.
export function createVercelReader({token,teamId,fetchImpl=(...args)=>fetch(...args),now=Date.now}){
  let cached=null,readAt=-Infinity;
  const call=async(path,body)=>{
    const response=await fetchImpl(API+path,{method:body?"POST":"GET",redirect:"error",signal:AbortSignal.timeout(6000),
      headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:body&&JSON.stringify(body)});
    if(!response.ok){await response.body?.cancel();throw new Error("Vercel HTTP "+response.status);}
    return response.json();
  };
  const metric=(name,aggregation,filter)=>({metric:"vercel.function_invocation."+name,aggregation,...(filter?{filter}:{})});
  return async()=>{
    if(!token)return {configured:false};
    if(now()-readAt<OFFICIAL_TTL_MS)return cached;
    readAt=now();
    const iso=ms=>new Date(ms).toISOString().slice(0,19)+"Z",team=encodeURIComponent(teamId);
    const [functions,deployments]=await Promise.all([
      call(`/v1/observability/metrics?teamId=${team}`,{scope:{ownerId:teamId},
        timeRange:{start:iso(readAt-29*60000),end:iso(readAt)},
        metrics:{cpu_ms:metric("function_cpu_time_ms","sum"),appels:metric("count","count"),erreurs:metric("count","count","httpStatus >= 500"),
          octets:metric("fot_total_bytes","sum"),memoire_mo:metric("peak_memory_mb","max")}})
        // Aucun appel sur la période : Vercel renvoie une liste vide.
        .then(r=>r.summary?.[0]?.values||{cpu_ms:0,appels:0,erreurs:0,octets:0,memoire_mo:null}).catch(()=>null),
      call(`/v6/deployments?teamId=${team}&limit=100&since=${readAt-86400000}`).then(r=>r.deployments.length).catch(()=>null)
    ]);
    cached={configured:true,functions,deployments_24h:deployments};
    return cached;
  };
}
