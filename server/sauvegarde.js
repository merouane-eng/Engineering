// Sauvegarde automatique quotidienne : toutes les tables métier, compressées, dans le bucket privé « sauvegardes ».
import {gzipSync} from "node:zlib";

const BUCKET="sauvegardes";
export const KEEP=30;
const NAME=/^sauvegarde-\d{4}-\d{2}-\d{2}\.json\.gz$/;

export function createBackups({supabaseRequest,supabaseUrl,key,today,fetchImpl=(...args)=>fetch(...args)}){
  const storage=async(path,{method="POST",body,type="application/json"}={})=>{
    const response=await fetchImpl(supabaseUrl+"/storage/v1/"+path,{method,redirect:"error",body,
      headers:{apikey:key,...(key.startsWith("sb_")?{}:{Authorization:"Bearer "+key}),...(body===undefined?{}:{"Content-Type":type})}});
    if(!response.ok)throw new Error("Stockage des sauvegardes : HTTP "+response.status);
    return response;
  };
  const list=async()=>{
    const response=await storage("object/list/"+BUCKET,{body:JSON.stringify({prefix:"",limit:200,offset:0,sortBy:{column:"name",order:"desc"}})});
    return (await response.json()).filter(f=>NAME.test(f.name)).map(f=>({nom:f.name,date:f.created_at,taille:Number(f.metadata?.size)||0}));
  };
  return{
    list,
    valid:name=>NAME.test(name),
    read:async name=>Buffer.from(await (await storage("object/"+BUCKET+"/"+name,{method:"GET"})).arrayBuffer()),
    // Une seule sauvegarde par jour : rappeler la route ne refait rien.
    async run(){
      const name="sauvegarde-"+today()+".json.gz",before=await list();
      if(before.some(f=>f.nom===name))return{nom:name,creee:false};
      const tables=await supabaseRequest("rpc/engineering_sauvegarde_complete",{method:"POST",body:{}});
      // Une base vide ou incomplète ne doit jamais remplacer les bonnes sauvegardes.
      if(!tables?.machines?.length||!tables?.effectif?.length)throw new Error("Sauvegarde refusée : données incomplètes.");
      const file=gzipSync(JSON.stringify({application:"SOPHAL GMAO",date:new Date().toISOString(),tables}));
      await storage("object/"+BUCKET+"/"+name,{body:file,type:"application/gzip"});
      const old=[name,...before.map(f=>f.nom)].sort().reverse().slice(KEEP);
      if(old.length)await storage("object/"+BUCKET,{method:"DELETE",body:JSON.stringify({prefixes:old})});
      return{nom:name,creee:true,taille:file.length};
    }
  };
}

export function registerBackupRoutes(app,{backups,requireAuth,admin,onError=async()=>{}}){
  // Appelée chaque nuit par Vercel. Sans secret : au plus une sauvegarde par jour, et la réponse ne contient aucune donnée.
  app.get("/api/cron/sauvegarde",async(req,res)=>{
    res.set("Cache-Control","no-store");
    try{const result=await backups.run();return res.json({ok:true,creee:result.creee});}
    catch(error){await onError(error);return res.status(502).json({error:"Sauvegarde impossible."});}
  });
  app.get("/api/settings/sauvegardes",requireAuth,admin,async(req,res)=>{
    try{res.set("Cache-Control","private,no-store");return res.json(await backups.list());}
    catch{return res.status(502).json({error:"Liste des sauvegardes indisponible."});}
  });
  app.get("/api/settings/sauvegardes/:nom",requireAuth,admin,async(req,res)=>{
    if(!backups.valid(req.params.nom))return res.status(400).json({error:"Sauvegarde inconnue."});
    try{
      const file=await backups.read(req.params.nom);
      res.set({"Content-Type":"application/gzip","Cache-Control":"private,no-store","Content-Disposition":'attachment; filename="'+req.params.nom+'"'});
      return res.send(file);
    }catch{return res.status(502).json({error:"Téléchargement de la sauvegarde impossible."});}
  });
}
