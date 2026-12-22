/* Documents des pièces de rechange : lien externe ou fichier importé dans Supabase (bucket privé « pieces »).
   Tout reste dans stk_pieces.documents = [{nom,url,taille?}]. L'adresse d'un fichier importé est l'adresse privée
   de l'objet : elle ne s'ouvre pas directement, /documents/lien en fait une URL signée de courte durée.
   Ce format est relu et conservé tel quel par la version précédente de l'application. */
import {randomUUID} from "node:crypto";

export const PIECES_BUCKET="pieces";
export const MAX_DOC=10*1024*1024;
export const MAX_DOCS=20;
const MIMES={pdf:"application/pdf",jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",
  doc:"application/msword",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls:"application/vnd.ms-excel",xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"};
const PATH=/^[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,90}$/;
const str=(v,n)=>String(v??"").trim().slice(0,n);
const bad=(message,status=400)=>Object.assign(new Error(message),{status});

export function createPieceDocuments({storage,supabaseUrl,get}){
  const base=String(supabaseUrl||"").replace(/\/+$/,"")+"/storage/v1/object/"+PIECES_BUCKET+"/";
  const pathOf=url=>{const u=String(url||"");if(!u.startsWith(base))return null;const p=u.slice(base.length);return PATH.test(p)?p:null;};
  const pathsOf=docs=>(Array.isArray(docs)?docs:[]).map(d=>pathOf(d?.url)).filter(Boolean);
  const clean=docs=>(Array.isArray(docs)?docs:[]).map(d=>{
    const url=str(d?.url,600),taille=Number(d?.taille);
    return {nom:str(d?.nom,120),url,...(pathOf(url)&&taille>0?{taille:Math.min(MAX_DOC,Math.round(taille))}:{})};
  }).filter(d=>/^https?:\/\//i.test(d.url)).slice(0,MAX_DOCS);
  async function prepare({nom,taille}){
    const name=str(nom,200),ext=(name.match(/\.([A-Za-z0-9]+)$/)?.[1]||"").toLowerCase(),size=Number(taille);
    if(!name)throw bad("Nom de fichier manquant.");
    if(!MIMES[ext])throw bad("Type de fichier non accepté (PDF, image, Word ou Excel).");
    if(!Number.isFinite(size)||size<=0)throw bad("Fichier vide.");
    if(size>MAX_DOC)throw bad("Fichier trop volumineux (10 Mo maximum).");
    const safe=name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^A-Za-z0-9._-]+/g,"_").slice(-80);
    const path=randomUUID()+"/"+safe;
    return {upload:await storage.signUpload(path),url:base+path,mime:MIMES[ext]};
  }
  // Efface du stockage les fichiers qui ne sont plus cités par aucune pièce. Renvoie false si l'effacement a échoué.
  async function release(paths){
    const list=[...new Set(paths)];if(!list.length)return true;
    try{
      const free=[];
      for(const p of list){
        const used=await get("stk_pieces","?select=id&documents=cs."+encodeURIComponent(JSON.stringify([{url:base+p}]))+"&limit=1");
        if(!used.length)free.push(p);
      }
      for(let i=0;i<free.length;i+=100)await storage.remove(free.slice(i,i+100));
      return true;
    }catch{return false;}
  }
  return {clean,pathOf,pathsOf,prepare,release,sign:(path,nom)=>storage.signDownload(path,nom)};
}

export function registerPieceDocumentRoutes(app,{requireAuth,need,get,pieceVisibility,documents}){
  const send=(res,e,fallback)=>res.status(e.status||502).json({error:e.status?e.message:fallback+" : "+String(e.message||e).slice(0,200)});
  app.post("/api/stock/documents/preparer",requireAuth,need("stock","edit"),async(req,res)=>{
    try{res.json(await documents.prepare(req.body||{}));}catch(e){send(res,e,"Envoi impossible");}
  });
  // Formulaire abandonné après l'envoi : les fichiers non rattachés à une pièce sont effacés.
  app.post("/api/stock/documents/abandonner",requireAuth,need("stock","edit"),async(req,res)=>{
    const urls=(Array.isArray(req.body?.urls)?req.body.urls:[]).slice(0,MAX_DOCS);
    res.json({ok:await documents.release(urls.map(documents.pathOf).filter(Boolean))});
  });
  app.get("/api/stock/pieces/:id/documents/lien",requireAuth,need("stock","view"),async(req,res)=>{
    try{
      const p=(await get("stk_pieces","?select=*&id=eq."+Number(req.params.id)+"&limit=1"))[0];
      if(!p)throw bad("Pièce introuvable.",404);
      if(!(await pieceVisibility(req.user))(p))throw bad("Cette pièce est dédiée à une autre unité ou à un autre magasin.",403);
      const doc=(p.documents||[]).find(d=>d.url===String(req.query.url||"")),path=documents.pathOf(doc?.url);
      if(!path)throw bad("Document introuvable.",404);
      res.json({url:await documents.sign(path)});
    }catch(e){send(res,e,"Ouverture du document impossible");}
  });
}
