// Import / export Excel et modèles pour chaque écran du module Stock.
import {convertir,modeAchat} from "./stockDevise.js";
import {fournisseurBody} from "./stockFournisseurs.js";
// Un modèle = une ligne d'en-têtes (* = obligatoire), une ligne d'exemple et une feuille « Instructions ».
// Toute variation de quantité importée passe par stk_appliquer (mouvement INITIAL ou ENTREE).
import crypto from "node:crypto";
import {makeXlsx,readXlsx} from "./excel.js";
import {pieceUnits,placeMeasures} from "./stock.js";
import {isLead} from "../client/src/accessPolicy.js";

const num=v=>{const n=Number(String(v??"").replace(",","."));return Number.isFinite(n)?n:NaN;};
const txt=(v,max=300)=>String(v??"").trim().slice(0,max);
const list=v=>txt(v,2000).split(/[,;\n]+/).map(x=>x.trim()).filter(Boolean);
const yes=v=>!/^(non|no|0|false|inactif|inactive)$/i.test(txt(v));
const enc=encodeURIComponent;
const inList=l=>"in.("+l.join(",")+")";
export const normHeader=h=>txt(h,80).replace(/\*/g,"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_|_$/g,"");
const day=d=>String(d||"").slice(0,10);
// Lignes à importer qui signalent leur avancement à chaque passage de boucle (for…of) des importeurs.
class TrackedRows extends Array{
  static get [Symbol.species](){return Array;}
  *[Symbol.iterator](){for(let i=0;i<this.length;i++){this.onStep?.(i,this.length);yield this[i];}this.onStep?.(this.length,this.length);}
}
export function trackRows(rows,onStep){const t=new TrackedRows();rows.forEach(r=>t.push(r));t.onStep=onStep;return t;}
const PLACE_TYPES=["Rayonnage","Armoire","Étagère","Bac","Zone au sol","Palette","Tiroir"];

// Définition des colonnes : key, libellé, obligatoire, aide, exemple.
export const SHEETS={
  pieces:{nom:"Pièces",fichier:"Catalogue_pieces",right:["stock","edit"],cols:[
    ["reference","Référence *",true,"Référence interne unique. Si elle existe déjà, la pièce est mise à jour.","ROUL-6205"],
    ["designation","Désignation *",true,"Nom de la pièce.","Roulement 6205-2RS"],
    ["categorie","Catégorie",false,"Nom de la catégorie principale (créée si elle n'existe pas).","Mécanique"],
    ["sous_categorie","Sous-catégorie",false,"Nom de la sous-catégorie (créée sous la catégorie si besoin).","Roulements"],
    ["fabricant","Fabricant",false,"","SKF"],["ref_fabricant","Réf. fabricant",false,"","6205-2RSH"],["numero_ca","N° CA (commande d'achat)",false,"",""],["code_erp","Code ERP",false,"",""],["modele","Modèle",false,"",""],
    ["unite_mesure","Unité de mesure",false,"Pièce, Kg, Litre, Mètre… (Pièce par défaut).","Pièce"],
    ["criticite","Criticité",false,"A, B ou C (A = la plus critique).","A"],
    ["stock_min","Stock minimum",false,"Nombre ≥ 0.","4"],
    ["prix_unitaire","Prix unitaire (DA)",false,"Facultatif. Sert au calcul du coût de maintenance. Laissez vide si inconnu.","2500"],
    ["origine","Origine",false,"Locale ou Importée.","Importée"],
    ["pays_origine","Pays d'origine",false,"","Allemagne"],
    ["mode_achat","Mode d'achat",false,"Importée : Bagage personnel ou Expédition. Locale : Cash ou Supply chain.","Expédition"],
    ["fournisseur","Fournisseur",false,"Nom d'un fournisseur de l'écran Fournisseurs (lié automatiquement) ou texte libre.","SKF Algérie"],
    ["delai_appro_jours","Délai d'appro. (jours)",false,"Nombre de jours entre la commande et la réception.","45"],
    ["devise","Devise du prix",false,"DZD, USD ou EUR. En USD ou EUR, remplissez « Prix en devise » : le prix en DA est calculé au taux du jour.","USD"],
    ["prix_devise","Prix en devise",false,"Prix unitaire dans la devise ci-dessus (USD ou EUR).","18.50"],
    ["unites","Unités",false,"Codes des unités séparés par des virgules (vide = commune à toutes).","U1, U4"],
    ["magasin","Magasin",false,"Code du magasin dédié.","MAG-U1"],
    ["emplacement","Emplacement",false,"Code de l'emplacement dans ce magasin.","A-01"],
    ["machines","Machines compatibles",false,"TAG des machines séparés par des virgules.","BLIST-01, COMP-02"],
    ["qte_initiale","Quantité initiale",false,"Seulement pour une nouvelle pièce : quantité saisie dans le magasin dédié.","6"],
    ["description","Description",false,"",""],["actif","Active",false,"Oui ou Non (Oui par défaut).","Oui"]],
    extraExport:[["disponible","Disponible (lecture)"]]},
  stock:{nom:"Stock",fichier:"Stock_par_magasin",right:["stock_mouvements","create"],cols:[
    ["magasin","Magasin *",true,"Code du magasin (dans vos unités).","MAG-U1"],
    ["emplacement","Emplacement",false,"Code de l'emplacement (facultatif).","A-01"],
    ["reference","Référence *",true,"Référence interne d'une pièce existante.","ROUL-6205"],
    ["quantite","Quantité *",true,"Quantité à ajouter (> 0).","10"],
    ["type","Type",false,"INITIAL (stock de départ) ou ENTREE (entrée autorisée). INITIAL par défaut.","INITIAL"],
    ["motif","Motif",false,"","Inventaire de démarrage"]],
    extraExport:[["designation","Désignation"],["disponible","Disponible"]]},
  magasins:{nom:"Magasins",fichier:"Magasins",right:["stock_magasins","create"],cols:[
    ["code","Code *",true,"Code unique. S'il existe, le magasin est mis à jour.","MAG-U1"],
    ["nom","Nom *",true,"","Magasin Stérile U1"],["localisation","Localisation",false,"Bâtiment, zone…","Bât. A"],
    ["responsable","Responsable",false,"Nom du responsable (texte).","Haddad M."],
    ["unites","Unités",false,"Codes des unités desservies, séparés par des virgules.","U1, U4"],
    ["statut","Statut",false,"Actif ou Inactif.","Actif"],["description","Description",false,"",""]]},
  fournisseurs:{nom:"Fournisseurs",fichier:"Fournisseurs",right:["stock","edit"],cols:[
    ["nom","Nom *",true,"Nom unique. S'il existe, la fiche est mise à jour.","SKF Algérie"],["code","Code",false,"Code court facultatif.","SKF"],
    ["origine","Origine",false,"Local ou Étranger.","Local"],["pays","Pays",false,"","Algérie"],["ville","Ville",false,"","Alger"],["adresse","Adresse",false,"",""],
    ["contact_nom","Contact",false,"Nom de la personne à contacter.","M. Benali"],["contact_fonction","Fonction du contact",false,"","Commercial"],
    ["telephone","Téléphone",false,"","0550 00 00 00"],["email","E-mail",false,"","contact@exemple.dz"],["site_web","Site web",false,"",""],
    ["devise","Devise",false,"DZD, USD ou EUR.","DZD"],["delai_jours","Délai (jours)",false,"Délai habituel de livraison.","15"],
    ["conditions_paiement","Conditions de paiement",false,"","30 jours"],["nif","NIF",false,"",""],["rc","RC",false,"",""],
    ["specialites","Spécialités",false,"Familles de pièces fournies.","Roulements, transmission"],["evaluation","Évaluation (1-5)",false,"","4"],
    ["actif","Actif",false,"Oui ou Non.","Oui"],["notes","Notes",false,"",""]]},
  emplacements:{nom:"Emplacements",fichier:"Emplacements",right:["stock_magasins","create"],cols:[
    ["magasin","Magasin *",true,"Code du magasin.","MAG-U1"],["code","Code *",true,"Code de l'emplacement dans ce magasin.","A-01"],
    ["description","Description",false,"","Allée A, rayonnage 1"],["type","Type",false,PLACE_TYPES.join(", ")+".","Rayonnage"],
    ["x_m","Position depuis la gauche (m)",false,"En mètres sur le plan (1 carré = 1 m). Vide = position actuelle conservée.","0,5"],
    ["y_m","Position depuis le haut (m)",false,"En mètres sur le plan. Vide = position actuelle conservée.","2"],
    ["orientation","Sens de la longueur",false,"Horizontal ou Vertical sur le plan. Vide = sens actuel conservé.","Vertical"],
    ["longueur_m","Longueur réelle (m)",false,"Longueur du meuble en mètres. Vide = valeur actuelle conservée.","7"],
    ["largeur_m","Largeur réelle (m)",false,"Largeur (profondeur) du meuble en mètres. Vide = valeur actuelle conservée.","0,6"],
    ["hauteur_m","Hauteur réelle (m)",false,"Hauteur du meuble en mètres. Vide = valeur actuelle conservée.","2,4"],
    ["nb_etageres","Nombre d'étagères",false,"Nombre de niveaux. Vide = valeur actuelle conservée.","6"],
    ["nb_travees","Nombre de travées",false,"Nombre de sections dans la longueur. Vide = valeur actuelle conservée.","7"]]},
  categories:{nom:"Catégories",fichier:"Categories",right:["stock","edit"],cols:[
    ["categorie","Catégorie *",true,"Catégorie principale.","Mécanique"],["sous_categorie","Sous-catégorie",false,"Laisser vide pour créer seulement la catégorie.","Roulements"]]},
  kits:{nom:"Kits PM",fichier:"Kits_PM",right:["stock","edit"],cols:[
    ["machine","Machine *",true,"TAG de la machine.","BLIST-01"],["frequence","Fréquence",false,"Vide = toutes les fréquences.","Mensuelle"],
    ["reference","Référence *",true,"Référence interne de la pièce.","ROUL-6205"],["quantite","Quantité *",true,"Quantité par PM.","2"]]},
  mouvements:{nom:"Mouvements",fichier:"Mouvements",exportOnly:true,cols:[["date","Date"],["type","Type"],["reference","Référence"],["designation","Désignation"],["magasin","Magasin"],
    ["quantite","Quantité"],["mode","Mode d'achat"],["solde","Solde après"],["machine","Machine"],["wo","WO"],["pm","PM"],["utilisateur","Utilisateur"],["motif","Motif"]]},
  bons:{nom:"Demandes de pièces",fichier:"Demandes_pieces",exportOnly:true,cols:[["numero","N° bon"],["date","Date"],["statut","Statut"],["demandeur","Demandeur"],["unite","Unité"],["magasin","Magasin"],
    ["objet","Objet"],["machine","Machine"],["reference","Référence"],["designation","Désignation"],["demandee","Qté demandée"],["approuvee","Qté approuvée"],["servie","Qté servie"],
    ["approbateur","Approuvé par"],["magasinier","Servi par"],["date_demande","Date de demande"],["commentaire","Commentaire"]]},
  transferts:{nom:"Transferts",fichier:"Transferts",exportOnly:true,cols:[["numero","N°"],["date","Date"],["statut","Statut"],["source","Magasin source"],["destination","Magasin destination"],
    ["reference","Référence"],["designation","Désignation"],["demandee","Qté demandée"],["expediee","Qté expédiée"],["recue","Qté reçue"]]},
  inventaires:{nom:"Inventaires",fichier:"Inventaires",exportOnly:true,cols:[["numero","N°"],["date","Date"],["statut","Statut"],["magasin","Magasin"],["reference","Référence"],["designation","Désignation"],
    ["theorique","Qté théorique"],["comptee","Qté comptée"],["ecart","Écart"]]}
};

export function registerStockExcel(app,h){
  const {requireAuth,need,consult,can,get,all,post,patch,apply,scope,pieceVisibility,who,audit,isAdmin,allowedUnitsForUser,fail,supabaseRequest,rates}=h;
  const send=(res,name,buffer)=>{res.setHeader("Content-Type","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition",'attachment; filename="'+name+'.xlsx"');res.send(buffer);};
  const bad=(status,message)=>Object.assign(new Error(message),{status});

  async function exportRows(key,user){
    const s=await scope(user),mag=new Map(s.mags.map(m=>[m.id,m]));
    const visible=await pieceVisibility(user);
    const pieces=(await all("stk_pieces","?select=*&order=id.asc")).filter(visible),pById=new Map(pieces.map(p=>[p.id,p]));
    const ref=id=>pById.get(id)?.reference||"",des=id=>pById.get(id)?.designation||"";
    if(key==="pieces"){
      const [cats,soldes,links]=await Promise.all([get("stk_categories","?select=*"),get("stk_soldes","?select=*"),all("stk_piece_machines","?select=piece_id,machine_tag&order=id.asc")]);
      const cat=new Map(cats.map(c=>[c.id,c]));
      return pieces.sort((a,b)=>a.reference.localeCompare(b.reference)).map(p=>{const c=cat.get(p.categorie_id),top=c?.parent_id?cat.get(c.parent_id):c;
        const m=mag.get(Number(p.magasin_id)),e=m?.emplacements.find(x=>x.id===Number(p.emplacement_id));
        const ss=soldes.filter(x=>x.piece_id===p.id&&(isAdmin(user)||s.ids.has(x.magasin_id))),phys=ss.reduce((a,x)=>a+Number(x.qte_physique||0),0),res=ss.reduce((a,x)=>a+Number(x.qte_reservee||0),0);
        return {reference:p.reference,designation:p.designation,categorie:top?.nom||"",sous_categorie:p.sous_categorie||(c?.parent_id?c.nom:""),fabricant:p.fabricant,ref_fabricant:p.ref_fabricant,numero_ca:p.numero_ca||"",code_erp:p.code_article||"",modele:p.modele,
          unite_mesure:p.unite,criticite:({Haute:"A",Moyenne:"B",Basse:"C"})[p.criticite]||p.criticite,stock_min:p.stock_min,prix_unitaire:p.prix_unitaire??"",origine:p.origine||"",pays_origine:p.pays_origine||"",mode_achat:modeAchat(p.mode_achat,p.origine)||"",fournisseur:p.fournisseur||"",
          delai_appro_jours:p.delai_appro_jours??"",devise:p.devise||"",prix_devise:p.prix_devise??"",unites:pieceUnits(p).join(", "),magasin:m?.code||"",emplacement:e?.code||"",
          machines:links.filter(l=>l.piece_id===p.id).map(l=>l.machine_tag).join(", "),qte_initiale:"",description:p.description,actif:p.actif===false?"Non":"Oui",disponible:phys-res,reservee:res};});
    }
    if(key==="stock"){
      const soldes=await get("stk_soldes","?select=*");
      return soldes.filter(x=>pById.has(x.piece_id)&&s.ids.has(x.magasin_id)&&(Number(x.qte_physique)||Number(x.qte_reservee))).map(x=>{const m=mag.get(x.magasin_id);
        return {magasin:m?.code,emplacement:m?.emplacements.find(e=>e.id===x.emplacement_id)?.code||"",reference:ref(x.piece_id),designation:des(x.piece_id),quantite:"",type:"",motif:"",
          physique:x.qte_physique,reservee:x.qte_reservee,disponible:Number(x.qte_physique)-Number(x.qte_reservee)};})
        .sort((a,b)=>(a.magasin+a.reference).localeCompare(b.magasin+b.reference));
    }
    const myMags=isAdmin(user)?s.mags:s.mags.filter(m=>s.ids.has(m.id));
    if(key==="fournisseurs")return (await get("stk_fournisseurs","?select=*&order=nom.asc")).map(f=>({...f,actif:f.actif===false?"Non":"Oui"}));
    if(key==="magasins")return myMags.map(m=>({code:m.code,nom:m.nom,localisation:m.localisation,responsable:m.responsable_nom,unites:m.unites.join(", "),statut:m.statut,description:m.description}));
    if(key==="emplacements")return myMags.flatMap(m=>m.emplacements.map(e=>({magasin:m.code,code:e.code,description:e.nom,type:e.type,x_m:e.x_m??e.pos_x??"",y_m:e.y_m??e.pos_y??"",orientation:e.orientation==="V"?"Vertical":e.orientation==="H"?"Horizontal":"",longueur_m:e.longueur_m??"",largeur_m:e.largeur_m??"",hauteur_m:e.hauteur_m??"",nb_etageres:e.nb_etageres??"",nb_travees:e.nb_travees??""})));
    if(key==="categories"){const cats=await get("stk_categories","?select=*&order=nom.asc");const tops=cats.filter(c=>!c.parent_id);
      return tops.flatMap(t=>{const subs=cats.filter(c=>Number(c.parent_id)===t.id);return subs.length?subs.map(sc=>({categorie:t.nom,sous_categorie:sc.nom})):[{categorie:t.nom,sous_categorie:""}];});}
    if(key==="kits"){const kits=await get("stk_kits_pm","?select=*&order=machine_tag.asc");
      return kits.filter(k=>pById.has(k.piece_id)).map(k=>({machine:k.machine_tag,frequence:k.frequence||"",reference:ref(k.piece_id),quantite:k.quantite}));}
    if(key==="mouvements"){const mv=(await get("stk_mouvements","?select=*&order=cree_le.desc&limit=5000")).filter(m=>m.type!=="RESERVATION"&&m.type!=="LIBERATION");
      return mv.filter(x=>pById.has(x.piece_id)&&(isAdmin(user)||s.ids.has(x.magasin_id))).map(x=>({date:String(x.cree_le).replace("T"," ").slice(0,16),type:x.type,reference:ref(x.piece_id),designation:des(x.piece_id),
        magasin:mag.get(x.magasin_id)?.code,quantite:x.quantite,mode:modeAchat(x.mode_achat,pById.get(x.piece_id)?.origine)||"",solde:x.solde_apres,machine:x.machine_tag,wo:x.wo,pm:x.pm_programmee_id,utilisateur:x.utilisateur_nom,motif:x.motif}));}
    if(key==="bons"){const bons=await get("stk_bons","?select=*&order=cree_le.desc&limit=2000");const me=who(user).id,lead=isLead(user);
      const units=new Set(await allowedUnitsForUser(user));
      const mine=bons.filter(b=>isAdmin(user)||b.demandeur_id===me||lead&&(b.unite?units.has(b.unite):(s.mags.find(m=>m.id===Number(b.magasin_id))?.unites||[]).some(u=>units.has(u)))||s.ids.has(Number(b.magasin_id))&&can(user,"stock_bons","edit"));
      const lines=mine.length?await get("stk_bon_lignes","?select=*&bon_id="+inList(mine.map(b=>b.id))):[];
      return mine.flatMap(b=>lines.filter(l=>l.bon_id===b.id).map(l=>({numero:b.numero,date:day(b.cree_le),statut:b.statut,demandeur:b.demandeur_nom,unite:b.unite,magasin:mag.get(Number(b.magasin_id))?.code,
        objet:b.objet,machine:b.machine_tag,reference:ref(l.piece_id),designation:des(l.piece_id),demandee:l.qte_demandee,approuvee:l.qte_approuvee??"",servie:l.qte_servie,approbateur:b.approbateur_nom,magasinier:b.magasinier_nom,date_demande:day(b.date_demande||b.cree_le),commentaire:b.commentaire||""})));}
    if(key==="transferts"){const t=await get("stk_transferts","?select=*&order=cree_le.desc&limit=1000");const l=t.length?await get("stk_transfert_lignes","?select=*&transfert_id="+inList(t.map(x=>x.id))):[];
      return t.filter(x=>isAdmin(user)||s.ids.has(x.source_magasin_id)||s.ids.has(x.dest_magasin_id)).flatMap(x=>l.filter(y=>y.transfert_id===x.id).map(y=>({numero:x.numero,date:day(x.cree_le),statut:x.statut,
        source:mag.get(x.source_magasin_id)?.code,destination:mag.get(x.dest_magasin_id)?.code,reference:ref(y.piece_id),designation:des(y.piece_id),demandee:y.qte_demandee,expediee:y.qte_expediee,recue:y.qte_recue})));}
    if(key==="inventaires"){const t=await get("stk_inventaires","?select=*&order=cree_le.desc&limit=500");const l=t.length?await get("stk_inventaire_lignes","?select=*&inventaire_id="+inList(t.map(x=>x.id))):[];
      return t.filter(x=>isAdmin(user)||s.ids.has(x.magasin_id)).flatMap(x=>l.filter(y=>y.inventaire_id===x.id).map(y=>({numero:x.numero,date:day(x.cree_le),statut:x.statut,magasin:mag.get(x.magasin_id)?.code,
        reference:ref(y.piece_id),designation:des(y.piece_id),theorique:y.qte_theorique,comptee:y.qte_comptee??"",ecart:y.qte_comptee==null?"":Number(y.qte_comptee)-Number(y.qte_theorique)})));}
    return [];
  }

  app.get("/api/stock/excel/:key",requireAuth,consult||need("stock","view"),async(req,res)=>{
    try{
      const sheet=SHEETS[req.params.key];if(!sheet)return res.status(404).json({error:"Export inconnu."});
      const template=req.query.template==="1"&&!sheet.exportOnly;
      const hidePrice=!can(req.user,"stock_couts","view");
      const cols=[...sheet.cols,...(template?[]:(sheet.extraExport||[]).map(([k,l])=>[k,l]))].filter(c=>!(hidePrice&&["prix_unitaire","devise","prix_devise"].includes(c[0])));
      const instructions=template?[["Comment remplir","Une ligne par élément. Gardez la première ligne (en-têtes). Les colonnes marquées * sont obligatoires. Supprimez la ligne d'exemple avant d'importer."],
        ...cols.map(c=>[c[1],(c[3]||"")+(c[2]?" (obligatoire)":"")])]:[];
      const rows=template?[cols.map(c=>c[4]||"")]:(await exportRows(req.params.key,req.user)).map(r=>cols.map(c=>r[c[0]]??""));
      send(res,sheet.fichier+(template?"_modele":"_"+new Date().toISOString().slice(0,10)),makeXlsx(cols.map(c=>c[1]),rows,{name:sheet.nom,instructions}));
    }catch(e){fail(res,e,"Export impossible");}
  });

  app.post("/api/stock/excel/:key/import",requireAuth,need("stock","view"),async(req,res)=>{
    try{
      const key=req.params.key,sheet=SHEETS[key];
      if(!sheet||sheet.exportOnly)return res.status(404).json({error:"Import non disponible pour cet écran."});
      if(["magasins","categories"].includes(key)&&!can(req.user,"stock_configuration","view"))return res.status(403).json({error:"La rubrique Configuration du stock ne vous est pas ouverte."});
      if(!can(req.user,...sheet.right))return res.status(403).json({error:"Vous n'avez pas le droit d'importer dans cet écran."});
      const buffer=Buffer.from(String(req.body?.file||""),"base64");
      if(!buffer.length||buffer.length>3*1024*1024)return res.status(400).json({error:"Fichier Excel manquant ou supérieur à 3 Mo."});
      const matrix=readXlsx(buffer);
      const header=(matrix[0]||[]).map(normHeader);
      const colIndex=new Map(sheet.cols.map(c=>[c[0],header.findIndex(x=>x===normHeader(c[1])||x===c[0])]));
      const missing=sheet.cols.filter(c=>c[2]&&colIndex.get(c[0])<0).map(c=>c[1].replace(" *",""));
      if(missing.length)return res.status(400).json({error:"Colonnes manquantes : "+missing.join(", ")+". Téléchargez le modèle."});
      const rows=matrix.slice(1).map((cells,i)=>({ligne:i+2,v:Object.fromEntries(sheet.cols.map(c=>[c[0],colIndex.get(c[0])>=0?cells[colIndex.get(c[0])]:""]))}))
        .filter(r=>Object.values(r.v).some(x=>txt(x)!==""));
      if(!rows.length)return res.status(400).json({error:"Aucune ligne à importer."});
      const hash=crypto.createHash("sha1").update(buffer).digest("hex").slice(0,12);
      // ?stream=1 : réponse NDJSON avec l'avancement (pour la barre de progression), puis le résultat.
      const stream=req.query.stream==="1";
      let last=-1;
      const step=(done,total)=>{if(!stream)return;const pct=Math.floor(done/total*100);if(pct===last)return;last=pct;res.write(JSON.stringify({progress:{done,total}})+"\n");};
      if(stream){res.status(200);res.setHeader("Content-Type","application/x-ndjson; charset=utf-8");res.setHeader("Cache-Control","no-cache, no-transform");res.setHeader("X-Accel-Buffering","no");
        res.flushHeaders?.();step(0,rows.length);}
      let out;
      try{out=await IMPORTERS[key](trackRows(rows,step),req.user,hash);}
      catch(e){if(!stream)throw e;console.error("Import stock",e);res.end(JSON.stringify({error:e.status?e.message:"Import impossible : "+(e.message||"erreur serveur")})+"\n");return;}
      audit(req.user,"import_excel","stk_"+key,"",{lignes:rows.length,crees:out.crees,maj:out.maj,erreurs:out.errors.length});
      const parts=[out.crees&&out.crees+" créé(s)",out.maj&&out.maj+" mis à jour",out.ignores&&out.ignores+" déjà importé(s)"].filter(Boolean);
      const body={message:(parts.join(", ")||"Aucun changement")+(out.errors.length?" — "+out.errors.length+" ligne(s) en erreur.":"."),...out};
      if(stream)res.end(JSON.stringify({done:body})+"\n");else res.json(body);
    }catch(e){if(res.headersSent){res.end(JSON.stringify({error:e.message||"Import impossible"})+"\n");return;}
      e.status?res.status(e.status).json({error:e.message}):fail(res,e,"Import impossible");}
  });

  // Catégories : retrouve ou crée catégorie / sous-catégorie par nom.
  async function categoryResolver(){
    const cats=await get("stk_categories","?select=*");
    const find=(nom,parent)=>cats.find(c=>c.nom.toLowerCase()===nom.toLowerCase()&&(parent==null?!c.parent_id:Number(c.parent_id)===parent));
    return {cats,async ensure(nom,parent=null){
      nom=txt(nom,80);if(!nom)return null;
      let c=find(nom,parent);
      if(!c){const any=cats.find(x=>x.nom.toLowerCase()===nom.toLowerCase());
        if(any&&parent==null&&!any.parent_id)c=any;
        else if(any)throw new Error("Le nom « "+nom+" » est déjà utilisé par une autre catégorie.");
        else{c=(await post("stk_categories",[{nom,parent_id:parent}]))[0];cats.push(c);c._new=true;}}
      return c;}};
  }
  const IMPORTERS={
    async categories(rows){
      const r=await categoryResolver(),errors=[];let crees=0;
      for(const {ligne,v} of rows){try{
        const top=await r.ensure(v.categorie);if(!top)throw new Error("Catégorie obligatoire.");if(top._new){crees++;top._new=false;}
        if(txt(v.sous_categorie)){const sub=await r.ensure(v.sous_categorie,top.id);if(sub._new){crees++;sub._new=false;}}
      }catch(e){errors.push({ligne,erreur:e.message});}}
      return {crees,maj:0,errors};
    },
    async fournisseurs(rows,user){
      const existing=await get("stk_fournisseurs","?select=id,nom,code"),errors=[];let crees=0,maj=0;
      for(const {ligne,v} of rows){try{
        const o=/^(etr|étr|imp|int)/i.test(txt(v.origine))?"Étranger":/^loc/i.test(txt(v.origine))?"Local":null;
        const body=fournisseurBody({...v,origine:o,devise:txt(v.devise).toUpperCase().replace(/^DA$/,"DZD"),actif:yes(v.actif)});
        const cur=existing.find(f=>f.nom.toLowerCase()===body.nom.toLowerCase());
        if(cur){await patch("stk_fournisseurs","?id=eq."+cur.id,{...body,modifie_le:new Date().toISOString()});maj++;}
        else{const row=(await post("stk_fournisseurs",[{...body,cree_par:who(user).nom}]))[0];existing.push(row);crees++;}
      }catch(e){errors.push({ligne,erreur:/23505|duplicate/.test(e.message)?"Nom ou code déjà utilisé.":e.message});}}
      return {crees,maj,errors};
    },
    async magasins(rows,user){
      const s=await scope(user),allowed=new Set(await allowedUnitsForUser(user)),errors=[];let crees=0,maj=0;
      const canEdit=can(user,"stock_magasins","edit");
      for(const {ligne,v} of rows){try{
        const code=txt(v.code,30).toUpperCase(),nom=txt(v.nom,120);if(!code||!nom)throw new Error("Code et nom obligatoires.");
        const body={nom,localisation:txt(v.localisation,200)||null,responsable_nom:txt(v.responsable,120)||null,description:txt(v.description,500)||null,statut:/^inactif/i.test(txt(v.statut))?"Inactif":"Actif"};
        let m=s.mags.find(x=>x.code===code);
        if(m){if(!canEdit)throw new Error("Modification de magasin non autorisée.");await patch("stk_magasins","?id=eq."+m.id,{...body,modifie_le:new Date().toISOString()});maj++;}
        else{m=(await post("stk_magasins",[{...body,code,cree_par:who(user).nom}]))[0];m.unites=[];crees++;}
        if(txt(v.unites)){const want=list(v.unites).filter(u=>allowed.has(u)),cur=m.unites||[];
          const add=want.filter(u=>!cur.includes(u));if(add.length)await post("stk_magasin_unites",add.map(unite=>({magasin_id:m.id,unite})),"magasin_id");
          const unknown=list(v.unites).filter(u=>!allowed.has(u));if(unknown.length)errors.push({ligne,erreur:"Unités ignorées (hors de vos unités) : "+unknown.join(", ")});}
      }catch(e){errors.push({ligne,erreur:/23505|duplicate/.test(e.message)?"Code déjà utilisé.":e.message});}}
      return {crees,maj,errors};
    },
    async emplacements(rows,user){
      const s=await scope(user),errors=[];let crees=0,maj=0;
      for(const {ligne,v} of rows){try{
        const m=s.mags.find(x=>x.code===txt(v.magasin,30).toUpperCase());if(!m)throw new Error("Magasin inconnu : "+txt(v.magasin));
        if(!s.ids.has(m.id))throw new Error("Magasin "+m.code+" hors de votre périmètre.");
        const code=txt(v.code,40).toUpperCase();if(!code)throw new Error("Code obligatoire.");
        const e=m.emplacements.find(x=>x.code===code),ou=k=>txt(v[k])||undefined;
        const sens=txt(v.orientation).toUpperCase()[0];
        if(sens&&!["H","V"].includes(sens))throw new Error("Sens de la longueur : Horizontal ou Vertical.");
        if(Boolean(ou("x_m"))!==Boolean(ou("y_m"))&&e?.pos_x==null)throw new Error("Indiquez les deux positions (gauche et haut) pour placer l'emplacement.");
        // Cellule vide ou ancien fichier sans la colonne : la valeur déjà enregistrée reste.
        const mes=placeMeasures({longueur_m:ou("longueur_m"),largeur_m:ou("largeur_m"),hauteur_m:ou("hauteur_m"),nb_etageres:ou("nb_etageres"),nb_travees:ou("nb_travees"),x_m:ou("x_m"),y_m:ou("y_m"),orientation:sens||undefined});
        if(mes.error)throw new Error(mes.error);
        const body={nom:txt(v.description,120)||null,type:PLACE_TYPES.find(t=>t.toLowerCase()===txt(v.type).toLowerCase())||"Rayonnage",...mes.body};
        if(e){await patch("stk_emplacements","?id=eq."+e.id,body);maj++;}else{const row=(await post("stk_emplacements",[{magasin_id:m.id,code,...body}]))[0];m.emplacements.push(row);crees++;}
      }catch(e){errors.push({ligne,erreur:e.message});}}
      return {crees,maj,errors};
    },
    async kits(rows,user){
      const errors=[];let crees=0,maj=0;
      const [pieces,kits]=await Promise.all([all("stk_pieces","?select=id,reference,actif&order=id.asc"),get("stk_kits_pm","?select=*")]);
      const tags=[...new Set(rows.map(r=>txt(r.v.machine,80)).filter(Boolean))];
      const machines=new Set(tags.length?(await get("machines","?select=tag&tag=in.("+tags.map(t=>enc('"'+t.replace(/"/g,"")+'"')).join(",")+")")).map(m=>m.tag):[]);
      for(const {ligne,v} of rows){try{
        const tag=txt(v.machine,80),freq=txt(v.frequence,60)||null,q=num(v.quantite);
        if(!machines.has(tag))throw new Error("Machine inconnue : "+tag);
        const p=pieces.find(x=>x.reference===txt(v.reference,60).toUpperCase());if(!p||p.actif===false)throw new Error("Pièce inconnue ou inactive : "+txt(v.reference));
        if(!(q>0))throw new Error("Quantité positive obligatoire.");
        const k=kits.find(x=>x.machine_tag===tag&&x.piece_id===p.id&&(x.frequence||null)===freq);
        if(k){await patch("stk_kits_pm","?id=eq."+k.id,{quantite:q});maj++;}else{const row=(await post("stk_kits_pm",[{machine_tag:tag,frequence:freq,piece_id:p.id,quantite:q,cree_par:who(user).nom}]))[0];kits.push(row);crees++;}
      }catch(e){errors.push({ligne,erreur:e.message});}}
      return {crees,maj,errors};
    },
    async stock(rows,user,hash){
      const s=await scope(user),errors=[];let crees=0,ignores=0;
      const pieces=await all("stk_pieces","?select=id,reference,actif,unite_affectee,unites_affectees,magasin_id&order=id.asc"),visible=await pieceVisibility(user);
      for(const {ligne,v} of rows){try{
        const m=s.mags.find(x=>x.code===txt(v.magasin,30).toUpperCase());if(!m)throw new Error("Magasin inconnu : "+txt(v.magasin));
        if(!s.ids.has(m.id))throw new Error("Magasin "+m.code+" hors de vos unités.");
        const p=pieces.find(x=>x.reference===txt(v.reference,60).toUpperCase());if(!p||p.actif===false||!visible(p))throw new Error("Pièce inconnue, inactive ou non visible : "+txt(v.reference));
        const e=txt(v.emplacement)?m.emplacements.find(x=>x.code===txt(v.emplacement,40).toUpperCase()):null;
        if(txt(v.emplacement)&&!e)throw new Error("Emplacement inconnu dans "+m.code+" : "+txt(v.emplacement));
        const q=num(v.quantite);if(!(q>0))throw new Error("Quantité positive obligatoire.");
        const type=/^entr/i.test(txt(v.type))?"ENTREE":"INITIAL";
        const r=await apply(user,[{type,piece_id:p.id,magasin_id:m.id,emplacement_id:e?.id||0,quantite:q,sens:"+",motif:txt(v.motif,300)||"Import Excel",cle:"import:"+hash+":"+ligne}]);
        if(r?.[0]?.statut==="deja_applique")ignores++;else crees++;
      }catch(e){errors.push({ligne,erreur:e.message});}}
      return {crees,maj:0,ignores,errors};
    },
    async pieces(rows,user,hash){
      let fl=null;const fournisseursList=async()=>fl||(fl=await get("stk_fournisseurs","?select=id,nom").catch(()=>[]));
      const s=await scope(user),admin=isAdmin(user),mine=new Set(await allowedUnitsForUser(user)),errors=[];let crees=0,maj=0;
      const canQty=can(user,"stock_mouvements","create");
      const r=await categoryResolver();
      const existing=await all("stk_pieces","?select=*&order=id.asc");
      const tags=[...new Set(rows.flatMap(x=>list(x.v.machines)))];
      const machines=new Set(tags.length?(await get("machines","?select=tag&tag=in.("+tags.map(t=>enc('"'+t.replace(/"/g,"")+'"')).join(",")+")")).map(m=>m.tag):[]);
      const links=await all("stk_piece_machines","?select=piece_id,machine_tag&order=id.asc");
      for(const {ligne,v} of rows){try{
        const reference=txt(v.reference,60).toUpperCase(),designation=txt(v.designation,200);
        if(!reference||!designation)throw new Error("Référence et désignation obligatoires.");
        const cur=existing.find(p=>p.reference===reference);
        const top=txt(v.categorie)?await r.ensure(v.categorie):null;
        if(txt(v.sous_categorie)&&top)await r.ensure(v.sous_categorie,top.id);
        const units=list(v.unites);
        const before=new Set(cur?pieceUnits(cur):[]);
        if(!admin&&units.some(u=>!mine.has(u)&&!before.has(u)))throw new Error("Unités hors des vôtres : "+units.filter(u=>!mine.has(u)).join(", "));
        const m=txt(v.magasin)?s.mags.find(x=>x.code===txt(v.magasin,30).toUpperCase()):null;
        if(txt(v.magasin)&&!m)throw new Error("Magasin inconnu : "+txt(v.magasin));
        if(m&&!s.ids.has(m.id))throw new Error("Magasin "+m.code+" hors de vos unités.");
        const e=m&&txt(v.emplacement)?m.emplacements.find(x=>x.code===txt(v.emplacement,40).toUpperCase()):null;
        if(txt(v.emplacement)&&!e)throw new Error("Emplacement inconnu : "+txt(v.emplacement));
        const min=txt(v.stock_min)?num(v.stock_min):0;if(!(min>=0))throw new Error("Stock minimum invalide.");
        const pu=txt(v.prix_unitaire)?Math.round(num(String(v.prix_unitaire).replace(/\s/g,"").replace(",","."))*100)/100:null;
        if(pu!=null&&!(pu>=0))throw new Error("Prix unitaire invalide.");
        const fr=txt(v.fournisseur)?(await fournisseursList()).find(f=>f.nom.toLowerCase()===txt(v.fournisseur,160).toLowerCase()):null;
        const orig=/^imp/i.test(txt(v.origine))?"Importée":/^loc/i.test(txt(v.origine))?"Locale":null;
        const dl=txt(v.delai_appro_jours)?Math.round(num(v.delai_appro_jours)):null;if(dl!=null&&!(dl>=0))throw new Error("Délai d'approvisionnement invalide.");
        const dev=txt(v.devise).toUpperCase().replace("DA","DZD").replace("$","USD").replace("€","EUR");
        let money={};
        if(can(user,"stock_couts","edit")&&["USD","EUR"].includes(dev)&&txt(v.prix_devise)){
          const pd=Math.round(num(String(v.prix_devise).replace(/\s/g,"").replace(",","."))*100)/100;if(!(pd>=0))throw new Error("Prix en devise invalide.");
          const r=await rates.tauxPour(dev);money={devise:dev,prix_devise:pd,taux_change:r.taux,taux_date:r.maj_le,prix_unitaire:convertir(pd,r.taux)};
        }else if(txt(v.prix_unitaire)&&can(user,"stock_couts","edit"))money={prix_unitaire:pu,devise:"DZD",prix_devise:null,taux_change:null,taux_date:null};
        const crit=({a:"Haute",b:"Moyenne",c:"Basse"})[txt(v.criticite).toLowerCase()]||["Haute","Moyenne","Basse"].find(c=>c.toLowerCase()===txt(v.criticite).toLowerCase())||"Moyenne";
        const mode=modeAchat(/^(par )?bag/i.test(txt(v.mode_achat))?"Bagage personnel":/^(by |en )?(cash|esp)/i.test(txt(v.mode_achat))?"Cash":/^(par |by )?(l'|une )?(exp[eé]d|ship)/i.test(txt(v.mode_achat))?"Expédition":/^(par |by )?(la )?supply/i.test(txt(v.mode_achat))?"Supply chain":/^(par )?ach/i.test(txt(v.mode_achat))?"Acheteur":"",orig||cur?.origine);
        const body={designation,categorie_id:top?.id||null,sous_categorie:txt(v.sous_categorie,120)||null,fabricant:txt(v.fabricant,120)||null,ref_fabricant:txt(v.ref_fabricant,120)||null,...(txt(v.numero_ca)?{numero_ca:txt(v.numero_ca,60).toUpperCase()}:{}),...(txt(v.code_erp)?{code_article:txt(v.code_erp,60).toUpperCase()}:{}),
          modele:txt(v.modele,120)||null,unite:txt(v.unite_mesure,40)||"Pièce",criticite:crit,stock_min:min,...money,...(txt(v.origine)?{origine:orig}:{}),...(txt(v.pays_origine)?{pays_origine:txt(v.pays_origine,80)}:{}),...(mode?{mode_achat:mode}:{}),...(txt(v.fournisseur)?{fournisseur:fr?.nom||txt(v.fournisseur,160),fournisseur_id:fr?.id||null}:{}),...(dl!=null?{delai_appro_jours:dl}:{}),description:txt(v.description,2000)||null,actif:yes(v.actif),
          unites_affectees:units,unite_affectee:units[0]||null,magasin_id:m?.id||null,emplacement_id:e?.id||null};
        let id;
        if(cur){await patch("stk_pieces","?id=eq."+cur.id,{...body,modifie_le:new Date().toISOString()});id=cur.id;maj++;}
        else{const row=(await post("stk_pieces",[{...body,reference,cree_par:who(user).nom}]))[0];existing.push(row);id=row.id;crees++;
          const q=txt(v.qte_initiale)?num(v.qte_initiale):0;
          if(q>0){if(!m)errors.push({ligne,erreur:"Quantité initiale ignorée : indiquez le magasin."});
            else if(!canQty)errors.push({ligne,erreur:"Quantité initiale ignorée : droit de mouvement requis."});
            else await apply(user,[{type:"INITIAL",piece_id:id,magasin_id:m.id,emplacement_id:e?.id||0,quantite:q,sens:"+",motif:"Import Excel (création)",cle:"import:"+hash+":"+ligne}]);}}
        const wanted=list(v.machines),unknown=wanted.filter(t=>!machines.has(t)),add=wanted.filter(t=>machines.has(t)&&!links.some(l=>l.piece_id===id&&l.machine_tag===t));
        if(add.length){await post("stk_piece_machines",add.map(machine_tag=>({piece_id:id,machine_tag})),"id");add.forEach(t=>links.push({piece_id:id,machine_tag:t}));}
        if(unknown.length)errors.push({ligne,erreur:"Machines inconnues ignorées : "+unknown.join(", ")});
      }catch(e){errors.push({ligne,erreur:e.message});}}
      return {crees,maj,errors};
    }
  };
}
