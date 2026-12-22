// Accès au module Stock : liste nominative tenue par les administrateurs (table stk_acces).
// Hors liste (et hors admins), seules les demandes de pièces restent ouvertes (voir STOCK_GATE_MODE dans accessPolicy.js).
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail=(res,e)=>res.status(e?.status||400).json({error:String(e?.message||e||"Erreur")});
const bad=(msg,status=400)=>Object.assign(new Error(msg),{status});
const author=u=>[u?.nom,u?.prenom].filter(Boolean).join(" ")||u?.matricule||"Admin";

export function registerStockAccessRoutes(app,{requireAuth,accessManager,supabaseRequest}){
  const adminOnly=accessManager.admin;
  const lite=p=>({id:p.id,nom:p.nom,prenom:p.prenom,fonction:p.fonction,service:p.service,role:p.role});
  app.get("/api/stock/acces",requireAuth,adminOnly,async(_req,res)=>{
    try{
      const [rows,people]=await Promise.all([
        supabaseRequest("stk_acces",{query:"?select=effectif_id"}),
        supabaseRequest("effectif",{query:"?select=id,nom,prenom,fonction,service,role,actif&actif=eq.true&order=nom.asc,prenom.asc"})
      ]);
      const ids=new Set((rows||[]).map(r=>String(r.effectif_id)));
      res.json({
        membres:people.filter(p=>p.role!=="admin"&&ids.has(p.id)).map(lite),
        admins:people.filter(p=>p.role==="admin").map(lite),
        personnes:people.filter(p=>p.role!=="admin"&&!ids.has(p.id)).map(lite)
      });
    }catch(e){fail(res,e);}
  });
  async function person(id){
    if(!UUID.test(id))throw bad("Personne introuvable.",404);
    const rows=await supabaseRequest("effectif",{query:"?select=id,role,actif&id=eq."+encodeURIComponent(id)+"&limit=1"});
    if(!rows[0])throw bad("Personne introuvable.",404);
    return rows[0];
  }
  app.put("/api/stock/acces/:pid",requireAuth,adminOnly,async(req,res)=>{
    try{
      const p=await person(String(req.params.pid));
      if(p.actif!==true)throw bad("Personne inactive.");
      if(p.role==="admin")throw bad("Les administrateurs ont déjà accès au module.");
      await supabaseRequest("stk_acces",{query:"?on_conflict=effectif_id",method:"POST",prefer:"resolution=ignore-duplicates,return=minimal",
        body:[{effectif_id:p.id,ajoute_par:author(req.user)}]});
      accessManager.clearCache();
      res.json({ok:true});
    }catch(e){fail(res,e);}
  });
  app.delete("/api/stock/acces/:pid",requireAuth,adminOnly,async(req,res)=>{
    try{
      const id=String(req.params.pid);
      if(!UUID.test(id))throw bad("Personne introuvable.",404);
      await supabaseRequest("stk_acces",{query:"?effectif_id=eq."+encodeURIComponent(id),method:"DELETE",prefer:"return=minimal"});
      accessManager.clearCache();
      res.json({ok:true});
    }catch(e){fail(res,e);}
  });
}
