// Module Production (TRS) : routes /api/production/*.
// Administrateurs du module : comptes « admin » et « admin2 » (même liste que le module IA). Ils choisissent
// dans Production › Paramètres qui d'autre y accède (table prd_acces). Tout autre compte, administrateur
// compris, reçoit 404. Pannes, PM et Operating Time sont lus, jamais modifiés.
import {isAiAdmin} from "./ai/routes.js";
import {postgrestInList} from "./operatingCritical.js";
import {EQUIPES,decaler,lireCadence,lireSaisie,nbJours} from "../client/src/production/trsModel.js";
import {HEURES_DEFAUT,JOURS_AVANT,arretsAuto,evenementPM,evenementPanne,heureValide} from "../client/src/production/syncModel.js";
import {validDate} from "../client/src/operating/entryModel.js";

export const isProductionUnit=unite=>/^U\d/i.test(String(unite||""));

const enc=encodeURIComponent;
const author=u=>[u?.nom,u?.prenom].filter(Boolean).join(" ")||u?.username||"Admin";
const algiersToday=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Algiers",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const UUID=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const unitOk=unite=>/^[A-Za-z0-9_-]{1,40}$/.test(unite)&&isProductionUnit(unite);
const refuse=(status,message)=>Object.assign(new Error(message),{status});

