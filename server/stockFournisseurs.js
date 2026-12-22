// Fournisseurs du stock : fiche (coordonnées, contact, délai, devise, identifiants fiscaux, évaluation) et pièces liées.
// La pièce garde aussi le nom du fournisseur en texte (stk_pieces.fournisseur) pour l'affichage et la production.
const txt=(v,max=300)=>String(v??"").trim().slice(0,max);
export const FOURNISSEUR_ORIGINES=["Local","Étranger"];

export function fournisseurBody(b){
  const num=v=>v===""||v==null?null:Number(String(v).replace(",","."));
  const delai=num(b.delai_jours),note=num(b.evaluation);
  const body={nom:txt(b.nom,160),code:txt(b.code,30).toUpperCase()||null,origine:FOURNISSEUR_ORIGINES.includes(b.origine)?b.origine:null,
    pays:txt(b.pays,80)||null,ville:txt(b.ville,80)||null,adresse:txt(b.adresse,300)||null,contact_nom:txt(b.contact_nom,120)||null,
    contact_fonction:txt(b.contact_fonction,120)||null,telephone:txt(b.telephone,60)||null,email:txt(b.email,160)||null,site_web:txt(b.site_web,200)||null,
    devise:["DZD","USD","EUR"].includes(b.devise)?b.devise:null,delai_jours:delai==null?null:Math.round(delai),conditions_paiement:txt(b.conditions_paiement,200)||null,
    nif:txt(b.nif,40)||null,rc:txt(b.rc,40)||null,specialites:txt(b.specialites,300)||null,evaluation:note==null?null:Math.round(note),
    notes:txt(b.notes,1000)||null,actif:b.actif!==false};
  if(!body.nom)throw Object.assign(new Error("Nom du fournisseur obligatoire."),{status:400});
  if(body.delai_jours!=null&&!(body.delai_jours>=0&&body.delai_jours<=3650))throw Object.assign(new Error("Délai invalide (jours)."),{status:400});
  if(body.evaluation!=null&&!(body.evaluation>=1&&body.evaluation<=5))throw Object.assign(new Error("Évaluation entre 1 et 5."),{status:400});
  if(body.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email))throw Object.assign(new Error("Adresse e-mail invalide."),{status:400});
  if(body.site_web&&!/^https?:\/\//i.test(body.site_web))body.site_web="https://"+body.site_web;
  return body;
}

export function registerFournisseurRoutes(app,{requireAuth,need,get,post,patch,supabaseRequest,who,audit,fail,isAdmin}){
  const reply=(res,e,fallback)=>e?.status?res.status(e.status).json({error:e.message}):/duplicate|23505/.test(e?.message)?res.status(409).json({error:"Un fournisseur porte déjà ce nom ou ce code."}):fail(res,e,fallback);
  app.get("/api/stock/fournisseurs",requireAuth,need("stock","view"),async(_req,res)=>{
    try{
      const [rows,pieces]=await Promise.all([get("stk_fournisseurs","?select=*&order=nom.asc"),get("stk_pieces","?select=id,fournisseur_id&fournisseur_id=not.is.null&actif=eq.true")]);
      const count=new Map();for(const p of pieces)count.set(p.fournisseur_id,(count.get(p.fournisseur_id)||0)+1);
      res.json(rows.map(f=>({...f,pieces:count.get(f.id)||0})));
    }catch(e){reply(res,e,"Chargement des fournisseurs impossible");}
  });
  app.get("/api/stock/fournisseurs/:id/pieces",requireAuth,need("stock","view"),async(req,res)=>{
    try{res.json(await get("stk_pieces","?select=id,reference,designation,criticite,origine,actif&fournisseur_id=eq."+Number(req.params.id)+"&order=reference.asc"));}
    catch(e){reply(res,e,"Chargement impossible");}
  });
  app.post("/api/stock/fournisseurs",requireAuth,need("stock","edit"),async(req,res)=>{
    try{const row=(await post("stk_fournisseurs",[{...fournisseurBody(req.body||{}),cree_par:who(req.user).nom}]))[0];
      audit(req.user,"fournisseur_cree","stk_fournisseurs",row.id,{nom:row.nom});res.status(201).json(row);}
    catch(e){reply(res,e,"Création du fournisseur impossible");}
  });
  app.put("/api/stock/fournisseurs/:id",requireAuth,need("stock","edit"),async(req,res)=>{
    try{const id=Number(req.params.id),body=fournisseurBody(req.body||{});
      const rows=await patch("stk_fournisseurs","?id=eq."+id+"&select=*",{...body,modifie_le:new Date().toISOString()});
      if(!rows.length)return res.status(404).json({error:"Fournisseur introuvable."});
      // Le nom affiché sur les pièces suit la fiche.
      await patch("stk_pieces","?fournisseur_id=eq."+id,{fournisseur:rows[0].nom});
      audit(req.user,"fournisseur_modifie","stk_fournisseurs",id,{nom:rows[0].nom});res.json(rows[0]);}
    catch(e){reply(res,e,"Modification du fournisseur impossible");}
  });
  // Suppression : administrateurs seulement ; les pièces liées gardent le nom en texte et perdent le lien.
  app.delete("/api/stock/fournisseurs/:id",requireAuth,need("stock","edit"),async(req,res)=>{
    try{if(!isAdmin(req.user))return res.status(403).json({error:"Seul un administrateur peut supprimer un fournisseur. Vous pouvez le désactiver."});
      const id=Number(req.params.id);
      await supabaseRequest("stk_fournisseurs",{method:"DELETE",query:"?id=eq."+id,prefer:"return=minimal"});
      audit(req.user,"fournisseur_supprime","stk_fournisseurs",id,{});res.json({ok:true});}
    catch(e){reply(res,e,"Suppression impossible");}
  });
}
