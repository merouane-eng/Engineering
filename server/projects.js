// Gestion de projets : API du module (tables additives prj_*, voir supabase/migrations/20261219210000_gestion_projets.sql).
// Droits : module « projets » de accessPolicy.js (Voir / Ajouter / Modifier), admins d'office, autres comptes sur décision de l'admin.
// Coût : aucune tâche planifiée ni Realtime ; chaque onglet charge ses données à l'ouverture, colonnes choisies,
// tableau de bord en cache mémoire 30 s (vidé à chaque écriture), documents envoyés directement au stockage par URL signée.
import {makeMultiSheetXlsx} from "./excel.js";
import {PROJECT_CATEGORIES,PROJECT_STATUSES,TASK_STATUSES,PRIORITIES,MILESTONE_STATUSES,EXPENSE_CATEGORIES,EXPENSE_STATUSES,RESOURCE_TYPES,
  RISK_STATUSES,ISSUE_STATUSES,ISSUE_TYPES,DOC_CATEGORIES,DEFAULT_STAGES,RECEPTION_TEMPLATE,DONE_TASK,CLOSED_PROJECT,
  projectKpis,projectDelayed,rollupTasks,createsCycle,riskLevel,labelOf,addDays} from "../client/src/projects/projectModel.js";
import {tr} from "../client/src/projects/projectI18n.js";

const enc=encodeURIComponent;
const ids=list=>list.map(v=>enc(String(v))).join(",");
const keys=list=>new Set(list.map(x=>x[0]));
const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Algiers",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const author=u=>[u?.nom,u?.prenom].filter(Boolean).join(" ")||u?.matricule||"Utilisateur";
const userId=u=>String(u?.supabase_id||u?.id||"");
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bad=(msg,status=400)=>Object.assign(new Error(msg),{status});
const MAX_DOC=10*1024*1024;

// Types de champs : validation stricte de tout ce qui vient du navigateur.
const T={
  text:(v,max=4000)=>v==null||v===""?null:String(v).trim().slice(0,max)||null,
  short:v=>T.text(v,200),
  date:v=>{if(v==null||v==="")return null;const s=String(v).slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(s))throw bad("Date invalide : "+v);return s;},
  datetime:v=>{if(v==null||v==="")return null;const d=new Date(v);if(isNaN(d))throw bad("Date et heure invalides.");return d.toISOString();},
  money:v=>{if(v==null||v==="")return null;const n=Number(String(v).replace(/\s/g,"").replace(",","."));if(!Number.isFinite(n)||n<0||n>1e12)throw bad("Montant invalide.");return Math.round(n*100)/100;},
  num:v=>{if(v==null||v==="")return null;const n=Number(String(v).replace(",","."));if(!Number.isFinite(n)||n<0||n>1e9)throw bad("Nombre invalide.");return n;},
  pct:v=>{if(v==null||v==="")return 0;const n=Number(String(v).replace(",","."));if(!Number.isFinite(n))throw bad("Pourcentage invalide.");return Math.min(100,Math.max(0,Math.round(n*10)/10));},
  scale:v=>{const n=Number(v);if(!Number.isInteger(n)||n<1||n>5)throw bad("Valeur 1 à 5 attendue.");return n;},
  bool:v=>v===true||v==="true"||v===1||v==="1",
  uuid:v=>{if(v==null||v==="")return null;if(!UUID.test(String(v)))throw bad("Personne invalide.");return String(v);},
  uuids:v=>(Array.isArray(v)?v:[]).filter(x=>UUID.test(String(x))).slice(0,200).map(String),
  int:v=>{if(v==null||v==="")return null;const n=Number(v);if(!Number.isInteger(n))throw bad("Identifiant invalide.");return n;},
  enumOf:list=>v=>{if(v==null||v==="")return undefined;if(!keys(list).has(v))throw bad("Valeur non reconnue : "+v);return v;}
};

const PROJECT_FIELDS={titre:T.short,description:T.text,categorie:T.enumOf(PROJECT_CATEGORIES),type_projet:T.short,chef_projet_id:T.uuid,service:T.short,unite:T.short,
  debut_prevu:T.date,fin_prevue:T.date,debut_reel:T.date,fin_reelle:T.date,priorite:T.enumOf(PRIORITIES),statut:T.enumOf(PROJECT_STATUSES),etape:T.short,
  budget_estime:T.money,budget_approuve:T.money,avancement:T.pct,avancement_manuel:T.bool,objectifs:T.text,livrables:T.text,specifications:T.text,
  evaluation_finale:T.text,note_finale:v=>v==null||v===""?null:T.scale(v),archive:T.bool};
const TASK_FIELDS={titre:T.short,description:T.text,responsable_id:T.uuid,service:T.short,debut:T.date,echeance:T.date,priorite:T.enumOf(PRIORITIES),
  statut:T.enumOf(TASK_STATUSES),avancement:T.pct,poids:v=>v==null||v===""?1:T.num(v),duree_estimee_h:T.num,duree_reelle_h:T.num,ordre:T.int,parent_id:T.int,reunion_id:T.int};

// Sections génériques d'un projet (lecture à l'ouverture de l'onglet, écriture champ par champ).
const SECTIONS={
  jalons:{table:"prj_jalons",order:"date_prevue.asc",label:"Jalon",required:["nom","date_prevue"],
    fields:{nom:T.short,description:T.text,date_prevue:T.date,date_reelle:T.date,responsable_id:T.uuid,statut:T.enumOf(MILESTONE_STATUSES),commentaire:T.text}},
  depenses:{table:"prj_depenses",order:"date_depense.desc",label:"Dépense",required:["categorie","libelle","montant"],
    fields:{categorie:T.enumOf(EXPENSE_CATEGORIES),libelle:T.short,montant:T.money,date_depense:T.date,num_da:T.short,num_bc:T.short,fournisseur:T.short,statut:T.enumOf(EXPENSE_STATUSES),commentaire:T.text}},
  ressources:{table:"prj_ressources",order:"type_ressource.asc",label:"Ressource",required:["type_ressource","libelle"],
    fields:{type_ressource:T.enumOf(RESOURCE_TYPES),machine_tag:T.short,stk_piece_id:T.int,effectif_id:T.uuid,libelle:T.short,quantite:T.num,unite_mesure:T.short,debut:T.date,fin:T.date,cout_estime:T.money,commentaire:T.text}},
  risques:{table:"prj_risques",order:"id.asc",label:"Risque",required:["description","probabilite","impact"],refPrefix:"R-",
    fields:{description:T.text,categorie:T.short,probabilite:T.scale,impact:T.scale,plan_mitigation:T.text,responsable_id:T.uuid,date_cible:T.date,statut:T.enumOf(RISK_STATUSES)}},
  problemes:{table:"prj_problemes",order:"created_at.desc",label:"Problème",required:["titre"],
    fields:{titre:T.short,description:T.text,type_probleme:T.enumOf(ISSUE_TYPES),gravite:T.enumOf(PRIORITIES),responsable_id:T.uuid,date_cible:T.date,statut:T.enumOf(ISSUE_STATUSES),resolution:T.text}},
  reunions:{table:"prj_reunions",order:"debut.desc",label:"Réunion",required:["titre","debut"],
    fields:{titre:T.short,debut:T.datetime,fin:T.datetime,lieu:T.short,participants:T.uuids,ordre_du_jour:T.text,compte_rendu:T.text,decisions:T.text,importante:T.bool}},
  checklist:{table:"prj_checklist",order:"phase.asc,ordre.asc",label:"Point de contrôle",required:["libelle"],
    fields:{phase:T.enumOf([["reception"],["cloture"]]),libelle:T.short,fait:T.bool,reserve:T.bool,reserve_levee:T.bool,commentaire:T.text,ordre:T.int}},
  commentaires:{table:"prj_commentaires",order:"created_at.asc",label:"Commentaire",required:["cible_type","cible_id","texte"],noEdit:true,
    fields:{cible_type:T.enumOf([["projet"],["tache"],["jalon"],["probleme"],["risque"]]),cible_id:T.int,texte:T.text}},
  documents:{table:"prj_documents",order:"created_at.desc",label:"Document",readOnly:true},
  historique:{table:"prj_historique",order:"created_at.desc",label:"Historique",readOnly:true,limit:300}
};
const UPDATED_AT=new Set(["prj_jalons","prj_risques","prj_problemes","prj_reunions","prj_checklist"]);