export function registerProductionRoutes(app,{requireAuth,supabaseRequest,supabaseReadAll,readCriticalTags,today=algiersToday}){
  // Droit d'un compte : { role:"admin"|"responsable"|"lecture", unites:null (toutes) | Set }, ou null.
  async function droits(user){
    if(isAiAdmin(user))return {role:"admin",unites:null};
    const id=String(user?.supabase_id||user?.id||"");
    if(!UUID.test(id)||user.actif===false)return null;
    const rows=await supabaseRequest("prd_acces",{query:"?select=role,unites&effectif_id=eq."+id+"&limit=1"});
    return rows[0]?{role:rows[0].role,unites:rows[0].unites?.length?new Set(rows[0].unites):null}:null;
  }
  const dansPerimetre=(req,unite)=>!req.prd.unites||req.prd.unites.has(unite);
  const niveau={lecture:["lecture","responsable","admin"],responsable:["responsable","admin"],admin:["admin"]};
  // Lecture pour les GET, responsable pour les écritures, admin pour les paramètres.
  const route=(method,path,handler,role=method==="get"?"lecture":"responsable")=>app[method]("/api/production"+path,requireAuth,async(req,res)=>{
    res.set("Cache-Control","no-store");
    try{
      req.prd=await droits(req.user);
      if(!req.prd)throw refuse(404,"Introuvable");
      if(!niveau[role].includes(req.prd.role))throw refuse(403,"Votre accès au module Production ne permet pas cette action.");
      await handler(req,res);
    }
    catch(error){
      if(error.status)return res.status(error.status).json({error:error.message});
      if(/prd_saisies_poste_uq/.test(error.message))return res.status(409).json({error:"Une saisie existe déjà pour cette machine, cette date, cette équipe, ce produit et ce lot."});
      if(/prd_cadences_machine_produit_uq/.test(error.message))return res.status(409).json({error:"Ce produit a déjà une cadence sur cette machine."});
      console.error("[production]",req.method,req.path,error.message);
      return res.status(502).json({error:"Le module Production n’a pas pu joindre la base de données. Réessayez."});
    }
  });
  const idOf=req=>{if(!/^\d{1,15}$/.test(req.params.id))throw refuse(404,"Élément introuvable.");return req.params.id;};
  const one=async(table,id)=>{const rows=await supabaseRequest(table,{query:"?select=*&id=eq."+id+"&limit=1"});if(!rows[0])throw refuse(404,"Élément introuvable.");return rows[0];};
  async function machineOf(req,tag){
    const rows=await supabaseRequest("machines",{query:"?select=tag,unite,actif&tag=eq."+enc(tag)+"&limit=1"});
    if(!rows[0]||Number(rows[0].actif)!==1||!isProductionUnit(rows[0].unite))throw refuse(400,"Machine de production introuvable ou inactive.");
    if(!dansPerimetre(req,rows[0].unite))throw refuse(403,"Cette machine n’est pas dans vos unités.");
    return rows[0];
  }
  const insert=async(table,body)=>(await supabaseRequest(table,{method:"POST",query:"?select=*",prefer:"return=representation",body}))[0];
  const patch=async(table,id,body)=>{
    const rows=await supabaseRequest(table,{method:"PATCH",query:"?select=*&id=eq."+id,prefer:"return=representation",body:{...body,updated_at:new Date().toISOString()}});
    if(!rows[0])throw refuse(404,"Élément introuvable.");
    return rows[0];
  };
  // Une machine ne peut pas être ouverte plus de 24 h le même jour, toutes équipes confondues.
  async function checkDay(row,id){
    const rows=await supabaseRequest("prd_saisies",{query:"?select=id,minutes_ouverture&machine_tag=eq."+enc(row.machine_tag)+"&date_jour=eq."+row.date_jour});
    const total=rows.filter(r=>String(r.id)!==String(id||"")).reduce((sum,r)=>sum+Number(r.minutes_ouverture),row.minutes_ouverture);
    if(total>1440)throw refuse(400,"Le temps d’ouverture de cette machine dépasse 24 heures pour cette journée.");
  }
  // « Mémoriser la cadence » : seulement si ce produit n'en a pas encore sur cette machine.
  async function remember(row,by){
    try{
      const known=await supabaseRequest("prd_cadences",{query:"?select=produit&machine_tag=eq."+enc(row.machine_tag)});
      if(known.some(c=>c.produit.toLowerCase()===row.produit.toLowerCase()))return;
      const {machine_tag,produit,cadence_heure,cadence_base,unite_comptee}=row;
      await insert("prd_cadences",{machine_tag,produit,cadence_heure,cadence_base,unite_comptee,modifie_par:by});
    }catch(error){console.error("[production] cadence non mémorisée :",error.message);}
  }

  // Événements des autres modules (lecture seule) pour des machines et une période.
  async function evenements(tags,du,au){
    if(!tags.length)return [];
    const liste=enc(postgrestInList(tags)),debut=decaler(du,-JOURS_AVANT),fin=decaler(au,1);
    const [pannes,pms]=await Promise.all([
      supabaseReadAll("pannes","?select=id,wo,machine,date_panne,heure_panne,date_debut,downtime,statut,probleme&machine=in."+liste+"&date_panne=gte."+debut+"&date_panne=lte."+fin+"T99&order=id.asc"),
      supabaseReadAll("pm_realisees","?select=id,machine_tag,date_debut,date_fin,downtime,commentaire&machine_tag=in."+liste+"&downtime=gt.0&date_debut=gte."+debut+"&date_debut=lte."+fin+"T99&order=id.asc")
    ]);
    return [...pannes.map(evenementPanne),...pms.map(evenementPM)];
  }
  const cadenceDe=async(req,id)=>{const old=await one("prd_cadences",id);await machineOf(req,old.machine_tag).catch(e=>{if(e.status===403||req.prd.role!=="admin")throw e;});return old;};
  const saisieDe=async(req,id)=>{const old=await one("prd_saisies",id);if(!dansPerimetre(req,old.unite))throw refuse(404,"Élément introuvable.");return old;};

  route("get","/context",async(req,res)=>{
    const [machines,critical,cadences,settings,unites]=await Promise.all([
      supabaseReadAll("machines","?select=id,tag,designation,unite&actif=eq.1&order=tag.asc"),
      readCriticalTags(),
      supabaseReadAll("prd_cadences","?select=*&order=machine_tag.asc,produit.asc"),
      supabaseRequest("prd_parametres",{query:"?select=objectif_trs,equipes&id=eq.1"}),
      supabaseRequest("prd_unites",{query:"?select=unite,responsable"})
    ]);
    const parc=machines.filter(m=>isProductionUnit(m.unite)&&dansPerimetre(req,m.unite)),tags=new Set(parc.map(m=>m.tag));
    res.json({aujourdhui:today(),objectif:Number(settings[0]?.objectif_trs??85),cadences:req.prd.role==="admin"?cadences:cadences.filter(c=>tags.has(c.machine_tag)),
      moi:{role:req.prd.role,nom:author(req.user)},equipes:{...HEURES_DEFAUT,...(settings[0]?.equipes||{})},responsables:Object.fromEntries(unites.map(u=>[u.unite,u.responsable])),
      machines:parc.map(m=>({tag:m.tag,designation:m.designation||"",unite:m.unite,critique:critical.has(m.tag)}))});
  });
  route("get","/saisies",async(req,res)=>{
    const {du,au}=req.query;
    if(!validDate(du)||!validDate(au)||du>au||nbJours(du,au)>735)throw refuse(400,"Période invalide.");
    const [toutes,cadences]=await Promise.all([
      supabaseReadAll("prd_saisies","?select=*&date_jour=gte."+du+"&date_jour=lte."+au+"&order=date_jour.desc"),
      supabaseReadAll("prd_cadences","?select=id,machine_tag&order=id.asc")
    ]);
    const saisies=toutes.filter(r=>dansPerimetre(req,r.unite)),tags=[...new Set(saisies.map(r=>r.machine_tag))];
    // Operating Time et PM en retard : seulement pour les machines suivies dans ce module.
    let suivies=[...new Set([...tags,...cadences.map(c=>c.machine_tag)])];
    if(req.prd.unites&&suivies.length){
      const parc=await supabaseReadAll("machines","?select=id,tag,unite&tag=in."+enc(postgrestInList(suivies))+"&order=id.asc");
      const permises=new Set([...tags,...parc.filter(m=>dansPerimetre(req,m.unite)).map(m=>m.tag)]);suivies=suivies.filter(t=>permises.has(t));
    }
    const liste=enc(postgrestInList(suivies)),jour=today();
    const [liens,operating,pm]=await Promise.all([
      evenements(tags,du,au),
      suivies.length?supabaseReadAll("operating_time","?select=id,machine,date_jour,heures_marche&machine=in."+liste+"&date_jour=gte."+du+"&date_jour=lte."+au+"&order=id.asc"):[],
      suivies.length?supabaseReadAll("pm_programmees","?select=id,machine_tag,date_prevue,statut&machine_tag=in."+liste+"&date_prevue=lt."+jour+"&statut=eq."+enc("Planifiée")+"&order=id.asc"):[]
    ]);
    const parMachine=new Map();for(const e of liens)parMachine.set(e.machine,[...(parMachine.get(e.machine)||[]),e]);
    res.json({saisies:saisies.map(r=>({...r,auto:arretsAuto(r,parMachine.get(r.machine_tag)||[])})),suivies,
      operating:operating.map(({machine,date_jour,heures_marche})=>({machine,date_jour,heures_marche})),
      pmRetard:pm.map(({machine_tag,date_prevue})=>({machine_tag,date_prevue}))});
  });
  // Ce que les autres modules savent de cette machine ce jour-là, pour préremplir la saisie.
  route("get","/evenements",async(req,res)=>{
    const machine=String(req.query.machine||""),date=String(req.query.date||"");
    if(!machine||!validDate(date))throw refuse(400,"Machine et date obligatoires.");
    if(req.prd.unites)await machineOf(req,machine);
    const [liens,operating]=await Promise.all([
      evenements([machine],date,date),
      supabaseRequest("operating_time",{query:"?select=heures_marche&machine=eq."+enc(machine)+"&date_jour=eq."+date+"&limit=1"})
    ]);
    res.json({evenements:liens,operating:operating[0]?Number(operating[0].heures_marche):null});
  });
  route("post","/saisies",async(req,res)=>{
    const {row,error}=lireSaisie(req.body,today());
    if(error)throw refuse(400,error);
    const machine=await machineOf(req,row.machine_tag);
    await checkDay(row);
    const by=author(req.user);
    const saved=await insert("prd_saisies",{...row,unite:machine.unite,cree_par:by});
    if(req.body.memoriser===true)await remember(row,by);
    res.status(201).json(saved);
  });
  route("put","/saisies/:id",async(req,res)=>{
    const id=idOf(req),{row,error}=lireSaisie(req.body,today());
    if(error)throw refuse(400,error);
    const old=await saisieDe(req,id);
    // Une machine devenue inactive garde ses anciennes saisies modifiables.
    const unite=old.machine_tag===row.machine_tag?old.unite:(await machineOf(req,row.machine_tag)).unite;
    await checkDay(row,id);
    const by=author(req.user);
    const saved=await patch("prd_saisies",id,{...row,unite,modifie_par:by});
    if(req.body.memoriser===true)await remember(row,by);
    res.json(saved);
  });
  route("post","/cadences",async(req,res)=>{
    const {row,error}=lireCadence(req.body);
    if(error)throw refuse(400,error);
    await machineOf(req,row.machine_tag);
    res.status(201).json(await insert("prd_cadences",{...row,modifie_par:author(req.user)}));
  });
  route("put","/cadences/:id",async(req,res)=>{
    const id=idOf(req),{row,error}=lireCadence(req.body);
    if(error)throw refuse(400,error);
    const old=await cadenceDe(req,id);
    if(old.machine_tag!==row.machine_tag)await machineOf(req,row.machine_tag);
    res.json(await patch("prd_cadences",id,{...row,modifie_par:author(req.user)}));
  });
  for(const [path,table,lire] of [["/saisies/:id","prd_saisies",saisieDe],["/cadences/:id","prd_cadences",cadenceDe]])
    route("delete",path,async(req,res)=>{
      const id=idOf(req);await lire(req,id);
      const rows=await supabaseRequest(table,{method:"DELETE",query:"?select=id&id=eq."+id,prefer:"return=representation"});
      if(!rows?.length)throw refuse(404,"Élément introuvable.");
      res.json({ok:true});
    });
  route("put","/objectif",async(req,res)=>{
    const objectif=Number(req.body?.objectif_trs);
    if(!Number.isFinite(objectif)||objectif<1||objectif>100)throw refuse(400,"L’objectif TRS doit être compris entre 1 et 100 %.");
    const saved=await patch("prd_parametres",1,{objectif_trs:objectif,modifie_par:author(req.user)});
    res.json({objectif:Number(saved.objectif_trs)});
  },"admin");

  // --- Paramètres (admin et admin2) : accès au module, responsable de chaque unité, début des postes.
  const lite=p=>({id:p.id,nom:[p.nom,p.prenom].filter(Boolean).join(" "),fonction:p.fonction||"",service:p.service||""});
  route("get","/reglages",async(_req,res)=>{
    const [people,rows]=await Promise.all([
      supabaseRequest("effectif",{query:"?select=id,nom,prenom,fonction,service,role,actif&actif=eq.true&order=nom.asc,prenom.asc"}),
      supabaseRequest("prd_acces",{query:"?select=effectif_id,role,unites"})
    ]);
    const acces=new Map(rows.map(r=>[r.effectif_id,r])),admins=people.filter(p=>isAiAdmin(p));
    res.json({admins:admins.map(lite),membres:people.filter(p=>acces.has(p.id)&&!isAiAdmin(p)).map(p=>({...lite(p),role:acces.get(p.id).role,unites:acces.get(p.id).unites||[]})),
      personnes:people.filter(p=>!acces.has(p.id)&&!isAiAdmin(p)).map(lite)});
  },"admin");
  route("put","/acces/:pid",async(req,res)=>{
    const id=String(req.params.pid),role=req.body?.role,unites=[...new Set((Array.isArray(req.body?.unites)?req.body.unites:[]).map(String))];
    if(!UUID.test(id))throw refuse(404,"Personne introuvable.");
    if(!["responsable","lecture"].includes(role)||!unites.every(unitOk))throw refuse(400,"Accès invalide.");
    const [person]=await supabaseRequest("effectif",{query:"?select=id,role,actif&id=eq."+id+"&limit=1"});
    if(!person||person.actif!==true)throw refuse(404,"Personne introuvable.");
    if(isAiAdmin(person))throw refuse(400,"Les administrateurs du module ont déjà accès.");
    await supabaseRequest("prd_acces",{method:"POST",query:"?on_conflict=effectif_id",prefer:"resolution=merge-duplicates,return=minimal",
      body:[{effectif_id:id,role,unites,ajoute_par:author(req.user),updated_at:new Date().toISOString()}]});
    res.json({ok:true});
  },"admin");
  route("delete","/acces/:pid",async(req,res)=>{
    const id=String(req.params.pid);
    if(!UUID.test(id))throw refuse(404,"Personne introuvable.");
    await supabaseRequest("prd_acces",{method:"DELETE",query:"?effectif_id=eq."+id,prefer:"return=minimal"});
    res.json({ok:true});
  },"admin");
  route("put","/reglages",async(req,res)=>{
    const responsables=Object.entries(req.body?.responsables||{}),equipes=req.body?.equipes||{},by=author(req.user);
    if(responsables.length>40||!responsables.every(([unite])=>unitOk(unite)))throw refuse(400,"Unité invalide.");
    if(!EQUIPES.every(([code])=>heureValide(equipes[code])))throw refuse(400,"Heure de début du poste invalide.");
    if(responsables.length)await supabaseRequest("prd_unites",{method:"POST",query:"?on_conflict=unite",prefer:"resolution=merge-duplicates,return=minimal",
      body:responsables.map(([unite,nom])=>({unite,responsable:String(nom||"").replace(/\s+/g," ").trim().slice(0,120),modifie_par:by,updated_at:new Date().toISOString()}))});
    await patch("prd_parametres",1,{equipes:Object.fromEntries(EQUIPES.map(([code])=>[code,equipes[code]])),modifie_par:by});
    res.json({ok:true});
  },"admin");

  // Rôle renvoyé par /api/me pour afficher ou non le module. En cas de doute : pas d'accès.
  return {role:user=>droits(user).then(d=>d?.role||false).catch(()=>false)};
}
