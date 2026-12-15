// Demandes de pièces avec bon de sortie.
// Circuit : demande → approbation hiérarchique (superviseur, shift leader, manager ou admin de l'unité)
// → validation et sortie par le magasinier (droit « stock_bons » Modifier, ou responsable du magasin).
// L'approbation réserve le stock ; la sortie libère la réservation et sort la quantité servie.
import {isLead} from "../client/src/accessPolicy.js";

export const BON_STATUTS=["En attente","Approuvée","Servie","Refusée","Annulée"];
const num=v=>{const n=Number(v);return Number.isFinite(n)?n:0;};
const txt=(v,max=300)=>String(v??"").trim().slice(0,max);
const ids=list=>[...new Set((list||[]).map(Number).filter(n=>Number.isInteger(n)&&n>0))];
const inList=list=>"in.("+list.join(",")+")";

// Droits sur un bon pour un utilisateur (fonction pure, testée).
export function bonRights(bon,{me,admin,lead,units,magasinier,magasinIds,responsableDe}){
  const mine=bon.demandeur_id===me;
  const approver=admin||(lead&&units.has(bon.unite)&&!mine);
  const storekeeper=admin||responsableDe.has(Number(bon.magasin_id))||(magasinier&&magasinIds.has(Number(bon.magasin_id)));
  return {
    voir:admin||mine||(lead&&units.has(bon.unite))||storekeeper,
    approuver:bon.statut==="En attente"&&approver,
    servir:bon.statut==="Approuvée"&&storekeeper,
    refuser:(bon.statut==="En attente"&&approver)||(bon.statut==="Approuvée"&&storekeeper),
    annuler:bon.statut==="En attente"&&(mine||admin)
  };
}