function pick(body,fields,{partial}){
  const out={};
  for(const [k,parse] of Object.entries(fields)){
    if(!(k in (body||{})))continue;
    const v=parse(body[k]);
    if(v!==undefined)out[k]=v;
  }
  if(!partial&&!Object.keys(out).length)throw bad("Aucune donnée à enregistrer.");
  return out;
}

export function projectRights(user,permissionAllowed){
  const view=permissionAllowed(user,"projets","view");
  return {view,create:view&&permissionAllowed(user,"projets","create"),edit:view&&permissionAllowed(user,"projets","edit"),
    delete:user?.role==="admin",costs:view&&permissionAllowed(user,"stock_couts","view")};
}

export function projectErrorMessage(error){
  const m=String(error?.message||error||"");
  if(/prj_projets_reference_uq|prj_taches_reference_uq|prj_risques_reference_uq/.test(m))return "Référence déjà utilisée, réessayez.";
  if(/prj_documents_sha_uq/.test(m))return "Ce fichier est déjà dans les documents du projet.";
  if(/prj_depenses_mouvement_uq/.test(m))return "Cette sortie de stock est déjà comptée dans un projet.";
  if(/prj_dependances_pkey/.test(m))return "Cette dépendance existe déjà.";
  if(/prj_/.test(m)&&/does not exist|schema cache/i.test(m))return "Tables Gestion de projets absentes de la base.";
  if(/violates check constraint/i.test(m))return "Valeur refusée par la base (vérifiez les champs).";
  if(/foreign key/i.test(m))return "Élément lié introuvable.";
  return m.length<220&&!/[{}]/.test(m)?m:"Opération Gestion de projets impossible.";
}

