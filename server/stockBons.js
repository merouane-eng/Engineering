// Demandes de pièces avec bon de sortie.
// Circuit : demande → approbation hiérarchique (superviseur, shift leader, manager ou admin de l'unité)
// → validation et sortie par le magasinier (droit « stock_bons » Modifier, ou responsable du magasin).
// L'approbation réserve le stock ; la sortie libère la réservation et sort la quantité servie.
import {arrondi} from "../client/src/stock/uniteMesure.js";
import {isLead} from "../client/src/accessPolicy.js";

export const BON_STATUTS=["En attente","Approuvée","Servie","Refusée","Annulée"];
const num=v=>{const n=Number(v);return Number.isFinite(n)?n:0;};
const txt=(v,max=300)=>String(v??"").trim().slice(0,max);
const ids=list=>[...new Set((list||[]).map(Number).filter(n=>Number.isInteger(n)&&n>0))];
// Jour courant en Algérie (le serveur est en UTC).
const aujourdhui=()=>new Date().toLocaleDateString("en-CA",{timeZone:"Africa/Algiers"});
// Work order ou PM du bon, repris sur ses mouvements de stock.
const lien=b=>b.panne_id?{panne_id:Number(b.panne_id),wo:b.wo||null}:b.pm_programmee_id?{pm_programmee_id:Number(b.pm_programmee_id)}:{};
const inList=list=>"in.("+list.join(",")+")";

// Droits sur un bon pour un utilisateur (fonction pure, testée).
// Approbation : lead de l'unité (sans unité indiquée : lead d'une unité du magasin) ou responsable du magasin (jamais son propre bon). Sortie : magasinier désigné du magasin,
// responsable du magasin, ou détenteur du droit magasinier sur un de ses magasins.
export function bonRights(bon,{me,admin,lead,units,magasinier,magasinIds,responsableDe,magasinierDe=new Set(),mags=[]}){
  const mine=bon.demandeur_id===me,mag=Number(bon.magasin_id);
  const monUnite=bon.unite?units.has(bon.unite):(mags.find(m=>Number(m.id)===mag)?.unites||[]).some(u=>units.has(u));
  const approver=admin||(!mine&&((lead&&monUnite)||responsableDe.has(mag)));
  const storekeeper=admin||responsableDe.has(mag)||magasinierDe.has(mag)||(magasinier&&magasinIds.has(mag));
  return {
    voir:admin||mine||(lead&&monUnite)||storekeeper,
    approuver:bon.statut==="En attente"&&approver,
    servir:bon.statut==="Approuvée"&&storekeeper,
    refuser:(bon.statut==="En attente"&&approver)||(bon.statut==="Approuvée"&&storekeeper),
    annuler:bon.statut==="En attente"&&(mine||admin),
    supprimer:Boolean(admin) // administrateurs seulement
  };
}

