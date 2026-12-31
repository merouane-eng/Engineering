// Module Stock intelligent : catalogue, magasins, mouvements, demandes WO, PM, transferts, inventaires, alertes.
// Toute variation de quantité passe par la fonction SQL stk_appliquer (transaction, verrou, idempotence).
// Achats et valorisation financière sont hors périmètre ; prix unitaire (DA, ou devise convertie) et origine des pièces sont gérés.
import {quantiteValide,arrondi} from "../client/src/stock/uniteMesure.js";
import {registerFournisseurRoutes} from "./stockFournisseurs.js";
import {createRateService,registerDeviseRoutes,convertir,DEVISES,ORIGINES,modeAchat} from "./stockDevise.js";
import crypto from "node:crypto";
import {makeXlsx} from "./excel.js";
import {isClosedPanne} from "../client/src/panneStatus.js";
import {stockModuleVisible} from "../client/src/accessPolicy.js";
import {registerBonRoutes} from "./stockBons.js";
import {registerStockExcel} from "./stockExcel.js";
import {createPieceDocuments,registerPieceDocumentRoutes} from "./stockDocuments.js";
import {settingsFrom,pmNeeds,analyzePieces,summarize,sortBySante,kitFor} from "./stockIntelligence.js";

export const STOCK_TABLES=["stk_categories","stk_unites_mesure","stk_pieces","stk_piece_machines","stk_magasins","stk_magasin_unites",
  "stk_emplacements","stk_soldes","stk_demandes","stk_demande_lignes","stk_transferts","stk_transfert_lignes","stk_inventaires",
  "stk_inventaire_lignes","stk_mouvements","stk_parametres","stk_audit","stk_kits_pm","stk_bons","stk_bon_lignes","stk_rangements"];
// Lignes liées à une pièce, effacées avec elle.
const PIECE_CHILD_TABLES=["stk_bon_lignes","stk_demande_lignes","stk_transfert_lignes","stk_inventaire_lignes","stk_soldes","stk_mouvements","stk_kits_pm","stk_piece_machines"];
// Tables où le serveur a le droit de supprimer (les autres sont refusées par supabaseRequest, dans server.js).
const STOCK_DELETABLE=new Set([...PIECE_CHILD_TABLES,"stk_pieces","stk_demandes","stk_bons","stk_magasin_unites","stk_emplacements","stk_rangements"]);
export const stockMethods=table=>STOCK_DELETABLE.has(table)?"GET POST PATCH DELETE":"GET POST PATCH";

export const MOVE_LABELS={INITIAL:"Stock initial",ENTREE:"Entrée autorisée",SORTIE:"Sortie",RETOUR:"Retour",AJUSTEMENT:"Ajustement",
  TRANSFERT_SORTIE:"Transfert sortant",TRANSFERT_ENTREE:"Transfert entrant",CONSO_WO:"Consommation WO",CONSO_PM:"Consommation PM",
  RESERVATION:"Réservation",LIBERATION:"Libération"};
// Les anciennes lignes de réservation ne changent pas la quantité : elles ne sont plus montrées.
export const isRealMove=m=>m.type!=="RESERVATION"&&m.type!=="LIBERATION";
const SHOWN_LABELS=Object.fromEntries(Object.entries(MOVE_LABELS).filter(([type])=>isRealMove({type})));
// Origine d'une consommation : WO, PM ou autre (un bon de sortie porte le WO ou la PM de sa demande).
export const refAuto=r=>/^PCE-\d{4,}$/.test(String(r||""));
export const consoOrigine=m=>m.type==="CONSO_WO"||m.panne_id?"WO":m.type==="CONSO_PM"||m.pm_programmee_id?"PM":"Autre";
export const CONSUMPTION_TYPES=new Set(["CONSO_WO","CONSO_PM","SORTIE"]);
// Quantité consommée par un mouvement : une sortie compte en plus, un retour sur bon en moins.
export const isConsumption=m=>CONSUMPTION_TYPES.has(m.type)||m.type==="RETOUR";
export const consumedQty=m=>(m.type==="RETOUR"?-1:1)*Math.abs(Number(m.quantite)||0);
// Coût de maintenance (pièces) : quantité sortie × prix unitaire figé sur le mouvement (trigger SQL),
// à défaut le prix actuel de la pièce. Les sorties sans prix connu sont comptées à part.
export function computeCosts(pieces,moves,now=new Date(),nbMois=6,unitOf=null){
  const pm=new Map(pieces.map(p=>[p.id,p])),n=v=>Number(v)||0;
  const key=d=>d.toISOString().slice(0,7),cur=key(now),prev=key(new Date(now.getFullYear(),now.getMonth()-1,15)),year=String(now.getFullYear());
  const months=[];for(let i=nbMois-1;i>=0;i--)months.push(key(new Date(now.getFullYear(),now.getMonth()-i,15)));
  const byMonth=new Map(months.map(m=>[m,{mois:m,WO:0,PM:0,Autre:0}])),byMachine=new Map(),byPiece=new Map(),byUnit=new Map();
  let mois=0,precedent=0,annee=0,six=0,sansPrix=0;const missing=new Set();
  for(const m of moves){
    if(!isConsumption(m))continue;
    const q=consumedQty(m),p=pm.get(m.piece_id),price=m.prix_unitaire!=null?n(m.prix_unitaire):p?.prix_unitaire!=null?n(p.prix_unitaire):null;
    if(price==null){sansPrix+=q;missing.add(m.piece_id);continue;}
    const c=q*price,k=String(m.cree_le).slice(0,7);
    if(k===cur)mois+=c;if(k===prev)precedent+=c;if(k.startsWith(year))annee+=c;
    const row=byMonth.get(k);
    if(row){six+=c;row[consoOrigine(m)]+=c;
      if(m.machine_tag)byMachine.set(m.machine_tag,(byMachine.get(m.machine_tag)||0)+c);
      if(unitOf){const u=unitOf(m)||"Non affectée";byUnit.set(u,(byUnit.get(u)||0)+c);}
      const b=byPiece.get(m.piece_id)||{reference:p?.reference||"?",designation:p?.designation||"",quantite:0,cout:0};b.quantite+=q;b.cout+=c;byPiece.set(m.piece_id,b);}
  }
  const r2=v=>Math.round(v*100)/100;
  return {mois:r2(mois),precedent:r2(precedent),annee:r2(annee),six_mois:r2(six),
    evolution:precedent>0?Math.round((mois-precedent)/precedent*100):null,
    par_mois:[...byMonth.values()].map(r=>({...r,WO:r2(r.WO),PM:r2(r.PM),Autre:r2(r.Autre)})),
    par_machine:[...byMachine].map(([machine,cout])=>({machine,cout:r2(cout)})).filter(r=>r.cout>0).sort((a,b)=>b.cout-a.cout).slice(0,10),
    par_unite:[...byUnit].map(([unite,cout])=>({unite,cout:r2(cout)})).filter(r=>r.cout>0).sort((a,b)=>b.cout-a.cout),
    par_piece:[...byPiece.values()].map(b=>({...b,cout:r2(b.cout)})).filter(b=>b.quantite>0).sort((a,b)=>b.cout-a.cout).slice(0,10),
    pieces_sans_prix:missing.size,quantite_sans_prix:sansPrix,
    prix_renseignes:pieces.filter(p=>p.actif!==false&&p.prix_unitaire!=null).length,pieces_actives:pieces.filter(p=>p.actif!==false).length};
}
const MANUAL_TYPES=new Set(["INITIAL","ENTREE","AJUSTEMENT"]);
const CRITICITES=["Haute","Moyenne","Basse"];

const num=v=>{const n=Number(v);return Number.isFinite(n)?n:0;};
const txt=(v,max=300)=>String(v??"").trim().slice(0,max);
const ids=list=>[...new Set((list||[]).map(Number).filter(n=>Number.isInteger(n)&&n>0))];
const inList=list=>"in.("+list.join(",")+")";
const enc=encodeURIComponent;
const day=d=>String(d||"").slice(0,10);
export const numero=prefix=>{
  const d=new Date(),p=n=>String(n).padStart(2,"0");
  return prefix+"-"+String(d.getFullYear()).slice(2)+p(d.getMonth()+1)+p(d.getDate())+"-"+crypto.randomBytes(2).toString("hex").toUpperCase();
};

// Alertes calculées à partir des soldes et de la consommation réelle (aucune prévision inventée).
export function computeAlerts(pieces,totals,consumption,today=new Date()){
  const out=[];
  for(const p of pieces){
    if(p.actif===false)continue;
    const t=totals.get(p.id)||{physique:0,reservee:0,disponible:0};
    const dispo=t.disponible, flags=[];
    if(dispo<=0)flags.push(["rupture","Rupture de stock",3]);
    else{
      if(num(p.stock_securite)>0&&dispo<num(p.stock_securite))flags.push(["securite","Sous le stock de sécurité",2]);
      if(num(p.stock_min)>0&&dispo<num(p.stock_min))flags.push(["minimum","Sous le stock minimum",2]);
      if(num(p.point_commande)>0&&dispo<=num(p.point_commande))flags.push(["point_commande","Point de commande atteint",1]);
    }
    const c=consumption.get(p.id);
    if(c&&c.last30>=2&&c.avgMonth>0&&c.last30>2*c.avgMonth)
      flags.push(["consommation","Consommation inhabituelle ("+c.last30+" en 30 j, moyenne "+Math.round(c.avgMonth*10)/10+"/mois)",1]);
    if(!flags.length)continue;
    const critical=p.criticite==="Haute";
    for(const [code,label,level] of flags)out.push({piece_id:p.id,reference:p.reference,designation:p.designation,criticite:p.criticite,
      critique:critical,code,label,niveau:Math.min(3,level+(critical&&code!=="consommation"?1:0)),...t,
      stock_min:num(p.stock_min),stock_securite:num(p.stock_securite),point_commande:num(p.point_commande)});
  }
  return out.sort((a,b)=>b.niveau-a.niveau||Number(b.critique)-Number(a.critique)||a.reference.localeCompare(b.reference));
}

// Consommation réelle par pièce : 30 derniers jours et moyenne mensuelle des 6 mois précédents.
export function consumptionByPiece(moves,today=new Date()){
  const now=today.getTime(),d30=now-30*864e5,d210=now-210*864e5,map=new Map();
  for(const m of moves){
    if(!isConsumption(m))continue;
    const t=new Date(m.cree_le).getTime(),q=consumedQty(m);
    const c=map.get(m.piece_id)||{last30:0,prev:0,avgMonth:0};
    if(t>=d30)c.last30+=q;else if(t>=d210)c.prev+=q;
    map.set(m.piece_id,c);
  }
  for(const c of map.values()){c.last30=Math.max(0,c.last30);c.prev=Math.max(0,c.prev);c.avgMonth=c.prev/6;}
  return map;
}

export function totalsByPiece(soldes){
  const map=new Map();
  for(const s of soldes){
    const t=map.get(s.piece_id)||{physique:0,reservee:0,disponible:0};
    t.physique+=num(s.qte_physique);t.reservee+=num(s.qte_reservee);t.disponible=t.physique-t.reservee;
    map.set(s.piece_id,t);
  }
  return map;
}

export function stockErrorMessage(message,pieces=new Map(),magasins=new Map()){
  const m=String(message||"").match(/stock_insuffisant:(\d+):(\d+):(-?[\d.]+)/);
  if(m){
    const p=pieces.get(Number(m[1])),w=magasins.get(Number(m[2]));
    return "Stock insuffisant pour "+(p?p.reference+" — "+p.designation:"la pièce")+(w?" dans "+w.code:"")+" (disponible : "+Math.max(0,Number(m[3]))+").";
  }
  if(/transition_refusee/.test(message))return "Cette opération a déjà été faite ou le statut a changé. Actualisez la page.";
  return null;
}

// Unités dédiées d'une pièce : liste unites_affectees, ou ancienne colonne unite_affectee.
export const pieceUnits=p=>Array.isArray(p.unites_affectees)&&p.unites_affectees.length?p.unites_affectees:p.unite_affectee?[p.unite_affectee]:[];
// Visibilité d'une pièce pour un non-admin : unité affectée, magasin dédié dans ses magasins, ou stock présent
// dans un de ses magasins (magasins liés à ses unités dans les paramètres). Sans « withStock », une pièce
// sans affectation reste commune (ancien comportement).
export function isPieceVisible(p,units,magIds,withStock){
  const u=pieceUnits(p),m=Number(p.magasin_id)||null;
  if(withStock?.has(Number(p.id)))return true;
  if(!u.length&&!m)return !withStock;
  // 22 déc (demande de Merouane) : une pièce rangée dans un magasin n'est vue que par les unités de ce magasin.
  if(m)return magIds.has(m);
  return u.some(x=>units.has(x));
}
export function categoryCycle(cats,id,parent){
  const byId=new Map(cats.map(c=>[Number(c.id),c]));
  for(let cur=Number(parent),n=0;cur&&n<100;n++){if(cur===Number(id))return true;cur=Number(byId.get(cur)?.parent_id)||null;}
  return false;
}
const clampInt=(v,min,max,dflt)=>{const n=Math.round(Number(v));return Number.isFinite(n)?Math.min(max,Math.max(min,n)):dflt;};
const PLACE_TYPES=["Rayonnage","Armoire","Étagère","Bac","Zone au sol","Palette","Tiroir"];
// Dimensions réelles d'un emplacement : longueur, largeur et hauteur en mètres, nombre d'étagères. Vide = non renseigné ; valeur impossible = refus.
const PLACE_DIMS=[["longueur_m","La longueur",100],["largeur_m","La largeur",100],["hauteur_m","La hauteur",30]];
export function placeMeasures(b){
  const out={},vide=v=>v===null||String(v).trim()==="";
  for(const [cle,nom,max] of PLACE_DIMS){
    if(b[cle]===undefined)continue;
    const n=vide(b[cle])?null:Math.round(Number(String(b[cle]).replace(",","."))*100)/100;
    if(n!==null&&!(n>0&&n<=max))return {error:nom+" doit être comprise entre 0,01 et "+max+" mètres."};
    out[cle]=n;}
  for(const [cle,nom] of [["nb_etageres","d'étagères"],["nb_travees","de travées"]]){
    if(b[cle]===undefined)continue;
    const n=vide(b[cle])?null:Number(String(b[cle]).replace(",","."));
    if(n!==null&&!(Number.isInteger(n)&&n>=1&&n<=50))return {error:"Le nombre "+nom+" doit être un nombre entier de 1 à 50."};
    out[cle]=n;}
  // Plan à l'échelle (1 carré = 1 m) : position en mètres depuis le coin haut gauche.
  for(const [cle,ancien] of [["x_m","pos_x"],["y_m","pos_y"]]){
    if(b[cle]!==undefined){
      const n=vide(b[cle])?null:Math.round(Number(String(b[cle]).replace(",","."))*100)/100;
      if(n!==null&&!(n>=0&&n<=40))return {error:"La position sur le plan doit être comprise entre 0 et 40 mètres."};
      out[cle]=n;out[ancien]=n===null?null:Math.min(39,Math.floor(n));
    }else if(b[ancien]!==undefined)out[cle]=vide(b[ancien])?null:clampInt(b[ancien],0,39,0); // écran d'une ancienne version
  }
  if(b.orientation!==undefined)out.orientation=["H","V"].includes(b.orientation)?b.orientation:null;
  // Anciennes colonnes en cases entières, tenues à jour (arrondies).
  if(out.longueur_m&&out.largeur_m){
    const cases=v=>clampInt(v,1,40,1),v=out.orientation==="V";
    out.largeur=cases(v?out.largeur_m:out.longueur_m);out.hauteur=cases(v?out.longueur_m:out.largeur_m);}
  return {body:out};
}
export function placeBody(b){
  const out={};
  if(b.type!==undefined)out.type=PLACE_TYPES.includes(b.type)?b.type:"Rayonnage";
  if(b.pos_x!==undefined)out.pos_x=b.pos_x===null||b.pos_x===""?null:clampInt(b.pos_x,0,39,0);
  if(b.pos_y!==undefined)out.pos_y=b.pos_y===null||b.pos_y===""?null:clampInt(b.pos_y,0,39,0);
  if(b.largeur!==undefined)out.largeur=clampInt(b.largeur,1,40,1);
  if(b.hauteur!==undefined)out.hauteur=clampInt(b.hauteur,1,40,1);
  if(b.couleur!==undefined)out.couleur=/^#[0-9a-f]{6}$/i.test(String(b.couleur||""))?String(b.couleur).toLowerCase():null;
  return out;
}
// Contenu de chaque emplacement d'un magasin (pièces en stock et pièces qui y sont dédiées).
export function buildPlan(mag,soldes,pieces,operable,rangements=[]){
  const pById=new Map(pieces.map(p=>[p.id,p]));
  const cells=new Map(mag.emplacements.map(e=>[e.id,{...e,pieces:[],physique:0,alerte:false}]));
  const sansEmplacement=[];
  // Étage (1 = le plus bas) et travée (1 = à gauche, ou en haut pour un rack vertical) de chaque pièce ; vide = non précisé.
  const rang=new Map(rangements.map(x=>[x.piece_id+":"+x.emplacement_id,x]));
  const add=(empId,item)=>{const c=cells.get(empId),pos=rang.get(item.piece_id+":"+empId);if(c){c.pieces.push({...item,niveau:pos?.niveau??null,travee:pos?.travee??null});c.physique+=item.physique;if(item.bas)c.alerte=true;}else sansEmplacement.push(item);};
  const totals=new Map();for(const s of soldes){const t=totals.get(s.piece_id)||0;totals.set(s.piece_id,t+num(s.qte_physique)-num(s.qte_reservee));}
  const seen=new Set();
  for(const s of soldes){
    const p=pById.get(s.piece_id);if(!p||num(s.qte_physique)<=0)continue;
    const dispo=totals.get(p.id)||0;
    seen.add(p.id+":"+(Number(s.emplacement_id)||0));
    add(Number(s.emplacement_id)||0,{piece_id:p.id,reference:p.reference,designation:p.designation,unite:p.unite,physique:num(s.qte_physique),reservee:num(s.qte_reservee),
      bas:num(p.stock_min)>0&&dispo<num(p.stock_min),dedie:Number(p.emplacement_id)===Number(s.emplacement_id)});
  }
  for(const p of pieces){
    if(Number(p.magasin_id)!==mag.id||!p.emplacement_id||seen.has(p.id+":"+Number(p.emplacement_id)))continue;
    add(Number(p.emplacement_id),{piece_id:p.id,reference:p.reference,designation:p.designation,unite:p.unite,physique:0,reservee:0,bas:num(p.stock_min)>0,dedie:true,vide:true});
  }
  const empl=[...cells.values()];
  return {magasin:{id:mag.id,code:mag.code,nom:mag.nom,colonnes:mag.plan_colonnes||12,lignes:mag.plan_lignes||8,unites:mag.unites},operable,
    emplacements:empl.filter(e=>e.pos_x!=null&&e.pos_y!=null),non_places:empl.filter(e=>e.pos_x==null||e.pos_y==null),sans_emplacement:sansEmplacement};
}
export function locatePieces(pieces,soldes,mags){
  const mById=new Map(mags.map(m=>[m.id,m]));
  return pieces.map(p=>{
    const lieux=new Map();
    const put=(magId,empId,q)=>{const m=mById.get(Number(magId));if(!m)return;const e=m.emplacements.find(x=>x.id===Number(empId));
      const k=m.id+":"+(e?.id||0),cur=lieux.get(k)||{magasin_id:m.id,magasin:m.code,emplacement_id:e?.id||null,emplacement:e?.code||null,place:Boolean(e&&e.pos_x!=null),quantite:0};
      cur.quantite+=q;lieux.set(k,cur);};
    for(const s of soldes.filter(s=>s.piece_id===p.id&&num(s.qte_physique)>0))put(s.magasin_id,s.emplacement_id,num(s.qte_physique));
    if(p.magasin_id&&![...lieux.values()].some(l=>l.magasin_id===Number(p.magasin_id)&&(!p.emplacement_id||l.emplacement_id===Number(p.emplacement_id))))put(p.magasin_id,p.emplacement_id,0);
    return {piece_id:p.id,reference:p.reference,designation:p.designation,lieux:[...lieux.values()]};
  });
}