export function registerProjectRoutes(app,{requireAuth,accessManager,supabaseRequest,supabaseReadAll,permissionAllowed,storage,supabaseUrl,localisations}){
  const rights=user=>projectRights(user,permissionAllowed);
  const need=action=>(req,res,next)=>rights(req.user)[action]?next():res.status(403).json({error:"Action non autorisée pour la Gestion de projets."});
  const fail=(res,e)=>res.status(e?.status||400).json({error:projectErrorMessage(e)});
  const db=(table,query,opt={})=>supabaseRequest(table,{query,...opt});
  const insert=(table,rows)=>db(table,"?select=*",{method:"POST",prefer:"return=representation",body:rows});
  const patch=(table,query,body)=>db(table,query,{method:"PATCH",prefer:"return=representation",body});

  // Cache court du tableau de bord (même instance), vidé à chaque écriture du module.
  let dashCache=null;
  const touch=()=>{dashCache=null;};

  async function log(user,projetId,action,cible_type,cible_id,details){
    try{await db("prj_historique","",{method:"POST",prefer:"return=minimal",body:[{projet_id:projetId,auteur:author(user),action,cible_type:cible_type||null,cible_id:cible_id??null,details:details||null}]});}catch{}
  }
  async function loadProject(id){
    const n=Number(id);
    if(!Number.isInteger(n))throw bad("Projet introuvable.",404);
    const rows=await db("prj_projets","?select=*&id=eq."+n+"&limit=1");
    if(!rows[0])throw bad("Projet introuvable.",404);
    return rows[0];
  }
  const TASK_COLS="id,projet_id,parent_id,reunion_id,reference,titre,description,responsable_id,service,debut,echeance,priorite,statut,avancement,poids,duree_estimee_h,duree_reelle_h,ordre,terminee_le,cree_par,created_at,updated_at";
  const LIGHT_TASK="id,projet_id,parent_id,reference,titre,responsable_id,debut,echeance,poids,avancement,statut,priorite,terminee_le";

  // Avancement du projet recalculé depuis les tâches (sauf si l'avancement est saisi à la main).
  async function refreshProgress(projet){
    if(projet.avancement_manuel)return;
    const tasks=await db("prj_taches","?select="+LIGHT_TASK+"&projet_id=eq."+projet.id);
    const k=projectKpis({project:projet,tasks,today:today()});
    const value=k.actual??0;
    if(Number(projet.avancement)!==Number(value))await db("prj_projets","?id=eq."+projet.id,{method:"PATCH",prefer:"return=minimal",body:{avancement:value,updated_at:new Date().toISOString()}});
    // La tâche mère suit ses sous-tâches.
    const rolled=rollupTasks(tasks).filter(t=>t.sous_taches);
    for(const t of rolled){
      const orig=tasks.find(x=>x.id===t.id);
      if(orig&&Number(orig.avancement)!==Number(t.avancement)&&orig.statut!=="terminee")
        await db("prj_taches","?id=eq."+t.id,{method:"PATCH",prefer:"return=minimal",body:{avancement:t.avancement}});
    }
  }

  async function nextRef(table,column,prefix,filter,pad=3){
    const rows=await db(table,"?select="+column+"&"+column+"=like."+enc(prefix+"*")+(filter||"")+"&order="+column+".desc&limit=50");
    const max=rows.reduce((m,r)=>{const n=parseInt(String(r[column]).slice(prefix.length),10);return Number.isFinite(n)&&n>m?n:m;},0);
    return prefix+String(max+1).padStart(pad,"0");
  }

  async function people(){
    const rows=await db("effectif","?select=id,nom,prenom,fonction,service,actif,date_depart,masquer_effectif&order=nom.asc,prenom.asc");
    const now=today();
    return rows.filter(p=>p.actif===true&&!(String(p.date_depart||"").slice(0,10)&&String(p.date_depart).slice(0,10)<=now))
      .map(p=>({id:p.id,nom:[p.nom,p.prenom].filter(Boolean).join(" "),fonction:p.fonction||"",service:p.service||""}));
  }

  // Accès au module : liste nominative tenue par les administrateurs (règles « personne » du système de droits existant).
  const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const adminOnly=accessManager?.admin||((req,res,next)=>req.user?.role==="admin"?next():res.status(403).json({error:"Réservé aux administrateurs."}));
  async function personRules(){
    const list=await accessManager.rpc("list");
    return (Array.isArray(list)?list:[]).filter(r=>r?.scope==="personne");
  }
  async function setProjectAccess(personId,choice){
    if(!UUID.test(personId))throw bad("Personne introuvable.",404);
    const people=await db("effectif","?select=id,role,actif&id=eq."+encodeURIComponent(personId)+"&limit=1");
    const person=people[0];
    if(!person||person.actif!==true)throw bad("Personne introuvable ou inactive.",404);
    if(person.role==="admin")throw bad("Les administrateurs ont déjà accès au module.");
    const current=(await personRules()).find(r=>String(r.subject)===personId)?.rules||{};
    const next={...current};
    if(choice?.view)next.projets={view:true,create:Boolean(choice.create),edit:Boolean(choice.edit)};
    else delete next.projets;
    await accessManager.rpc("set",{p_scope:"personne",p_subject:personId,p_rules:next});
    accessManager.clearCache?.();
    return next.projets||null;
  }
  app.get("/api/projets/acces",requireAuth,adminOnly,async(req,res)=>{
    try{
      const [rules,people]=await Promise.all([personRules(),db("effectif","?select=id,nom,prenom,fonction,service,role,actif&actif=eq.true&order=nom.asc,prenom.asc")]);
      const byId=new Map(rules.map(r=>[String(r.subject),r.rules?.projets]));
      const lite=p=>({id:p.id,nom:p.nom,prenom:p.prenom,fonction:p.fonction,service:p.service,role:p.role});
      res.json({
        membres:people.filter(p=>p.role!=="admin"&&byId.get(p.id)?.view===true).map(p=>({...lite(p),create:byId.get(p.id).create===true,edit:byId.get(p.id).edit===true})),
        admins:people.filter(p=>p.role==="admin").map(lite),
        personnes:people.filter(p=>p.role!=="admin"&&byId.get(p.id)?.view!==true).map(lite)
      });
    }catch(e){fail(res,e);}
  });
  app.put("/api/projets/acces/:pid",requireAuth,adminOnly,async(req,res)=>{
    try{
      const b=req.body||{};
      const saved=await setProjectAccess(String(req.params.pid),{view:b.view!==false,create:b.create!==false,edit:b.edit!==false});
      res.json({ok:true,projets:saved});
    }catch(e){fail(res,e);}
  });
  app.delete("/api/projets/acces/:pid",requireAuth,adminOnly,async(req,res)=>{
    try{await setProjectAccess(String(req.params.pid),{view:false});res.json({ok:true});}
    catch(e){fail(res,e);}
  });

  app.get("/api/projets/context",requireAuth,need("view"),async(req,res)=>{
    try{
      const [stages,persons]=await Promise.all([
        db("prj_etapes","?select=code,libelle,ordre,actif&order=ordre.asc").catch(()=>[]),
        people()
      ]);
      res.json({rights:rights(req.user),today:today(),me:userId(req.user),
        stages:(stages.length?stages.filter(s=>s.actif!==false).map(s=>[s.code,s.libelle]):DEFAULT_STAGES),
        people:persons,localisations:localisations(),supabaseUrl});
    }catch(e){fail(res,e);}
  });

  // Tableau de bord : 3 requêtes (synthèse agrégée, tâches légères, jalons proches), cache 30 s.
  app.get("/api/projets/dashboard",requireAuth,need("view"),async(req,res)=>{
    try{
      if(dashCache&&dashCache.expires>Date.now())return res.json(dashCache.data);
      const day=today();
      const [rows,jalons]=await Promise.all([
        db("prj_v_synthese","?select=*&archive=eq.false&order=fin_prevue.asc.nullslast"),
        db("prj_jalons","?select=id,projet_id,nom,date_prevue,statut,responsable_id&statut=not.in.(atteint,annule)&date_prevue=lte."+addDays(day,60)+"&order=date_prevue.asc&limit=40")
      ]);
      const projectIds=rows.map(r=>r.id);
      const tasks=projectIds.length?await supabaseReadAll("prj_taches","?select="+LIGHT_TASK+"&projet_id=in.("+ids(projectIds)+")"):[];
      const byProject=new Map(projectIds.map(id=>[id,[]]));
      for(const t of tasks)byProject.get(t.projet_id)?.push(t);
      const projects=rows.map(p=>{const k=projectKpis({project:p,tasks:byProject.get(p.id)||[],today:day});return {...p,kpi:k,delayed:projectDelayed(p,k,day)};});
      const refOf=new Map(rows.map(r=>[r.id,{reference:r.reference,titre:r.titre}]));
      const open=tasks.filter(t=>!DONE_TASK.has(t.statut)&&refOf.has(t.projet_id));
      const withRef=t=>({...t,projet:refOf.get(t.projet_id)});
      const deadlines=open.filter(t=>t.echeance&&t.echeance>=day&&t.echeance<=addDays(day,14)).sort((a,b)=>a.echeance.localeCompare(b.echeance)).slice(0,12).map(withRef);
      const critical=open.filter(t=>t.priorite==="critique"||t.statut==="bloquee"||(t.echeance&&t.echeance<day))
        .sort((a,b)=>String(a.echeance||"9").localeCompare(String(b.echeance||"9"))).slice(0,12).map(withRef);
      // Performance mensuelle (12 mois) : tâches à échéance, terminées, terminées à temps.
      const months=[];const d0=new Date(day+"T00:00:00Z");
      for(let i=11;i>=0;i--){const d=new Date(Date.UTC(d0.getUTCFullYear(),d0.getUTCMonth()-i,1));months.push(d.toISOString().slice(0,7));}
      const monthly=months.map(m=>{
        const due=tasks.filter(t=>String(t.echeance||"").slice(0,7)===m&&t.statut!=="annulee");
        const done=tasks.filter(t=>t.statut==="terminee"&&String(t.terminee_le||"").slice(0,7)===m);
        const onTime=done.filter(t=>t.echeance&&String(t.terminee_le).slice(0,10)<=t.echeance);
        return {mois:m,echeances:due.length,terminees:done.length,a_temps:onTime.length};
      });
      const data={today:day,projects,deadlines,critical,monthly,
        milestones:jalons.filter(j=>refOf.has(j.projet_id)).map(j=>({...j,projet:refOf.get(j.projet_id),late:j.date_prevue<day})).slice(0,12)};
      dashCache={expires:Date.now()+30000,data};
      res.json(data);
    }catch(e){fail(res,e);}
  });

  // Portefeuille : pagination et filtres côté serveur.
  app.get("/api/projets",requireAuth,need("view"),async(req,res)=>{
    try{
      const q=req.query||{};
      const limit=Math.min(100,Math.max(1,Number(q.limit)||24)),offset=Math.max(0,Number(q.offset)||0);
      const parts=["select=*","archive=eq."+(T.bool(q.archive)?"true":"false")];
      if(q.statut&&keys(PROJECT_STATUSES).has(q.statut))parts.push("statut=eq."+q.statut);
      if(q.categorie&&keys(PROJECT_CATEGORIES).has(q.categorie))parts.push("categorie=eq."+q.categorie);
      if(q.priorite&&keys(PRIORITIES).has(q.priorite))parts.push("priorite=eq."+q.priorite);
      if(q.chef&&UUID.test(q.chef))parts.push("chef_projet_id=eq."+q.chef);
      const s=String(q.q||"").replace(/[^\p{L}\p{N} _-]/gu," ").trim().slice(0,60);
      if(s)parts.push("or=("+["reference","titre","service","unite"].map(c=>c+".ilike."+enc("*"+s+"*")).join(",")+")");
      const sort={fin:"fin_prevue.asc.nullslast",recent:"created_at.desc",avancement:"avancement.desc",reference:"reference.desc"}[q.tri]||"created_at.desc";
      parts.push("order="+sort+",id.desc","limit="+limit,"offset="+offset);
      const response=await fetchWithCount("prj_v_synthese","?"+parts.join("&"));
      const day=today();
      res.json({total:response.total,items:response.rows.map(p=>({...p,delayed:projectDelayed(p,projectKpis({project:p,tasks:[],today:day}),day)}))});
    }catch(e){fail(res,e);}
  });
  // Nombre total via un second appel léger (HEAD n'est pas permis par la liste blanche) : on lit seulement les id.
  async function fetchWithCount(table,query){
    const rows=await db(table,query);
    const base=query.replace(/&(order|limit|offset)=[^&]*/g,"").replace(/select=\*/,"select=id");
    const all=rows.length<Number((query.match(/limit=(\d+)/)||[])[1]||0)&&!/offset=[1-9]/.test(query)?rows:await db(table,base);
    return {rows,total:all.length};
  }

  app.post("/api/projets",requireAuth,need("create"),async(req,res)=>{
    try{
      const body=pick(req.body,PROJECT_FIELDS,{partial:false});
      if(!body.titre)throw bad("Le titre du projet est obligatoire.");
      if(body.debut_prevu&&body.fin_prevue&&body.fin_prevue<body.debut_prevu)throw bad("La fin prévue est avant le début prévu.");
      const prefix="PRJ-"+today().slice(0,4)+"-";
      let row;
      for(let attempt=0;attempt<3&&!row;attempt++){
        try{[row]=await insert("prj_projets",[{...body,reference:await nextRef("prj_projets","reference",prefix),cree_par:author(req.user),cree_par_id:userId(req.user)||null}]);}
        catch(e){if(!/prj_projets_reference_uq/.test(String(e?.message))||attempt===2)throw e;}
      }
      const members=T.uuids(req.body?.membres);
      if(body.chef_projet_id&&!members.includes(body.chef_projet_id))members.unshift(body.chef_projet_id);
      if(members.length)await db("prj_membres","",{method:"POST",prefer:"return=minimal",body:members.map(id=>({projet_id:row.id,effectif_id:id,role_projet:id===body.chef_projet_id?"Chef de projet":null}))});
      await log(req.user,row.id,"Projet créé","projet",row.id,{reference:row.reference});
      touch();res.status(201).json(row);
    }catch(e){fail(res,e);}
  });

  // Fiche projet : projet + équipe + tâches + dépendances + jalons (le reste est chargé par onglet).
  app.get("/api/projets/:id(\\d+)",requireAuth,need("view"),async(req,res)=>{
    try{
      const projet=await loadProject(req.params.id);
      const [membres,taches,jalons,depenses]=await Promise.all([
        db("prj_membres","?select=effectif_id,role_projet,charge_pct&projet_id=eq."+projet.id),
        db("prj_taches","?select="+TASK_COLS+"&projet_id=eq."+projet.id+"&order=ordre.asc,id.asc"),
        db("prj_jalons","?select=*&projet_id=eq."+projet.id+"&order=date_prevue.asc"),
        db("prj_depenses","?select=montant,statut&projet_id=eq."+projet.id)
      ]);
      const taskIds=taches.map(t=>t.id);
      const dependances=taskIds.length?await db("prj_dependances","?select=tache_id,depend_de_id,type_lien&tache_id=in.("+ids(taskIds)+")"):[];
      const cout_reel=depenses.filter(d=>!["annule","prevu"].includes(d.statut)).reduce((s,d)=>s+Number(d.montant||0),0);
      res.json({projet:{...projet,cout_reel},membres,taches,dependances,jalons});
    }catch(e){fail(res,e);}
  });

  app.patch("/api/projets/:id(\\d+)",requireAuth,need("edit"),async(req,res)=>{
    try{
      const before=await loadProject(req.params.id);
      const body=pick(req.body,PROJECT_FIELDS,{partial:true});
      if("titre" in body&&!body.titre)throw bad("Le titre du projet est obligatoire.");
      const s=body.debut_prevu??before.debut_prevu,e=body.fin_prevue??before.fin_prevue;
      if(s&&e&&e<s)throw bad("La fin prévue est avant le début prévu.");
      if(body.statut==="en_cours"&&!before.debut_reel&&!("debut_reel" in body))body.debut_reel=today();
      if(body.statut==="termine"&&!before.fin_reelle&&!("fin_reelle" in body))body.fin_reelle=today();
      const [row]=await patch("prj_projets","?id=eq."+before.id,{...body,updated_at:new Date().toISOString()});
      if(body.avancement_manuel===false)await refreshProgress(row);
      const changed=Object.keys(body).filter(k=>String(before[k]??"")!==String(body[k]??""));
      if(changed.length){
        const detail=Object.fromEntries(changed.slice(0,12).map(k=>[k,{avant:before[k]??null,apres:body[k]??null}]));
        const label=body.statut&&body.statut!==before.statut?"Statut : "+labelOf(PROJECT_STATUSES,before.statut)+" → "+labelOf(PROJECT_STATUSES,body.statut)
          :body.etape&&body.etape!==before.etape?"Étape : "+(before.etape||"—")+" → "+body.etape:"Projet modifié";
        await log(req.user,before.id,label,"projet",before.id,detail);
      }
      touch();res.json(row);
    }catch(e){fail(res,e);}
  });

  // Suppression définitive : administrateurs seulement (tâches, documents référencés, historique partent avec).
  app.delete("/api/projets/:id(\\d+)",requireAuth,need("delete"),async(req,res)=>{
    try{
      const projet=await loadProject(req.params.id);
      const docs=await db("prj_documents","?select=storage_path&projet_id=eq."+projet.id+"&storage_path=not.is.null");
      await db("prj_projets","?id=eq."+projet.id,{method:"DELETE",prefer:"return=minimal"});
      // Un fichier partagé avec un autre projet (même empreinte) reste dans le stockage.
      const paths=[...new Set(docs.map(d=>d.storage_path))];
      if(paths.length){
        const still=await db("prj_documents","?select=storage_path&storage_path=in.("+paths.map(p=>'"'+p.replace(/"/g,"")+'"').map(enc).join(",")+")");
        const used=new Set(still.map(d=>d.storage_path));
        const free=paths.filter(p=>!used.has(p));
        if(free.length)await storage.remove(free).catch(()=>{});
      }
      touch();res.json({ok:true});
    }catch(e){fail(res,e);}
  });

  app.put("/api/projets/:id(\\d+)/membres",requireAuth,need("edit"),async(req,res)=>{
    try{
      const projet=await loadProject(req.params.id);
      const list=(Array.isArray(req.body?.membres)?req.body.membres:[]).filter(m=>UUID.test(String(m?.effectif_id))).slice(0,200)
        .map(m=>({projet_id:projet.id,effectif_id:String(m.effectif_id),role_projet:T.short(m.role_projet),charge_pct:m.charge_pct==null||m.charge_pct===""?null:Math.min(100,Math.max(0,Math.round(Number(m.charge_pct)||0)))}));
      const current=await db("prj_membres","?select=effectif_id&projet_id=eq."+projet.id);
      const keep=new Set(list.map(m=>m.effectif_id));
      const gone=current.filter(m=>!keep.has(m.effectif_id)).map(m=>m.effectif_id);
      if(gone.length)await db("prj_membres","?projet_id=eq."+projet.id+"&effectif_id=in.("+ids(gone)+")",{method:"DELETE",prefer:"return=minimal"});
      if(list.length)await db("prj_membres","?on_conflict=projet_id,effectif_id",{method:"POST",prefer:"resolution=merge-duplicates,return=minimal",body:list});
      await log(req.user,projet.id,"Équipe mise à jour ("+list.length+" membres)","projet",projet.id);
      touch();res.json({ok:true});
    }catch(e){fail(res,e);}
  });

  // ---------- Tâches et sous-tâches ----------
  async function loadTask(id){
    const n=Number(id);if(!Number.isInteger(n))throw bad("Tâche introuvable.",404);
    const rows=await db("prj_taches","?select="+TASK_COLS+"&id=eq."+n+"&limit=1");
    if(!rows[0])throw bad("Tâche introuvable.",404);
    return rows[0];
  }
  function normalizeTask(body,before){
    const statut=body.statut??before?.statut;
    if(body.statut==="terminee"){body.avancement=100;if(before?.statut!=="terminee")body.terminee_le=new Date().toISOString();}
    else if(body.statut&&before?.statut==="terminee")body.terminee_le=null;
    if(body.avancement===100&&!body.statut&&statut!=="terminee"&&statut!=="annulee"){body.statut="terminee";body.terminee_le=new Date().toISOString();}
    const s=body.debut??before?.debut,e=body.echeance??before?.echeance;
    if(s&&e&&e<s)throw bad("L'échéance est avant la date de début.");
    return body;
  }
  app.post("/api/projets/:id(\\d+)/taches",requireAuth,need("create"),async(req,res)=>{
    try{
      const projet=await loadProject(req.params.id);
      const body=normalizeTask(pick(req.body,TASK_FIELDS,{partial:false}));
      if(!body.titre)throw bad("Le titre de la tâche est obligatoire.");
      if(body.parent_id){
        const parent=await loadTask(body.parent_id);
        if(parent.projet_id!==projet.id)throw bad("Tâche mère d'un autre projet.");
        if(parent.parent_id)throw bad("Une sous-tâche ne peut pas avoir de sous-tâches.");
      }
      let row;
      for(let attempt=0;attempt<3&&!row;attempt++){
        try{[row]=await insert("prj_taches",[{...body,projet_id:projet.id,reference:await nextRef("prj_taches","reference","T-","&projet_id=eq."+projet.id),cree_par:author(req.user)}]);}
        catch(e){if(!/prj_taches_reference_uq/.test(String(e?.message))||attempt===2)throw e;}
      }
      await log(req.user,projet.id,(row.parent_id?"Sous-tâche":"Tâche")+" créée : "+row.reference+" "+row.titre,"tache",row.id);
      await refreshProgress(projet);
      touch();res.status(201).json(row);
    }catch(e){fail(res,e);}
  });
  app.patch("/api/projets/taches/:tid(\\d+)",requireAuth,need("edit"),async(req,res)=>{
    try{
      const before=await loadTask(req.params.tid);
      const body=normalizeTask(pick(req.body,TASK_FIELDS,{partial:true}),before);
      if("titre" in body&&!body.titre)throw bad("Le titre de la tâche est obligatoire.");
      if(body.parent_id){
        if(body.parent_id===before.id)throw bad("Une tâche ne peut pas être sa propre tâche mère.");
        const parent=await loadTask(body.parent_id);
        if(parent.projet_id!==before.projet_id||parent.parent_id)throw bad("Tâche mère invalide.");
      }
      const [row]=await patch("prj_taches","?id=eq."+before.id,{...body,updated_at:new Date().toISOString()});
      const changed=Object.keys(body).filter(k=>!["updated_at","terminee_le"].includes(k)&&String(before[k]??"")!==String(body[k]??""));
      if(changed.length){
        const label=body.statut&&body.statut!==before.statut?"Tâche "+before.reference+" : "+labelOf(TASK_STATUSES,before.statut)+" → "+labelOf(TASK_STATUSES,body.statut)
          :(changed.includes("debut")||changed.includes("echeance"))?"Tâche "+before.reference+" replanifiée":"Tâche "+before.reference+" modifiée";
        await log(req.user,before.projet_id,label,"tache",before.id,Object.fromEntries(changed.slice(0,10).map(k=>[k,{avant:before[k]??null,apres:body[k]??null}])));
      }
      await refreshProgress(await loadProject(before.projet_id));
      touch();res.json(row);
    }catch(e){fail(res,e);}
  });
  app.delete("/api/projets/taches/:tid(\\d+)",requireAuth,need("edit"),async(req,res)=>{
    try{
      const before=await loadTask(req.params.tid);
      await db("prj_taches","?id=eq."+before.id,{method:"DELETE",prefer:"return=minimal"});
      await log(req.user,before.projet_id,"Tâche supprimée : "+before.reference+" "+before.titre,"tache",before.id);
      await refreshProgress(await loadProject(before.projet_id));
      touch();res.json({ok:true});
    }catch(e){fail(res,e);}
  });
  app.post("/api/projets/taches/:tid(\\d+)/dependances",requireAuth,need("edit"),async(req,res)=>{
    try{
      const task=await loadTask(req.params.tid),dep=await loadTask(req.body?.depend_de_id);
      if(task.projet_id!==dep.projet_id)throw bad("Les deux tâches doivent appartenir au même projet.");
      if(task.id===dep.id)throw bad("Une tâche ne peut pas dépendre d'elle-même.");
      const all=await db("prj_taches","?select=id&projet_id=eq."+task.projet_id);
      const links=await db("prj_dependances","?select=tache_id,depend_de_id&tache_id=in.("+ids(all.map(t=>t.id))+")");
      if(createsCycle(links,task.id,dep.id))throw bad("Dépendance circulaire refusée.");
      const type=["FS","SS","FF","SF"].includes(req.body?.type_lien)?req.body.type_lien:"FS";
      await db("prj_dependances","",{method:"POST",prefer:"return=minimal",body:[{tache_id:task.id,depend_de_id:dep.id,type_lien:type}]});
      await log(req.user,task.projet_id,"Dépendance : "+task.reference+" après "+dep.reference,"tache",task.id);
      res.status(201).json({ok:true});
    }catch(e){fail(res,e);}
  });
  app.delete("/api/projets/taches/:tid(\\d+)/dependances/:dep(\\d+)",requireAuth,need("edit"),async(req,res)=>{
    try{
      const task=await loadTask(req.params.tid);
      await db("prj_dependances","?tache_id=eq."+task.id+"&depend_de_id=eq."+Number(req.params.dep),{method:"DELETE",prefer:"return=minimal"});
      res.json({ok:true});
    }catch(e){fail(res,e);}
  });

  // ---------- Calendrier global ou par projet ----------
  app.get("/api/projets/calendrier",requireAuth,need("view"),async(req,res)=>{
    try{
      const from=T.date(req.query.from),to=T.date(req.query.to);
      if(!from||!to||to<from)throw bad("Période invalide.");
      if((new Date(to)-new Date(from))/86400000>400)throw bad("Période trop longue (400 jours maximum).");
      const pid=req.query.projet&&/^\d+$/.test(req.query.projet)?"&projet_id=eq."+req.query.projet:"";
      const tf="or=(and(debut.lte."+to+",echeance.gte."+from+"),and(debut.is.null,echeance.gte."+from+",echeance.lte."+to+"),and(echeance.is.null,debut.gte."+from+",debut.lte."+to+"))";
      const [taches,jalons,reunions]=await Promise.all([
        db("prj_taches","?select="+LIGHT_TASK+",service,parent_id,prj_projets(reference,titre,service,unite,archive)&"+tf+pid+"&order=echeance.asc&limit=1500"),
        db("prj_jalons","?select=id,projet_id,nom,date_prevue,date_reelle,statut,responsable_id,prj_projets(reference,titre,service,unite,archive)&date_prevue=gte."+from+"&date_prevue=lte."+to+pid+"&limit=500"),
        db("prj_reunions","?select=id,projet_id,titre,debut,fin,lieu,participants,importante,prj_projets(reference,titre,service,unite,archive)&debut=gte."+from+"T00:00:00&debut=lte."+to+"T23:59:59"+pid+"&limit=500")
      ]);
      const live=r=>r.prj_projets&&r.prj_projets.archive!==true;
      res.json({from,to,taches:taches.filter(live),jalons:jalons.filter(live),reunions:reunions.filter(live)});
    }catch(e){fail(res,e);}
  });

  // ---------- Charge de l'équipe ----------
  app.get("/api/projets/charge",requireAuth,need("view"),async(req,res)=>{
    try{
      const day=today(),since=addDays(day,-90);
      const [open,done]=await Promise.all([
        supabaseReadAll("prj_taches","?select=id,projet_id,responsable_id,echeance,duree_estimee_h,priorite,statut&responsable_id=not.is.null&statut=not.in.(terminee,annulee)"),
        supabaseReadAll("prj_taches","?select=id,responsable_id,echeance,terminee_le&responsable_id=not.is.null&statut=eq.terminee&terminee_le=gte."+since)
      ]);
      const map=new Map();
      const row=id=>{if(!map.has(id))map.set(id,{effectif_id:id,ouvertes:0,en_retard:0,critiques:0,heures:0,terminees_90j:0,a_temps_90j:0,projets:new Set()});return map.get(id);};
      for(const t of open){const r=row(t.responsable_id);r.ouvertes++;r.projets.add(t.projet_id);if(t.echeance&&t.echeance<day)r.en_retard++;if(t.priorite==="critique")r.critiques++;r.heures+=Number(t.duree_estimee_h||0);}
      for(const t of done){const r=row(t.responsable_id);r.terminees_90j++;if(t.echeance&&String(t.terminee_le).slice(0,10)<=t.echeance)r.a_temps_90j++;}
      res.json({items:[...map.values()].map(r=>({...r,projets:r.projets.size})).sort((a,b)=>b.ouvertes-a.ouvertes)});
    }catch(e){fail(res,e);}
  });

  // ---------- Sections génériques ----------
  app.get("/api/projets/:id(\\d+)/:section",requireAuth,need("view"),async(req,res,next)=>{
    const cfg=SECTIONS[req.params.section];if(!cfg)return next();
    try{
      const projet=await loadProject(req.params.id);
      const extra=req.params.section==="commentaires"&&req.query.cible_type?"&cible_type=eq."+enc(String(req.query.cible_type))+"&cible_id=eq."+Number(req.query.cible_id||0):"";
      const rows=await db(cfg.table,"?select=*&projet_id=eq."+projet.id+extra+"&order="+cfg.order+(cfg.limit?"&limit="+cfg.limit:""));
      if(req.params.section==="risques")return res.json(rows.map(r=>{const [niveau,score]=riskLevel(r.probabilite,r.impact);return {...r,niveau,score};}));
      res.json(rows);
    }catch(e){fail(res,e);}
  });
  app.post("/api/projets/:id(\\d+)/:section",requireAuth,need("create"),async(req,res,next)=>{
    const cfg=SECTIONS[req.params.section];if(!cfg||cfg.readOnly)return next();
    try{
      const projet=await loadProject(req.params.id);
      const list=Array.isArray(req.body?.items)?req.body.items.slice(0,50):[req.body];
      const rows=[];
      for(const item of list){
        const body=pick(item,cfg.fields,{partial:false});
        for(const f of cfg.required)if(body[f]==null||body[f]==="")throw bad("Champ obligatoire manquant : "+f.replace(/_/g," ")+".");
        const row={...body,projet_id:projet.id};
        if(cfg.table==="prj_depenses"||cfg.table==="prj_problemes"||cfg.table==="prj_reunions")row.cree_par=author(req.user);
        if(cfg.table==="prj_commentaires"){row.auteur=author(req.user);row.auteur_id=userId(req.user)||null;}
        if(cfg.table==="prj_checklist")row.maj_par=author(req.user);
        rows.push(row);
      }
      if(cfg.refPrefix){
        let n=parseInt(String(await nextRef(cfg.table,"reference",cfg.refPrefix,"&projet_id=eq."+projet.id,2)).slice(cfg.refPrefix.length),10);
        for(const r of rows)r.reference=cfg.refPrefix+String(n++).padStart(2,"0");
      }
      const created=await insert(cfg.table,rows);
      if(cfg.table!=="prj_commentaires")await log(req.user,projet.id,cfg.label+(created.length>1?"s ajoutés ("+created.length+")":" ajouté")+(created[0]?.nom||created[0]?.libelle||created[0]?.titre?" : "+(created[0].nom||created[0].libelle||created[0].titre):""),req.params.section,created[0]?.id);
      touch();res.status(201).json(created.length===1?created[0]:created);
    }catch(e){fail(res,e);}
  });
  app.patch("/api/projets/:id(\\d+)/:section/:rid(\\d+)",requireAuth,need("edit"),async(req,res,next)=>{
    const cfg=SECTIONS[req.params.section];if(!cfg||cfg.readOnly||cfg.noEdit)return next();
    try{
      const projet=await loadProject(req.params.id);
      const body=pick(req.body,cfg.fields,{partial:true});
      for(const f of cfg.required)if(f in body&&(body[f]==null||body[f]===""))throw bad("Champ obligatoire manquant : "+f.replace(/_/g," ")+".");
      if(cfg.table==="prj_jalons"&&body.statut==="atteint"&&!("date_reelle" in body))body.date_reelle=today();
      if(UPDATED_AT.has(cfg.table))body.updated_at=new Date().toISOString();
      if(cfg.table==="prj_checklist")body.maj_par=author(req.user);
      const rows=await patch(cfg.table,"?id=eq."+Number(req.params.rid)+"&projet_id=eq."+projet.id,body);
      if(!rows[0])throw bad(cfg.label+" introuvable.",404);
      await log(req.user,projet.id,cfg.label+" modifié"+(rows[0].nom||rows[0].libelle||rows[0].titre||rows[0].reference?" : "+(rows[0].nom||rows[0].reference||rows[0].libelle||rows[0].titre):""),req.params.section,rows[0].id,
        body.statut?{statut:body.statut}:null);
      touch();res.json(rows[0]);
    }catch(e){fail(res,e);}
  });
  // Jalon : validation par le responsable du projet (Modifier).
  app.post("/api/projets/:id(\\d+)/jalons/:rid(\\d+)/valider",requireAuth,need("edit"),async(req,res)=>{
    try{
      const projet=await loadProject(req.params.id);
      const rows=await patch("prj_jalons","?id=eq."+Number(req.params.rid)+"&projet_id=eq."+projet.id,{statut:"atteint",valide_par:author(req.user),valide_le:new Date().toISOString(),date_reelle:T.date(req.body?.date_reelle)||today(),updated_at:new Date().toISOString()});
      if(!rows[0])throw bad("Jalon introuvable.",404);
      await log(req.user,projet.id,"Jalon validé : "+rows[0].nom,"jalons",rows[0].id);
      touch();res.json(rows[0]);
    }catch(e){fail(res,e);}
  });
  app.delete("/api/projets/:id(\\d+)/:section/:rid(\\d+)",requireAuth,need("edit"),async(req,res,next)=>{
    const cfg=SECTIONS[req.params.section];if(!cfg||cfg.readOnly&&req.params.section!=="documents"||req.params.section==="historique")return next();
    try{
      const projet=await loadProject(req.params.id);
      const rows=await db(cfg.table,"?id=eq."+Number(req.params.rid)+"&projet_id=eq."+projet.id,{method:"DELETE",prefer:"return=representation"});
      if(!rows[0])throw bad(cfg.label+" introuvable.",404);
      if(cfg.table==="prj_documents"&&rows[0].storage_path){
        const still=await db("prj_documents","?select=id&storage_path=eq."+enc(rows[0].storage_path)+"&limit=1");
        if(!still.length)await storage.remove([rows[0].storage_path]).catch(()=>{});
      }
      await log(req.user,projet.id,cfg.label+" supprimé"+(rows[0].nom||rows[0].libelle||rows[0].titre?" : "+(rows[0].nom||rows[0].libelle||rows[0].titre):""),req.params.section,rows[0].id);
      touch();res.json({ok:true});
    }catch(e){fail(res,e);}
  });

  // Réception : modèle de points de contrôle (ajoutés une seule fois).
  app.post("/api/projets/:id(\\d+)/checklist-modele",requireAuth,need("create"),async(req,res)=>{
    try{
      const projet=await loadProject(req.params.id);
      const existing=await db("prj_checklist","?select=libelle&projet_id=eq."+projet.id+"&phase=eq.reception");
      const have=new Set(existing.map(r=>String(r.libelle).replace("SOPHAL APEX","SOPHAL GMAO")));
      const rows=RECEPTION_TEMPLATE.filter(l=>!have.has(l)).map((libelle,i)=>({projet_id:projet.id,phase:"reception",libelle,ordre:existing.length+i,maj_par:author(req.user)}));
      if(rows.length)await db("prj_checklist","",{method:"POST",prefer:"return=minimal",body:rows});
      res.json({added:rows.length});
    }catch(e){fail(res,e);}
  });

  // ---------- Documents (stockage privé, URL signées) ----------
  app.post("/api/projets/:id(\\d+)/documents/preparer",requireAuth,need("create"),async(req,res)=>{
    try{
      const projet=await loadProject(req.params.id);
      const nom=T.short(req.body?.nom),mime=String(req.body?.mime||"application/octet-stream").slice(0,120),taille=Number(req.body?.taille);
      const sha=String(req.body?.sha256||"").toLowerCase();
      if(!nom)throw bad("Nom de fichier manquant.");
      if(!Number.isFinite(taille)||taille<=0)throw bad("Fichier vide.");
      if(taille>MAX_DOC)throw bad("Fichier trop volumineux (10 Mo maximum).");
      if(!/^[0-9a-f]{64}$/.test(sha))throw bad("Empreinte du fichier invalide.");
      const dup=await db("prj_documents","?select=id,nom,version&projet_id=eq."+projet.id+"&sha256=eq."+sha+"&limit=1");
      if(dup[0])return res.status(409).json({error:"Ce fichier est déjà dans les documents du projet ("+dup[0].nom+").",duplicate:dup[0]});
      // Même fichier déjà stocké dans un autre projet : on réutilise l'objet (pas de second envoi).
      const same=await db("prj_documents","?select=storage_path&sha256=eq."+sha+"&storage_path=not.is.null&limit=1");
      if(same[0])return res.json({reuse:same[0].storage_path});
      const safe=nom.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^A-Za-z0-9._-]+/g,"_").slice(-80);
      const path=projet.id+"/"+sha.slice(0,16)+"_"+safe;
      const upload=await storage.signUpload(path);
      res.json({path,upload,mime});
    }catch(e){fail(res,e);}
  });
  app.post("/api/projets/:id(\\d+)/documents",requireAuth,need("create"),async(req,res)=>{
    try{
      const projet=await loadProject(req.params.id);
      const b=req.body||{};
      const categorie=keys(DOC_CATEGORIES).has(b.categorie)?b.categorie:"autre";
      const row={projet_id:projet.id,categorie,nom:T.short(b.nom),depose_par:author(req.user),cible_type:["projet","tache","jalon","probleme","reunion"].includes(b.cible_type)?b.cible_type:"projet",cible_id:T.int(b.cible_id)};
      if(!row.nom)throw bad("Nom du document manquant.");
      if(b.lien_externe){
        const url=String(b.lien_externe).trim();
        if(!/^https?:\/\/|^\\\\|^file:/i.test(url))throw bad("Lien invalide (http(s)://, \\\\serveur\\… ou file:).");
        Object.assign(row,{lien_externe:url.slice(0,1000)});
      }else{
        const path=String(b.storage_path||"");
        if(!new RegExp("^\\d+/[0-9a-f]{16}_[A-Za-z0-9._-]+$").test(path))throw bad("Fichier non envoyé.");
        const sha=String(b.sha256||"").toLowerCase();
        if(!/^[0-9a-f]{64}$/.test(sha)||!path.includes("/"+sha.slice(0,16)+"_"))throw bad("Empreinte du fichier invalide.");
        Object.assign(row,{storage_path:path,sha256:sha,taille:Math.min(MAX_DOC,Math.max(0,Number(b.taille)||0)),mime:String(b.mime||"").slice(0,120)||null});
      }
      const parent=T.int(b.document_parent_id);
      if(parent){
        const p=await db("prj_documents","?select=id,version,document_parent_id&id=eq."+parent+"&projet_id=eq."+projet.id+"&limit=1");
        if(!p[0])throw bad("Document d'origine introuvable.");
        const root=p[0].document_parent_id||p[0].id;
        const versions=await db("prj_documents","?select=version&or=(id.eq."+root+",document_parent_id.eq."+root+")");
        row.document_parent_id=root;row.version=Math.max(...versions.map(v=>v.version||1))+1;
      }
      const [doc]=await insert("prj_documents",[row]);
      await log(req.user,projet.id,"Document ajouté : "+doc.nom+(doc.version>1?" (v"+doc.version+")":""),"documents",doc.id);
      res.status(201).json(doc);
    }catch(e){fail(res,e);}
  });
  app.get("/api/projets/documents/:did(\\d+)/lien",requireAuth,need("view"),async(req,res)=>{
    try{
      const rows=await db("prj_documents","?select=id,nom,storage_path,lien_externe&id=eq."+Number(req.params.did)+"&limit=1");
      const d=rows[0];if(!d)throw bad("Document introuvable.",404);
      if(d.lien_externe)return res.json({url:d.lien_externe,external:true});
      res.json({url:await storage.signDownload(d.storage_path,T.bool(req.query.telecharger)?d.nom:null)});
    }catch(e){fail(res,e);}
  });

  // ---------- Coûts de pièces repris du Stock (sans doublon) ----------
  // Quantité réellement gardée : la sortie d'un bon moins les retours faits sur la même ligne du bon.
  async function netOfReturns(moves){
    const retours=await db("stk_mouvements","?select=quantite,cle&type=eq.RETOUR&order=id.desc&limit=1000"),rendu=new Map();
    for(const r of retours){const m=String(r.cle||"").match(/^bon:(\d+):retour:(\d+):/);if(m)rendu.set(m[1]+":"+m[2],(rendu.get(m[1]+":"+m[2])||0)+Math.abs(Number(r.quantite)||0));}
    return moves.map(m=>{const k=String(m.cle||"").match(/^bon:(\d+):sortie:(\d+)$/);
      return {...m,quantite:Math.max(0,Math.abs(Number(m.quantite)||0)-(k?rendu.get(k[1]+":"+k[2])||0:0))};}).filter(m=>m.quantite>0);
  }
  app.get("/api/projets/:id(\\d+)/stock-sorties",requireAuth,need("create"),async(req,res)=>{
    try{
      if(!rights(req.user).costs)throw bad("Les prix des pièces sont réservés aux comptes autorisés (Stock — prix et coûts).",403);
      await loadProject(req.params.id);
      const [moves,used]=await Promise.all([
        db("stk_mouvements","?select=id,cle,reference,type,quantite,prix_unitaire,machine_tag,wo,cree_le,stk_pieces(reference,designation)&type=in.(SORTIE,CONSO_WO,CONSO_PM)&prix_unitaire=not.is.null&cree_le=gte."+addDays(today(),-365)+"&order=cree_le.desc&limit=300"),
        db("prj_depenses","?select=stk_mouvement_id&stk_mouvement_id=not.is.null")
      ]);
      const taken=new Set(used.map(u=>u.stk_mouvement_id));
      res.json((await netOfReturns(moves.filter(m=>!taken.has(m.id)))).map(m=>({id:m.id,reference:m.reference,type:m.type,date:m.cree_le,machine:m.machine_tag,wo:m.wo,
        piece:[m.stk_pieces?.reference,m.stk_pieces?.designation].filter(Boolean).join(" — "),quantite:Math.abs(Number(m.quantite)||0),prix:Number(m.prix_unitaire)||0,
        montant:Math.round(Math.abs(Number(m.quantite)||0)*(Number(m.prix_unitaire)||0)*100)/100})));
    }catch(e){fail(res,e);}
  });
  app.post("/api/projets/:id(\\d+)/stock-sorties",requireAuth,need("create"),async(req,res)=>{
    try{
      if(!rights(req.user).costs)throw bad("Action réservée aux comptes autorisés à voir les prix.",403);
      const projet=await loadProject(req.params.id);
      const wanted=(Array.isArray(req.body?.ids)?req.body.ids:[]).map(Number).filter(Number.isInteger).slice(0,100);
      if(!wanted.length)throw bad("Aucune sortie sélectionnée.");
      const moves=await netOfReturns(await db("stk_mouvements","?select=id,cle,reference,quantite,prix_unitaire,machine_tag,wo,cree_le,stk_pieces(reference,designation)&id=in.("+ids(wanted)+")&type=in.(SORTIE,CONSO_WO,CONSO_PM)&prix_unitaire=not.is.null"));
      const rows=moves.map(m=>({projet_id:projet.id,categorie:"pieces",libelle:("Stock "+m.reference+" · "+[m.stk_pieces?.reference,m.stk_pieces?.designation].filter(Boolean).join(" — ")).slice(0,200),
        montant:Math.round(Math.abs(Number(m.quantite)||0)*(Number(m.prix_unitaire)||0)*100)/100,date_depense:String(m.cree_le).slice(0,10),statut:"engage",
        stk_mouvement_id:m.id,commentaire:[m.machine_tag&&"Machine "+m.machine_tag,m.wo&&"WO "+m.wo].filter(Boolean).join(" · ")||null,cree_par:author(req.user)}));
      if(!rows.length)throw bad("Sorties introuvables ou sans prix.");
      const created=await insert("prj_depenses",rows);
      await log(req.user,projet.id,"Coûts de pièces repris du stock ("+created.length+")","depenses",null);
      touch();res.status(201).json(created);
    }catch(e){fail(res,e);}
  });

  // ---------- Exports Excel ----------
  // ?lang=en : onglets, en-têtes et libellés en anglais (les textes saisis par les utilisateurs restent tels quels).
  const translator=req=>{const lang=req.query?.lang==="en"?"en":"fr",L=text=>tr(text,lang);
    return {L,label:(list,value)=>L(labelOf(list,value)),translate:tabs=>tabs.map(t=>({...t,name:L(t.name),headers:t.headers.map(L)}))};};
  const stageNames=async()=>new Map([...DEFAULT_STAGES,...(await db("prj_etapes","?select=code,libelle").catch(()=>[])).map(s=>[s.code,s.libelle])]);
  const sendXlsx=(res,name,tabs)=>{
    const file=name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^A-Za-z0-9_-]+/g,"_");
    res.setHeader("Content-Type","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition",`attachment; filename="${file}.xlsx"`);
    res.send(makeMultiSheetXlsx(tabs));
  };
  const personMap=async()=>new Map((await people()).map(p=>[p.id,p.nom]));
  app.get("/api/projets/export",requireAuth,need("view"),async(req,res)=>{
    try{
      const day=today(),{L,label,translate}=translator(req);
      const [rows,names,stages]=await Promise.all([db("prj_v_synthese","?select=*&order=reference.asc"),personMap(),stageNames()]);
      const tasks=rows.length?await supabaseReadAll("prj_taches","?select="+LIGHT_TASK+"&projet_id=in.("+ids(rows.map(r=>r.id))+")"):[];
      sendXlsx(res,(req.query?.lang==="en"?"SOPHAL_GMAO_Projects_":"SOPHAL_GMAO_Projets_")+day,translate([{name:"Portefeuille",headers:["Référence","Titre","Catégorie","Statut","Étape","Priorité","Chef de projet","Service","Unité","Début prévu","Fin prévue","Début réel","Fin réelle",
        "Avancement réel %","Avancement planifié %","SPI","CPI","Budget approuvé DA","Coût réel DA","Utilisation budget %","Tâches","Tâches en retard","En retard","Archivé"],
        rows:rows.map(p=>{const k=projectKpis({project:p,tasks:tasks.filter(t=>t.projet_id===p.id),today:day});return [p.reference,p.titre,label(PROJECT_CATEGORIES,p.categorie),label(PROJECT_STATUSES,p.statut),L(stages.get(p.etape)||p.etape||""),label(PRIORITIES,p.priorite),
          names.get(p.chef_projet_id)||"",p.service||"",p.unite||"",p.debut_prevu||"",p.fin_prevue||"",p.debut_reel||"",p.fin_reelle||"",k.actual??"",k.planned??"",k.spi??"",k.cpi??"",
          p.budget_approuve??p.budget_estime??"",p.cout_reel??0,k.budgetUse??"",p.nb_taches,p.nb_retard,projectDelayed(p,k,day)?L("Oui"):L("Non"),p.archive?L("Oui"):L("Non")];})}]));
    }catch(e){fail(res,e);}
  });
  app.get("/api/projets/:id(\\d+)/export",requireAuth,need("view"),async(req,res)=>{
    try{
      const projet=await loadProject(req.params.id),{L,label,translate}=translator(req);
      const q="?select=*&projet_id=eq."+projet.id;
      const [taches,jalons,depenses,risques,problemes,reunions,ressources,names,stages]=await Promise.all(
        ["prj_taches","prj_jalons","prj_depenses","prj_risques","prj_problemes","prj_reunions","prj_ressources"].map(t=>db(t,q+"&order=id.asc")).concat([personMap(),stageNames()]));
      const n=id=>names.get(id)||"";
      const cost=depenses.filter(d=>!["annule","prevu"].includes(d.statut)).reduce((s,d)=>s+Number(d.montant||0),0);
      const k=projectKpis({project:projet,tasks:taches,today:today(),actualCost:cost});
      const refOf=new Map(taches.map(t=>[t.id,t.reference]));
      sendXlsx(res,projet.reference+"_"+projet.titre.slice(0,40),translate([
        {name:"Synthèse",headers:["Indicateur","Valeur"],rows:[["Référence",projet.reference],["Titre",projet.titre],["Catégorie",label(PROJECT_CATEGORIES,projet.categorie)],["Statut",label(PROJECT_STATUSES,projet.statut)],
          ["Étape",L(stages.get(projet.etape)||projet.etape||"")],["Chef de projet",n(projet.chef_projet_id)],["Début prévu",projet.debut_prevu||""],["Fin prévue",projet.fin_prevue||""],["Avancement réel %",k.actual??""],["Avancement planifié %",k.planned??""],
          ["Écart de planning (points)",k.scheduleVariance??""],["SPI",k.spi??""],["CPI",k.cpi??""],["Budget (BAC) DA",k.bac],["Coût réel (AC) DA",k.ac],["Valeur acquise (EV) DA",k.ev??""],
          ["Écart de coût (CV) DA",k.cv??""],["Écart de délai (SV) DA",k.sv??""],["Utilisation du budget %",k.budgetUse??""],["Tâches en retard %",k.overdueRate],["Tâches terminées à temps %",k.onTimeRate??""]].map(([name,value])=>[L(name),value])},
        {name:"Tâches",headers:["Réf.","Tâche mère","Titre","Responsable","Début","Échéance","Priorité","Statut","Avancement %","Poids","Durée estimée h","Durée réelle h"],
          rows:taches.map(t=>[t.reference,refOf.get(t.parent_id)||"",t.titre,n(t.responsable_id),t.debut||"",t.echeance||"",label(PRIORITIES,t.priorite),label(TASK_STATUSES,t.statut),t.avancement,t.poids,t.duree_estimee_h??"",t.duree_reelle_h??""])},
        {name:"Jalons",headers:["Nom","Date prévue","Date réelle","Responsable","Statut","Validé par"],rows:jalons.map(j=>[j.nom,j.date_prevue,j.date_reelle||"",n(j.responsable_id),label(MILESTONE_STATUSES,j.statut),j.valide_par||""])},
        {name:"Budget",headers:["Date","Catégorie","Libellé","Montant DA","Statut","DA","BC","Fournisseur"],rows:depenses.map(d=>[d.date_depense,label(EXPENSE_CATEGORIES,d.categorie),d.libelle,d.montant,label(EXPENSE_STATUSES,d.statut),d.num_da||"",d.num_bc||"",d.fournisseur||""])},
        {name:"Risques",headers:["Réf.","Description","Catégorie","Probabilité","Impact","Score","Plan d'atténuation","Responsable","Date cible","Statut"],
          rows:risques.map(r=>[r.reference,r.description,L(r.categorie||""),r.probabilite,r.impact,r.probabilite*r.impact,r.plan_mitigation||"",n(r.responsable_id),r.date_cible||"",label(RISK_STATUSES,r.statut)])},
        {name:"Problèmes",headers:["Titre","Type","Gravité","Responsable","Créé le","Date cible","Statut","Résolution"],rows:problemes.map(p=>[p.titre,label(ISSUE_TYPES,p.type_probleme),label(PRIORITIES,p.gravite),n(p.responsable_id),String(p.created_at).slice(0,10),p.date_cible||"",label(ISSUE_STATUSES,p.statut),p.resolution||""])},
        {name:"Réunions",headers:["Titre","Date","Lieu","Participants","Ordre du jour","Décisions"],rows:reunions.map(r=>[r.titre,String(r.debut).slice(0,16).replace("T"," "),r.lieu||"",(r.participants||[]).map(n).join(", "),r.ordre_du_jour||"",r.decisions||""])},
        {name:"Ressources",headers:["Type","Libellé","Machine","Quantité","Unité","Début","Fin","Coût estimé DA"],rows:ressources.map(r=>[label(RESOURCE_TYPES,r.type_ressource),r.libelle,r.machine_tag||"",r.quantite??"",r.unite_mesure||"",r.debut||"",r.fin||"",r.cout_estime??""])}
      ]));
    }catch(e){fail(res,e);}
  });

  // ---------- Notifications (calculées à la demande de la cloche, aucune tâche planifiée) ----------
  async function notificationsFor(user){
    if(!rights(user).view)return [];
    const me=userId(user);if(!UUID.test(me))return [];
    const day=today(),items=[];
    const [tasks,jalons,reunions,owned]=await Promise.all([
      db("prj_taches","?select=id,projet_id,reference,titre,echeance,statut,priorite,cree_par,created_at,prj_projets(reference,titre,archive)&responsable_id=eq."+me+"&statut=not.in.(terminee,annulee)&limit=200"),
      db("prj_jalons","?select=id,projet_id,nom,date_prevue,created_at,prj_projets(reference,archive)&responsable_id=eq."+me+"&statut=not.in.(atteint,annule)&date_prevue=lte."+addDays(day,7)+"&limit=50"),
      db("prj_reunions","?select=id,projet_id,titre,debut,importante,prj_projets(reference,archive)&participants=cs.{"+me+"}&debut=gte."+day+"T00:00:00&debut=lte."+addDays(day,2)+"T23:59:59&limit=20"),
      db("prj_v_synthese","?select=id,reference,titre,statut,fin_prevue,nb_retard,archive&chef_projet_id=eq."+me+"&archive=eq.false&statut=not.in.(termine,annule,brouillon)&limit=50")
    ]);
    const link=(projet,tab)=>({module:"projets",preset:{projet,tab}});
    const live=r=>r.prj_projets?.archive!==true;
    const author=[user?.nom,user?.prenom].filter(Boolean).join(" ");
    for(const t of tasks.filter(live)){
      const label=t.prj_projets.reference+" · "+t.reference+" "+t.titre;
      const ageH=(Date.now()-new Date(t.created_at).getTime())/3600000;
      if(t.echeance&&t.echeance<day&&(new Date(day)-new Date(t.echeance))/86400000<=30)items.push({cle:"prj-retard:"+t.id+":"+t.echeance,type:"projet",niveau:"alert",titre:"Tâche de projet en retard",message:label+" (échéance "+t.echeance+")",date:t.echeance,link:link(t.projet_id,"taches")});
      else if(t.echeance&&t.echeance>=day&&t.echeance<=addDays(day,2))items.push({cle:"prj-echeance:"+t.id+":"+t.echeance,type:"projet",niveau:"action",titre:"Échéance proche",message:label+" (échéance "+t.echeance+")",date:t.echeance,link:link(t.projet_id,"taches")});
      if(ageH<=72&&t.cree_par!==author)items.push({cle:"prj-assign:"+t.id,type:"projet",niveau:"info",titre:"Nouvelle tâche assignée",message:label,date:t.created_at,link:link(t.projet_id,"taches")});
    }
    for(const j of jalons.filter(live))items.push({cle:"prj-jalon:"+j.id+":"+j.date_prevue,type:"projet",niveau:j.date_prevue<day?"alert":"action",titre:j.date_prevue<day?"Jalon dépassé":"Jalon proche",message:j.prj_projets.reference+" · "+j.nom+" ("+j.date_prevue+")",date:j.date_prevue,link:link(j.projet_id,"jalons")});
    for(const r of reunions.filter(live))items.push({cle:"prj-reunion:"+r.id,type:"projet",niveau:r.importante?"action":"info",titre:r.importante?"Réunion importante":"Réunion de projet",message:r.prj_projets.reference+" · "+r.titre+" — "+new Date(r.debut).toLocaleString("fr-FR",{timeZone:"Africa/Algiers",dateStyle:"short",timeStyle:"short"}),date:r.debut,link:link(r.projet_id,"reunions")});
    for(const p of owned){
      if(p.fin_prevue&&p.fin_prevue<day)items.push({cle:"prj-projet-retard:"+p.id+":"+p.fin_prevue,type:"projet",niveau:"alert",titre:"Projet en retard",message:p.reference+" · "+p.titre+" (fin prévue "+p.fin_prevue+")",date:p.fin_prevue,link:link(p.id,"synthese")});
      else if(Number(p.nb_retard)>0)items.push({cle:"prj-projet-taches:"+p.id+":"+day,type:"projet",niveau:"action",titre:"Tâches en retard dans votre projet",message:p.reference+" · "+p.nb_retard+" tâche(s) en retard",date:day,link:link(p.id,"taches")});
    }
    return items;
  }

  return {notificationsFor};
}
