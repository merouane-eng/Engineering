// Cache des lectures fréquentes dans Cloudflare R2 (sortie gratuite), devant la base Neon.
// Principe : chaque table suivie a une « version » (objet v/<table> dans R2) changée à chaque
// écriture faite par l'app. Une lecture GET garde son résultat dans q/<table>/<empreinte>,
// avec la version de la table au moment de la lecture ; si la version a changé depuis, le
// résultat est relu dans la base puis remplacé. Une clé par requête : la taille reste bornée.
// Sans les variables R2_* le cache est inactif et tout passe par la base, comme avant.
import crypto from "crypto";

export const R2_CACHED_TABLES=new Set([
  "pm_programmees","pannes","machines","operating_time","pm_realisees","effectif","effectif_unites",
  "stk_categories","stk_emplacements","stk_magasin_unites","stk_magasins","stk_piece_machines","stk_pieces","stk_soldes"
]);
// Tables modifiées par une fonction SQL (rpc) : leur version change aussi.
const RPC_WRITES={
  "rpc/stk_appliquer":[...R2_CACHED_TABLES].filter(t=>t.startsWith("stk_")),
  "rpc/stk_ranger":["stk_soldes"],
  "rpc/creer_compte_technicien":["effectif"]
};

// Filet de sécurité si une invalidation a échoué : un résultat n'est jamais gardé plus de 10 min.
const MAX_AGE_MS=10*60*1000;
const sha256=data=>crypto.createHash("sha256").update(data).digest("hex");
const hmac=(key,data)=>crypto.createHmac("sha256",key).update(data).digest();

// Signature AWS v4 (API S3 de R2), sans dépendance supplémentaire.
export function signR2Request({method,url,body="",accessKeyId,secretAccessKey,now=new Date()}){
  const u=new URL(url);
  const amzDate=now.toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");
  const day=amzDate.slice(0,8);
  const payloadHash=sha256(body);
  const headers={host:u.host,"x-amz-content-sha256":payloadHash,"x-amz-date":amzDate};
  const signed=Object.keys(headers).sort();
  const canonical=[method,u.pathname.split("/").map(s=>encodeURIComponent(decodeURIComponent(s))).join("/"),
    u.searchParams.toString(),signed.map(k=>`${k}:${headers[k]}\n`).join(""),signed.join(";"),payloadHash].join("\n");
  const scope=`${day}/auto/s3/aws4_request`;
  const toSign=["AWS4-HMAC-SHA256",amzDate,scope,sha256(canonical)].join("\n");
  const key=hmac(hmac(hmac(hmac("AWS4"+secretAccessKey,day),"auto"),"s3"),"aws4_request");
  const signature=crypto.createHmac("sha256",key).update(toSign).digest("hex");
  return {...headers,Authorization:`AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signed.join(";")}, Signature=${signature}`};
}

export function createR2Cache(env=process.env,{fetchImpl=fetch,onError=()=>{}}={}){
  const {R2_ACCOUNT_ID:account,R2_ACCESS_KEY_ID:accessKeyId,R2_SECRET_ACCESS_KEY:secretAccessKey,R2_BUCKET:bucket}=env;
  if(!account||!accessKeyId||!secretAccessKey||!bucket)return null;
  const base=`https://${account}.r2.cloudflarestorage.com/${bucket}/`;
  const prefix=String(env.R2_PREFIX||"gmao")+"/";
  const call=async(method,key,body)=>{
    const url=base+prefix+key;
    const response=await fetchImpl(url,{method,redirect:"error",body,
      headers:{...signR2Request({method,url,body:body||"",accessKeyId,secretAccessKey}),...(body?{"Content-Type":"application/json"}:{})}});
    if(method==="GET"&&response.status===404)return null;
    if(!response.ok)throw new Error(`R2 ${method} ${response.status}`);
    return method==="GET"?response.text():null;
  };
  const versionOf=async table=>(await call("GET","v/"+table))||"0";
  const bump=table=>call("PUT","v/"+table,`${Date.now()}-${crypto.randomUUID()}`);
  const stats={hits:0,misses:0,errors:0};

  return {
    stats,
    // Lecture via le cache ; load() lit la base. Toute panne de R2 retombe sur la base.
    async read(table,query,load){
      if(!R2_CACHED_TABLES.has(table)||/\(/.test(new URLSearchParams(String(query||"").replace(/^\?/,"")).get("select")||""))return load();
      const key=`q/${table}/${sha256(String(query||""))}.json`;
      let version;
      try{
        const [v,entry]=await Promise.all([versionOf(table),call("GET",key)]);
        version=v;
        if(entry){
          const cached=JSON.parse(entry);
          if(cached.version===version&&Date.now()-Number(cached.at||0)<MAX_AGE_MS){stats.hits++;return cached.data;}
        }
      }catch(e){stats.errors++;onError(e);return load();}
      stats.misses++;
      const data=await load();
      call("PUT",key,JSON.stringify({version,at:Date.now(),query,data})).catch(e=>{stats.errors++;onError(e);});
      return data;
    },
    // Après une écriture réussie : les résultats gardés pour ces tables deviennent périmés.
    async invalidate(table){
      const tables=RPC_WRITES[table]||(R2_CACHED_TABLES.has(table)?[table]:[]);
      await Promise.all(tables.map(t=>bump(t).catch(e=>{stats.errors++;onError(e);})));
    }
  };
}