export function registerBonRoutes(app,h){
  const {requireAuth,need,can,get,post,patch,apply,scope,pieceVisibility,who,audit,isAdmin,allowedUnitsForUser,fail,sendError,numero,recordHistory}=h;
  const bad=(status,message)=>Object.assign(new Error(message),{status});
  const reply=(res,e,fallback)=>e.status?res.status(e.status).json({error:e.message}):sendError(res,e,fallback);

  async function context(user){
    const [s,units]=await Promise.all([scope(user),allowedUnitsForUser(user)]);
    const me=who(user).id;
    return {me,admin:isAdmin(user),lead:isLead(user),units:new Set(units),magasinier:can(user,"stock_bons","edit"),magasinIds:s.ids,
      responsableDe:new Set(s.mags.filter(m=>m.responsable_id&&m.responsable_id===me).map(m=>m.id)),mags:s.mags};
  }
  async function enrich(bons,c){
    if(!bons.length)return [];
    const lines=await get("stk_bon_lignes","?select=*&bon_id="+inList(bons.map(b=>b.id))+"&order=id.asc");
    const pIds=ids(lines.map(l=>l.piece_id));
    const [pieces,soldes]=await Promise.all([pIds.length?get("stk_pieces","?select=id,reference,designation,unite,emplacement_id,magasin_id&id="+inList(pIds)):[],
      pIds.length?get("stk_soldes","?select=*&piece_id="+inList(pIds)):[]]);
    return bons.map(b=>{
      const mag=c.mags.find(m=>m.id===Number(b.magasin_id));
      const lignes=lines.filter(l=>l.bon_id===b.id).map(l=>{
        const p=pieces.find(x=>x.id===l.piece_id)||{},here=soldes.filter(s=>s.piece_id===l.piece_id&&s.magasin_id===Number(b.magasin_id));
        const physique=here.reduce((a,s)=>a+num(s.qte_physique),0),reservee=here.reduce((a,s)=>a+num(s.qte_reservee),0);
        const emps=[...new Set(here.filter(s=>num(s.qte_physique)>0&&s.emplacement_id).map(s=>mag?.emplacements.find(e=>e.id===s.emplacement_id)?.code).filter(Boolean))];
        if(!emps.length&&p.emplacement_id&&Number(p.magasin_id)===Number(b.magasin_id)){const e=mag?.emplacements.find(x=>x.id===Number(p.emplacement_id));if(e)emps.push(e.code);}
        return {...l,reference:p.reference||"?",designation:p.designation||"",unite_mesure:p.unite||"Pièce",disponible:physique-reservee,emplacements:emps};
      });
      return {...b,magasin_code:mag?.code||"",magasin_nom:mag?.nom||"",lignes,droits:bonRights(b,c)};
    });
  }
  async function load(id,user){
    const c=await context(user);
    const b=(await get("stk_bons","?select=*&id=eq."+Number(id)))[0];
    if(!b)throw bad(404,"Demande introuvable.");
    const [full]=await enrich([b],c);
    if(!full.droits.voir)throw bad(403,"Cette demande ne vous concerne pas.");
    return full;
  }
  // Passage de statut atomique (comparaison puis écriture dans la même requête).
  async function transition(id,from,to,extra){
    const rows=await patch("stk_bons","?id=eq."+Number(id)+"&statut=eq."+encodeURIComponent(from)+"&select=*",{statut:to,...extra});
    if(!rows.length)throw bad(409,"Cette demande a déjà été traitée ou son statut a changé. Actualisez la page.");
    return rows[0];
  }
  async function release(user,b){
    const ops=b.lignes.filter(l=>num(l.qte_reservee)>0).map(l=>({type:"LIBERATION",piece_id:l.piece_id,magasin_id:Number(b.magasin_id),quantite:num(l.qte_reservee),
      motif:"Bon "+b.numero+" : réservation libérée",cle:"bon:"+b.id+":lib:"+l.id}));
    if(ops.length)await apply(user,ops);
    for(const l of b.lignes)if(num(l.qte_reservee)>0)await patch("stk_bon_lignes","?id=eq."+l.id,{qte_reservee:0});
  }

  app.get("/api/stock/bons",requireAuth,need("stock_bons","view"),async(req,res)=>{
    try{
      const c=await context(req.user);
      const f=[];if(BON_STATUTS.includes(req.query.statut))f.push("statut=eq."+encodeURIComponent(req.query.statut));
      const bons=await get("stk_bons","?select=*&order=cree_le.desc&limit=500"+(f.length?"&"+f.join("&"):""));
      res.json((await enrich(bons.filter(b=>bonRights(b,c).voir),c)));
    }catch(e){fail(res,e,"Chargement des demandes impossible");}
  });
  app.get("/api/stock/bons/:id",requireAuth,need("stock_bons","view"),async(req,res)=>{
    try{res.json(await load(req.params.id,req.user));}catch(e){reply(res,e,"Chargement impossible");}
  });
  app.post("/api/stock/bons",requireAuth,need("stock_bons","create"),async(req,res)=>{
    try{
      const b=req.body||{},c=await context(req.user),magasin_id=Number(b.magasin_id);
      const mag=c.mags.find(m=>m.id===magasin_id);
      if(!mag||mag.statut!=="Actif")throw bad(400,"Choisissez un magasin actif.");
      if(!c.admin&&!c.magasinIds.has(magasin_id))throw bad(403,"Ce magasin n'est pas affecté à vos unités.");
      const objet=txt(b.objet,300);if(!objet)throw bad(400,"Indiquez l'objet de la demande (utilisation prévue).");
      let unite=txt(b.unite,40);
      if(!unite)unite=[...c.units].find(u=>mag.unites.includes(u))||[...c.units][0]||"";
      if(!unite)throw bad(400,"Choisissez l'unité concernée.");
      if(!c.admin&&!c.units.has(unite))throw bad(403,"Cette unité ne fait pas partie des vôtres.");
      const lignes=(Array.isArray(b.lignes)?b.lignes:[]).map(l=>({piece_id:Number(l.piece_id),qte_demandee:num(l.quantite)})).filter(l=>l.piece_id&&l.qte_demandee>0);
      const merged=[...lignes.reduce((m,l)=>m.set(l.piece_id,(m.get(l.piece_id)||0)+l.qte_demandee),new Map())].map(([piece_id,qte_demandee])=>({piece_id,qte_demandee})).slice(0,40);
      if(!merged.length)throw bad(400,"Ajoutez au moins une pièce avec une quantité.");
      const pieces=await get("stk_pieces","?select=id,reference,actif,unite_affectee,unites_affectees,magasin_id&id="+inList(merged.map(l=>l.piece_id)));
      const visible=await pieceVisibility(req.user);
      for(const l of merged){const p=pieces.find(x=>x.id===l.piece_id);
        if(!p||p.actif===false)throw bad(400,"Pièce inconnue ou inactive.");
        if(!visible(p))throw bad(403,"La pièce "+p.reference+" est dédiée à une autre unité ou à un autre magasin.");}
      const me=who(req.user);
      const row=(await post("stk_bons",[{numero:numero("BS"),statut:"En attente",magasin_id,unite,objet,machine_tag:txt(b.machine_tag,80)||null,
        priorite:["Urgente","Normale","Basse"].includes(b.priorite)?b.priorite:"Normale",date_besoin:/^\d{4}-\d{2}-\d{2}$/.test(String(b.date_besoin||""))?b.date_besoin:null,
        commentaire:txt(b.commentaire,500)||null,demandeur_id:me.id,demandeur_nom:me.nom,demandeur_fonction:txt(req.user.fonction||req.user.role,80)||null}]))[0];
      await post("stk_bon_lignes",merged.map(l=>({...l,bon_id:row.id})),"id");
      audit(req.user,"bon_cree","stk_bons",row.id,{numero:row.numero,lignes:merged.length});
      res.status(201).json(await load(row.id,req.user));
    }catch(e){reply(res,e,"Création de la demande impossible");}
  });
  // Approbation hiérarchique : quantités approuvées (≤ demandées), réservation de ce qui est disponible.
  app.post("/api/stock/bons/:id/approuver",requireAuth,need("stock_bons","view"),async(req,res)=>{
    try{
      const b=await load(req.params.id,req.user);
      if(!b.droits.approuver)throw bad(403,"Seul un superviseur, shift leader ou manager de l'unité "+b.unite+" (autre que le demandeur) peut approuver cette demande.");
      const want=new Map((req.body?.lignes||[]).map(l=>[Number(l.id),num(l.qte_approuvee)]));
      const me=who(req.user);
      const approved=b.lignes.map(l=>({...l,qte_approuvee:Math.max(0,Math.min(num(l.qte_demandee),want.has(l.id)?want.get(l.id):num(l.qte_demandee)))}));
      if(!approved.some(l=>l.qte_approuvee>0))throw bad(400,"Approuvez au moins une quantité, ou refusez la demande.");
      await transition(b.id,"En attente","Approuvée",{approbateur_id:me.id,approbateur_nom:me.nom,approbateur_fonction:txt(req.user.fonction||req.user.role,80)||null,
        date_approbation:new Date().toISOString(),commentaire_approbation:txt(req.body?.commentaire,500)||null});
      try{
        const ops=approved.filter(l=>l.qte_approuvee>0).map(l=>({type:"RESERVATION",mode:"max",piece_id:l.piece_id,magasin_id:Number(b.magasin_id),quantite:l.qte_approuvee,
          motif:"Bon "+b.numero+" approuvé",cle:"bon:"+b.id+":res:"+l.id}));
        const out=ops.length?await apply(req.user,ops):[];
        for(const l of approved){
          const r=(out||[]).find(o=>o.cle==="bon:"+b.id+":res:"+l.id);
          await patch("stk_bon_lignes","?id=eq."+l.id,{qte_approuvee:l.qte_approuvee,qte_reservee:r?num(r.quantite):0});
        }
      }catch(e){await patch("stk_bons","?id=eq."+b.id,{statut:"En attente",approbateur_id:null,approbateur_nom:null,approbateur_fonction:null,date_approbation:null});throw e;}
      audit(req.user,"bon_approuve","stk_bons",b.id,{numero:b.numero});
      res.json(await load(b.id,req.user));
    }catch(e){reply(res,e,"Approbation impossible");}
  });
  // Validation du magasinier : sortie réelle des quantités servies (≤ approuvées), le reste de la réservation est libéré.
  app.post("/api/stock/bons/:id/servir",requireAuth,need("stock_bons","view"),async(req,res)=>{
    try{
      const b=await load(req.params.id,req.user);
      if(!b.droits.servir)throw bad(403,"Seul le magasinier (droit « Demandes de pièces — Modifier » sur ce magasin) ou le responsable du magasin peut valider la sortie.");
      const want=new Map((req.body?.lignes||[]).map(l=>[Number(l.id),num(l.quantite)]));
      const plan=b.lignes.map(l=>({...l,servir:Math.max(0,Math.min(num(l.qte_approuvee),want.has(l.id)?want.get(l.id):num(l.qte_reservee)))}));
      if(!plan.some(l=>l.servir>0))throw bad(400,"Indiquez au moins une quantité à sortir, ou refusez le bon.");
      const me=who(req.user);
      await transition(b.id,"Approuvée","Servie",{magasinier_id:me.id,magasinier_nom:me.nom,date_sortie:new Date().toISOString()});
      try{
        const ops=[];
        for(const l of plan){
          if(num(l.qte_reservee)>0)ops.push({type:"LIBERATION",piece_id:l.piece_id,magasin_id:Number(b.magasin_id),quantite:num(l.qte_reservee),motif:"Bon "+b.numero+" : sortie",cle:"bon:"+b.id+":lib:"+l.id});
          if(l.servir>0)ops.push({type:"SORTIE",piece_id:l.piece_id,magasin_id:Number(b.magasin_id),quantite:l.servir,machine_tag:b.machine_tag||null,
            motif:"Bon de sortie "+b.numero+" — "+b.objet,cle:"bon:"+b.id+":sortie:"+l.id});
        }
        await apply(req.user,ops);
      }catch(e){await patch("stk_bons","?id=eq."+b.id,{statut:"Approuvée",magasinier_id:null,magasinier_nom:null,date_sortie:null});throw e;}
      for(const l of plan)await patch("stk_bon_lignes","?id=eq."+l.id,{qte_servie:l.servir,qte_reservee:0});
      if(b.machine_tag)await recordHistory(req.user,plan.filter(l=>l.servir>0).map(l=>({piece_id:l.piece_id,quantite:l.servir})),{source:"Panne",machine:b.machine_tag,commentaire:"Bon de sortie "+b.numero+" — "+b.objet});
      audit(req.user,"bon_servi","stk_bons",b.id,{numero:b.numero});
      res.json(await load(b.id,req.user));
    }catch(e){reply(res,e,"Sortie impossible");}
  });
  app.post("/api/stock/bons/:id/refuser",requireAuth,need("stock_bons","view"),async(req,res)=>{
    try{
      const b=await load(req.params.id,req.user);
      if(!b.droits.refuser)throw bad(403,"Vous ne pouvez pas refuser cette demande.");
      const motif=txt(req.body?.motif,300);if(!motif)throw bad(400,"Motif du refus obligatoire.");
      await transition(b.id,b.statut,"Refusée",{refuse_par:who(req.user).nom,motif_refus:motif,date_refus:new Date().toISOString()});
      await release(req.user,b);
      audit(req.user,"bon_refuse","stk_bons",b.id,{numero:b.numero,motif});
      res.json(await load(b.id,req.user));
    }catch(e){reply(res,e,"Refus impossible");}
  });
  app.post("/api/stock/bons/:id/annuler",requireAuth,need("stock_bons","view"),async(req,res)=>{
    try{
      const b=await load(req.params.id,req.user);
      if(!b.droits.annuler)throw bad(403,"Seul le demandeur peut annuler une demande en attente.");
      await transition(b.id,"En attente","Annulée",{});
      audit(req.user,"bon_annule","stk_bons",b.id,{numero:b.numero});
      res.json(await load(b.id,req.user));
    }catch(e){reply(res,e,"Annulation impossible");}
  });
  return {
    async counts(user){
      const c=await context(user);
      const bons=await get("stk_bons","?select=id,statut,unite,magasin_id,demandeur_id&statut=in.("+encodeURIComponent('"En attente","Approuvée"')+")");
      return {bons_a_approuver:bons.filter(b=>bonRights(b,c).approuver).length,bons_a_servir:bons.filter(b=>bonRights(b,c).servir).length,
        mes_bons:bons.filter(b=>b.demandeur_id===c.me).length};
    }
  };
}
