import webpush from "web-push";
import {PM_VALIDATION_START,pmStatus,pmNeedsValidation,pmToleranceEnd,validDay} from "../client/src/pmCalendarModel.js";
import {isClosedPanne} from "../client/src/panneStatus.js";
import {isAdmin,isLead,isMagasinier} from "../client/src/accessPolicy.js";
import {BELL_INTERVAL_MS,BELL_TECHNICIAN_MS} from "../client/src/notifications/refreshPolicy.js";

/* Notifications PM et work orders.
   Elles sont calculées à partir des données (pannes, PM) et des droits de chaque utilisateur :
   rien n'est dupliqué. Deux tables additives gardent l'état :
   - notifications_etat (effectif_id, cle, lu_at, push_envoye_at) : lu / push déjà envoyé ;
   - push_abonnements (effectif_id, endpoint, p256dh, auth) : appareils abonnés au push.
   Sans ces tables, la cloche fonctionne quand même (état « lu » gardé sur l'appareil). */

export const STATE_TABLE="notifications_etat";
export const SUB_TABLE="push_abonnements";
const LEVEL_RANK={alert:0,action:1,warning:2,info:3};
const HOUR=3600e3;

const parseDate=value=>{
  const s=String(value||"").trim().replace(" ","T");
  if(!s)return null;
  const d=new Date(s.length===10?s+"T08:00:00":s);
  return Number.isNaN(d.getTime())?null:d;
};
const fullName=user=>[user?.nom,user?.prenom].filter(Boolean).join(" ").trim();
const norm=v=>String(v||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();

/* Notifications reçues selon le rôle (décision du 29 déc. 2026) :
   - administrateur : PM, work orders, stock, projets ;
   - superviseur, manager, shift leader : PM et stock ;
   - technicien : seulement les PM de ses unités.
   Ce qui n'est pas dans la liste n'est même pas lu dans la base. */
export function notificationKinds(user){
  if(isAdmin(user))return new Set(["pm","wo","stock","projet"]);
  if(isLead(user)||isMagasinier(user))return new Set(["pm","stock"]);
  return new Set(["pm"]);
}
// Rythme de la cloche : un technicien n'a que des PM, qui changent une fois par jour.
export const bellIntervalFor=user=>notificationKinds(user).size>1?BELL_INTERVAL_MS:BELL_TECHNICIAN_MS;

// Liste des notifications d'un utilisateur à partir des lignes qu'il a le droit de voir.
export function buildNotifications({user,pannes=[],pms=[],today,now=new Date(),canValidate=()=>false}){
  const items=[];
  const me=norm(fullName(user));
  for(const pm of pms){
    if(pm.consultation_seule)continue;
    const label=(pm.machine_tag||"PM")+(pm.machine_designation?" — "+pm.machine_designation:"");
    const link={module:"pm",preset:{query:pm.machine_tag||"",label:"PM "+(pm.machine_tag||"")}};
    if(pmNeedsValidation(pm)&&canValidate(pm)){
      items.push({cle:"pm-valider:"+pm.id,type:"pm",niveau:"action",titre:"PM à valider",message:label,date:pm.date_modification||pm.date_prevue,link:{module:"pm",preset:{status:"to_validate",label:"PM à valider"}}});
      continue;
    }
    if(String(pm.statut||"").trim()!=="Planifiée")continue;
    const day=validDay(pm.date_prevue);if(!day)continue;
    const state=pmStatus(pm,today);
    const limit=pmToleranceEnd(pm);
    if(state==="late"){
      // Les PM expirées depuis plus de 30 jours ne sont plus remontées (historique).
      if((now-parseDate(limit))/864e5>30)continue;
      items.push({cle:"pm-late:"+pm.id,type:"pm",niveau:"alert",titre:"PM : tolérance dépassée",message:label,date:limit,limite:limit,link});
    }else if(state==="urgent")items.push({cle:"pm-urgent:"+pm.id,type:"pm",niveau:"alert",titre:"PM : expire bientôt",message:label,date:limit,limite:limit,link});
    else if(state==="tolerance"&&day===today)items.push({cle:"pm-jour:"+pm.id,type:"pm",niveau:"info",titre:"PM prévue aujourd'hui",message:label,date:day,limite:limit,link});
    // Entre le jour prévu et les 3 derniers jours : pas de rappel (l'alerte « expire bientôt » suit).
  }
  for(const p of pannes){
    const declared=parseDate(p.date_creation)||parseDate(p.date_panne);
    if(!declared)continue;
    const age=(now-declared)/HOUR;
    const label=[p.wo,p.machine].filter(Boolean).join(" · ")+(p.probleme?" — "+String(p.probleme).slice(0,80):"");
    const link={module:"liste",preset:{query:p.wo||p.machine||"",label:"WO "+(p.wo||p.machine||"")}};
    const mine=me&&norm(p.technicien)===me;
    if(!isClosedPanne(p.statut)){
      if(age>24&&age<=24*30)items.push({cle:"panne-24h:"+p.id,type:"wo",niveau:"warning",titre:"Work order ouvert depuis plus de 24 h",message:label,date:p.date_panne||p.date_creation,link});
      else if(age<=24&&!mine)items.push({cle:"panne-new:"+p.id,type:"wo",niveau:"info",titre:"Nouveau work order",message:label,date:p.date_creation||p.date_panne,link});
    }
  }
  return items.sort((a,b)=>LEVEL_RANK[a.niveau]-LEVEL_RANK[b.niveau]||String(b.date||"").localeCompare(String(a.date||""))).slice(0,150);
}

// Filtres de lecture de la cloche. Ils gardent au moins toutes les lignes que buildNotifications
// peut transformer en alerte (31 j au lieu de 30 j : marge pour le fuseau horaire).
// Si une règle de buildNotifications est élargie, élargir aussi ces filtres.
const dayBefore=(now,days)=>new Date(now.getTime()-days*864e5).toISOString().slice(0,10);
export const panneAlertFilter=(now=new Date())=>{
  const ouvertes=dayBefore(now,31);
  return "or="+encodeURIComponent(`(date_creation.gte.${ouvertes},date_panne.gte.${ouvertes})`);
};
export const pmAlertFilter=()=>"or="+encodeURIComponent(
  `(statut.like.*Planifiée*,and(date_validation.is.null,or(validation_requise.is.true,date_prevue.gte.${PM_VALIDATION_START})))`);

// Notifications envoyées en push : alertes, validations, nouveaux WO récents (pas les rappels anciens).
export const pushWorthy=(item,now=new Date())=>{
  if(item.niveau==="alert"||item.niveau==="action"||item.cle.startsWith("stk-bon-servie:"))return true;
  if(item.cle.startsWith("panne-new:")){const d=parseDate(item.date);return Boolean(d&&(now-d)/HOUR<=2);}
  if(item.cle.startsWith("pm-jour:"))return true;
  return false;
};

export function registerNotificationRoutes(app,deps){
  const {requireAuth,supabaseRequest,remoteModuleRows,canValidatePM,permittedModule,accessManager,localTimestamp,todayLocal,extraItems}=deps;
  const publicKey=process.env.VAPID_PUBLIC_KEY||"";
  const privateKey=process.env.VAPID_PRIVATE_KEY||"";
  const pushReady=Boolean(publicKey&&privateKey);
  if(pushReady)webpush.setVapidDetails(process.env.VAPID_SUBJECT||"https://engineering-1rb3.vercel.app",publicKey,privateKey);
  let tablesReady=null; // null = inconnu, true/false après le premier essai

  const userId=user=>String(user.supabase_id||user.id||"");
  // only : types demandés (balayage après un événement précis) ; toujours limités à ceux du rôle.
  async function itemsFor(user,only=null){
    const kinds=new Set([...notificationKinds(user)].filter(k=>!only||only.includes(k)));
    const [pannes,pms,extra]=await Promise.all([
      kinds.has("wo")&&permittedModule(user,"liste")?remoteModuleRows("liste",user,{alertesSeules:true}).catch(()=>[]):[],
      kinds.has("pm")&&permittedModule(user,"pm")?remoteModuleRows("pm",user,{alertesSeules:true}).catch(()=>[]):[],
      extraItems&&(kinds.has("stock")||kinds.has("projet"))?Promise.resolve().then(()=>extraItems(user,kinds)).catch(()=>[]):[]
    ]);
    const base=buildNotifications({user,pannes,pms,today:todayLocal(),canValidate:pm=>canValidatePM(user,pm)});
    return [...(extra||[]),...base].sort((a,b)=>LEVEL_RANK[a.niveau]-LEVEL_RANK[b.niveau]||String(b.date||"").localeCompare(String(a.date||""))).slice(0,180);
  }
  async function readStates(id,keys){
    if(tablesReady===false||!keys.length)return new Map();
    try{
      let rows;
      // masque_at = notification supprimée par l'utilisateur (colonne additive ; repli si elle manque).
      try{rows=await supabaseRequest(STATE_TABLE,{query:"?select=cle,lu_at,push_envoye_at,masque_at&effectif_id=eq."+encodeURIComponent(id)});}
      catch{rows=await supabaseRequest(STATE_TABLE,{query:"?select=cle,lu_at,push_envoye_at&effectif_id=eq."+encodeURIComponent(id)});}
      tablesReady=true;
      return new Map(rows.map(r=>[r.cle,r]));
    }catch{tablesReady=false;return new Map();}
  }
  async function upsertStates(rows){
    if(!rows.length||tablesReady===false)return false;
    try{
      await supabaseRequest(STATE_TABLE,{method:"POST",query:"?on_conflict=effectif_id,cle",prefer:"resolution=merge-duplicates,return=minimal",body:rows});
      return true;
    }catch{return false;}
  }

  async function sendPush(id,payload){
    const subs=await supabaseRequest(SUB_TABLE,{query:"?select=id,endpoint,p256dh,auth&effectif_id=eq."+encodeURIComponent(id)});
    let sent=0;
    for(const sub of subs){
      try{
        await webpush.sendNotification({endpoint:sub.endpoint,keys:{p256dh:sub.p256dh,auth:sub.auth}},JSON.stringify(payload),{TTL:3600*12});
        sent++;
      }catch(error){
        if(error?.statusCode===404||error?.statusCode===410)
          await supabaseRequest(SUB_TABLE,{method:"DELETE",query:"?id=eq."+sub.id}).catch(()=>{});
      }
    }
    return sent;
  }

  // Balayage : envoie en push les nouvelles alertes aux appareils abonnés (30 min minimum entre deux).
  // only : après un événement précis (panne créée, bon de stock…), seuls ces types sont recalculés, tout de suite,
  // et seulement pour les abonnés dont le rôle les reçoit.
  const SWEEP_MS=30*60e3;
  let lastSweep=0;
  async function sweep({force=false,only=null}={}){
    if(!pushReady||tablesReady===false)return;
    try{
      const now=new Date();
      if(!force){
        if(now-lastSweep<SWEEP_MS)return;
        const last=await supabaseRequest(STATE_TABLE,{query:"?select=lu_at&effectif_id=eq.systeme&cle=eq.balayage&limit=1"});
        const at=last[0]?.lu_at?new Date(last[0].lu_at):null;
        if(at)lastSweep=at.getTime();
        if(at&&now-at<SWEEP_MS)return;
      }
      if(!only){lastSweep=now.getTime();await upsertStates([{effectif_id:"systeme",cle:"balayage",lu_at:now.toISOString()}]);}
      const subs=await supabaseRequest(SUB_TABLE,{query:"?select=effectif_id"});
      const ids=[...new Set(subs.map(s=>s.effectif_id))].slice(0,60);
      if(!ids.length)return;
      const people=new Map((await supabaseRequest("effectif",{query:"?select=id,matricule,nom,prenom,role,fonction,service,site,toutes_unites,actif&id=in.("+ids.map(encodeURIComponent).join(",")+")"})).map(p=>[String(p.id),p]));
      for(const id of ids){
        const person=people.get(String(id));
        if(!person||person.actif!==true)continue;
        const user={...person,supabase_id:person.id,role:person.role||"technicien"};
        if(only&&!only.some(k=>notificationKinds(user).has(k)))continue;
        user.permissions=await accessManager.resolve(user);
        const items=(await itemsFor(user,only)).filter(item=>pushWorthy(item,now));
        const states=await readStates(id,items.map(i=>i.cle));
        const fresh=items.filter(item=>!states.get(item.cle)?.push_envoye_at&&!states.get(item.cle)?.lu_at);
        if(!fresh.length)continue;
        const first=fresh.slice(0,3);
        for(const item of first)
          await sendPush(id,{title:(item.type==="stock"?"📦 Stock — ":"")+item.titre,body:item.message,tag:item.cle,niveau:item.niveau,type:item.type,url:"/?notif="+encodeURIComponent(item.cle)});
        if(fresh.length>3)
          await sendPush(id,{title:"SOPHAL GMAO",body:`${fresh.length-3} autre(s) notification(s) en attente`,tag:"engineering-resume",niveau:"info",url:"/"});
        await upsertStates(fresh.map(item=>({effectif_id:id,cle:item.cle,push_envoye_at:now.toISOString()})));
      }
    }catch(error){console.error("[notifications] balayage",error?.message);}
  }

  app.get("/api/notifications",requireAuth,async(req,res)=>{
    try{
      const id=userId(req.user);
      const items=await itemsFor(req.user);
      const states=await readStates(id,items.map(i=>i.cle));
      const list=items.filter(item=>!states.get(item.cle)?.masque_at).map(item=>({...item,lu:Boolean(states.get(item.cle)?.lu_at)}));
      await sweep();
      res.set("Cache-Control","no-store");
      res.json({items:list,nonLues:list.filter(i=>!i.lu).length,serveurEtat:tablesReady===true,intervalle:bellIntervalFor(req.user),push:{disponible:pushReady&&tablesReady===true,cle:pushReady?publicKey:""}});
    }catch(error){res.status(502).json({error:"Notifications indisponibles : "+error.message});}
  });

  app.post("/api/notifications/lu",requireAuth,async(req,res)=>{
    const id=userId(req.user);
    const keys=(Array.isArray(req.body?.cles)?req.body.cles:[]).map(String).filter(Boolean).slice(0,300);
    const ok=await upsertStates(keys.map(cle=>({effectif_id:id,cle,lu_at:new Date().toISOString()})));
    res.json({ok});
  });

  // Supprime définitivement (masque) des notifications déjà lues pour l'utilisateur connecté.
  app.post("/api/notifications/supprimer",requireAuth,async(req,res)=>{
    const id=userId(req.user);
    const keys=(Array.isArray(req.body?.cles)?req.body.cles:[]).map(String).filter(Boolean).slice(0,300);
    const at=new Date().toISOString();
    const ok=await upsertStates(keys.map(cle=>({effectif_id:id,cle,lu_at:at,masque_at:at})));
    res.json({ok});
  });

  app.post("/api/notifications/push",requireAuth,async(req,res)=>{
    if(!pushReady)return res.status(503).json({error:"Notifications push non configurées sur le serveur."});
    const sub=req.body?.subscription;
    if(!sub?.endpoint||!sub?.keys?.p256dh||!sub?.keys?.auth)return res.status(400).json({error:"Abonnement invalide."});
    if(!/^https:\/\//.test(sub.endpoint))return res.status(400).json({error:"Abonnement invalide."});
    try{
      await supabaseRequest(SUB_TABLE,{method:"POST",query:"?on_conflict=endpoint",prefer:"resolution=merge-duplicates,return=minimal",
        body:[{effectif_id:userId(req.user),endpoint:sub.endpoint,p256dh:sub.keys.p256dh,auth:sub.keys.auth,appareil:String(req.headers["user-agent"]||"").slice(0,200),cree_le:localTimestamp()}]});
      const sent=await sendPush(userId(req.user),{title:"SOPHAL GMAO",body:"Notifications activées sur cet appareil.",tag:"engineering-test",niveau:"info",url:"/"});
      res.json({ok:true,envoye:sent});
    }catch(error){res.status(502).json({error:"Activation impossible : "+error.message});}
  });

  app.delete("/api/notifications/push",requireAuth,async(req,res)=>{
    const endpoint=String(req.body?.endpoint||"");
    if(!endpoint)return res.status(400).json({error:"Appareil inconnu."});
    try{await supabaseRequest(SUB_TABLE,{method:"DELETE",query:"?endpoint=eq."+encodeURIComponent(endpoint)+"&effectif_id=eq."+encodeURIComponent(userId(req.user))});res.json({ok:true});}
    catch(error){res.status(502).json({error:error.message});}
  });

  return {sweep};
}
