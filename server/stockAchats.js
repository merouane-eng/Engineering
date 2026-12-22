// Commandes d'achat (CA) : créées depuis le formulaire pièce (facultatif) et listées sur la fiche pièce.
// Le prix n'est enregistré et lu qu'avec le droit « Prix et coûts ».
const txt=(v,max=300)=>String(v??"").trim().slice(0,max);
export const CA_STATUTS=["Brouillon","Envoyée","Reçue partiellement","Reçue","Annulée"];
const isoDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v||""))?String(v):null;

export function commandeBody(b,{prix=false}={}){
  const n=v=>v===""||v==null?null:Number(String(v).replace(",","."));
  const quantite=n(b.quantite);
  if(!(quantite>0))throw Object.assign(new Error("Quantité de la commande d'achat obligatoire (supérieure à 0)."),{status:400});
  const body={numero:txt(b.numero,40).toUpperCase()||null,piece_id:Number(b.piece_id)||null,fournisseur_id:Number(b.fournisseur_id)||null,
    fournisseur:txt(b.fournisseur,160)||null,magasin_id:Number(b.magasin_id)||null,quantite,
    devise:["DZD","USD","EUR"].includes(b.devise)?b.devise:"DZD",date_commande:isoDate(b.date_commande)||new Date().toISOString().slice(0,10),
    date_livraison_prevue:isoDate(b.date_livraison_prevue),statut:CA_STATUTS.includes(b.statut)?b.statut:"Brouillon",notes:txt(b.notes,1000)||null};
  if(body.date_livraison_prevue&&body.date_livraison_prevue<body.date_commande)throw Object.assign(new Error("La livraison prévue est avant la date de commande."),{status:400});
  if(prix){const p=n(b.prix_unitaire);if(p!=null&&!(p>=0))throw Object.assign(new Error("Prix unitaire invalide."),{status:400});body.prix_unitaire=p;}
  return body;
}
// Numéro automatique : CA-AAMMJJ-001, suivant du jour.
export function prochainNumero(existants,now=new Date()){
  const jour="CA-"+now.toISOString().slice(2,10).replace(/-/g,"")+"-";
  const max=existants.reduce((m,x)=>{const k=String(x||"").toUpperCase();if(!k.startsWith(jour))return m;const v=Number(k.slice(jour.length));return Number.isFinite(v)&&v>m?v:m;},0);
  return jour+String(max+1).padStart(3,"0");
}

export function registerAchatRoutes(app,{requireAuth,need,can,get,post,patch,who,audit,fail}){
  const reply=(res,e,fallback)=>e?.status?res.status(e.status).json({error:e.message}):/duplicate|23505/.test(e?.message)?res.status(409).json({error:"Ce numéro de commande d'achat existe déjà."}):fail(res,e,fallback);
  const sansPrix=user=>row=>{if(can(user,"stock_couts","view"))return row;const {prix_unitaire,...r}=row;return r;};
  app.get("/api/stock/commandes-achat",requireAuth,need("stock","view"),async(req,res)=>{
    try{const pid=Number(req.query.piece_id);
      const rows=await get("stk_commandes_achat","?select=*"+(pid?"&piece_id=eq."+pid:"")+"&order=id.desc&limit=200");
      res.json(rows.map(sansPrix(req.user)));}
    catch(e){reply(res,e,"Commandes d'achat indisponibles");}
  });
  app.get("/api/stock/commandes-achat/numero-suivant",requireAuth,need("stock","edit"),async(_req,res)=>{
    try{const jour="CA-"+new Date().toISOString().slice(2,10).replace(/-/g,"")+"-";
      const rows=await get("stk_commandes_achat","?select=numero&numero=ilike."+encodeURIComponent(jour)+"*");
      res.json({numero:prochainNumero(rows.map(r=>r.numero))});}
    catch(e){reply(res,e,"Numéro indisponible");}
  });
  app.post("/api/stock/commandes-achat",requireAuth,need("stock","edit"),async(req,res)=>{
    try{const body=commandeBody(req.body||{},{prix:can(req.user,"stock_couts","edit")});
      if(body.piece_id&&!(await get("stk_pieces","?select=id&id=eq."+body.piece_id)).length)return res.status(400).json({error:"Pièce introuvable."});
      if(body.fournisseur_id){const f=(await get("stk_fournisseurs","?select=id,nom&id=eq."+body.fournisseur_id))[0];if(!f)return res.status(400).json({error:"Fournisseur introuvable."});body.fournisseur=f.nom;}
      if(!body.numero){const jour="CA-"+new Date().toISOString().slice(2,10).replace(/-/g,"")+"-";
        body.numero=prochainNumero((await get("stk_commandes_achat","?select=numero&numero=ilike."+encodeURIComponent(jour)+"*")).map(r=>r.numero));}
      const row=(await post("stk_commandes_achat",[{...body,cree_par:who(req.user).nom}]))[0];
      audit(req.user,"commande_achat_creee","stk_commandes_achat",row.id,{numero:row.numero,piece_id:row.piece_id,quantite:row.quantite});
      res.status(201).json(sansPrix(req.user)(row));}
    catch(e){reply(res,e,"Création de la commande d'achat impossible");}
  });
  app.put("/api/stock/commandes-achat/:id/statut",requireAuth,need("stock","edit"),async(req,res)=>{
    try{const statut=req.body?.statut;if(!CA_STATUTS.includes(statut))return res.status(400).json({error:"Statut invalide."});
      const rows=await patch("stk_commandes_achat","?id=eq."+Number(req.params.id)+"&select=*",{statut,modifie_le:new Date().toISOString()});
      if(!rows.length)return res.status(404).json({error:"Commande d'achat introuvable."});
      audit(req.user,"commande_achat_statut","stk_commandes_achat",rows[0].id,{numero:rows[0].numero,statut});res.json(sansPrix(req.user)(rows[0]));}
    catch(e){reply(res,e,"Modification impossible");}
  });
}