const CHAMPS_QUANTITE=new Set(["quantite","qte_approuvee","qte_comptee","qte_physique","qte_initiale","stock_min","quantite_par_machine"]);
// Quantités non entières d'un envoi, avec l'objet qui les porte (ligne d'un bon, formulaire de pièce…).
export function quantitesDecimales(v){
  if(Array.isArray(v))return v.flatMap(quantitesDecimales);
  if(!v||typeof v!=="object")return [];
  return Object.entries(v).flatMap(([k,x])=>CHAMPS_QUANTITE.has(k)?(x!=null&&x!==""&&!Number.isInteger(Number(String(x).replace(",",".")))?[{valeur:x,objet:v}]:[]):quantitesDecimales(x));
}
const CALC_TABLES=["stk_pieces","stk_soldes","stk_categories","stk_mouvements","stk_kits_pm","stk_magasins","stk_magasin_unites","stk_magasin_personnes","stk_piece_machines","stk_parametres","stk_demande_lignes","stk_fournisseurs","stk_taux_change","stk_bons","stk_demandes","pm_programmees","machines","effectif_unites"];
export function registerStockRoutes(app,deps){
  const {requireAuth,supabaseRequest,supabaseReadAll,permissionAllowed,isAdmin,allowedUnitsForUser,visibleMachineRows,localTimestamp,accessManager}=deps;
  const get=(table,query)=>supabaseRequest(table,{query});
  // Analyses du stock : calculées à l'ouverture du module, puis réutilisées tant qu'aucune de ces tables ne change.
  const calc=(user,name,compute)=>deps.calc?deps.calc(user,name,CALC_TABLES,compute):compute();
  const filterKey=q=>["magasin","categorie","criticite","mois"].map(k=>String(q?.[k]||"")).join(",");
  const all=(table,query)=>supabaseReadAll(table,query);
  const post=(table,body,select="*")=>supabaseRequest(table,{method:"POST",query:"?select="+select,prefer:"return=representation",body});
  const patch=(table,query,body)=>supabaseRequest(table,{method:"PATCH",query,prefer:"return=representation",body});
  const can=(user,module,action)=>permissionAllowed(user,module,action);
  const need=(module,action)=>(req,res,next)=>can(req.user,module,action)?next():res.status(403).json({error:"Action non autorisée pour le module Stock."});
  // Accès « demande de pièces seulement » (techniciens par défaut) : pas de tableaux de bord, analyses, plans ni exports.
  const demandeSeule=user=>!can(user,"stock","edit")&&!can(user,"stock_mouvements","view")&&!can(user,"stock_magasins","view");
  const consult=(req,res,next)=>!can(req.user,"stock","view")||demandeSeule(req.user)
    ?res.status(403).json({error:"Votre accès au stock se limite aux demandes de pièces."}):next();
  const sansHistorique=(user,d)=>{if(!d||!demandeSeule(user))return d;const {mouvements,...rest}=d;return {...rest,mouvements:[]};};
  const who=user=>({id:String(user.supabase_id||user.id||""),nom:[user.nom,user.prenom].filter(Boolean).join(" ").trim()||String(user.username||"")});
  const audit=(user,action,entite,entite_id,details)=>post("stk_audit",[{action,entite,entite_id:String(entite_id??""),utilisateur_id:who(user).id,utilisateur_nom:who(user).nom,details:details||null}],"id").catch(()=>{});
  const fail=(res,error,fallback,status=502)=>{
    const msg=stockErrorMessage(error?.message);
    if(msg)return res.status(409).json({error:msg});
    return res.status(status).json({error:fallback+" : "+String(error?.message||error).slice(0,300)});
  };
  async function apply(user,ops,transition=null){
    try{
      return await supabaseRequest("rpc/stk_appliquer",{method:"POST",body:{p_ops:ops,p_utilisateur:who(user),p_transition:transition}});
    }catch(error){
      if(/stock_insuffisant/.test(error.message)){
        const pIds=ids(ops.map(o=>o.piece_id)),mIds=ids(ops.map(o=>o.magasin_id));
        const [p,m]=await Promise.all([pIds.length?get("stk_pieces","?select=id,reference,designation&id="+inList(pIds)):[],mIds.length?get("stk_magasins","?select=id,code&id="+inList(mIds)):[]]).catch(()=>[[],[]]);
        const e=new Error(stockErrorMessage(error.message,new Map(p.map(x=>[x.id,x])),new Map(m.map(x=>[x.id,x])))||error.message);e.stock=true;throw e;
      }
      throw error;
    }
  }
  const sendError=(res,error,fallback)=>error?.stock?res.status(409).json({error:error.message}):fail(res,error,fallback);
  const documents=createPieceDocuments({storage:deps.storage,supabaseUrl:deps.supabaseUrl,get});
  const rates=createRateService({get,supabaseRequest});
  registerDeviseRoutes(app,{requireAuth,need,rates,supabaseRequest,who,audit,fail});
  registerFournisseurRoutes(app,{requireAuth,need,get,post,patch,supabaseRequest,who,audit,fail,isAdmin});

  async function magasinsWithUnits(){
    const [mags,links,emps,staff]=await Promise.all([get("stk_magasins","?select=*&order=code.asc"),get("stk_magasin_unites","?select=*"),get("stk_emplacements","?select=*&order=code.asc"),
      get("stk_magasin_personnes","?select=magasin_id,effectif_id,role,nom&order=created_at.asc").catch(()=>null)]);
    return mags.map(m=>{
      const people=role=>(staff||[]).filter(p=>p.magasin_id===m.id&&p.role===role).map(p=>({id:String(p.effectif_id),nom:p.nom||""}));
      // Sans la table (ancienne base) : le responsable unique de stk_magasins.
      const responsables=staff?people("responsable"):(m.responsable_id?[{id:String(m.responsable_id),nom:m.responsable_nom||""}]:[]);
      return {...m,unites:links.filter(l=>l.magasin_id===m.id).map(l=>l.unite).sort(),emplacements:emps.filter(e=>e.magasin_id===m.id),
        responsables,magasiniers:people("magasinier")};
    });
  }
  const isStaff=(m,me)=>Boolean(me)&&[...(m.responsables||[]),...(m.magasiniers||[])].some(p=>p.id===String(me));
  // Magasins sur lesquels l'utilisateur peut agir : affectation à une de ses unités, ou responsable du magasin.
  async function scope(user){
    const mags=await magasinsWithUnits();
    if(isAdmin(user))return {mags,ids:new Set(mags.map(m=>m.id))};
    const units=new Set(await allowedUnitsForUser(user)),me=who(user).id;
    return {mags,ids:new Set(mags.filter(m=>m.statut==="Actif"&&(m.responsable_id===me||isStaff(m,me)||m.unites.some(u=>units.has(u)))).map(m=>m.id))};
  }
  // Unités du stock : celles de la personne, plus celles des magasins dont elle est responsable ou magasinier.
  // Ne sert qu'au stock : pannes, machines, PM et Operating Time gardent les unités de sa fiche.
  async function stockUnits(user){
    const own=await allowedUnitsForUser(user);
    if(isAdmin(user))return own;
    const me=who(user).id;
    return [...new Set([...own,...(await magasinsWithUnits()).filter(m=>m.statut==="Actif"&&(m.responsable_id===me||isStaff(m,me))).flatMap(m=>m.unites)])].sort();
  }
  const inScope=async(user,...magIds)=>{const s=await scope(user);return magIds.every(id=>s.ids.has(Number(id)));};
  // Personnalisation : une pièce dédiée à une unité et/ou un magasin n'est vue (et demandée) que par les utilisateurs
  // de cette unité ou de ce magasin. Une pièce sans affectation est commune à tous. L'admin voit tout.
  // Chacun ne voit que le stock des magasins liés à ses unités (paramètres des magasins) ; l'admin voit tout.
  const stockIn=(soldes,ids)=>new Set(soldes.filter(x=>ids.has(Number(x.magasin_id))&&(num(x.qte_physique)>0||num(x.qte_reservee)>0)).map(x=>Number(x.piece_id)));
  async function pieceVisibility(user){
    if(isAdmin(user))return ()=>true;
    const [s,units,soldes]=await Promise.all([scope(user),stockUnits(user),get("stk_soldes","?select=piece_id,magasin_id,qte_physique,qte_reservee")]);
    const u=new Set(units),withStock=stockIn(soldes,s.ids);
    return p=>isPieceVisible(p,u,s.ids,withStock);
  }

  async function snapshot(user){
    const [pieces,soldes,cats]=await Promise.all([all("stk_pieces","?select=*&order=id.asc"),get("stk_soldes","?select=*"),get("stk_categories","?select=*&order=nom.asc")]);
    if(!user||isAdmin(user))return {pieces,soldes,cats,totals:totalsByPiece(soldes)};
    const [s,units]=await Promise.all([scope(user),stockUnits(user)]);
    const mine=soldes.filter(x=>s.ids.has(Number(x.magasin_id))),u=new Set(units),withStock=stockIn(soldes,s.ids);
    return {pieces:pieces.filter(p=>isPieceVisible(p,u,s.ids,withStock)),soldes:mine,cats,totals:totalsByPiece(mine),ids:s.ids};
  }
  const since=days=>new Date(Date.now()-days*864e5).toISOString();
  // Filtres du tableau de bord : magasin, catégorie (avec ses sous-catégories) et criticité.
  function narrow(data,q={}){
    const mag=Number(q.magasin)||null,cat=Number(q.categorie)||null,crit=["Haute","Moyenne","Basse"].includes(q.criticite)?q.criticite:null;
    if(!mag&&!cat&&!crit)return data;
    let {pieces,soldes}=data;
    if(mag){soldes=soldes.filter(x=>Number(x.magasin_id)===mag);const has=new Set(soldes.map(x=>x.piece_id));pieces=pieces.filter(p=>has.has(p.id)||Number(p.magasin_id)===mag);}
    if(cat){const ids=new Set([cat,...(data.cats||[]).filter(c=>Number(c.parent_id)===cat).map(c=>c.id)]);
      pieces=pieces.filter(p=>ids.has(Number(p.categorie_id)));}
    if(crit)pieces=pieces.filter(p=>(p.criticite||"Moyenne")===crit);
    const keep=new Set(pieces.map(p=>p.id));soldes=soldes.filter(x=>keep.has(x.piece_id));
    const out={...data,pieces,soldes,totals:totalsByPiece(soldes)};
    if(data.moves)out.moves=data.moves.filter(m=>keep.has(m.piece_id)&&(!mag||Number(m.magasin_id)===mag));
    if(data.mags&&mag)out.mags=data.mags.filter(m=>Number(m.id)===mag);
    return out;
  }

  // ---------- Contexte ----------
  // Quantités : nombre entier pour ce qui se compte (pièce, kit), virgule permise pour ce qui se mesure (mètre, litre, kg).
  // Demande de Merouane, 24 déc 2026. Les imports Excel ont leur propre contrôle.
  const LIGNES={bons:"stk_bon_lignes",transferts:"stk_transfert_lignes",inventaires:"stk_inventaire_lignes",demandes:"stk_demande_lignes"};
  async function quantitesPermises(path,decimales){
    const [,groupe,id]=path.match(/^\/([\w-]+)(?:\/(\d+))?/)||[];
    const unites=new Map(),pieceDe=new Map();
    if(LIGNES[groupe]&&id){
      const lignes=ids(decimales.map(d=>d.objet.id));
      if(lignes.length)for(const l of await get(LIGNES[groupe],"?select=id,piece_id&id="+inList(lignes)))pieceDe.set(Number(l.id),Number(l.piece_id));
    }
    const pieceId=o=>Number(o.piece_id)||(groupe==="pieces"?Number(id):pieceDe.get(Number(o.id)))||0;
    const pIds=ids(decimales.map(d=>pieceId(d.objet)));
    if(pIds.length)for(const p of await get("stk_pieces","?select=id,unite&id="+inList(pIds)))unites.set(Number(p.id),p.unite);
    return decimales.every(({valeur,objet})=>quantiteValide(valeur,groupe==="pieces"&&objet.unite?objet.unite:unites.get(pieceId(objet))));
  }
  app.use("/api/stock",(req,res,next)=>{
    const decimales=["GET","HEAD"].includes(req.method)||req.path.startsWith("/excel")?[]:quantitesDecimales(req.body);
    if(!decimales.length)return next();
    return requireAuth(req,res,async()=>{
      try{if(await quantitesPermises(req.path,decimales))return next();}catch(e){return fail(res,e,"Contrôle des quantités impossible");}
      res.status(400).json({error:"Quantité non valable : nombre entier pour une pièce ou un kit, 2 chiffres au plus après la virgule pour un mètre, un litre ou un kg."});
    });
  });
  app.get("/api/stock/context",requireAuth,need("stock","view"),async(req,res)=>{
    try{
      const [s,cats,unitsMesure,units,machines,fournisseurs]=await Promise.all([scope(req.user),get("stk_categories","?select=*&order=nom.asc"),
        get("stk_unites_mesure","?select=*&order=code.asc"),stockUnits(req.user),visibleMachineRows(req.user),
        get("stk_fournisseurs","?select=id,code,nom,origine,pays,devise,delai_jours,actif&order=nom.asc").catch(()=>[])]);
      const r={};for(const m of ["stock","stock_mouvements","stock_magasins","stock_transferts","stock_inventaire","stock_bons","stock_couts","stock_configuration"])
        r[m]=Object.fromEntries(["view","create","edit"].map(a=>[a,can(req.user,m,a)]));
      res.json({categories:cats,unites_mesure:unitsMesure,magasins:s.mags,mes_magasins:[...s.ids],unites:units,
        machines:machines.map(m=>({tag:m.tag,designation:m.designation,unite:m.unite})),fournisseurs,droits:r,
        moi:who(req.user),admin:isAdmin(req.user),types:SHOWN_LABELS});
    }catch(e){fail(res,e,"Chargement du stock impossible");}
  });

  // ---------- Catalogue ----------
  app.get("/api/stock/pieces",requireAuth,need("stock","view"),async(req,res)=>{
    try{
      const [{pieces,soldes,cats,totals},links]=await Promise.all([snapshot(req.user),all("stk_piece_machines","?select=piece_id,machine_tag,critique&order=id.asc")]);
      const catName=new Map(cats.map(c=>[c.id,c.nom])),visible=await pieceVisibility(req.user);
      const strip=priceFilter(req.user);
      res.json(pieces.filter(visible).map(p=>strip({...p,categorie:catName.get(p.categorie_id)||"",...(totals.get(p.id)||{physique:0,reservee:0,disponible:0}),
        machines:links.filter(l=>l.piece_id===p.id).map(l=>l.machine_tag),
        magasins:[...new Set(soldes.filter(s=>s.piece_id===p.id&&num(s.qte_physique)>0).map(s=>s.magasin_id))]})));
    }catch(e){fail(res,e,"Chargement du catalogue impossible");}
  });

  registerPieceDocumentRoutes(app,{requireAuth,need,get,pieceVisibility,documents});
  // Prix masqués pour qui n'a pas le droit « Prix et coûts — Voir ».
  const priceFilter=user=>{const ok=can(user,"stock_couts","view");return row=>{if(ok||!row)return row;const {prix_unitaire,prix_devise,taux_change,taux_date,devise,...rest}=row;return rest;};};
  async function pieceDetail(where,user){
    const found=await get("stk_pieces","?select=*&"+where+"&limit=1");
    const p=found[0];if(!p)return null;
    if(user&&!(await pieceVisibility(user))(p))throw Object.assign(new Error("Cette pièce est dédiée à une autre unité ou à un autre magasin."),{status:403});
    const [soldesAll,links,movesAll,cats,mags]=await Promise.all([get("stk_soldes","?select=*&piece_id=eq."+p.id),
      get("stk_piece_machines","?select=*&piece_id=eq."+p.id+"&order=machine_tag.asc"),
      get("stk_mouvements","?select=*&piece_id=eq."+p.id+"&order=cree_le.desc&limit=200"),
      get("stk_categories","?select=id,nom"),magasinsWithUnits()]);
    // Non-admin : stock et historique limités aux magasins liés à ses unités.
    const sc=user&&!isAdmin(user)?(await scope(user)).ids:null;
    const soldes=sc?soldesAll.filter(x=>sc.has(Number(x.magasin_id))):soldesAll,moves=sc?movesAll.filter(x=>sc.has(Number(x.magasin_id))):movesAll;
    const tags=links.map(l=>l.machine_tag);
    const machines=tags.length?await get("machines","?select=tag,designation,unite,marque,modele&tag=in.("+tags.map(t=>enc('"'+t.replace(/"/g,"")+'"')).join(",")+")"):[];
    const mName=new Map(machines.map(m=>[m.tag,m]));
    const byMag=new Map();
    for(const s of soldes){const t=byMag.get(s.magasin_id)||{physique:0,reservee:0};t.physique+=num(s.qte_physique);t.reservee+=num(s.qte_reservee);byMag.set(s.magasin_id,t);}
    const conso=new Map();
    for(const m of moves)if(CONSUMPTION_TYPES.has(m.type)&&m.machine_tag)conso.set(m.machine_tag,(conso.get(m.machine_tag)||0)+Math.abs(num(m.quantite)));
    return {...p,categorie:cats.find(c=>c.id===p.categorie_id)?.nom||"",...(totalsByPiece(soldes).get(p.id)||{physique:0,reservee:0,disponible:0}),
      stock:[...byMag].map(([id,t])=>{const m=mags.find(x=>x.id===id);return {magasin_id:id,code:m?.code,nom:m?.nom,...t,disponible:t.physique-t.reservee,
        emplacements:soldes.filter(s=>s.magasin_id===id&&s.emplacement_id&&num(s.qte_physique)>0).map(s=>({code:m?.emplacements.find(e=>e.id===s.emplacement_id)?.code||"?",qte:num(s.qte_physique)}))};}),
      machines:links.map(l=>({...l,designation:mName.get(l.machine_tag)?.designation||"",unite:mName.get(l.machine_tag)?.unite||"",consommation:conso.get(l.machine_tag)||0})),
      mouvements:moves.filter(isRealMove).map(priceFilter(user))};
  }
  app.get("/api/stock/pieces/:id",requireAuth,need("stock","view"),async(req,res)=>{
    try{const d=await pieceDetail("id=eq."+Number(req.params.id),req.user);d?res.json(sansHistorique(req.user,priceFilter(req.user)(d))):res.status(404).json({error:"Pièce introuvable."});}
    catch(e){e.status?res.status(e.status).json({error:e.message}):fail(res,e,"Chargement de la pièce impossible");}
  });
  // QR d'une pièce : /?p=<référence interne>
  app.get("/api/stock/scan/:ref",requireAuth,need("stock","view"),async(req,res)=>{
    try{const d=await pieceDetail("reference=eq."+enc(txt(req.params.ref,80)),req.user);d?res.json(sansHistorique(req.user,priceFilter(req.user)(d))):res.status(404).json({error:"Aucune pièce ne porte cette référence."});}
    catch(e){e.status?res.status(e.status).json({error:e.message}):fail(res,e,"Lecture du QR impossible");}
  });

  // Le formulaire ne montre plus stock max, sécurité, point de commande ni lien d'image : ces colonnes ne sont
  // modifiées que si elles sont envoyées (les valeurs déjà saisies sont conservées).
  async function pieceBody(b,user,current=null){
    const body={designation:txt(b.designation,200),description:txt(b.description,2000)||null,categorie_id:Number(b.categorie_id)||null,
      sous_categorie:txt(b.sous_categorie,120)||null,fabricant:txt(b.fabricant,120)||null,ref_fabricant:txt(b.ref_fabricant,120)||null,
      modele:txt(b.modele,120)||null,unite:txt(b.unite,40)||"Pièce",numero_serie:txt(b.numero_serie,120)||null,
      criticite:CRITICITES.includes(b.criticite)?b.criticite:"Moyenne",stock_min:Math.max(0,num(b.stock_min)),actif:b.actif!==false,
      magasin_id:Number(b.magasin_id)||null,emplacement_id:Number(b.emplacement_id)||null};
    if(b.documents!==undefined||!current)body.documents=documents.clean(b.documents);
    // N° de commande d'achat (CA), facultatif.
    if(b.numero_ca!==undefined)body.numero_ca=txt(b.numero_ca,60).toUpperCase()||null;
    // Code ERP, facultatif (colonne code_article, restée vide jusque-là).
    if(b.code_erp!==undefined)body.code_article=txt(b.code_erp,60).toUpperCase()||null;
    // Réapprovisionnement : pièce commandée, en attente de réception.
    if(b.en_commande!==undefined){body.en_commande=b.en_commande===true;if(body.en_commande&&current?.en_commande!==true)body.en_commande_le=new Date().toISOString();if(!body.en_commande)body.en_commande_le=null;}
    if(b.stock_max!==undefined)body.stock_max=b.stock_max===""||b.stock_max==null?null:Math.max(0,num(b.stock_max));
    for(const k of ["stock_securite","point_commande"])if(b[k]!==undefined)body[k]=Math.max(0,num(b[k]));
    // Origine : pièce locale ou importée, pays, fournisseur et délai d'approvisionnement.
    if(b.mode_achat!==undefined)body.mode_achat=modeAchat(b.mode_achat,b.origine??current?.origine);
    if(b.origine!==undefined){body.origine=ORIGINES.includes(b.origine)?b.origine:null;
      body.pays_origine=txt(b.pays_origine,80)||null;body.fournisseur=txt(b.fournisseur,160)||null;}
    // Fournisseur choisi dans la liste (facultatif) : le nom est recopié en texte.
    if(b.fournisseur_id!==undefined){const fid=Number(b.fournisseur_id)||null;body.fournisseur_id=fid;
      if(fid){const f=(await get("stk_fournisseurs","?select=id,nom&id=eq."+fid))[0];
        if(!f)throw Object.assign(new Error("Fournisseur introuvable."),{status:400});body.fournisseur=f.nom;}
      else if(b.origine!==undefined&&!txt(b.fournisseur))body.fournisseur=null;}
    if(b.origine!==undefined){
      const dl=b.delai_appro_jours===""||b.delai_appro_jours==null?null:Math.round(num(b.delai_appro_jours));
      if(dl!=null&&!(dl>=0&&dl<=3650))throw Object.assign(new Error("Délai d'approvisionnement invalide (jours)."),{status:400});body.delai_appro_jours=dl;}
    if(can(user,"stock_couts","edit")){
      const devise=DEVISES.includes(b.devise)?b.devise:"DZD";
      if(devise!=="DZD"&&b.prix_devise!==undefined){
        // Prix saisi en devise : converti en DA au taux du jour, puis figé (recalculé seulement si le prix ou la devise change, ou sur demande).
        const pd=b.prix_devise===""||b.prix_devise==null?null:Math.round(num(String(b.prix_devise).replace(",","."))*100)/100;
        if(pd!=null&&!(pd>=0))throw Object.assign(new Error("Prix en devise invalide."),{status:400});
        if(pd==null){Object.assign(body,{devise,prix_devise:null,prix_unitaire:null,taux_change:null,taux_date:null});}
        else{
          const same=current&&current.devise===devise&&Number(current.prix_devise)===pd&&current.taux_change!=null&&!b.reconvertir;
          const r=same?{taux:Number(current.taux_change),maj_le:current.taux_date}:await rates.tauxPour(devise);
          Object.assign(body,{devise,prix_devise:pd,taux_change:r.taux,taux_date:r.maj_le,prix_unitaire:convertir(pd,r.taux)});
        }
      }else if(b.prix_unitaire!==undefined){const v=b.prix_unitaire===""||b.prix_unitaire==null?null:Math.round(num(b.prix_unitaire)*100)/100;
        if(v!=null&&!(v>=0))throw Object.assign(new Error("Prix unitaire invalide."),{status:400});body.prix_unitaire=v;
        if(b.devise!==undefined)Object.assign(body,{devise:v==null?null:"DZD",prix_devise:null,taux_change:null,taux_date:null});}
    }
    if(b.image_url!==undefined)body.image_url=/^https?:\/\//.test(txt(b.image_url,600))?txt(b.image_url,600):null;
    if(!body.designation)throw Object.assign(new Error("Désignation obligatoire."),{status:400});
    if(body.stock_max!=null&&body.stock_max<body.stock_min)body.stock_max=null;
    const wanted=[...new Set((Array.isArray(b.unites_affectees)?b.unites_affectees:b.unite_affectee?[b.unite_affectee]:[]).map(u=>txt(u,40)).filter(Boolean))].slice(0,40);
    if(wanted.length&&!isAdmin(user)){
      // Un non-admin ajoute seulement ses unités ; celles déjà affectées par un autre sont conservées.
      const mine=new Set(await stockUnits(user)),before=new Set(current?pieceUnits(current):[]);
      if(wanted.some(u=>!mine.has(u)&&!before.has(u)))throw Object.assign(new Error("Vous ne pouvez dédier une pièce qu'à vos unités."),{status:403});
    }
    body.unites_affectees=wanted;body.unite_affectee=wanted[0]||null;
    if(!body.magasin_id)body.emplacement_id=null;
    if(body.magasin_id){
      const s=await scope(user);
      if(!s.mags.some(m=>m.id===body.magasin_id))throw Object.assign(new Error("Magasin inconnu."),{status:400});
      if(!s.ids.has(body.magasin_id))throw Object.assign(new Error("Ce magasin n'est pas affecté à vos unités."),{status:403});
      if(body.emplacement_id&&!s.mags.find(m=>m.id===body.magasin_id).emplacements.some(e=>e.id===body.emplacement_id))
        throw Object.assign(new Error("Cet emplacement n'appartient pas au magasin choisi."),{status:400});
    }
    return body;
  }
  // Code ERP facultatif : sans code, la pièce reçoit un numéro automatique PCE-0001 (QR, bons et recherche en ont besoin).
  // Ce numéro peut être remplacé plus tard par le vrai code ERP dans « Modifier la pièce ».
  const refLibre=async()=>{
    const rows=await all("stk_pieces","?select=id,reference&reference=like."+enc("PCE-*")+"&order=id.asc");
    return "PCE-"+String(rows.reduce((m,r)=>refAuto(r.reference)?Math.max(m,Number(r.reference.slice(4))):m,0)+1).padStart(4,"0");
  };
  app.post("/api/stock/pieces",requireAuth,need("stock","edit"),async(req,res)=>{
    try{
      const saisie=txt(req.body.reference,60).toUpperCase();
      let reference=saisie;
      const exists=saisie?await get("stk_pieces","?select=id&reference=eq."+enc(saisie)):[];
      if(exists.length)return res.status(409).json({error:"Cette référence interne existe déjà."});
      const body=await pieceBody(req.body,req.user),initiale=Math.max(0,num(req.body.qte_initiale));
      if(initiale>0){
        if(!body.magasin_id)return res.status(400).json({error:"Choisissez le magasin de la pièce pour enregistrer la quantité en stock."});
        if(!can(req.user,"stock_mouvements","create"))return res.status(403).json({error:"Saisir une quantité en stock demande le droit de faire des mouvements."});
      }
      let row;
      for(let essai=1;;essai++){
        if(!saisie)reference=await refLibre();
        try{row=(await post("stk_pieces",[{...body,reference,cree_par:who(req.user).nom}]))[0];break;}
        // Deux réceptions sans code au même instant : la seconde prend le numéro suivant.
        catch(e){if(saisie||essai>=4||!/duplicate|23505|409/i.test(String(e.message)))throw e;}
      }
      const tags=[...new Set((req.body.machines_compatibles||req.body.machines||[]).map(t=>txt(t,80)).filter(Boolean))];
      if(tags.length)await post("stk_piece_machines",tags.map(machine_tag=>({piece_id:row.id,machine_tag})),"id");
      let avertissement=null;
      if(initiale>0){
        try{await apply(req.user,[{type:"INITIAL",piece_id:row.id,magasin_id:body.magasin_id,emplacement_id:body.emplacement_id||0,quantite:initiale,sens:"+",
          motif:"Stock initial saisi à la création",cle:"creation:"+row.id}]);await noteMode("creation:"+row.id,body.mode_achat);}
        catch(e){avertissement="Pièce créée, mais la quantité en stock n'a pas pu être enregistrée : "+String(e.message).slice(0,200);}
      }
      audit(req.user,"piece_creee","stk_pieces",row.id,{reference,qte_initiale:initiale||undefined});
      res.status(201).json({...row,avertissement});
    }catch(e){e.status?res.status(e.status).json({error:e.message}):fail(res,e,"Création de la pièce impossible");}
  });
  app.put("/api/stock/pieces/:id",requireAuth,need("stock","edit"),async(req,res)=>{
    try{
      const current=(await get("stk_pieces","?select=id,reference,unite_affectee,unites_affectees,devise,prix_devise,taux_change,taux_date,en_commande,documents,origine&id=eq."+Number(req.params.id)))[0];
      if(!current)return res.status(404).json({error:"Pièce introuvable."});
      const body={...(await pieceBody(req.body,req.user,current)),modifie_le:new Date().toISOString()};
      const nouvelleRef=txt(req.body.reference,60).toUpperCase();
      if(nouvelleRef&&nouvelleRef!==current.reference&&refAuto(current.reference)){
        if((await get("stk_pieces","?select=id&reference=eq."+enc(nouvelleRef))).length)return res.status(409).json({error:"Cette référence interne existe déjà."});
        body.reference=nouvelleRef;
      }
      // Stock physique corrigé directement dans le formulaire : on enregistre l'écart comme ajustement tracé.
      let ops=[],magasin_id=null;
      const q=req.body.qte_physique;
      if(q!==undefined&&q!==null&&q!==""){
        const wanted=num(q);magasin_id=Number(req.body.qte_magasin_id)||body.magasin_id;
        if(!(wanted>=0))return res.status(400).json({error:"Quantité disponible invalide."});
        if(!magasin_id)return res.status(400).json({error:"Choisissez le magasin de la pièce pour corriger la quantité."});
        if(!can(req.user,"stock_mouvements","create"))return res.status(403).json({error:"Corriger la quantité en stock demande le droit de faire des mouvements."});
        if(!await inScope(req.user,magasin_id))return res.status(403).json({error:"Ce magasin n'est pas affecté à vos unités."});
        const soldes=await get("stk_soldes","?select=*&piece_id=eq."+current.id+"&magasin_id=eq."+magasin_id);
        const phys=soldes.reduce((t,s)=>t+num(s.qte_physique),0),res_=soldes.reduce((t,s)=>t+num(s.qte_reservee),0);
        if(wanted<res_)return res.status(400).json({error:"Impossible de descendre sous "+res_+" : cette quantité est réservée pour des WO, PM ou bons."});
        const diff=Math.round((wanted-phys)*1000)/1000,stamp=Date.now(),motif="Correction de la quantité depuis la fiche pièce ("+phys+" → "+wanted+")";
        if(diff>0){const emp=magasin_id===body.magasin_id&&body.emplacement_id?body.emplacement_id:(soldes.sort((a,b)=>num(b.qte_physique)-num(a.qte_physique))[0]?.emplacement_id||0);
          ops.push({type:"AJUSTEMENT",sens:"+",piece_id:current.id,magasin_id,emplacement_id:emp,quantite:diff,motif,cle:"fiche:"+current.id+":"+stamp});}
        else if(diff<0){let rest=-diff;
          for(const s of soldes.sort((a,b)=>(num(b.qte_physique)-num(b.qte_reservee))-(num(a.qte_physique)-num(a.qte_reservee)))){
            const take=Math.min(rest,Math.max(0,num(s.qte_physique)-num(s.qte_reservee)));if(take<=0)continue;
            ops.push({type:"AJUSTEMENT",sens:"-",piece_id:current.id,magasin_id,emplacement_id:s.emplacement_id||0,quantite:take,motif,cle:"fiche:"+current.id+":"+stamp+":"+(s.emplacement_id||0)});rest-=take;if(rest<=0)break;}}
      }
      const rows=await patch("stk_pieces","?id=eq."+Number(req.params.id)+"&select=*",body);
      if(!rows.length)return res.status(404).json({error:"Pièce introuvable."});
      // Équipements compatibles cochés dans le formulaire : ajout / retrait des liens, limité aux machines visibles par l'utilisateur.
      if(Array.isArray(req.body.machines_compatibles)){
        const visible=new Set((await visibleMachineRows(req.user)).map(m=>m.tag));
        const wanted=new Set(req.body.machines_compatibles.map(t=>txt(t,80)).filter(t=>visible.has(t)));
        const links=await get("stk_piece_machines","?select=id,machine_tag&piece_id=eq."+current.id);
        const have=new Set(links.map(l=>l.machine_tag));
        const add=[...wanted].filter(t=>!have.has(t)),del=links.filter(l=>visible.has(l.machine_tag)&&!wanted.has(l.machine_tag));
        if(add.length)await post("stk_piece_machines",add.map(machine_tag=>({piece_id:current.id,machine_tag})),"id");
        for(const l of del)await supabaseRequest("stk_piece_machines",{method:"DELETE",query:"?id=eq."+l.id,prefer:"return=minimal"});
      }
      let avertissement=null;
      // Fichiers retirés du formulaire : effacés aussi du stockage Supabase.
      if(body.documents){
        const kept=new Set(documents.pathsOf(body.documents)),gone=documents.pathsOf(current.documents).filter(p=>!kept.has(p));
        if(!await documents.release(gone))avertissement="Pièce modifiée, mais un fichier retiré n'a pas pu être effacé de Supabase.";
      }
      if(ops.length){try{await apply(req.user,ops);audit(req.user,"correction_quantite","stk_mouvements",current.id,{magasin_id,quantite:num(q)});
          if(ops.some(o=>o.sens==="+"))await receptionFaite(current.id);}
        catch(e){avertissement="Pièce modifiée, mais la quantité n'a pas pu être corrigée : "+String(e.message).slice(0,200);}}
      audit(req.user,"piece_modifiee","stk_pieces",req.params.id,{champs:Object.keys(body)});
      res.json({...rows[0],avertissement,quantite_corrigee:ops.length>0});
    }catch(e){e.status?res.status(e.status).json({error:e.message}):fail(res,e,"Modification de la pièce impossible");}
  });
  app.post("/api/stock/pieces/:id/machines",requireAuth,need("stock","edit"),async(req,res)=>{
    try{
      const tag=txt(req.body.machine_tag,80);
      const m=await get("machines","?select=tag&tag=eq."+enc(tag)+"&limit=1");
      if(!m.length)return res.status(400).json({error:"Machine inconnue : choisissez un équipement existant."});
      const row={piece_id:Number(req.params.id),machine_tag:tag,quantite_par_machine:num(req.body.quantite_par_machine)>0?num(req.body.quantite_par_machine):1,critique:req.body.critique===true,notes:txt(req.body.notes,300)||null};
      const out=await supabaseRequest("stk_piece_machines",{method:"POST",query:"?on_conflict=piece_id,machine_tag&select=*",prefer:"resolution=merge-duplicates,return=representation",body:[row]});
      audit(req.user,"compatibilite_ajoutee","stk_piece_machines",out[0]?.id,{piece_id:row.piece_id,machine_tag:tag});
      res.status(201).json(out[0]);
    }catch(e){fail(res,e,"Association impossible");}
  });
  app.delete("/api/stock/piece-machines/:id",requireAuth,need("stock","edit"),async(req,res)=>{
    try{
      await supabaseRequest("stk_piece_machines",{method:"DELETE",query:"?id=eq."+Number(req.params.id),prefer:"return=minimal"});
      audit(req.user,"compatibilite_retiree","stk_piece_machines",req.params.id);
      res.json({ok:true});
    }catch(e){fail(res,e,"Retrait impossible");}
  });
  // Recherche « en stock oui / non » ouverte à tout utilisateur connecté (demande de Merouane, 22 déc) :
  // pièce, magasins où elle est disponible, sans quantité ni prix.
  app.get("/api/stock/en-stock",requireAuth,async(req,res)=>{
    try{
      const q=txt(req.query.q,60);
      if(q.length<2)return res.json([]);
      const like="*"+q.replace(/[*,()]/g," ").trim()+"*";
      const or="(reference.ilike."+enc(like)+",designation.ilike."+enc(like)+",ref_fabricant.ilike."+enc(like)+",code_article.ilike."+enc(like)+")";
      const pieces=await get("stk_pieces","?select=id,reference,designation,ref_fabricant,unite&actif=is.true&or="+or+"&order=reference.asc&limit=20");
      if(!pieces.length)return res.json([]);
      const [soldes,mags]=await Promise.all([get("stk_soldes","?select=piece_id,magasin_id,qte_physique,qte_reservee&piece_id="+inList(pieces.map(p=>p.id))),get("stk_magasins","?select=id,code,nom")]);
      const mm=new Map(mags.map(m=>[m.id,m]));
      res.json(pieces.map(p=>{const here=new Map();
        for(const x of soldes)if(x.piece_id===p.id){here.set(x.magasin_id,(here.get(x.magasin_id)||0)+num(x.qte_physique)-num(x.qte_reservee));}
        const where=[...here].filter(([,v])=>v>0).map(([id])=>mm.get(id)?.code||"?").sort();
        return {reference:p.reference,designation:p.designation,ref_fabricant:p.ref_fabricant||"",en_stock:where.length>0,magasins:where};}));
    }catch(e){fail(res,e,"Recherche impossible");}
  });
  // Suppression définitive de pièces (admins seulement) : une, plusieurs ou toutes.
  // Efface aussi leurs soldes, mouvements, lignes de demandes/bons/transferts/inventaires ; les bons et demandes vidés partent avec.
  app.post("/api/stock/pieces/supprimer",requireAuth,async(req,res)=>{
    if(!isAdmin(req.user))return res.status(403).json({error:"Seuls les administrateurs peuvent supprimer des pièces."});
    try{
      const tout=req.body?.tout===true;
      const list=tout?(await all("stk_pieces","?select=id")).map(p=>p.id):ids(req.body?.ids);
      if(!list.length)return res.status(400).json({error:"Aucune pièce à supprimer."});
      const del=(table,query)=>supabaseRequest(table,{method:"DELETE",query,prefer:"return=minimal"});
      const bons=new Set(),dems=new Set(),fichiers=[];
      for(let i=0;i<list.length;i+=150){
        const chunk=inList(list.slice(i,i+150));
        const [bl,dl]=await Promise.all([get("stk_bon_lignes","?select=bon_id&piece_id="+chunk),get("stk_demande_lignes","?select=demande_id&piece_id="+chunk)]);
        bl.forEach(x=>bons.add(x.bon_id));dl.forEach(x=>dems.add(x.demande_id));
        for(const t of PIECE_CHILD_TABLES)
          await del(t,"?piece_id="+chunk);
        fichiers.push(...(await get("stk_pieces","?select=documents&id="+chunk)).flatMap(p=>documents.pathsOf(p.documents)));
        await del("stk_pieces","?id="+chunk);
      }
      // Bons et demandes qui n'ont plus aucune ligne.
      for(const [parent,child,fk,set] of [["stk_bons","stk_bon_lignes","bon_id",bons],["stk_demandes","stk_demande_lignes","demande_id",dems]]){
        const idsP=[...set];if(!idsP.length)continue;
        const left=new Set((await get(child,"?select="+fk+"&"+fk+"="+inList(idsP))).map(x=>x[fk]));
        const empty=idsP.filter(id=>!left.has(id));
        if(empty.length)await del(parent,"?id="+inList(empty));
      }
      audit(req.user,tout?"pieces_toutes_supprimees":"pieces_supprimees","stk_pieces",list.length===1?list[0]:"",{nombre:list.length});
      const fichiersEffaces=await documents.release(fichiers);
      res.json({ok:true,supprimees:list.length,avertissement:fichiersEffaces?null:"Pièces supprimées, mais certains fichiers n'ont pas pu être effacés de Supabase."});
    }catch(e){fail(res,e,"Suppression impossible");}
  });
  // Pièces compatibles avec une machine, avec disponibilité (fiche machine, scan, PM, demandes WO).
  app.get("/api/stock/machine/:tag",requireAuth,need("stock","view"),async(req,res)=>{
    try{
      const tag=txt(req.params.tag,80);
      const links=await get("stk_piece_machines","?select=*&machine_tag=eq."+enc(tag));
      const pIds=ids(links.map(l=>l.piece_id));
      const [pieces,soldes,mags,moves]=await Promise.all([pIds.length?get("stk_pieces","?select=*&id="+inList(pIds)):[],pIds.length?get("stk_soldes","?select=*&piece_id="+inList(pIds)):[],
        get("stk_magasins","?select=id,code,nom"),get("stk_mouvements","?select=piece_id,type,quantite,cree_le&machine_tag=eq."+enc(tag)+"&order=cree_le.desc&limit=500")]);
      // Hors admin : seulement le stock et les magasins des unités de l'utilisateur.
      const s0=isAdmin(req.user)?null:await scope(req.user);
      if(s0){const mine=soldes.filter(x=>s0.ids.has(Number(x.magasin_id)));soldes.length=0;soldes.push(...mine);}
      const totals=totalsByPiece(soldes),visible=await pieceVisibility(req.user);
      res.json(links.map(l=>{const p=pieces.find(x=>x.id===l.piece_id)||{};const parMag=new Map();
        for(const s of soldes.filter(s=>s.piece_id===l.piece_id)){const t=parMag.get(s.magasin_id)||0;parMag.set(s.magasin_id,t+num(s.qte_physique)-num(s.qte_reservee));}
        return {...p,lien_id:l.id,critique:l.critique||p.criticite==="Haute",quantite_par_machine:l.quantite_par_machine,...(totals.get(l.piece_id)||{physique:0,reservee:0,disponible:0}),
          magasins:[...parMag].filter(([,q])=>q>0).map(([id,q])=>({id,code:mags.find(m=>m.id===id)?.code,disponible:q})),
          consommation:moves.filter(m=>m.piece_id===l.piece_id&&CONSUMPTION_TYPES.has(m.type)).reduce((a,m)=>a+Math.abs(num(m.quantite)),0)};}).filter(p=>p.actif!==false&&visible(p)));
    }catch(e){fail(res,e,"Chargement des pièces de la machine impossible");}
  });

  // ---------- Catégories et unités ----------
  app.post("/api/stock/categories",requireAuth,need("stock_configuration","view"),need("stock","edit"),async(req,res)=>{
    try{
      const nom=txt(req.body.nom,80);if(!nom)return res.status(400).json({error:"Nom obligatoire."});
      const row=(await post("stk_categories",[{nom,parent_id:Number(req.body.parent_id)||null}]))[0];
      audit(req.user,"categorie_creee","stk_categories",row.id,{nom});res.status(201).json(row);
    }catch(e){/duplicate|23505/.test(e.message)?res.status(409).json({error:"Cette catégorie existe déjà."}):fail(res,e,"Création impossible");}
  });
  app.put("/api/stock/categories/:id",requireAuth,need("stock_configuration","view"),need("stock","edit"),async(req,res)=>{
    try{
      const id=Number(req.params.id),body={};if(req.body.nom!=null)body.nom=txt(req.body.nom,80);if(req.body.actif!=null)body.actif=req.body.actif!==false;
      if(body.nom==="")return res.status(400).json({error:"Nom obligatoire."});
      if(req.body.parent_id!==undefined){
        const parent=Number(req.body.parent_id)||null;
        if(parent){
          const cats=await get("stk_categories","?select=id,parent_id");
          if(categoryCycle(cats,id,parent))return res.status(400).json({error:"Une catégorie ne peut pas être rangée sous elle-même ou sous une de ses sous-catégories."});
        }
        body.parent_id=parent;
      }
      const old=(await get("stk_categories","?select=*&id=eq."+id))[0];
      if(!old)return res.status(404).json({error:"Catégorie introuvable."});
      const rows=await patch("stk_categories","?id=eq."+id+"&select=*",body);
      // Les pièces gardent le nom de leur sous-catégorie : on suit le renommage et le déplacement.
      if(old.parent_id&&(body.nom&&body.nom!==old.nom||body.parent_id!==undefined&&body.parent_id!==old.parent_id)){
        const upd={};if(body.nom&&body.nom!==old.nom)upd.sous_categorie=body.nom;if(body.parent_id&&body.parent_id!==old.parent_id)upd.categorie_id=body.parent_id;
        if(Object.keys(upd).length)await patch("stk_pieces","?categorie_id=eq."+old.parent_id+"&sous_categorie=eq."+enc(old.nom)+"&select=id",upd);
      }
      audit(req.user,"categorie_modifiee","stk_categories",id,body);res.json(rows[0]);
    }catch(e){/duplicate|23505/.test(e.message)?res.status(409).json({error:"Cette catégorie existe déjà."}):fail(res,e,"Modification impossible");}
  });
  app.post("/api/stock/unites-mesure",requireAuth,need("stock_configuration","view"),need("stock","edit"),async(req,res)=>{
    try{
      const code=txt(req.body.code,30);if(!code)return res.status(400).json({error:"Unité obligatoire."});
      const row=(await post("stk_unites_mesure",[{code,libelle:txt(req.body.libelle,60)||code}]))[0];res.status(201).json(row);
    }catch(e){/duplicate|23505/.test(e.message)?res.status(409).json({error:"Cette unité existe déjà."}):fail(res,e,"Création impossible");}
  });

  // ---------- Magasins (créés librement, jamais en dur) ----------
  async function saveUnits(magId,units,user){
    const allowed=new Set(await stockUnits(user));
    const wanted=[...new Set((units||[]).map(u=>txt(u,40)).filter(u=>allowed.has(u)))];
    const current=(await get("stk_magasin_unites","?select=unite&magasin_id=eq."+magId)).map(r=>r.unite);
    const add=wanted.filter(u=>!current.includes(u)),del=current.filter(u=>allowed.has(u)&&!wanted.includes(u)); // une unité hors de son périmètre n'est jamais retirée
    if(add.length)await post("stk_magasin_unites",add.map(unite=>({magasin_id:magId,unite})),"magasin_id");
    for(const u of del)await supabaseRequest("stk_magasin_unites",{method:"DELETE",query:"?magasin_id=eq."+magId+"&unite=eq."+enc(u),prefer:"return=minimal"});
    return {ajoutees:add,retirees:del};
  }
  // Responsables (plusieurs) et magasiniers (plusieurs) du magasin ; le 1er responsable reste dans stk_magasins.responsable_id (production).
  const personList=v=>{const seen=new Set();return (Array.isArray(v)?v:[]).map(p=>({id:txt(p?.id??p,60),nom:txt(p?.nom,120)}))
    .filter(p=>/^[0-9a-f-]{36}$/i.test(p.id)&&!seen.has(p.id)&&seen.add(p.id)).slice(0,30);};
  async function savePeople(magId,body,user){
    const out={};
    for(const [key,role] of [["responsables","responsable"],["magasiniers","magasinier"]]){
      if(!Array.isArray(body[key]))continue;
      const wanted=personList(body[key]);
      const current=await get("stk_magasin_personnes","?select=effectif_id&magasin_id=eq."+magId+"&role=eq."+role);
      const have=new Set(current.map(r=>String(r.effectif_id)));
      const del=[...have].filter(id=>!wanted.some(p=>p.id===id));
      if(wanted.length)await supabaseRequest("stk_magasin_personnes",{method:"POST",query:"?on_conflict=magasin_id,effectif_id,role",prefer:"resolution=merge-duplicates,return=minimal",
        body:wanted.map(p=>({magasin_id:magId,effectif_id:p.id,role,nom:p.nom||null,ajoute_par:who(user).nom}))});
      if(del.length)await supabaseRequest("stk_magasin_personnes",{method:"DELETE",query:"?magasin_id=eq."+magId+"&role=eq."+role+"&effectif_id=in.("+del.join(",")+")",prefer:"return=minimal"});
      out[key]=wanted.map(p=>p.nom||p.id);
    }
    if(Object.keys(out).length)accessManager?.clearCache?.();
    return out;
  }
  const magBody=b=>{const r=Array.isArray(b.responsables)?personList(b.responsables):null;
    if(r){b={...b,responsable_id:r[0]?.id||"",responsable_nom:r[0]?.nom||""};}
    return {nom:txt(b.nom,120),description:txt(b.description,500)||null,localisation:txt(b.localisation,200)||null,
    responsable_id:txt(b.responsable_id,60)||null,responsable_nom:txt(b.responsable_nom,120)||null,statut:b.statut==="Inactif"?"Inactif":"Actif"};};
  // Personnes actives proposées comme responsables ou magasiniers d'un magasin.
  app.get("/api/stock/magasins-personnes",requireAuth,async(req,res)=>{
    if(!can(req.user,"stock_magasins","create")&&!can(req.user,"stock_magasins","edit"))return res.status(403).json({error:"Accès refusé."});
    try{res.json(await get("effectif","?select=id,nom,prenom,fonction,service&actif=eq.true&order=nom.asc,prenom.asc"));}
    catch(e){fail(res,e,"Chargement des personnes impossible");}
  });
  app.post("/api/stock/magasins",requireAuth,need("stock_configuration","view"),need("stock_magasins","create"),async(req,res)=>{
    try{
      const code=txt(req.body.code,30).toUpperCase(),body=magBody(req.body);
      if(!code||!body.nom)return res.status(400).json({error:"Code et nom du magasin obligatoires."});
      const row=(await post("stk_magasins",[{...body,code,cree_par:who(req.user).nom}]))[0];
      const units=await saveUnits(row.id,req.body.unites,req.user),staff=await savePeople(row.id,req.body,req.user);
      audit(req.user,"magasin_cree","stk_magasins",row.id,{code,...units,...staff});res.status(201).json(row);
    }catch(e){/duplicate|23505/.test(e.message)?res.status(409).json({error:"Ce code magasin existe déjà."}):fail(res,e,"Création du magasin impossible");}
  });
  app.put("/api/stock/magasins/:id",requireAuth,need("stock_configuration","view"),need("stock_magasins","edit"),async(req,res)=>{
    try{
      const id=Number(req.params.id),body=magBody(req.body);
      if(!body.nom)return res.status(400).json({error:"Nom obligatoire."});
      const rows=await patch("stk_magasins","?id=eq."+id+"&select=*",{...body,modifie_le:new Date().toISOString()});
      if(!rows.length)return res.status(404).json({error:"Magasin introuvable."});
      const units=Array.isArray(req.body.unites)?await saveUnits(id,req.body.unites,req.user):{};
      const staff=await savePeople(id,req.body,req.user);
      audit(req.user,"magasin_modifie","stk_magasins",id,{...body,...units,...staff});res.json(rows[0]);
    }catch(e){fail(res,e,"Modification du magasin impossible");}
  });
  app.post("/api/stock/magasins/:id/emplacements",requireAuth,need("stock_magasins","create"),async(req,res)=>{
    try{
      const code=txt(req.body.code,40).toUpperCase();if(!code)return res.status(400).json({error:"Code d'emplacement obligatoire."});
      if(!await inScope(req.user,req.params.id))return res.status(403).json({error:"Magasin hors de votre périmètre."});
      const mes=placeMeasures(req.body);if(mes.error)return res.status(400).json({error:mes.error});
      const row=(await post("stk_emplacements",[{magasin_id:Number(req.params.id),code,nom:txt(req.body.nom,120)||null,...placeBody(req.body),...mes.body}]))[0];
      audit(req.user,"emplacement_cree","stk_emplacements",row.id,{code});res.status(201).json(row);
    }catch(e){/duplicate|23505/.test(e.message)?res.status(409).json({error:"Cet emplacement existe déjà dans ce magasin."}):fail(res,e,"Création impossible");}
  });
  app.put("/api/stock/emplacements/:id",requireAuth,need("stock_magasins","edit"),async(req,res)=>{
    try{
      const mes=placeMeasures(req.body);if(mes.error)return res.status(400).json({error:mes.error});
      const body={...placeBody(req.body),...mes.body};
      if(req.body.nom!==undefined)body.nom=txt(req.body.nom,120)||null;
      if(req.body.actif!==undefined)body.actif=req.body.actif!==false;
      const cible=(await get("stk_emplacements","?select=id,magasin_id&id=eq."+Number(req.params.id)+"&limit=1"))[0];
      if(cible&&!await inScope(req.user,cible.magasin_id))return res.status(403).json({error:"Magasin hors de votre périmètre."});
      const rows=await patch("stk_emplacements","?id=eq."+Number(req.params.id)+"&select=*",body);
      if(!rows.length)return res.status(404).json({error:"Emplacement introuvable."});
      audit(req.user,"emplacement_modifie","stk_emplacements",req.params.id,body);res.json(rows[0]);
    }catch(e){fail(res,e,"Modification impossible");}
  });
  // Ranger une pièce : emplacement, puis étage et travée exacts. Le total du magasin ne change pas (aucun mouvement de stock).
  // « depuis » = emplacement actuel (0 = sans emplacement) ; « vers » = le même pour préciser seulement l'étage et la travée.
  app.post("/api/stock/magasins/:id/ranger",requireAuth,need("stock_magasins","edit"),async(req,res)=>{
    try{
      const magId=Number(req.params.id),b=req.body||{},piece=Number(b.piece_id),depuis=Number(b.depuis)||0,vers=Number(b.vers);
      if(![magId,piece,vers].every(x=>Number.isInteger(x)&&x>0))return res.status(400).json({error:"Pièce ou emplacement invalide."});
      if(!await inScope(req.user,magId))return res.status(403).json({error:"Magasin hors de votre périmètre."});
      const e=(await get("stk_emplacements","?select=*&id=eq."+vers+"&magasin_id=eq."+magId+"&limit=1"))[0];
      if(!e)return res.status(404).json({error:"Emplacement introuvable."});
      const lire=v=>v===null||v===undefined||String(v).trim()===""?null:Number(v);
      const niveau=lire(b.niveau),travee=lire(b.travee),ok=(v,max)=>v===null||Number.isInteger(v)&&v>=1&&v<=max;
      if(!ok(niveau,e.nb_etageres||1))return res.status(400).json({error:"Cet étage n'existe pas dans l'emplacement "+e.code+"."});
      if(!ok(travee,e.nb_travees||1))return res.status(400).json({error:"Cette travée n'existe pas dans l'emplacement "+e.code+"."});
      const [[p],visible,soldes]=await Promise.all([get("stk_pieces","?select=*&id=eq."+piece+"&limit=1"),pieceVisibility(req.user),
        get("stk_soldes","?select=*&piece_id=eq."+piece+"&magasin_id=eq."+magId)]);
      if(!p||!visible(p))return res.status(404).json({error:"Pièce introuvable."});
      const ici=soldes.filter(x=>(Number(x.emplacement_id)||0)===depuis).reduce((n,x)=>n+num(x.qte_physique),0);
      const quantite=lire(b.quantite)??ici;
      if(depuis!==vers){
        if(!(quantite>0)||quantite>ici)return res.status(409).json({error:"Quantité à ranger impossible : "+ici+" disponible(s) à cet endroit."});
        await supabaseRequest("rpc/stk_ranger",{method:"POST",body:{p_piece:piece,p_magasin:magId,p_depuis:depuis,p_vers:vers,p_quantite:quantite}});
        if(depuis&&quantite===ici)await supabaseRequest("stk_rangements",{method:"DELETE",query:"?piece_id=eq."+piece+"&emplacement_id=eq."+depuis,prefer:"return=minimal"});
      }else if(!(ici>0)&&Number(p.emplacement_id)!==vers)return res.status(409).json({error:"Cette pièce n'est pas rangée dans l'emplacement "+e.code+"."});
      if(niveau===null&&travee===null)await supabaseRequest("stk_rangements",{method:"DELETE",query:"?piece_id=eq."+piece+"&emplacement_id=eq."+vers,prefer:"return=minimal"});
      else await supabaseRequest("stk_rangements",{method:"POST",query:"?on_conflict=piece_id,emplacement_id",prefer:"resolution=merge-duplicates,return=minimal",
        body:[{piece_id:piece,emplacement_id:vers,niveau,travee,modifie_par:who(req.user).nom,modifie_le:new Date().toISOString()}]});
      audit(req.user,"piece_rangee","stk_emplacements",vers,{reference:p.reference,emplacement:e.code,depuis,quantite:depuis===vers?null:quantite,niveau,travee});
      res.json({piece_id:piece,emplacement_id:vers,niveau,travee});
    }catch(e){fail(res,e,"Rangement impossible");}
  });
  // Suppression d'un emplacement : il est retiré des pièces qui y étaient rangées (clé étrangère ON DELETE SET NULL).
  // Refusée s'il contient encore du stock (déplacer le stock d'abord) ; l'historique des mouvements est conservé.
  app.delete("/api/stock/emplacements/:id",requireAuth,need("stock_magasins","edit"),async(req,res)=>{
    try{
      const id=Number(req.params.id);
      if(!Number.isInteger(id))return res.status(404).json({error:"Emplacement introuvable."});
      const rows=await get("stk_emplacements","?select=id,code,magasin_id&id=eq."+id+"&limit=1");
      if(!rows[0])return res.status(404).json({error:"Emplacement introuvable."});
      if(!await inScope(req.user,rows[0].magasin_id))return res.status(403).json({error:"Magasin hors de votre périmètre."});
      const soldes=await get("stk_soldes","?select=qte_physique,qte_reservee&emplacement_id=eq."+id);
      if(soldes.some(x=>num(x.qte_physique)!==0||num(x.qte_reservee)!==0))
        return res.status(409).json({error:"L'emplacement "+rows[0].code+" contient encore du stock : déplacez-le avant de supprimer l'emplacement."});
      const pieces=await get("stk_pieces","?select=id&emplacement_id=eq."+id);
      await supabaseRequest("stk_emplacements",{method:"DELETE",query:"?id=eq."+id,prefer:"return=minimal"});
      audit(req.user,"emplacement_supprime","stk_emplacements",id,{code:rows[0].code,pieces_retirees:pieces.length});
      res.json({ok:true,code:rows[0].code,pieces:pieces.length});
    }catch(e){fail(res,e,"Suppression impossible");}
  });
  // ---------- Plan 2D des magasins ----------
  app.put("/api/stock/magasins/:id/plan",requireAuth,need("stock_magasins","edit"),async(req,res)=>{
    try{
      if(!await inScope(req.user,req.params.id))return res.status(403).json({error:"Magasin hors de votre périmètre."});
      const body={plan_colonnes:clampInt(req.body.colonnes,2,40,12),plan_lignes:clampInt(req.body.lignes,2,40,8)};
      const rows=await patch("stk_magasins","?id=eq."+Number(req.params.id)+"&select=*",body);
      if(!rows.length)return res.status(404).json({error:"Magasin introuvable."});
      audit(req.user,"plan_modifie","stk_magasins",req.params.id,body);res.json(rows[0]);
    }catch(e){fail(res,e,"Modification du plan impossible");}
  });
  app.get("/api/stock/plan/:id",requireAuth,consult,async(req,res)=>{
    try{
      const id=Number(req.params.id),s=await scope(req.user),mag=s.mags.find(m=>m.id===id);
      if(!mag)return res.status(404).json({error:"Magasin introuvable."});
      const emp=mag.emplacements.map(e=>e.id);
      const [soldes,dedies,rangements]=await Promise.all([get("stk_soldes","?select=*&magasin_id=eq."+id),get("stk_pieces","?select=id&magasin_id=eq."+id),
        emp.length?get("stk_rangements","?select=piece_id,emplacement_id,niveau,travee&emplacement_id="+inList(emp)).catch(()=>[]):[]]);
      const pIds=ids([...soldes.map(x=>x.piece_id),...dedies.map(x=>x.id)]);
      const pieces=pIds.length?await get("stk_pieces","?select=id,reference,designation,unite,criticite,stock_min,unite_affectee,unites_affectees,magasin_id,emplacement_id,actif&id="+inList(pIds)):[];
      const visible=await pieceVisibility(req.user);
      res.json(buildPlan(mag,soldes,pieces.filter(visible),s.ids.has(id),rangements));
    }catch(e){fail(res,e,"Chargement du plan impossible");}
  });
  // Localiser une pièce : magasins et emplacements où elle se trouve (ou auxquels elle est dédiée).
  app.get("/api/stock/localiser",requireAuth,consult,async(req,res)=>{
    try{
      const q=txt(req.query.q,80);if(q.length<2)return res.json([]);
      const words=q.toLowerCase().split(/\s+/).filter(Boolean),visible=await pieceVisibility(req.user);
      const pieces=(await all("stk_pieces","?select=id,reference,designation,ref_fabricant,magasin_id,emplacement_id,unite_affectee,unites_affectees,actif&order=id.asc"))
        .filter(p=>visible(p)&&words.every(w=>[p.reference,p.designation,p.ref_fabricant].join(" ").toLowerCase().includes(w))).slice(0,30);
      if(!pieces.length)return res.json([]);
      const [soldes,s]=await Promise.all([get("stk_soldes","?select=*&piece_id="+inList(pieces.map(p=>p.id))),scope(req.user)]);
      res.json(locatePieces(pieces,isAdmin(req.user)?soldes:soldes.filter(x=>s.ids.has(Number(x.magasin_id))),isAdmin(req.user)?s.mags:s.mags.filter(m=>s.ids.has(m.id))));
    }catch(e){fail(res,e,"Recherche impossible");}
  });

  // ---------- Soldes et mouvements ----------
  app.get("/api/stock/soldes",requireAuth,consult,async(req,res)=>{
    try{
      const mag=Number(req.query.magasin)||null;
      const [soldes,pieces,cats]=await Promise.all([get("stk_soldes","?select=*"+(mag?"&magasin_id=eq."+mag:"")),all("stk_pieces","?select=id,reference,designation,categorie_id,unite,criticite,stock_min,stock_securite,point_commande,actif&order=id.asc"),get("stk_categories","?select=id,nom")]);
      const rows=new Map(),sc=isAdmin(req.user)?null:(await scope(req.user)).ids;
      for(const s of soldes){
        if(sc&&!sc.has(Number(s.magasin_id)))continue; // seulement les magasins de ses unités
        const k=s.piece_id+":"+s.magasin_id,r=rows.get(k)||{piece_id:s.piece_id,magasin_id:s.magasin_id,physique:0,reservee:0,emplacements:[]};
        r.physique+=num(s.qte_physique);r.reservee+=num(s.qte_reservee);
        if(s.emplacement_id&&num(s.qte_physique)>0)r.emplacements.push({emplacement_id:s.emplacement_id,qte:num(s.qte_physique)});
        rows.set(k,r);
      }
      const pm=new Map(pieces.map(p=>[p.id,p])),cm=new Map(cats.map(c=>[c.id,c.nom]));
      res.json([...rows.values()].filter(r=>pm.has(r.piece_id)).map(r=>{const p=pm.get(r.piece_id);return {...r,disponible:r.physique-r.reservee,reference:p.reference,designation:p.designation,
        unite:p.unite,criticite:p.criticite,categorie:cm.get(p.categorie_id)||"",stock_min:num(p.stock_min),actif:p.actif};}));
    }catch(e){fail(res,e,"Chargement des soldes impossible");}
  });
  app.get("/api/stock/mouvements",requireAuth,need("stock_mouvements","view"),async(req,res)=>{
    try{
      const f=[];
      if(Number(req.query.piece))f.push("piece_id=eq."+Number(req.query.piece));
      if(Number(req.query.magasin))f.push("magasin_id=eq."+Number(req.query.magasin));
      if(MOVE_LABELS[req.query.type])f.push("type=eq."+req.query.type);
      if(req.query.machine)f.push("machine_tag=eq."+enc(txt(req.query.machine,80)));
      if(/^\d{4}-\d{2}-\d{2}$/.test(req.query.du||""))f.push("cree_le=gte."+req.query.du);
      if(/^\d{4}-\d{2}-\d{2}$/.test(req.query.au||""))f.push("cree_le=lt."+new Date(new Date(req.query.au).getTime()+864e5).toISOString().slice(0,10));
      // Non-admin : seulement les mouvements des magasins liés à ses unités.
      if(!isAdmin(req.user)){const ids=[...(await scope(req.user)).ids];f.push("magasin_id=in.("+(ids.length?ids.join(","):"0")+")");}
      res.json((await get("stk_mouvements","?select=*&order=cree_le.desc&limit=1000"+(f.length?"&"+f.join("&"):""))).filter(isRealMove).map(priceFilter(req.user)));
    }catch(e){fail(res,e,"Chargement des mouvements impossible");}
  });
  // Réception : la case « En commande » se décoche toute seule.
  const receptionFaite=pid=>patch("stk_pieces","?id=eq."+Number(pid)+"&en_commande=is.true",{en_commande:false,en_commande_le:null}).catch(()=>{});
  // Mode d'achat noté sur le mouvement de réception (la fonction stk_appliquer, partagée avec la production, n'est pas modifiée).
  const noteMode=(cle,mode)=>mode&&cle?patch("stk_mouvements","?cle=eq."+enc(cle),{mode_achat:mode}).catch(()=>{}):null;
  app.post("/api/stock/mouvements",requireAuth,need("stock_mouvements","create"),async(req,res)=>{
    try{
      const b=req.body||{},type=String(b.type||"");
      if(type==="SORTIE")return res.status(400).json({error:"Les sorties passent par une demande de pièces approuvée."});
      if(type==="RETOUR")return res.status(400).json({error:"Un retour se fait toujours sur un bon de sortie."});
      if(!MANUAL_TYPES.has(type))return res.status(400).json({error:"Type de mouvement non autorisé ici."});
      const piece_id=Number(b.piece_id),magasin_id=Number(b.magasin_id),quantite=num(b.quantite);
      if(!piece_id||!magasin_id||!(quantite>0))return res.status(400).json({error:"Pièce, magasin et quantité positive obligatoires."});
      if(!await inScope(req.user,magasin_id))return res.status(403).json({error:"Ce magasin n'est pas affecté à vos unités."});
      if(type==="AJUSTEMENT"&&!can(req.user,"stock_inventaire","edit"))return res.status(403).json({error:"Les ajustements demandent le droit de valider les ajustements d'inventaire."});
      const motif=txt(b.motif,300);
      if(type==="AJUSTEMENT"&&!motif)return res.status(400).json({error:"Motif obligatoire pour ce mouvement."});
      const piece=(await get("stk_pieces","?select=id,actif,origine&id=eq."+piece_id))[0];
      if(!piece||piece.actif===false)return res.status(400).json({error:"Pièce inconnue ou inactive."});
      const op={type,piece_id,magasin_id,emplacement_id:Number(b.emplacement_id)||0,quantite,sens:b.sens==="-"?"-":"+",motif,
        machine_tag:txt(b.machine_tag,80)||null,cle:b.cle?("manuel:"+txt(b.cle,80)):null};
      const out=await apply(req.user,[op]);
      if(type==="AJUSTEMENT")audit(req.user,"ajustement","stk_mouvements",piece_id,{magasin_id,quantite,sens:op.sens,motif});
      const mode=type==="ENTREE"?modeAchat(b.mode_achat,piece.origine):null;
      if(mode){await noteMode(op.cle,mode);await patch("stk_pieces","?id=eq."+piece_id,{mode_achat:mode}).catch(()=>{});}
      if(["ENTREE","INITIAL"].includes(type)||(type==="AJUSTEMENT"&&op.sens==="+"))await receptionFaite(piece_id);
      res.status(201).json(out);
    }catch(e){sendError(res,e,"Mouvement impossible");}
  });

  // ---------- Demandes WO : demande, validation + réservation, sortie réelle, libération à la clôture ----------
  async function demandesWithLines(query){
    const ds=await get("stk_demandes","?select=*&order=cree_le.desc&limit=500"+query);
    const dIds=ids(ds.map(d=>d.id));
    const lines=dIds.length?await get("stk_demande_lignes","?select=*&demande_id="+inList(dIds)+"&order=id.asc"):[];
    return ds.map(d=>({...d,lignes:lines.filter(l=>l.demande_id===d.id)}));
  }
  app.get("/api/stock/demandes",requireAuth,need("stock","view"),async(req,res)=>{
    try{
      const f=[];if(Number(req.query.panne))f.push("panne_id=eq."+Number(req.query.panne));
      if(Number(req.query.pm))f.push("pm_programmee_id=eq."+Number(req.query.pm));
      if(["WO","PM"].includes(req.query.origine))f.push("origine=eq."+req.query.origine);
      if(req.query.statut)f.push("statut=eq."+enc(txt(req.query.statut,30)));
      let rows=await demandesWithLines(f.length?"&"+f.join("&"):"");
      // Un technicien sans droit de validation voit ses propres demandes.
      if(!can(req.user,"stock_mouvements","edit")){const me=who(req.user).id;rows=rows.filter(d=>d.demandeur_id===me);}
      res.json(rows);
    }catch(e){fail(res,e,"Chargement des demandes impossible");}
  });
  // Création d'une demande de pièces pour un WO (module Stock, panneau du WO, ou directement depuis la Saisie panne).
  async function createDemandeForPanne(user,panne,b){
    const lignes=(Array.isArray(b.lignes)?b.lignes:[]).map(l=>({piece_id:Number(l.piece_id),magasin_id:Number(l.magasin_id)||null,qte_demandee:num(l.quantite)}))
      .filter(l=>l.piece_id&&l.qte_demandee>0).slice(0,40);
    if(!lignes.length)throw Object.assign(new Error("Ajoutez au moins une pièce avec une quantité."),{status:400});
    if(!isAdmin(user)&&!(await allowedUnitsForUser(user)).includes(panne.unite))throw Object.assign(new Error("Work order hors de vos localisations."),{status:403});
    if(!isAdmin(user)){
      const visible=await pieceVisibility(user),ps=await get("stk_pieces","?select=id,reference,unite_affectee,unites_affectees,magasin_id&id="+inList(ids(lignes.map(l=>l.piece_id))));
      const bad=ps.find(p=>!visible(p));
      if(bad)throw Object.assign(new Error("La pièce "+bad.reference+" est dédiée à une autre unité ou à un autre magasin."),{status:403});
    }
    // Toujours un bon de sortie : approbation du responsable, puis sortie par le magasinier (aucune sortie directe).
    const bons=await bonsApi.createBonsForPanne(user,panne,b);
    return {mode:"demande",statut:"En attente",bons:bons.map(x=>({id:x.id,numero:x.numero})),demande:{numero:bons.map(x=>x.numero).join(", ")}};
  }
  app.post("/api/stock/demandes",requireAuth,need("stock","create"),async(req,res)=>{
    try{
      const b=req.body||{},panneId=Number(b.panne_id);
      if(!panneId)return res.status(400).json({error:"Choisissez le work order concerné."});
      const panne=(await get("pannes","?select=id,wo,machine,unite,statut&id=eq."+panneId))[0];
      if(!panne)return res.status(404).json({error:"Work order introuvable."});
      const r=await createDemandeForPanne(req.user,panne,b);
      res.status(201).json({...r.demande,...(r.bons?{id:r.bons[0]?.id,bons:r.bons}:{}),resultat:r});
    }catch(e){e.status?res.status(e.status).json({error:e.message}):sendError(res,e,"Création de la demande impossible");}
  });
  // Réservation des lignes d'une demande : magasin choisi, sinon le magasin de ses unités le mieux fourni.
  // La disponibilité partielle est gérée (mode "max" : seule la partie disponible est réservée).
  async function reserveDemande(user,d,choixLignes,reserver=true){
    const s=await scope(user);
    const choix=new Map((choixLignes||[]).map(l=>[Number(l.id),Number(l.magasin_id)]));
    const soldes=d.lignes.length?await get("stk_soldes","?select=*&piece_id="+inList(ids(d.lignes.map(l=>l.piece_id)))):[];
    const ops=[];
    for(const l of d.lignes){
      let mag=choix.get(l.id)||l.magasin_id;
      if(!mag){
        const best=new Map();for(const x of soldes.filter(x=>x.piece_id===l.piece_id&&s.ids.has(x.magasin_id)))best.set(x.magasin_id,(best.get(x.magasin_id)||0)+num(x.qte_physique)-num(x.qte_reservee));
        mag=[...best].sort((a,b)=>b[1]-a[1])[0]?.[0];
      }
      if(!mag)continue;
      if(!s.ids.has(Number(mag)))throw Object.assign(new Error("Un magasin choisi n'est pas affecté à vos unités."),{forbidden:true});
      ops.push({type:"RESERVATION",mode:"max",piece_id:l.piece_id,magasin_id:Number(mag),quantite:l.qte_demandee,demande_id:d.id,demande_ligne_id:l.id,
        panne_id:d.panne_id,wo:d.wo,machine_tag:d.machine_tag,pm_programmee_id:d.pm_programmee_id||null,cle:"dem:"+d.id+":res:"+l.id});
    }
    // Validation simple : le magasin est noté, rien n'est mis de côté ; le stock baisse à la sortie.
    if(!reserver)for(const o of ops)await patch("stk_demande_lignes","?id=eq."+o.demande_ligne_id,{magasin_id:o.magasin_id});
    const out=await apply(user,reserver?ops:[],{table:"stk_demandes",id:d.id,de:["En attente"],vers:"Validée"});
    const me=who(user);
    await patch("stk_demandes","?id=eq."+d.id,{valide_par:me.id,valide_par_nom:me.nom,date_validation:new Date().toISOString()});
    audit(user,"demande_validee","stk_demandes",d.id,{reservations:out});
    return out;
  }
  app.post("/api/stock/demandes/:id/valider",requireAuth,need("stock_mouvements","edit"),async(req,res)=>{
    try{
      const [d]=await demandesWithLines("&id=eq."+Number(req.params.id));
      if(!d)return res.status(404).json({error:"Demande introuvable."});
      if(d.statut!=="En attente")return res.status(409).json({error:"Cette demande a déjà été traitée."});
      res.json({ok:true,reservations:await reserveDemande(req.user,d,req.body?.lignes,false)});
    }catch(e){e.forbidden?res.status(403).json({error:e.message}):sendError(res,e,"Validation impossible");}
  });
  app.post("/api/stock/demandes/:id/rejeter",requireAuth,need("stock_mouvements","edit"),async(req,res)=>{
    try{
      const motif=txt(req.body?.motif,300);if(!motif)return res.status(400).json({error:"Motif de rejet obligatoire."});
      const rows=await patch("stk_demandes","?id=eq."+Number(req.params.id)+"&statut=eq."+enc("En attente")+"&select=*",{statut:"Rejetée",motif_rejet:motif,valide_par:who(req.user).id,valide_par_nom:who(req.user).nom,date_validation:new Date().toISOString()});
      if(!rows.length)return res.status(409).json({error:"Cette demande a déjà été traitée."});
      audit(req.user,"demande_rejetee","stk_demandes",req.params.id,{motif});res.json(rows[0]);
    }catch(e){fail(res,e,"Rejet impossible");}
  });
  // Ancien circuit : plus de sortie sans bon.
  app.post("/api/stock/demandes/:id/sortie",requireAuth,need("stock_mouvements","create"),(_req,res)=>
    res.status(409).json({error:"Les sorties passent par une demande de pièces approuvée."}));
  async function closeDemande(user,d,reason){
    const ops=d.lignes.filter(l=>num(l.qte_reservee)>0&&l.magasin_id).map(l=>({type:"LIBERATION",piece_id:l.piece_id,magasin_id:l.magasin_id,quantite:num(l.qte_reservee),
      demande_id:d.id,demande_ligne_id:l.id,panne_id:d.panne_id,wo:d.wo,machine_tag:d.machine_tag,motif:reason,cle:"dem:"+d.id+":liberation:"+l.id}));
    const out=await apply(user,ops,{table:"stk_demandes",id:d.id,de:["Validée","En attente"],vers:d.statut==="En attente"?"Annulée":"Clôturée"});
    await patch("stk_demandes","?id=eq."+d.id,{cloture_le:new Date().toISOString()});
    audit(user,"demande_cloturee","stk_demandes",d.id,{motif:reason,liberations:out});
    return out;
  }
  app.post("/api/stock/demandes/:id/cloturer",requireAuth,need("stock_mouvements","edit"),async(req,res)=>{
    try{
      const [d]=await demandesWithLines("&id=eq."+Number(req.params.id));
      if(!d)return res.status(404).json({error:"Demande introuvable."});
      if(!["Validée","En attente"].includes(d.statut))return res.status(409).json({error:"Cette demande est déjà clôturée."});
      res.json({ok:true,liberations:await closeDemande(req.user,d,txt(req.body?.motif,200)||"Clôture de la demande")});
    }catch(e){sendError(res,e,"Clôture impossible");}
  });
  // Appelé quand un WO passe à Clôturé : libère les quantités réservées non consommées (le WO n'est jamais fermé par le stock).
  async function releaseForPanne(user,panneId){
    const list=await demandesWithLines("&panne_id=eq."+Number(panneId)+"&statut=in.("+enc('"Validée","En attente"')+")");
    const out=[];for(const d of list)out.push(...await closeDemande(user,d,"WO clôturé : quantités non consommées libérées"));
    return out;
  }

  // WO ouverts des localisations de l'utilisateur (pour rattacher une demande de pièces).
  app.get("/api/stock/wo-ouverts",requireAuth,need("stock","create"),async(req,res)=>{
    try{
      const units=await allowedUnitsForUser(req.user);
      if(!units.length)return res.json([]);
      const rows=await get("pannes","?select=id,wo,machine,unite,probleme,date_panne,statut,technicien&unite=in.("+units.map(u=>enc('"'+u.replace(/"/g,"")+'"')).join(",")+")&order=id.desc&limit=600");
      res.json(rows.filter(r=>!isClosedPanne(r.statut)||Number(req.query.panne)===r.id));
    }catch(e){fail(res,e,"Chargement des WO impossible");}
  });

  // ---------- Transferts ----------
  async function transfertsWithLines(query){
    const ts=await get("stk_transferts","?select=*&order=cree_le.desc&limit=300"+query);
    const tIds=ids(ts.map(t=>t.id));
    const lines=tIds.length?await get("stk_transfert_lignes","?select=*&transfert_id="+inList(tIds)+"&order=id.asc"):[];
    return ts.map(t=>({...t,lignes:lines.filter(l=>l.transfert_id===t.id)}));
  }
  const oneTransfert=async id=>(await transfertsWithLines("&id=eq."+Number(id)))[0];
  app.get("/api/stock/transferts",requireAuth,need("stock_transferts","view"),async(_req,res)=>{
    try{res.json(await transfertsWithLines(""));}catch(e){fail(res,e,"Chargement des transferts impossible");}
  });
  app.post("/api/stock/transferts",requireAuth,need("stock_transferts","create"),async(req,res)=>{
    try{
      const b=req.body||{},src=Number(b.source_magasin_id),dst=Number(b.dest_magasin_id);
      if(!src||!dst||src===dst)return res.status(400).json({error:"Choisissez deux magasins différents."});
      const s=await scope(req.user);
      if(!s.ids.has(src)&&!s.ids.has(dst))return res.status(403).json({error:"Un des deux magasins doit être affecté à vos unités."});
      const lignes=(b.lignes||[]).map(l=>({piece_id:Number(l.piece_id),qte_demandee:num(l.quantite)})).filter(l=>l.piece_id&&l.qte_demandee>0).slice(0,60);
      if(!lignes.length)return res.status(400).json({error:"Ajoutez au moins une pièce."});
      const me=who(req.user);
      const t=(await post("stk_transferts",[{numero:numero("TRF"),source_magasin_id:src,dest_magasin_id:dst,statut:b.soumettre?"En attente de validation":"Brouillon",
        demandeur_id:me.id,demandeur_nom:me.nom,notes:txt(b.notes,500)||null}]))[0];
      await post("stk_transfert_lignes",lignes.map(l=>({...l,transfert_id:t.id,qte_expediee:0,qte_recue:0})),"id");
      audit(req.user,"transfert_cree","stk_transferts",t.id,{src,dst,lignes:lignes.length});
      res.status(201).json(t);
    }catch(e){fail(res,e,"Création du transfert impossible");}
  });
  const simpleStep=(path,module,action,from,to,extra,check)=>app.post("/api/stock/transferts/:id/"+path,requireAuth,need(module,action),async(req,res)=>{
    try{
      const t=await oneTransfert(req.params.id);if(!t)return res.status(404).json({error:"Transfert introuvable."});
      if(check){const msg=await check(req.user,t);if(msg)return res.status(403).json({error:msg});}
      const rows=await patch("stk_transferts","?id=eq."+t.id+"&statut=in.("+from.map(x=>'"'+x+'"').map(enc).join(",")+")&select=*",{statut:to,...extra(req.user)});
      if(!rows.length)return res.status(409).json({error:"Le statut du transfert a changé. Actualisez la page."});
      audit(req.user,"transfert_"+path,"stk_transferts",t.id,{de:t.statut,vers:to});res.json(rows[0]);
    }catch(e){fail(res,e,"Opération impossible");}
  });
  simpleStep("soumettre","stock_transferts","create",["Brouillon"],"En attente de validation",()=>({}));
  simpleStep("approuver","stock_transferts","edit",["En attente de validation"],"Approuvé",u=>({valideur_id:who(u).id,valideur_nom:who(u).nom,date_validation:new Date().toISOString()}),
    async(u,t)=>await inScope(u,t.source_magasin_id)?null:"Seul un responsable du magasin source peut approuver.");
  simpleStep("annuler","stock_transferts","create",["Brouillon","En attente de validation","Approuvé"],"Annulé",()=>({}));
  app.post("/api/stock/transferts/:id/expedier",requireAuth,need("stock_transferts","edit"),async(req,res)=>{
    try{
      const t=await oneTransfert(req.params.id);if(!t)return res.status(404).json({error:"Transfert introuvable."});
      if(!await inScope(req.user,t.source_magasin_id))return res.status(403).json({error:"Le magasin source n'est pas affecté à vos unités."});
      const q=new Map((req.body?.lignes||[]).map(l=>[Number(l.id),num(l.quantite)]));
      const ops=t.lignes.map(l=>({type:"TRANSFERT_SORTIE",piece_id:l.piece_id,magasin_id:t.source_magasin_id,quantite:Math.min(q.has(l.id)?q.get(l.id):l.qte_demandee,l.qte_demandee),
        transfert_id:t.id,transfert_ligne_id:l.id,motif:"Transfert "+t.numero,cle:"trf:"+t.id+":exp:"+l.id})).filter(o=>o.quantite>0);
      if(!ops.length)return res.status(400).json({error:"Aucune quantité à expédier."});
      const out=await apply(req.user,ops,{table:"stk_transferts",id:t.id,de:["Approuvé"],vers:"En transit"});
      await patch("stk_transferts","?id=eq."+t.id,{expedie_par:who(req.user).nom,date_expedition:new Date().toISOString()});
      audit(req.user,"transfert_expedie","stk_transferts",t.id,{mouvements:out.length});res.json({ok:true,mouvements:out});
    }catch(e){sendError(res,e,"Expédition impossible");}
  });
  app.post("/api/stock/transferts/:id/recevoir",requireAuth,need("stock_transferts","edit"),async(req,res)=>{
    try{
      const t=await oneTransfert(req.params.id);if(!t)return res.status(404).json({error:"Transfert introuvable."});
      if(!await inScope(req.user,t.dest_magasin_id))return res.status(403).json({error:"Le magasin destination n'est pas affecté à vos unités."});
      if(!["En transit","Partiellement reçu"].includes(t.statut))return res.status(409).json({error:"Ce transfert n'est pas en transit."});
      const token=txt(req.body?.cle,60)||crypto.randomUUID(),input=new Map((req.body?.lignes||[]).map(l=>[Number(l.id),l]));
      const ops=[];
      for(const l of t.lignes){
        const x=input.get(l.id);if(!x)continue;
        const reste=arrondi(num(l.qte_expediee)-num(l.qte_recue)),q=Math.min(num(x.quantite),reste);
        if(q>0)ops.push({type:"TRANSFERT_ENTREE",piece_id:l.piece_id,magasin_id:t.dest_magasin_id,emplacement_id:Number(x.emplacement_id)||0,quantite:q,
          transfert_id:t.id,transfert_ligne_id:l.id,motif:"Réception "+t.numero,cle:"trf:"+t.id+":rec:"+l.id+":"+token});
        if(txt(x.ecart_motif))await patch("stk_transfert_lignes","?id=eq."+l.id,{ecart_motif:txt(x.ecart_motif,300)});
      }
      // Statut final : reçu si tout l'expédié est arrivé, sinon partiellement reçu (écarts tracés).
      const after=t.lignes.map(l=>({...l,qte_recue:num(l.qte_recue)+(ops.find(o=>o.transfert_ligne_id===l.id)?.quantite||0)}));
      const complete=after.every(l=>arrondi(l.qte_recue)>=num(l.qte_expediee))||req.body?.solder===true;
      const out=await apply(req.user,ops,{table:"stk_transferts",id:t.id,de:["En transit","Partiellement reçu"],vers:complete?"Reçu":"Partiellement reçu"});
      await patch("stk_transferts","?id=eq."+t.id,{recu_par:who(req.user).nom,date_reception:new Date().toISOString()});
      audit(req.user,"transfert_recu","stk_transferts",t.id,{complet:complete,ecarts:after.filter(l=>l.qte_recue!==num(l.qte_expediee)).map(l=>({ligne:l.id,expedie:l.qte_expediee,recu:l.qte_recue}))});
      res.json({ok:true,statut:complete?"Reçu":"Partiellement reçu",mouvements:out});
    }catch(e){sendError(res,e,"Réception impossible");}
  });

  // ---------- Inventaire physique ----------
  async function inventaire(id){
    const inv=(await get("stk_inventaires","?select=*&id=eq."+Number(id)))[0];if(!inv)return null;
    const lignes=await get("stk_inventaire_lignes","?select=*&inventaire_id=eq."+inv.id+"&order=id.asc");
    const pIds=ids(lignes.map(l=>l.piece_id));
    const pieces=pIds.length?await get("stk_pieces","?select=id,reference,designation,unite&id="+inList(pIds)):[];
    return {...inv,lignes:lignes.map(l=>({...l,...(({reference,designation,unite})=>({reference,designation,unite}))(pieces.find(p=>p.id===l.piece_id)||{}),
      ecart:l.qte_comptee==null?null:arrondi(num(l.qte_comptee)-num(l.qte_theorique))}))};
  }
  app.get("/api/stock/inventaires",requireAuth,need("stock_inventaire","view"),async(_req,res)=>{
    try{res.json(await get("stk_inventaires","?select=*&order=cree_le.desc&limit=200"));}catch(e){fail(res,e,"Chargement des inventaires impossible");}
  });
  app.get("/api/stock/inventaires/:id",requireAuth,need("stock_inventaire","view"),async(req,res)=>{
    try{const inv=await inventaire(req.params.id);inv?res.json(inv):res.status(404).json({error:"Inventaire introuvable."});}catch(e){fail(res,e,"Chargement impossible");}
  });
  app.post("/api/stock/inventaires",requireAuth,need("stock_inventaire","create"),async(req,res)=>{
    try{
      const b=req.body||{},mag=Number(b.magasin_id);
      if(!mag)return res.status(400).json({error:"Choisissez le magasin."});
      if(!await inScope(req.user,mag))return res.status(403).json({error:"Ce magasin n'est pas affecté à vos unités."});
      const emp=Number(b.emplacement_id)||null,cat=Number(b.categorie_id)||null,piece=Number(b.piece_id)||null;
      const [soldes,pieces]=await Promise.all([get("stk_soldes","?select=*&magasin_id=eq."+mag),all("stk_pieces","?select=id,categorie_id,actif&order=id.asc")]);
      const keep=p=>p.actif!==false&&(!cat||p.categorie_id===cat)&&(!piece||p.id===piece);
      const pm=new Map(pieces.map(p=>[p.id,p]));
      const lines=new Map();
      for(const s of soldes){const p=pm.get(s.piece_id);if(!p||!keep(p))continue;if(emp&&s.emplacement_id!==emp)continue;
        lines.set(s.piece_id+":"+s.emplacement_id,{piece_id:s.piece_id,emplacement_id:s.emplacement_id,qte_theorique:num(s.qte_physique)});}
      // Pièces du périmètre jamais stockées ici : comptées à 0 pour détecter les oublis (catégorie ou pièce ciblée).
      if(cat||piece)for(const p of pieces.filter(keep))if(![...lines.values()].some(l=>l.piece_id===p.id))lines.set(p.id+":"+(emp||0),{piece_id:p.id,emplacement_id:emp||0,qte_theorique:0});
      if(!lines.size)return res.status(400).json({error:"Aucune pièce dans ce périmètre."});
      const me=who(req.user);
      const inv=(await post("stk_inventaires",[{numero:numero("INV"),magasin_id:mag,emplacement_id:emp,categorie_id:cat,piece_id:piece,statut:"En cours",
        responsable_id:me.id,responsable_nom:me.nom,notes:txt(b.notes,500)||null}]))[0];
      await post("stk_inventaire_lignes",[...lines.values()].map(l=>({...l,inventaire_id:inv.id})),"id");
      audit(req.user,"inventaire_cree","stk_inventaires",inv.id,{magasin_id:mag,lignes:lines.size});
      res.status(201).json(inv);
    }catch(e){fail(res,e,"Création de l'inventaire impossible");}
  });
  app.post("/api/stock/inventaires/:id/comptage",requireAuth,need("stock_inventaire","create"),async(req,res)=>{
    try{
      const inv=await inventaire(req.params.id);if(!inv)return res.status(404).json({error:"Inventaire introuvable."});
      if(!["En cours","Brouillon"].includes(inv.statut))return res.status(409).json({error:"Cet inventaire n'est plus modifiable."});
      if(!await inScope(req.user,inv.magasin_id))return res.status(403).json({error:"Ce magasin n'est pas affecté à vos unités."});
      for(const x of (req.body?.lignes||[]).slice(0,2000)){
        const l=inv.lignes.find(l=>l.id===Number(x.id));if(!l)continue;
        const v=x.qte_comptee===""||x.qte_comptee==null?null:Math.max(0,num(x.qte_comptee));
        await patch("stk_inventaire_lignes","?id=eq."+l.id,{qte_comptee:v,motif:txt(x.motif,300)||null});
      }
      const statut=req.body?.soumettre?"En attente de validation":"En cours";
      if(req.body?.soumettre){
        const fresh=await inventaire(inv.id);
        if(fresh.lignes.some(l=>l.qte_comptee==null))return res.status(400).json({error:"Toutes les lignes doivent être comptées avant l'envoi en validation."});
        if(fresh.lignes.some(l=>l.ecart&&!l.motif))return res.status(400).json({error:"Indiquez un motif pour chaque écart."});
      }
      await patch("stk_inventaires","?id=eq."+inv.id,{statut});
      res.json(await inventaire(inv.id));
    }catch(e){fail(res,e,"Enregistrement du comptage impossible");}
  });
  // Validation : les écarts deviennent des ajustements (stock compté - stock actuel, au moment de la validation).
  app.post("/api/stock/inventaires/:id/valider",requireAuth,need("stock_inventaire","edit"),async(req,res)=>{
    try{
      const inv=await inventaire(req.params.id);if(!inv)return res.status(404).json({error:"Inventaire introuvable."});
      if(inv.statut!=="En attente de validation")return res.status(409).json({error:"Cet inventaire n'est pas en attente de validation."});
      if(!await inScope(req.user,inv.magasin_id))return res.status(403).json({error:"Ce magasin n'est pas affecté à vos unités."});
      const soldes=await get("stk_soldes","?select=*&magasin_id=eq."+inv.magasin_id);
      const ops=[];
      for(const l of inv.lignes){
        const cur=num(soldes.find(s=>s.piece_id===l.piece_id&&s.emplacement_id===l.emplacement_id)?.qte_physique);
        const diff=num(l.qte_comptee)-cur;if(!diff)continue;
        ops.push({type:"AJUSTEMENT",sens:diff>0?"+":"-",piece_id:l.piece_id,magasin_id:inv.magasin_id,emplacement_id:l.emplacement_id,quantite:Math.abs(diff),
          inventaire_id:inv.id,motif:"Inventaire "+inv.numero+(l.motif?" : "+l.motif:""),cle:"inv:"+inv.id+":"+l.id});
      }
      const out=await apply(req.user,ops,{table:"stk_inventaires",id:inv.id,de:["En attente de validation"],vers:"Validé"});
      const me=who(req.user);
      await patch("stk_inventaires","?id=eq."+inv.id,{valide_par:me.id,valide_par_nom:me.nom,date_validation:new Date().toISOString()});
      audit(req.user,"inventaire_valide","stk_inventaires",inv.id,{ajustements:ops.length});
      res.json({ok:true,ajustements:out});
    }catch(e){sendError(res,e,"Validation impossible");}
  });
  for(const [path,from,to,module,action] of [["cloturer",["Validé"],"Clôturé","stock_inventaire","edit"],["annuler",["Brouillon","En cours","En attente de validation"],"Annulé","stock_inventaire","create"],
    ["rouvrir",["En attente de validation"],"En cours","stock_inventaire","edit"]])
    app.post("/api/stock/inventaires/:id/"+path,requireAuth,need(module,action),async(req,res)=>{
      try{
        const rows=await patch("stk_inventaires","?id=eq."+Number(req.params.id)+"&statut=in.("+from.map(x=>enc('"'+x+'"')).join(",")+")&select=*",{statut:to,...(to==="Clôturé"?{cloture_le:new Date().toISOString()}:{})});
        if(!rows.length)return res.status(409).json({error:"Le statut de l'inventaire a changé. Actualisez la page."});
        audit(req.user,"inventaire_"+path,"stk_inventaires",req.params.id);res.json(rows[0]);
      }catch(e){fail(res,e,"Opération impossible");}
    });

  // ---------- Alertes, vue d'ensemble (Accueil), rapports ----------
  async function overview(user){
    const [{pieces,soldes,cats,totals,ids:scopeIds},mags,moves,links]=await Promise.all([snapshot(user),get("stk_magasins","?select=id,code,nom,statut"),
      all("stk_mouvements","?select=id,reference,type,piece_id,magasin_id,quantite,variation_reservee,machine_tag,panne_id,pm_programmee_id,cree_le,utilisateur_nom,prix_unitaire&cree_le=gte."+since(400)+"&order=id.asc"),
      all("stk_piece_machines","?select=piece_id,machine_tag,critique&order=id.asc")]);
    if(!scopeIds)return {pieces,soldes,cats,totals,mags,moves,links};
    const vis=new Set(pieces.map(p=>p.id));
    return {pieces,soldes,cats,totals,links,mags:mags.filter(m=>scopeIds.has(Number(m.id))),
      moves:moves.filter(m=>scopeIds.has(Number(m.magasin_id))&&vis.has(m.piece_id))};
  }
  function buildOverview({pieces,soldes,cats,totals,mags,moves},nbMois=6,unitOf=null){
    const active=pieces.filter(p=>p.actif!==false),pm=new Map(pieces.map(p=>[p.id,p]));
    const alerts=computeAlerts(active,totals,consumptionByPiece(moves));
    let physique=0,reservee=0;for(const p of active){const t=totals.get(p.id);if(t){physique+=t.physique;reservee+=t.reservee;}}
    const cat=new Map(cats.map(c=>[c.id,c.nom])),byCat=new Map(),byMag=new Map();
    for(const s of soldes){const p=pm.get(s.piece_id);if(!p||p.actif===false)continue;
      const c=cat.get(p.categorie_id)||"Sans catégorie";byCat.set(c,(byCat.get(c)||0)+num(s.qte_physique));
      byMag.set(s.magasin_id,(byMag.get(s.magasin_id)||0)+num(s.qte_physique));}
    const months=[];const now=new Date();for(let i=nbMois-1;i>=0;i--){const d=new Date(now.getFullYear(),now.getMonth()-i,1);months.push(d.toISOString().slice(0,7));}
    const conso=new Map(months.map(m=>[m,{mois:m,WO:0,PM:0,Autre:0}])),byMachine=new Map(),daily=new Map();
    for(let i=29;i>=0;i--){const d=new Date(Date.now()-i*864e5).toISOString().slice(0,10);daily.set(d,{jour:d,entrees:0,sorties:0});}
    for(const m of moves){
      const q=Math.abs(num(m.quantite)),k=String(m.cree_le).slice(0,7),d=day(m.cree_le);
      if(isConsumption(m)&&conso.has(k)){const c=conso.get(k),net=consumedQty(m);c[consoOrigine(m)]+=net;
        if(m.machine_tag)byMachine.set(m.machine_tag,(byMachine.get(m.machine_tag)||0)+net);}
      const dd=daily.get(d);if(dd&&num(m.quantite)){num(m.quantite)>0?dd.entrees+=q:dd.sorties+=q;}
    }
    const crit=["Haute","Moyenne","Basse"].map(c=>{const list=active.filter(p=>p.criticite===c);const out=list.filter(p=>(totals.get(p.id)?.disponible||0)<=0).length;
      const low=new Set(alerts.filter(a=>a.criticite===c&&a.code!=="rupture"&&a.code!=="consommation").map(a=>a.piece_id)).size;
      return {criticite:c,total:list.length,rupture:out,bas:low,ok:Math.max(0,list.length-out-low)};});
    return {
      kpis:{pieces:active.length,magasins:mags.filter(m=>m.statut==="Actif").length,quantite:physique,disponible:physique-reservee,reservee,
        critiques:active.filter(p=>p.criticite==="Haute").length,
        stock_bas:new Set(alerts.filter(a=>["securite","minimum","point_commande"].includes(a.code)).map(a=>a.piece_id)).size,
        ruptures:alerts.filter(a=>a.code==="rupture").length,alertes:alerts.length},
      par_categorie:[...byCat].map(([categorie,quantite])=>({categorie,quantite})).sort((a,b)=>b.quantite-a.quantite),
      par_magasin:[...byMag].map(([id,quantite])=>({magasin:mags.find(m=>m.id===id)?.code||"?",quantite})).sort((a,b)=>b.quantite-a.quantite),
      consommation:[...conso.values()],
      par_machine:[...byMachine].map(([machine,quantite])=>({machine,quantite})).filter(r=>r.quantite>0).sort((a,b)=>b.quantite-a.quantite).slice(0,10),
      historique:[...daily.values()],
      criticite:crit,
      alertes:alerts.slice(0,8),
      couts:computeCosts(pieces,moves,new Date(),nbMois,unitOf),periode_mois:nbMois,
      // Répartition Locale / Importée : nombre de pièces actives et valeur du stock physique (prix connu).
      origines:["Locale","Importée",""].map(o=>{const list=active.filter(p=>(p.origine||"")===o);
        return {origine:o||"Non précisée",pieces:list.length,quantite:list.reduce((t,p)=>t+num(totals.get(p.id)?.physique),0),
          valeur:Math.round(list.reduce((t,p)=>t+num(totals.get(p.id)?.physique)*num(p.prix_unitaire),0))};}),
      recents:moves.filter(isRealMove).slice(-8).reverse().map(m=>({...m,reference_piece:pm.get(m.piece_id)?.reference,designation:pm.get(m.piece_id)?.designation,
        magasin:mags.find(x=>x.id===m.magasin_id)?.code,libelle:MOVE_LABELS[m.type]}))
    };
  }
  app.get("/api/stock/overview",requireAuth,consult,async(req,res)=>{
    try{res.json(await calc(req.user,"overview|"+filterKey(req.query),async()=>{
      const mois=[3,6,12].includes(Number(req.query.mois))?Number(req.query.mois):6;
      const data=narrow(await overview(req.user),req.query);
      const machUnit=new Map((await visibleMachineRows(req.user).catch(()=>[])).map(m=>[m.tag,m.unite]));
      const magUnit=new Map((await magasinsWithUnits().catch(()=>[])).map(m=>[m.id,(m.unites||[])[0]]));
      const unitOf=m=>machUnit.get(m.machine_tag)||magUnit.get(m.magasin_id)||null;
      const o=buildOverview(data,mois,unitOf);
      if(!can(req.user,"stock_couts","view")){o.couts=null;o.origines=o.origines.map(({valeur,...r})=>r);}return o;}));}catch(e){fail(res,e,"Vue d'ensemble du stock indisponible");}
  });
  app.get("/api/stock/couts",requireAuth,need("stock_couts","view"),async(req,res)=>{
    try{const o=await overview(req.user);res.json(computeCosts(o.pieces,o.moves));}catch(e){fail(res,e,"Coûts indisponibles");}
  });
  app.get("/api/stock/alertes",requireAuth,consult,async(_req,res)=>{
    try{
      const [o,x]=await Promise.all([overview(_req.user),intelligence(_req.user)]);
      const base=computeAlerts(o.pieces,o.totals,consumptionByPiece(o.moves));
      // Alertes de l'analyse : besoins PM non couverts, rupture prévue sous 15 jours, surstock, pièces dormantes.
      const extra=[];
      for(const r of x.rows){
        const common={piece_id:r.piece_id,reference:r.reference,designation:r.designation,criticite:r.criticite,critique:r.criticite==="Haute",physique:r.physique,reservee:r.reservee,disponible:r.disponible,
          stock_min:r.stock_min,stock_securite:r.stock_securite,point_commande:r.point_commande};
        // Besoins PM non couverts : retirés des alertes à la demande de Merouane (22 déc).
        if(r.disponible>0&&r.couverture_jours!=null&&r.couverture_jours<15)extra.push({...common,code:"rupture_prevue",label:"Rupture estimée vers le "+r.date_rupture.split("-").reverse().join("/")+" ("+r.couverture_jours+" j de couverture)",niveau:2});
        if(r.surstock)extra.push({...common,code:"surstock",label:"Au-dessus du stock maximum ("+r.stock_max+")",niveau:1});
        if(r.dormant)extra.push({...common,code:"dormant",label:"Aucune sortie depuis plus de "+x.settings.jours_dormant+" jours",niveau:1});
      }
      res.json([...base,...extra].sort((a,b)=>b.niveau-a.niveau||Number(b.critique)-Number(a.critique)||a.reference.localeCompare(b.reference)));
    }catch(e){fail(res,e,"Calcul des alertes impossible");}
  });

  async function report(type,query,user){
    const o=await overview(user),pm=new Map(o.pieces.map(p=>[p.id,p])),cat=new Map(o.cats.map(c=>[c.id,c.nom])),mag=new Map(o.mags.map(m=>[m.id,m]));
    const fromD=/^\d{4}-\d{2}-\d{2}$/.test(query.du||"")?query.du:since(90).slice(0,10),toD=/^\d{4}-\d{2}-\d{2}$/.test(query.au||"")?query.au:new Date().toISOString().slice(0,10);
    const inRange=m=>day(m.cree_le)>=fromD&&day(m.cree_le)<=toD;
    const P=id=>pm.get(id)||{};
    if(type==="magasin"){
      const rows=[];for(const s of o.soldes){const p=P(s.piece_id);if(!p.id)continue;rows.push([mag.get(s.magasin_id)?.code,p.reference,p.designation,cat.get(p.categorie_id)||"",num(s.qte_physique)-num(s.qte_reservee),p.unite]);}
      return {titre:"Stock par magasin",colonnes:["Magasin","Référence","Désignation","Catégorie","Disponible","Unité"],lignes:rows.sort((a,b)=>String(a[0]).localeCompare(b[0])||String(a[1]).localeCompare(b[1]))};
    }
    if(type==="categorie"){
      const rows=o.pieces.filter(p=>p.actif!==false).map(p=>{const t=o.totals.get(p.id)||{physique:0,reservee:0,disponible:0};return [cat.get(p.categorie_id)||"Sans catégorie",p.reference,p.designation,t.disponible,p.stock_min,({Haute:"A",Moyenne:"B",Basse:"C"})[p.criticite]||p.criticite];});
      return {titre:"Stock par catégorie",colonnes:["Catégorie","Référence","Désignation","Disponible","Stock min","Criticité"],lignes:rows.sort((a,b)=>a[0].localeCompare(b[0]))};
    }
    if(type==="equipement"){
      const rows=o.links.map(l=>{const p=P(l.piece_id),t=o.totals.get(l.piece_id)||{disponible:0};return [l.machine_tag,p.reference,p.designation,l.critique||p.criticite==="Haute"?"Oui":"Non",t.disponible,
        o.moves.filter(m=>m.piece_id===l.piece_id&&m.machine_tag===l.machine_tag&&isConsumption(m)&&inRange(m)).reduce((a,m)=>a+consumedQty(m),0)];});
      return {titre:"Stock par équipement",colonnes:["Machine","Référence","Désignation","Critique","Disponible","Consommé sur la période"],lignes:rows.sort((a,b)=>String(a[0]).localeCompare(b[0]))};
    }
    if(type==="unite"){
      const links=await get("stk_magasin_unites","?select=*");const rows=[];
      for(const l of links)for(const s of o.soldes.filter(s=>s.magasin_id===l.magasin_id&&num(s.qte_physique)>0)){const p=P(s.piece_id);rows.push([l.unite,mag.get(s.magasin_id)?.code,p.reference,p.designation,num(s.qte_physique)-num(s.qte_reservee)]);}
      return {titre:"Stock par unité (via les magasins affectés)",colonnes:["Unité","Magasin","Référence","Désignation","Disponible"],lignes:rows.sort((a,b)=>a[0].localeCompare(b[0]))};
    }
    if(["consommation","wo","pm","mouvements"].includes(type)){
      const moves=await all("stk_mouvements","?select=*&cree_le=gte."+fromD+"&cree_le=lt."+new Date(new Date(toD).getTime()+864e5).toISOString().slice(0,10)+"&order=id.asc");
      const keep=type==="wo"||type==="pm"?m=>isConsumption(m)&&consoOrigine(m)===type.toUpperCase():type==="consommation"?isConsumption:isRealMove;
      return {titre:{consommation:"Consommation de pièces",wo:"Consommation WO",pm:"Consommation PM",mouvements:"Mouvements de stock"}[type]+" du "+fromD+" au "+toD,
        colonnes:["Date","Type","Référence mvt","Pièce","Désignation","Magasin","Quantité","Prix unitaire (DA)","Coût (DA)","Machine","WO","PM","Utilisateur","Motif"],
        lignes:moves.filter(keep).map(m=>{const pu=m.prix_unitaire!=null?num(m.prix_unitaire):P(m.piece_id).prix_unitaire!=null?num(P(m.piece_id).prix_unitaire):null;
          const q=m.type==="RESERVATION"||m.type==="LIBERATION"?num(m.variation_reservee):num(m.quantite);
          return [String(m.cree_le).slice(0,16).replace("T"," "),MOVE_LABELS[m.type],m.reference,P(m.piece_id).reference,P(m.piece_id).designation,mag.get(m.magasin_id)?.code,
          q,pu??"",pu!=null&&isConsumption(m)?Math.round(consumedQty(m)*pu*100)/100:"",m.machine_tag||"",m.wo||"",m.pm_programmee_id||"",m.utilisateur_nom||"",m.motif||""];})};
    }
    if(type==="critiques"||type==="stock_bas"){
      const alerts=computeAlerts(o.pieces,o.totals,consumptionByPiece(o.moves)).filter(a=>type==="critiques"?a.critique:a.code!=="consommation");
      return {titre:type==="critiques"?"Pièces critiques en alerte":"Stock bas et ruptures",colonnes:["Référence","Désignation","Criticité","Alerte","Disponible","Stock min","Sécurité","Point de commande"],
        lignes:alerts.map(a=>[a.reference,a.designation,a.criticite,a.label,a.disponible,a.stock_min,a.stock_securite,a.point_commande])};
    }
    if(type==="ecarts"){
      const invs=await get("stk_inventaires","?select=*&statut=in.("+enc('"Validé","Clôturé"')+")&order=date_validation.desc&limit=100");
      const lines=invs.length?await get("stk_inventaire_lignes","?select=*&inventaire_id="+inList(invs.map(i=>i.id))):[];
      return {titre:"Écarts d'inventaire",colonnes:["Inventaire","Date validation","Magasin","Référence","Désignation","Théorique","Compté","Écart","Motif"],
        lignes:lines.filter(l=>num(l.qte_comptee)!==num(l.qte_theorique)).map(l=>{const i=invs.find(x=>x.id===l.inventaire_id),p=P(l.piece_id);
          return [i.numero,day(i.date_validation),mag.get(i.magasin_id)?.code,p.reference,p.designation,num(l.qte_theorique),num(l.qte_comptee),num(l.qte_comptee)-num(l.qte_theorique),l.motif||""];})};
    }
    return null;
  }
  app.get("/api/stock/rapports/:type",requireAuth,consult,async(req,res)=>{
    try{
      const r=await report(req.params.type,req.query,req.user);if(!r)return res.status(404).json({error:"Rapport inconnu."});
      if(!can(req.user,"stock_couts","view")){const drop=new Set(r.colonnes.map((c,i)=>/Prix unitaire|Coût/.test(c)?i:-1).filter(i=>i>=0));
        if(drop.size){r.colonnes=r.colonnes.filter((_,i)=>!drop.has(i));r.lignes=r.lignes.map(l=>l.filter((_,i)=>!drop.has(i)));}}
      if(req.query.format==="xlsx"){
        const bytes=makeXlsx(r.colonnes,r.lignes,{name:r.titre.slice(0,31).replace(/[\\/?*[\]:]/g," ")});
        res.setHeader("Content-Type","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        res.setHeader("Content-Disposition",`attachment; filename="Stock_${req.params.type}_${new Date().toISOString().slice(0,10)}.xlsx"`);
        return res.send(Buffer.from(bytes));
      }
      res.json(r);
    }catch(e){fail(res,e,"Rapport impossible");}
  });
  app.get("/api/stock/audit",requireAuth,need("stock_magasins","edit"),async(_req,res)=>{
    try{res.json(await get("stk_audit","?select=*&order=cree_le.desc&limit=300"));}catch(e){fail(res,e,"Journal indisponible");}
  });


  // ---------- Historique machine unique (pieces_historique) ----------
  // Les pièces sorties du stock pour un WO ou une PM s'ajoutent à l'historique des pièces de la machine.
  async function recordHistory(user,items,{source,panne_id=null,wo=null,machine,pm_programmee_id=null,pm_realisee_id=null,commentaire=null,date=null}){
    try{
      if(!machine||!items.length)return;
      const pIds=ids(items.map(i=>i.piece_id));
      const pieces=pIds.length?await get("stk_pieces","?select=id,reference,designation&id="+inList(pIds)):[];
      const me=who(user),today=(date||new Date().toISOString()).slice(0,10);
      const rows=items.map(i=>{const p=pieces.find(x=>x.id===Number(i.piece_id));return p&&{source,panne_id,pm_programmee_id,pm_realisee_id,piece_id:null,machine,wo,
        reference:p.reference,nom:p.designation,quantite:Math.max(1,Math.ceil(num(i.quantite))),date_utilisation:today,technicien:me.nom,commentaire,cree_par:me.nom};}).filter(Boolean);
      if(rows.length)await post("pieces_historique",rows,"id");
    }catch{/* l'historique ne doit jamais bloquer un mouvement de stock déjà appliqué */}
  }

  // ---------- Intelligence : paramètres, analyse, besoins PM ----------
  const pmUnits=async user=>deps.pmUnitsForUser?deps.pmUnitsForUser(user):allowedUnitsForUser(user);
  async function loadSettings(){const r=await get("stk_parametres","?select=*&cle=eq.analyse").catch(()=>[]);return settingsFrom(r[0]?.valeur);}
  async function plannedPMs(user,horizon){
    const limit=new Date(Date.now()+(horizon+1)*864e5).toISOString().slice(0,10);
    const rows=await all("pm_programmees","?select=id,machine_tag,machine_designation,unite,frequence,date_prevue,statut&statut=eq."+enc("Planifiée")+"&date_prevue=lt."+limit+"&order=id.asc");
    if(!user||isAdmin(user))return rows;
    const units=new Set(await pmUnits(user));
    return rows.filter(r=>units.has(r.unite));
  }
  async function pmReservations(pmIds){
    if(!pmIds.length)return new Map();
    const list=await demandesWithLines("&origine=eq.PM&statut=in.("+enc('"En attente","Validée"')+")&pm_programmee_id="+inList(pmIds));
    return new Map(list.map(d=>[d.pm_programmee_id,d]));
  }
  async function intelligence(user,{scoped=true,filtre=null}={}){
    const settings=await loadSettings();
    const [snap,allMoves0,kits,pms]=await Promise.all([snapshot(scoped?user:null),
      all("stk_mouvements","?select=piece_id,magasin_id,type,quantite,cree_le&cree_le=gte."+since(365)+"&order=id.asc"),
      all("stk_kits_pm","?select=*&order=id.asc"),plannedPMs(scoped?user:null,settings.horizon_pm_jours)]);
    const {pieces,soldes,cats,totals,ids:scopeIds,moves:allMoves}=filtre?narrow({...snap,moves:allMoves0},filtre):{...snap,moves:allMoves0};
    const moves=scopeIds?allMoves.filter(m=>scopeIds.has(Number(m.magasin_id))):allMoves;
    const withKit=pms.filter(p=>kits.some(k=>k.machine_tag===p.machine_tag));
    const reservations=await pmReservations(ids(withKit.map(p=>p.id)));
    const pm=new Map(pieces.map(p=>[p.id,p]));
    const needs=pmNeeds({pms:withKit,kits,totals,reservations,pieces:pm,horizon:settings.horizon_pm_jours});
    const needsByPiece=new Map();for(const n of needs)for(const l of n.lignes)needsByPiece.set(l.piece_id,(needsByPiece.get(l.piece_id)||0)+l.a_couvrir);
    const catName=new Map(cats.map(c=>[c.id,c.nom]));
    const rows=analyzePieces({pieces,totals,moves,needsByPiece,settings}).map(r=>({...r,categorie:catName.get(r.categorie_id)||""}));
    return {settings,rows,needs,kits,pieces:pm,totals,soldes};
  }
  app.get("/api/stock/analyse",requireAuth,consult,async(req,res)=>{
    try{res.json(await calc(req.user,"analyse|"+filterKey(req.query),async()=>{const x=await intelligence(req.user,{filtre:req.query});
      // Avec un filtre, les besoins PM ne gardent que les pièces retenues.
      const keep=new Set(x.rows.map(r=>r.piece_id)),needs=(req.query.magasin||req.query.categorie||req.query.criticite)?x.needs.map(n=>({...n,lignes:n.lignes.filter(l=>keep.has(l.piece_id))})).filter(n=>n.lignes.length):x.needs;
      return {parametres:x.settings,synthese:summarize(x.rows,needs),pieces:sortBySante(x.rows),besoins_pm:needs};}));}
    catch(e){fail(res,e,"Analyse du stock impossible");}
  });
  app.get("/api/stock/pm-besoins",requireAuth,consult,async(req,res)=>{
    try{const x=await intelligence(req.user);res.json({parametres:x.settings,besoins:x.needs});}catch(e){fail(res,e,"Besoins PM indisponibles");}
  });
  app.put("/api/stock/parametres/analyse",requireAuth,need("stock_configuration","view"),need("stock_magasins","edit"),async(req,res)=>{
    try{
      const valeur=settingsFrom(req.body||{});
      await supabaseRequest("stk_parametres",{method:"POST",query:"?on_conflict=cle",prefer:"resolution=merge-duplicates,return=minimal",
        body:[{cle:"analyse",valeur,modifie_par:who(req.user).nom,modifie_le:new Date().toISOString()}]});
      audit(req.user,"parametres_analyse","stk_parametres","analyse",valeur);res.json(valeur);
    }catch(e){fail(res,e,"Enregistrement des paramètres impossible");}
  });
  // Application des seuils suggérés (ou saisis) à une pièce.
  app.post("/api/stock/pieces/:id/seuils",requireAuth,need("stock","edit"),async(req,res)=>{
    try{
      const b=req.body||{},body={};
      for(const k of ["stock_min","stock_securite","point_commande"])if(b[k]!=null&&b[k]!=="")body[k]=Math.max(0,num(b[k]));
      if(b.stock_max!==undefined)body.stock_max=b.stock_max===""||b.stock_max==null?null:Math.max(0,num(b.stock_max));
      if(!Object.keys(body).length)return res.status(400).json({error:"Aucun seuil fourni."});
      const cur=(await get("stk_pieces","?select=id,stock_min,stock_max&id=eq."+Number(req.params.id)))[0];
      if(!cur)return res.status(404).json({error:"Pièce introuvable."});
      const min=body.stock_min??num(cur.stock_min),max=body.stock_max!==undefined?body.stock_max:cur.stock_max;
      if(max!=null&&num(max)<min)body.stock_max=null; // le maximum n'est plus saisi : un ancien maximum trop bas est effacé
      const rows=await patch("stk_pieces","?id=eq."+cur.id+"&select=*",{...body,modifie_le:new Date().toISOString()});
      audit(req.user,"seuils_modifies","stk_pieces",cur.id,body);res.json(rows[0]);
    }catch(e){fail(res,e,"Modification des seuils impossible");}
  });

  // ---------- Centre d'actions : ce qui attend l'utilisateur ----------
  // Compteur léger pour la pastille du menu : demandes de pièces à approuver ou à servir.
  app.get("/api/stock/compteurs",requireAuth,need("stock","view"),async(req,res)=>{
    try{const c=can(req.user,"stock_bons","view")?await calc(req.user,"compteurs",()=>bonsApi.counts(req.user)):{};res.setHeader("Cache-Control","no-store");
      res.json({a_traiter:num(c.bons_a_approuver)+num(c.bons_a_servir),...c});}catch(e){fail(res,e,"Compteurs indisponibles");}
  });
  app.get("/api/stock/actions",requireAuth,need("stock","view"),async(req,res)=>{
    try{
      const u=req.user,s=await scope(u),me=who(u).id;
      const [dem,trf,inv,x,bons]=await Promise.all([demandesWithLines("&statut=in.("+enc('"En attente","Validée"')+")"),
        can(u,"stock_transferts","view")?get("stk_transferts","?select=id,statut,source_magasin_id,dest_magasin_id&statut=in.("+enc('"En attente de validation","Approuvé","En transit","Partiellement reçu"')+")"):[],
        can(u,"stock_inventaire","view")?get("stk_inventaires","?select=id,statut,magasin_id&statut=in.("+enc('"En cours","En attente de validation"')+")"):[],
        calc(u,"actions",()=>intelligence(u)),bonsApi.counts(u).catch(()=>({}))]);
      const validator=can(u,"stock_mouvements","edit"),issuer=can(u,"stock_mouvements","create");
      const soon=x.needs.filter(n=>n.jours<=x.settings.reservation_pm_jours&&!n.statut.startsWith("Réservée"));
      res.json({
        demandes_a_valider:validator?dem.filter(d=>d.statut==="En attente").length:0,
        demandes_a_servir:issuer?dem.filter(d=>d.statut==="Validée"&&d.origine!=="PM"&&d.lignes.some(l=>num(l.qte_sortie)<num(l.qte_demandee))).length:0,
        mes_demandes:dem.filter(d=>d.demandeur_id===me).length,
        transferts_a_approuver:can(u,"stock_transferts","edit")?trf.filter(t=>t.statut==="En attente de validation"&&s.ids.has(t.source_magasin_id)).length:0,
        transferts_a_expedier:can(u,"stock_transferts","edit")?trf.filter(t=>t.statut==="Approuvé"&&s.ids.has(t.source_magasin_id)).length:0,
        transferts_a_recevoir:can(u,"stock_transferts","edit")?trf.filter(t=>["En transit","Partiellement reçu"].includes(t.statut)&&s.ids.has(t.dest_magasin_id)).length:0,
        inventaires_en_cours:inv.filter(i=>i.statut==="En cours"&&s.ids.has(i.magasin_id)).length,
        inventaires_a_valider:can(u,"stock_inventaire","edit")?inv.filter(i=>i.statut==="En attente de validation"&&s.ids.has(i.magasin_id)).length:0,
        pm_a_reserver:validator?soon.length:0,
        pm_non_couvertes:x.needs.filter(n=>n.manque>0).length,
        ruptures:x.rows.filter(r=>r.sante==="rupture").length,
        a_reapprovisionner:x.rows.filter(r=>r.a_reapprovisionner>0).length,
        ...bons
      });
    }catch(e){fail(res,e,"Centre d'actions indisponible");}
  });

  // ---------- Kits de pièces PM ----------
  async function kitRows(query){
    const kits=await all("stk_kits_pm","?select=*&order=id.asc"+query);
    const pIds=ids(kits.map(k=>k.piece_id));
    const [pieces,soldes]=await Promise.all([pIds.length?get("stk_pieces","?select=id,reference,designation,unite,criticite,actif&id="+inList(pIds)):[],pIds.length?get("stk_soldes","?select=*&piece_id="+inList(pIds)):[]]);
    const totals=totalsByPiece(soldes);
    return kits.map(k=>{const p=pieces.find(x=>x.id===k.piece_id)||{};return {...k,reference:p.reference,designation:p.designation,unite:p.unite,criticite:p.criticite,disponible:totals.get(k.piece_id)?.disponible||0};});
  }
  app.get("/api/stock/kits",requireAuth,consult,async(req,res)=>{
    try{const tag=txt(req.query.machine,80);res.json(await kitRows(tag?"&machine_tag=eq."+enc(tag):""));}catch(e){fail(res,e,"Chargement des kits impossible");}
  });
  app.post("/api/stock/kits",requireAuth,need("stock","edit"),async(req,res)=>{
    try{
      const b=req.body||{},machine_tag=txt(b.machine_tag,80),frequence=txt(b.frequence,60)||null,piece_id=Number(b.piece_id),quantite=num(b.quantite)||1;
      if(!machine_tag||!piece_id||!(quantite>0))return res.status(400).json({error:"Machine, pièce et quantité positive obligatoires."});
      const [m,p]=await Promise.all([get("machines","?select=tag&tag=eq."+enc(machine_tag)+"&limit=1"),get("stk_pieces","?select=id,actif&id=eq."+piece_id)]);
      if(!m.length)return res.status(400).json({error:"Machine inconnue."});
      if(!p.length||p[0].actif===false)return res.status(400).json({error:"Pièce inconnue ou inactive."});
      const existing=(await get("stk_kits_pm","?select=*&machine_tag=eq."+enc(machine_tag)+"&piece_id=eq."+piece_id)).find(k=>(k.frequence||null)===frequence);
      const row=existing?(await patch("stk_kits_pm","?id=eq."+existing.id+"&select=*",{quantite,notes:txt(b.notes,300)||null}))[0]
        :(await post("stk_kits_pm",[{machine_tag,frequence,piece_id,quantite,notes:txt(b.notes,300)||null,cree_par:who(req.user).nom}]))[0];
      audit(req.user,existing?"kit_modifie":"kit_ajoute","stk_kits_pm",row.id,{machine_tag,frequence,piece_id,quantite});
      res.status(existing?200:201).json(row);
    }catch(e){fail(res,e,"Enregistrement du kit impossible");}
  });
  app.delete("/api/stock/kits/:id",requireAuth,need("stock","edit"),async(req,res)=>{
    try{await supabaseRequest("stk_kits_pm",{method:"DELETE",query:"?id=eq."+Number(req.params.id),prefer:"return=minimal"});audit(req.user,"kit_retire","stk_kits_pm",req.params.id);res.json({ok:true});}
    catch(e){fail(res,e,"Retrait impossible");}
  });

  // ---------- Stock d'une PM : kit prévu, réservation, réservation anticipée ----------
  async function pmForUser(user,id){
    const pm=(await get("pm_programmees","?select=id,machine_tag,machine_designation,unite,frequence,date_prevue,statut&id=eq."+Number(id)))[0];
    if(!pm)return {error:[404,"PM introuvable."]};
    if(!isAdmin(user)&&!(await pmUnits(user)).includes(pm.unite))return {error:[403,"PM hors de vos localisations."]};
    return {pm};
  }
  app.get("/api/stock/pm/:id",requireAuth,need("stock","view"),async(req,res)=>{
    try{
      const {pm,error}=await pmForUser(req.user,req.params.id);if(error)return res.status(error[0]).json({error:error[1]});
      const kits=kitFor(await kitRows("&machine_tag=eq."+enc(pm.machine_tag)),pm.machine_tag,pm.frequence);
      const reservation=(await pmReservations([pm.id])).get(pm.id)||null;
      const consommations=await get("stk_mouvements","?select=*&pm_programmee_id=eq."+pm.id+"&order=cree_le.desc&limit=200");
      res.json({pm,kit:kits,reservation,consommations});
    }catch(e){fail(res,e,"Stock de la PM indisponible");}
  });
  app.post("/api/stock/pm/:id/reserver",requireAuth,need("stock_mouvements","edit"),async(req,res)=>{
    try{
      const {pm,error}=await pmForUser(req.user,req.params.id);if(error)return res.status(error[0]).json({error:error[1]});
      if(pm.statut!=="Planifiée")return res.status(409).json({error:"Seule une PM planifiée peut être réservée."});
      if((await pmReservations([pm.id])).get(pm.id))return res.status(409).json({error:"Le kit de cette PM est déjà réservé."});
      const kit=kitFor(await get("stk_kits_pm","?select=*&machine_tag=eq."+enc(pm.machine_tag)),pm.machine_tag,pm.frequence);
      if(!kit.length)return res.status(400).json({error:"Aucun kit de pièces défini pour cette machine. Ajoutez-le dans Stock › Besoins PM."});
      const me=who(req.user);
      const d=(await post("stk_demandes",[{numero:numero("RPM"),origine:"PM",statut:"En attente",panne_id:null,wo:null,pm_programmee_id:pm.id,machine_tag:pm.machine_tag,
        date_besoin:String(pm.date_prevue).slice(0,10),demandeur_id:me.id,demandeur_nom:me.nom,commentaire:"Kit PM "+pm.frequence+" du "+String(pm.date_prevue).slice(0,10)}]))[0];
      const lignes=await post("stk_demande_lignes",kit.map(k=>({demande_id:d.id,piece_id:k.piece_id,magasin_id:null,qte_demandee:num(k.quantite),qte_reservee:0,qte_sortie:0,qte_liberee:0})));
      const out=await reserveDemande(req.user,{...d,lignes},req.body?.lignes);
      res.status(201).json({ok:true,demande:d,reservations:out});
    }catch(e){e.forbidden?res.status(403).json({error:e.message}):sendError(res,e,"Réservation du kit impossible");}
  });
  app.post("/api/stock/pm/:id/liberer",requireAuth,need("stock_mouvements","edit"),async(req,res)=>{
    try{
      const {pm,error}=await pmForUser(req.user,req.params.id);if(error)return res.status(error[0]).json({error:error[1]});
      const d=(await pmReservations([pm.id])).get(pm.id);if(!d)return res.status(404).json({error:"Aucune réservation active pour cette PM."});
      res.json({ok:true,liberations:await closeDemande(req.user,d,"Réservation PM libérée")});
    }catch(e){sendError(res,e,"Libération impossible");}
  });
  // Appelé à la suppression d'une PM : les réservations de son kit sont libérées.
  async function releaseForPM(user,pmIds){
    const map=await pmReservations(ids(pmIds));const out=[];
    for(const d of map.values())out.push(...await closeDemande(user,d,"PM supprimée : réservation libérée"));
    return out;
  }

  // ---------- Stock d'un WO (Liste des pannes) ----------
  app.get("/api/stock/wo/:id",requireAuth,need("stock","view"),async(req,res)=>{
    try{
      const panne=(await get("pannes","?select=id,wo,machine,unite,statut,probleme&id=eq."+Number(req.params.id)))[0];
      if(!panne)return res.status(404).json({error:"Work order introuvable."});
      if(!isAdmin(req.user)&&!(await allowedUnitsForUser(req.user)).includes(panne.unite))return res.status(403).json({error:"Work order hors de vos localisations."});
      const [demandes,mouvements,bons]=await Promise.all([demandesWithLines("&panne_id=eq."+panne.id),get("stk_mouvements","?select=*&panne_id=eq."+panne.id+"&order=cree_le.desc&limit=300"),
        bonsApi.forPanne(req.user,panne.id).catch(()=>[])]);
      res.json({panne:{...panne,cloture:isClosedPanne(panne.statut)},demandes,mouvements:mouvements.filter(isRealMove),bons});
    }catch(e){fail(res,e,"Stock du WO indisponible");}
  });

  // ---------- Pièces d'une PM réalisée ----------
  // Les pièces indiquées à la réalisation partent en bon de sortie : le stock ne baisse qu'à la sortie par le magasinier.
  // Un ancien kit réservé pour cette PM est libéré.
  async function requestForPM(user,pm,b){
    const lignes=(Array.isArray(b)?b:Array.isArray(b?.lignes)?b.lignes:[]).filter(l=>Number(l.piece_id)&&num(l.quantite)>0);
    const res=(await pmReservations([pm.id])).get(pm.id);
    if(res)await closeDemande(user,res,"PM réalisée : réservation libérée");
    if(!lignes.length||!can(user,"stock","create"))return [];
    return bonsApi.createBonsForPM(user,pm,{lignes,priorite:b.priorite});
  }
  const bonsApi=registerBonRoutes(app,{requireAuth,supabaseRequest,need,can,get,post,patch,apply,scope,pieceVisibility,who,audit,isAdmin,allowedUnitsForUser:stockUnits,fail,sendError,numero,recordHistory,notify:()=>{try{deps.notify?.();}catch{}}});
  registerStockExcel(app,{requireAuth,need,consult,can,get,all,post,patch,apply,scope,pieceVisibility,who,audit,isAdmin,allowedUnitsForUser:stockUnits,fail,supabaseRequest,rates});
  // Notifications de la cloche : demandes de pièces + ruptures de pièces critiques (pour les responsables).
  async function notificationsFor(user){
    // Notifications du stock réservées aux personnes qui ont le module Stock (admins + liste « Accès au module »).
    if(!can(user,"stock","view")||!stockModuleVisible(user))return [];
    const items=can(user,"stock_bons","view")?[...await calc(user,"cloche",()=>bonsApi.notifications(user)).catch(()=>[])]:[];
    if(isAdmin(user)||can(user,"stock_mouvements","edit")){
      try{const ruptures=await calc(user,"ruptures",async()=>{const {pieces,totals}=await snapshot(user),visible=await pieceVisibility(user);
          return pieces.filter(p=>p.actif!==false&&p.criticite==="Haute"&&visible(p)&&(totals.get(p.id)?.disponible||0)<=0).slice(0,8);});
        for(const p of ruptures)
          items.push({cle:"stk-rupture:"+p.id+":"+day(new Date().toISOString()),type:"stock",niveau:"alert",titre:"Rupture d'une pièce critique",message:p.reference+" — "+p.designation+" (rappel quotidien tant que la pièce est en rupture)",date:new Date().toISOString(),link:{module:"stock",preset:{tab:"alertes"}}});
      }catch{}
    }
    return items;
  }
  return {createDemandeForPanne,releaseForPanne,releaseForPM,requestForPM,notificationsFor,actionCounts:async user=>bonsApi.counts(user),overview:async()=>buildOverview(await overview())};
}
