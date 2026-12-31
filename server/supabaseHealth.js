// Mesures Supabase du Centre de contrôle : sortie de données (octets réellement reçus) et métriques du serveur de base.
import diagnostics from "node:diagnostics_channel";
import {parseMetrics} from "../client/src/controlCenter/supabaseHealthModel.js";

// Écrit au plus une fois par minute : une instance Vercel arrêtée ne perd donc qu'une minute au plus (et rien grâce à SIGTERM).
const FLUSH_BYTES=256*1024, FLUSH_MS=60*1000, METRICS_TTL_MS=50*1000;

// Compte les octets lus sur les connexions vers Supabase, donc le volume compressé tel qu'il est transféré.
// Les téléchargements directs du navigateur (documents par URL signée) ne passent pas ici.
export function createEgressMeter({origin,save,now=Date.now}){
  const sockets=new WeakMap(),requests=new WeakMap();
  let bytes=0,count=0,lastFlush=now(),running=null;
  const onSend=({request,socket})=>{
    if(!socket||String(request.origin)!==origin)return;
    if(!sockets.has(socket))sockets.set(socket,socket.bytesRead||0);
    requests.set(request,socket);
  };
  const onDone=({request})=>{
    const socket=requests.get(request);
    if(!socket)return;
    requests.delete(request);
    const read=socket.bytesRead||0;
    bytes+=Math.max(0,read-sockets.get(socket));count++;
    sockets.set(socket,read);
  };
  return {
    start(){
      diagnostics.subscribe("undici:client:sendHeaders",onSend);
      diagnostics.subscribe("undici:request:trailers",onDone);
      diagnostics.subscribe("undici:request:error",onDone);
    },
    pending:()=>({bytes,count}),
    // Enregistre le cumul s'il est assez gros ou assez ancien ; en cas d'échec il est gardé pour la fois suivante.
    flush(force=false){
      if(running)return running;
      if(!count||(!force&&bytes<FLUSH_BYTES&&now()-lastFlush<FLUSH_MS))return null;
      const sent={bytes,count};
      bytes=0;count=0;lastFlush=now();
      running=Promise.resolve().then(()=>save(sent)).catch(()=>{bytes+=sent.bytes;count+=sent.count;}).finally(()=>{running=null;});
      return running;
    }
  };
}

// Laisse Vercel terminer l'enregistrement même si la réponse est déjà partie.
export function keepAlive(promise){
  if(promise)globalThis[Symbol.for("@vercel/request-context")]?.get?.()?.waitUntil?.(promise);
}

// CPU et mémoire du serveur de base (Metrics API Supabase, même clé serveur que l'API). Un relevé par minute au plus.
export function createMetricsReader({url,key,fetchImpl=(...args)=>fetch(...args),now=Date.now}){
  let cached=null,readAt=-Infinity;
  return async()=>{
    if(now()-readAt<METRICS_TTL_MS)return cached;
    readAt=now();
    try{
      const response=await fetchImpl(`${url}/customer/v1/privileged/metrics`,{redirect:"error",signal:AbortSignal.timeout(6000),
        headers:{Authorization:"Basic "+Buffer.from("service_role:"+key).toString("base64")}});
      cached=response.ok?parseMetrics(await response.text()):null;
      if(!response.ok)await response.body?.cancel();
    }catch{cached=null;}
    return cached;
  };
}