export function registerBonRoutes(app,h){
  const {requireAuth,supabaseRequest,need,can,get,post,patch,apply,scope,pieceVisibility,who,audit,isAdmin,allowedUnitsForUser,fail,sendError,numero,recordHistory,notify}=h;
  const bad=(status,message)=>Object.assign(new Error(message),{status});
  const reply=(res,e,fallback)=>e.status?res.status(e.status).json({error:e.message}):sendError(res,e,fallback);

  async function context(user){
    const [s,units]=await Promise.all([scope(user),allowedUnitsForUser(user)]);
    const me=who(user).id;
    return {me,admin:isAdmin(user),lead:isLead(user),units:new Set(units),magasinier:can(user,"stock_bons","edit"),magasinIds:s.ids,
      responsableDe:new Set(s.mags.filter(m=>m.statut!=="Inactif"&&((m.responsable_id&&m.responsable_id===me)||(m.responsables||[]).some(p=>p.id===String(me)))).map(m=>m.id)),
      magasinierDe:new Set(s.mags.filter(m=>m.statut!=="Inactif"&&(m.magasiniers||[]).some(p=>p.id===String(me))).map(m=>m.id)),mags:s.mags};
  }
  // Retours liés à un bon : mouvements RETOUR dont la clé est « bon:<bon>:retour:<ligne>:<envoi> » (aucune colonne ajoutée).
  const RETOUR_CLE=/^bon:(\d+):retour:(\d+):(.+)$/;
  async function retoursDe(bons,pIds){
    const servis=new Set(bons.filter(b=>b.statut==="Servie").map(b=>Number(b.id)));
    if(!servis.size||!pIds.length)return [];
    return (await get("stk_mouvements","?select=id,piece_id,quantite,cle,motif,cree_le,utilisateur_nom&type=eq.RETOUR&piece_id="+inList(pIds)+"&order=id.desc&limit=1000"))
      .map(m=>({m,k:String(m.cle||"").match(RETOUR_CLE)})).filter(x=>x.k&&servis.has(Number(x.k[1])))
      .map(({m,k})=>({id:m.id,bon_id:Number(k[1]),ligne_id:Number(k[2]),envoi:k[3],quantite:Math.abs(num(m.quantite)),date:m.cree_le,par:m.utilisateur_nom||"",
        motif:String(m.motif||"").replace(/^Bon de sortie \S+ — retour : /,"")})).reverse();
  }
  async function enrich(bons,c){
    if(!bons.length)return [];
    const lines=await get("stk_bon_lignes","?select=*&bon_id="+inList(bons.map(b=>b.id))+"&order=id.asc");
    const pIds=ids(lines.map(l=>l.piece_id));
    const [pieces,soldes,retours]=await Promise.all([pIds.length?get("stk_pieces","?select=id,reference,designation,unite,emplacement_id,magasin_id&id="+inList(pIds)):[],
      pIds.length?get("stk_soldes","?select=*&piece_id="+inList(pIds)):[],retoursDe(bons,pIds)]);
    return bons.map(b=>{
      const mag=c.mags.find(m=>m.id===Number(b.magasin_id));
      const lignes=lines.filter(l=>l.bon_id===b.id).map(l=>{
        const p=pieces.find(x=>x.id===l.piece_id)||{},here=soldes.filter(s=>s.piece_id===l.piece_id&&s.magasin_id===Number(b.magasin_id));
        const physique=here.reduce((a,s)=>a+num(s.qte_physique),0),reservee=here.reduce((a,s)=>a+num(s.qte_reservee),0);
        const emps=[...new Set(here.filter(s=>num(s.qte_physique)>0&&s.emplacement_id).map(s=>mag?.emplacements.find(e=>e.id===s.emplacement_id)?.code).filter(Boolean))];
        if(!emps.length&&p.emplacement_id&&Number(p.magasin_id)===Number(b.magasin_id)){const e=mag?.emplacements.find(x=>x.id===Number(p.emplacement_id));if(e)emps.push(e.code);}
        return {...l,qte_retournee:arrondi(retours.filter(r=>r.bon_id===Number(b.id)&&r.ligne_id===Number(l.id)).reduce((a,r)=>a+r.quantite,0)),reference:p.reference||"?",designation:p.designation||"",unite_mesure:p.unite||"Pièce",disponible:physique-reservee,emplacements:emps};
      });
      const servi=lignes.reduce((a,l)=>a+num(l.qte_servie),0),rendu=lignes.reduce((a,l)=>a+l.qte_retournee,0);
      return {...b,magasin_code:mag?.code||"",magasin_nom:mag?.nom||"",lignes,droits:bonRights(b,c),
        retour:!rendu?null:arrondi(rendu)>=arrondi(servi)?"Retour complet":"Retour partiel",
        retours:retours.filter(r=>r.bon_id===Number(b.id)).map(r=>({...r,reference:lignes.find(l=>Number(l.id)===r.ligne_id)?.reference||"?"}))};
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
  // Création d'un bon (écran Demandes de pièces ou saisie de panne). Une ligne = une pièce, quantités fusionnées.
  async function createBon(user,b,c){
    c=c||await context(user);
    const magasin_id=Number(b.magasin_id),mag=c.mags.find(m=>m.id===magasin_id);
    if(!mag||mag.statut!=="Actif")throw bad(400,"Choisissez un magasin actif.");
    if(!c.admin&&!c.magasinIds.has(magasin_id))throw bad(403,"Ce magasin n'est pas affecté à vos unités.");
    const objet=txt(b.objet,300);if(!objet)throw bad(400,"Indiquez l'objet de la demande (utilisation prévue).");
    let unite=txt(b.unite,40);
    // Unité et commentaire : facultatif / obligatoire sur une demande directe ; un WO ou une PM garde toujours une unité.
    const lie=Boolean(b.panne_id||b.pm_programmee_id);
    if(!unite&&lie)unite=[...c.units].find(u=>mag.unites.includes(u))||[...c.units][0]||"";
    const commentaire=txt(b.commentaire,500);
    if(!lie&&!commentaire)throw bad(400,"Le commentaire est obligatoire.");
    const date_demande=/^\d{4}-\d{2}-\d{2}$/.test(String(b.date_demande||""))?b.date_demande:aujourdhui();
    if(date_demande>aujourdhui())throw bad(400,"La date de demande ne peut pas être dans le futur.");
    if(unite&&!c.admin&&!c.units.has(unite))throw bad(403,"Cette unité ne fait pas partie des vôtres.");
    const lignes=(Array.isArray(b.lignes)?b.lignes:[]).map(l=>({piece_id:Number(l.piece_id),qte_demandee:num(l.quantite)})).filter(l=>l.piece_id&&l.qte_demandee>0);
    const merged=[...lignes.reduce((m,l)=>m.set(l.piece_id,(m.get(l.piece_id)||0)+l.qte_demandee),new Map())].map(([piece_id,qte_demandee])=>({piece_id,qte_demandee})).slice(0,40);
    if(!merged.length)throw bad(400,"Ajoutez au moins une pièce avec une quantité.");
    const pieces=await get("stk_pieces","?select=id,reference,actif,unite_affectee,unites_affectees,magasin_id&id="+inList(merged.map(l=>l.piece_id)));
    const visible=await pieceVisibility(user);
    for(const l of merged){const p=pieces.find(x=>x.id===l.piece_id);
      if(!p||p.actif===false)throw bad(400,"Pièce inconnue ou inactive.");
      if(!visible(p))throw bad(403,"La pièce "+p.reference+" est dédiée à une autre unité ou à un autre magasin.");}
    const me=who(user);
    const row=(await post("stk_bons",[{numero:numero("BS"),statut:"En attente",magasin_id,unite:unite||null,objet,machine_tag:txt(b.machine_tag,80)||null,
      priorite:["Urgente","Normale","Basse"].includes(b.priorite)?b.priorite:"Normale",date_demande,
      commentaire:commentaire||null,demandeur_id:me.id,demandeur_nom:me.nom,demandeur_fonction:txt(user.fonction||user.role,80)||null,
      ...(b.panne_id?{origine:"WO",panne_id:Number(b.panne_id),wo:txt(b.wo,60)||null}:b.pm_programmee_id?{origine:"PM",pm_programmee_id:Number(b.pm_programmee_id)}:{})}]))[0];
    await post("stk_bon_lignes",merged.map(l=>({...l,bon_id:row.id})),"id");
    audit(user,"bon_cree","stk_bons",row.id,{numero:row.numero,lignes:merged.length,panne_id:b.panne_id||undefined,pm_programmee_id:b.pm_programmee_id||undefined});
    notify?.();
    return row;
  }
  // Saisie de panne ou réalisation de PM (source = {unite,machine,objet,panne_id,wo,pm_programmee_id}) : un bon par magasin (magasin choisi, sinon magasin dédié de la pièce, sinon le mieux fourni de vos magasins).
  async function createBonsFor(user,source,b){
    const c=await context(user);
    const lignes=(Array.isArray(b.lignes)?b.lignes:[]).map(l=>({piece_id:Number(l.piece_id),magasin_id:Number(l.magasin_id)||null,quantite:num(l.quantite)})).filter(l=>l.piece_id&&l.quantite>0).slice(0,40);
    if(!lignes.length)throw bad(400,"Ajoutez au moins une pièce avec une quantité.");
    const usable=c.mags.filter(m=>m.statut==="Actif"&&(c.admin||c.magasinIds.has(m.id)));
    if(!usable.length)throw bad(400,"Aucun magasin n'est affecté à vos unités : la demande de pièces ne peut pas être envoyée.");
    const pIds=ids(lignes.map(l=>l.piece_id));
    const [pieces,soldes]=await Promise.all([get("stk_pieces","?select=id,magasin_id&id="+inList(pIds)),get("stk_soldes","?select=*&piece_id="+inList(pIds))]);
    const ok=id=>usable.some(m=>m.id===Number(id));
    const groups=new Map();
    for(const l of lignes){
      const p=pieces.find(x=>x.id===l.piece_id);
      let mag=ok(l.magasin_id)?l.magasin_id:ok(p?.magasin_id)?Number(p.magasin_id):null;
      if(!mag){const best=usable.map(m=>({id:m.id,dispo:soldes.filter(s=>s.piece_id===l.piece_id&&s.magasin_id===m.id).reduce((a,s)=>a+num(s.qte_physique)-num(s.qte_reservee),0),
        unit:m.unites.includes(source.unite)?1:0})).sort((a,b2)=>b2.dispo-a.dispo||b2.unit-a.unit)[0];mag=best.id;}
      if(!groups.has(mag))groups.set(mag,[]);groups.get(mag).push(l);
    }
    const unite=c.admin||c.units.has(source.unite)?source.unite:"";
    const objet=txt(b.objet||source.objet,300);
    const bons=[];
    for(const [magasin_id,ls] of groups)bons.push(await createBon(user,{magasin_id,unite,objet,machine_tag:source.machine,priorite:b.priorite,commentaire:b.commentaire,
      lignes:ls,panne_id:source.panne_id,wo:source.wo,pm_programmee_id:source.pm_programmee_id},c));
    return bons;
  }
  app.post("/api/stock/bons",requireAuth,need("stock_bons","create"),async(req,res)=>{
    try{const row=await createBon(req.user,req.body||{});res.status(201).json(await load(row.id,req.user));}
    catch(e){reply(res,e,"Création de la demande impossible");}
  });
  // Approbation hiérarchique : quantités approuvées (≤ demandées), sans réservation.
  app.post("/api/stock/bons/:id/approuver",requireAuth,need("stock_bons","view"),async(req,res)=>{
    try{
      const b=await load(req.params.id,req.user);
      if(!b.droits.approuver)throw bad(403,"Seul un responsable du magasin, ou un superviseur, shift leader ou manager de l'unité "+(b.unite||"du magasin")+" (autre que le demandeur), peut approuver cette demande.");
      const want=new Map((req.body?.lignes||[]).map(l=>[Number(l.id),num(l.qte_approuvee)]));
      const me=who(req.user);
      const approved=b.lignes.map(l=>({...l,qte_approuvee:Math.max(0,Math.min(num(l.qte_demandee),want.has(l.id)?want.get(l.id):num(l.qte_demandee)))}));
      if(!approved.some(l=>l.qte_approuvee>0))throw bad(400,"Approuvez au moins une quantité, ou refusez la demande.");
      await transition(b.id,"En attente","Approuvée",{approbateur_id:me.id,approbateur_nom:me.nom,approbateur_fonction:txt(req.user.fonction||req.user.role,80)||null,
        date_approbation:new Date().toISOString(),commentaire_approbation:txt(req.body?.commentaire,500)||null});
      // Plus de réservation (demande de Merouane, 22 déc) : l'approbation fixe seulement les quantités ; le stock est pris à la sortie.
      for(const l of approved)await patch("stk_bon_lignes","?id=eq."+l.id,{qte_approuvee:l.qte_approuvee,qte_reservee:0});
      audit(req.user,"bon_approuve","stk_bons",b.id,{numero:b.numero});notify?.();
      res.json(await load(b.id,req.user));
    }catch(e){reply(res,e,"Approbation impossible");}
  });
  // Validation du magasinier : sortie réelle des quantités servies (≤ approuvées), le reste de la réservation est libéré.
  app.post("/api/stock/bons/:id/servir",requireAuth,need("stock_bons","view"),async(req,res)=>{
    try{
      const b=await load(req.params.id,req.user);
      if(!b.droits.servir)throw bad(403,"Seul un magasinier ou un responsable de ce magasin peut valider la sortie, après l'approbation.");
      const want=new Map((req.body?.lignes||[]).map(l=>[Number(l.id),num(l.quantite)]));
      const plan=b.lignes.map(l=>({...l,servir:Math.max(0,Math.min(num(l.qte_approuvee),want.has(l.id)?want.get(l.id):num(l.qte_approuvee)))}));
      if(!plan.some(l=>l.servir>0))throw bad(400,"Indiquez au moins une quantité à sortir, ou refusez le bon.");
      const me=who(req.user);
      await transition(b.id,"Approuvée","Servie",{magasinier_id:me.id,magasinier_nom:me.nom,date_sortie:new Date().toISOString()});
      try{
        const ops=[];
        for(const l of plan){
          if(num(l.qte_reservee)>0)ops.push({type:"LIBERATION",piece_id:l.piece_id,magasin_id:Number(b.magasin_id),quantite:num(l.qte_reservee),motif:"Bon "+b.numero+" : sortie",cle:"bon:"+b.id+":lib:"+l.id});
          if(l.servir>0)ops.push({type:"SORTIE",piece_id:l.piece_id,magasin_id:Number(b.magasin_id),quantite:l.servir,machine_tag:b.machine_tag||null,
            ...lien(b),
            motif:"Bon de sortie "+b.numero+" — "+b.objet,cle:"bon:"+b.id+":sortie:"+l.id});
        }
        await apply(req.user,ops);
      }catch(e){await patch("stk_bons","?id=eq."+b.id,{statut:"Approuvée",magasinier_id:null,magasinier_nom:null,date_sortie:null});throw e;}
      for(const l of plan)await patch("stk_bon_lignes","?id=eq."+l.id,{qte_servie:l.servir,qte_reservee:0});
      if(b.machine_tag)await recordHistory(req.user,plan.filter(l=>l.servir>0).map(l=>({piece_id:l.piece_id,quantite:l.servir})),{source:b.pm_programmee_id?"PM":"Panne",machine:b.machine_tag,...(b.pm_programmee_id?{pm_programmee_id:Number(b.pm_programmee_id)}:{}),...(b.panne_id?{panne_id:Number(b.panne_id),wo:b.wo||null}:{}),commentaire:"Bon de sortie "+b.numero+" — "+b.objet});
      audit(req.user,"bon_servi","stk_bons",b.id,{numero:b.numero});notify?.();
      res.json(await load(b.id,req.user));
    }catch(e){reply(res,e,"Sortie impossible");}
  });
  // Retour de pièces sur un bon servi (formulaire Mouvement de matériel) : bons de mes magasins ayant encore des pièces à rendre.
  app.get("/api/stock/bons-retour",requireAuth,need("stock_mouvements","create"),async(req,res)=>{
    try{
      const c=await context(req.user);
      const bons=(await get("stk_bons","?select=*&statut=eq.Servie&order=date_sortie.desc&limit=500")).filter(b=>c.magasinIds.has(Number(b.magasin_id)));
      res.json((await enrich(bons,c)).filter(b=>b.lignes.some(l=>num(l.qte_servie)>l.qte_retournee)));
    }catch(e){fail(res,e,"Chargement des bons de sortie impossible");}
  });
  app.post("/api/stock/bons/:id/retour",requireAuth,need("stock_mouvements","create"),async(req,res)=>{
    try{
      const c=await context(req.user),lire=async()=>{const b=(await get("stk_bons","?select=*&id=eq."+Number(req.params.id)))[0];return b?(await enrich([b],c))[0]:null;};
      const b=await lire();
      if(!b)throw bad(404,"Demande introuvable.");
      if(!c.magasinIds.has(Number(b.magasin_id)))throw bad(403,"Ce magasin n'est pas affecté à vos unités.");
      if(b.statut!=="Servie")throw bad(409,"Seul un bon de sortie déjà servi peut avoir un retour.");
      const envoi=txt(req.body?.cle,80).replace(/[^\w-]/g,"");if(!envoi)throw bad(400,"Envoi non identifié. Rouvrez le formulaire.");
      if(b.retours.some(r=>r.envoi===envoi))return res.json(b); // même envoi reçu deux fois : rien à refaire
      const motif=txt(req.body?.motif,200);if(!motif)throw bad(400,"Motif obligatoire pour ce mouvement.");
      const want=new Map((Array.isArray(req.body?.lignes)?req.body.lignes:[]).map(l=>[Number(l.id),num(l.quantite)]));
      const plan=b.lignes.map(l=>({...l,rendre:want.get(Number(l.id))||0,reste:arrondi(num(l.qte_servie)-l.qte_retournee)})).filter(l=>l.rendre>0);
      if(!plan.length)throw bad(400,"Indiquez au moins une quantité à retourner.");
      const trop=plan.find(l=>l.rendre>l.reste);
      if(trop)throw bad(400,"Pièce "+trop.reference+" : il reste "+Math.max(0,trop.reste)+" à retourner sur ce bon.");
      await apply(req.user,plan.map(l=>({type:"RETOUR",piece_id:l.piece_id,magasin_id:Number(b.magasin_id),emplacement_id:Number(req.body?.emplacement_id)||0,quantite:l.rendre,
        machine_tag:b.machine_tag||null,...lien(b),
        motif:"Bon de sortie "+b.numero+" — retour : "+motif,cle:"bon:"+b.id+":retour:"+l.id+":"+envoi})));
      audit(req.user,"bon_retour","stk_bons",b.id,{numero:b.numero,lignes:plan.map(l=>({reference:l.reference,quantite:l.rendre}))});notify?.();
      res.status(201).json(await lire());
    }catch(e){reply(res,e,"Retour impossible");}
  });
  app.post("/api/stock/bons/:id/refuser",requireAuth,need("stock_bons","view"),async(req,res)=>{
    try{
      const b=await load(req.params.id,req.user);
      if(!b.droits.refuser)throw bad(403,"Vous ne pouvez pas refuser cette demande.");
      const motif=txt(req.body?.motif,300);if(!motif)throw bad(400,"Motif du refus obligatoire.");
      await transition(b.id,b.statut,"Refusée",{refuse_par:who(req.user).nom,motif_refus:motif,date_refus:new Date().toISOString()});notify?.();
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
  // Suppression par un administrateur : les réservations encore actives sont libérées, les lignes partent avec le bon.
  // Les sorties déjà faites restent dans les mouvements de stock (le stock n'est pas remis).
  app.delete("/api/stock/bons/:id",requireAuth,need("stock_bons","view"),async(req,res)=>{
    try{
      const b=await load(req.params.id,req.user);
      if(!b.droits.supprimer)throw bad(403,"Seuls les administrateurs peuvent supprimer une demande.");
      await release(req.user,b);
      await supabaseRequest("stk_bons",{method:"DELETE",query:"?id=eq."+Number(b.id),prefer:"return=minimal"});
      audit(req.user,"bon_supprime","stk_bons",b.id,{numero:b.numero,statut:b.statut,lignes:b.lignes.length});notify?.();
      res.json({ok:true,numero:b.numero});
    }catch(e){reply(res,e,"Suppression impossible");}
  });
  return {
    createBon,
    createBonsForPanne:(user,panne,b)=>createBonsFor(user,{unite:panne.unite,machine:panne.machine,panne_id:panne.id,wo:panne.wo,
      objet:"WO "+(panne.wo||panne.id)+(panne.machine?" — "+panne.machine:"")+(panne.probleme?" : "+txt(panne.probleme,200):"")},b),
    createBonsForPM:(user,pm,b)=>createBonsFor(user,{unite:pm.unite,machine:pm.machine_tag,pm_programmee_id:pm.id,
      objet:"PM "+(pm.frequence||"")+(pm.machine_tag?" — "+pm.machine_tag:"")+(pm.date_prevue?" ("+String(pm.date_prevue).slice(0,10)+")":"")},b),
    async forPanne(user,panneId){const c=await context(user);return enrich(await get("stk_bons","?select=*&panne_id=eq."+Number(panneId)+"&order=id.desc"),c);},
    // Notifications de la cloche : actions à faire (approuver, servir) et suivi de mes demandes (72 h).
    async notifications(user){
      const c=await context(user),since=new Date(Date.now()-30*864e5).toISOString(),recent=d=>d&&Date.now()-new Date(d).getTime()<=72*3600e3;
      const bons=await get("stk_bons","?select=*&cree_le=gte."+since+"&order=id.desc&limit=400");
      const items=[],link={module:"stock",preset:{tab:"bons"}};
      for(const b of bons){
        const r=bonRights(b,c),label=b.numero+" · "+(b.demandeur_nom||"")+" · "+(b.objet||"")+(b.wo?" (WO "+b.wo+")":"");
        if(r.approuver)items.push({cle:"stk-bon-approuver:"+b.id,type:"stock",niveau:"action",titre:(b.priorite==="Urgente"?"URGENT — ":"")+"Demande de pièces à approuver",message:label,date:b.cree_le,link});
        else if(r.servir)items.push({cle:"stk-bon-servir:"+b.id,type:"stock",niveau:"action",titre:(b.priorite==="Urgente"?"URGENT — ":"")+"Bon de sortie à servir",message:label,date:b.date_approbation||b.cree_le,link});
        if(b.demandeur_id===c.me){
          if(b.statut==="Approuvée"&&recent(b.date_approbation))items.push({cle:"stk-bon-ok:"+b.id,type:"stock",niveau:"info",titre:"Demande de pièces approuvée",message:b.numero+" approuvée par "+(b.approbateur_nom||"")+" : en attente du magasinier",date:b.date_approbation,link});
          if(b.statut==="Servie"&&recent(b.date_sortie))items.push({cle:"stk-bon-servie:"+b.id,type:"stock",niveau:"info",titre:"Pièces prêtes / sorties du magasin",message:b.numero+" servie par "+(b.magasinier_nom||"le magasinier"),date:b.date_sortie,link});
          if(b.statut==="Refusée"&&recent(b.date_refus))items.push({cle:"stk-bon-refus:"+b.id,type:"stock",niveau:"alert",titre:"Demande de pièces refusée",message:b.numero+" : "+(b.motif_refus||"")+" ("+(b.refuse_par||"")+")",date:b.date_refus,link});
        }
      }
      return items;
    },
    async counts(user){
      const c=await context(user);
      const bons=await get("stk_bons","?select=id,statut,unite,magasin_id,demandeur_id&statut=in.("+encodeURIComponent('"En attente","Approuvée"')+")");
      return {bons_a_approuver:bons.filter(b=>bonRights(b,c).approuver).length,bons_a_servir:bons.filter(b=>bonRights(b,c).servir).length,
        mes_bons:bons.filter(b=>b.demandeur_id===c.me).length};
    }
  };
}
