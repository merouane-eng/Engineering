// Paramétrage des droits par rôle, poste (fonction) et personne.
// Les droits sont lus côté serveur ; le navigateur ne décide jamais de l'autorisation.
import {ACCESS_MODULES,ACCESS_ACTIONS,normAccess,resolvePermissions} from "../client/src/accessPolicy.js";

const ALLOWED_SCOPES=new Set(["role","fonction","personne"]);
const CATALOG=new Map(ACCESS_MODULES.map(([id,,actions])=>[id,new Set(actions)]));
const ROLES=["technicien","superviseur","magasinier"];
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail=(res,error,status=400)=>res.status(status).json({error});

export function sanitizeAccessRules(value){
  if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("Droits invalides.");
  const clean={};
  for(const [module,actions] of Object.entries(value)){
    if(!CATALOG.has(module)||module==="parametres")throw new Error("Module non paramétrable : "+module);
    if(!actions||typeof actions!=="object"||Array.isArray(actions))throw new Error("Actions invalides : "+module);
    const valid={};
    for(const [action,choice] of Object.entries(actions)){
      if(!CATALOG.get(module).has(action)||typeof choice!=="boolean")
        throw new Error("Droit invalide : "+module+" / "+action);
      valid[action]=choice;
    }
    if(Object.keys(valid).length)clean[module]=valid;
  }
  return clean;
}

export function createAccessManager({supabaseRequest}){
  async function rpc(action,params={}){
    const secret=process.env.ENGINEERING_REFERENCES_SECRET;
    if(!secret)throw new Error("Droits personnalisés indisponibles : secret serveur manquant.");
    // v2 : rôle magasinier et modules Stock / Skill matrix ; repli sur l'ancienne fonction si absente.
    const call=name=>supabaseRequest("rpc/"+name,{
      method:"POST",
      body:{p_secret:secret,p_action:action,p_scope:null,p_subject:null,p_rules:null,
        p_role:null,p_fonction:null,p_personne:null,...params}
    });
    try{return await call("engineering_permissions_rpc_v2");}
    catch(e){if(/engineering_permissions_rpc_v2|PGRST202|404|non configurée/.test(String(e?.message||"")))return call("engineering_permissions_rpc");throw e;}
  }
  // Les règles personnalisées sont relues au plus toutes les 20 s par compte (et tout de suite
  // après un enregistrement sur cette instance) : évite un aller-retour Supabase par requête.
  const resolveCache=new Map();
  // Liste nominative d'accès au Stock (stk_acces), relue au plus toutes les 20 s.
  // Toutes les règles personnalisées (choix des valideurs de PM), relues au plus toutes les 20 s.
  let ruleList={rows:null,expires:0};
  async function listRules(){
    if(ruleList.rows&&ruleList.expires>Date.now())return ruleList.rows;
    try{
      const rows=await rpc("list");
      ruleList={rows:Array.isArray(rows)?rows:[],expires:Date.now()+20000};
    }catch(e){
      console.error("[droits] règles indisponibles :",e?.message||e);
      return ruleList.rows||[]; // dernière liste connue, sinon droits par défaut
    }
    return ruleList.rows;
  }
  let stockList={ids:null,expires:0,promise:null};
  async function stockMembers(){
    if(stockList.ids&&stockList.expires>Date.now())return stockList.ids;
    // Les responsables et magasiniers désignés dans les paramètres d'un magasin ont aussi l'accès au module.
    if(!stockList.promise)stockList.promise=Promise.all([supabaseRequest("stk_acces",{query:"?select=effectif_id"}),
      supabaseRequest("stk_magasin_personnes",{query:"?select=effectif_id"}).catch(()=>[])])
      .then(([rows,staff])=>{stockList={ids:new Set([...(rows||[]),...(staff||[])].map(r=>String(r.effectif_id))),expires:Date.now()+20000,promise:null};return stockList.ids;})
      .catch(e=>{stockList.promise=null;throw e;});
    return stockList.promise;
  }
  async function stockGateFor(user){
    if(user?.role==="admin")return null;
    const id=String(user?.supabase_id||user?.id||"");
    try{return {member:(await stockMembers()).has(id)};}
    catch(e){
      // Table absente ou panne passagère : dernière liste connue, sinon comportement d'origine.
      console.error("[droits] liste Stock indisponible :",e?.message||e);
      return stockList.ids?{member:stockList.ids.has(id)}:null;
    }
  }
  async function resolve(user){
    const stockGate=await stockGateFor(user);
    if(!process.env.ENGINEERING_REFERENCES_SECRET)return resolvePermissions(user,[],{stockGate});
    let result=[];
    try{
      const params={
        p_role:normAccess(user?.role),
        p_fonction:normAccess(user?.fonction),
        p_personne:String(user?.supabase_id||user?.id||"")
      };
      const key=JSON.stringify(params);
      const hit=resolveCache.get(key);
      if(hit&&hit.expires>Date.now())result=await hit.promise;
      else{
        const promise=rpc("resolve",params);
        resolveCache.set(key,{expires:Date.now()+20000,promise});
        promise.catch(()=>resolveCache.delete(key));
        if(resolveCache.size>500)resolveCache.delete(resolveCache.keys().next().value);
        result=await promise;
      }
    }catch(error){
      // Une panne passagère des droits personnalisés ne doit pas bloquer la connexion : droits par défaut.
      console.error("[droits] résolution impossible, droits par défaut :",error?.message||error);
    }
    return resolvePermissions(user,Array.isArray(result)?result:[],{stockGate});
  }
  async function admin(req,res,next){
    if(req.user?.role!=="admin")return fail(res,"Réservé aux administrateurs.",403);
    try{
      const id=req.user.supabase_id||req.user.id;
      if(!id)return fail(res,"Administrateur non vérifié.",403);
      const rows=await supabaseRequest("effectif",{
        query:"?select=id,role,actif&id=eq."+encodeURIComponent(id)+"&limit=1"
      });
      if(rows[0]?.role!=="admin"||rows[0]?.actif!==true)
        return fail(res,"Privilèges administrateur révoqués.",403);
      next();
    }catch{return fail(res,"Vérification administrateur indisponible.",503);}
  }
  function register(app,requireAuth){
    app.get("/api/settings/access",requireAuth,admin,async(_req,res)=>{
      try{
        const [rules,people]=await Promise.all([
          rpc("list"),
          supabaseRequest("effectif",{
            query:"?select=id,matricule,nom,prenom,fonction,role,service,actif&order=nom.asc,prenom.asc"
          })
        ]);
        res.json({rules:Array.isArray(rules)?rules:[],
          roles:ROLES,
          functions:[...new Set(people.map(p=>p.fonction).filter(Boolean))]
            .sort((a,b)=>a.localeCompare(b,"fr")),
          people:people.map(({id,matricule,nom,prenom,fonction,role,service,actif})=>
            ({id,matricule,nom,prenom,fonction,role,service,actif})),
          modules:ACCESS_MODULES});
      }catch(e){fail(res,"Chargement des droits impossible : "+e.message,503);}
    });
    app.put("/api/settings/access",requireAuth,admin,async(req,res)=>{
      try{
        const scope=String(req.body?.scope||"").trim();
        const raw=String(req.body?.subject||"").trim();
        const subject=scope==="personne"?raw:normAccess(raw);
        if(!ALLOWED_SCOPES.has(scope)||!subject||subject.length>180)throw new Error("Poste, rôle ou personne invalide.");
        if(scope==="role"&&!ROLES.includes(subject))throw new Error("Le rôle administrateur est protégé.");
        const people=await supabaseRequest("effectif",{
          query:"?select=id,role,fonction&actif=eq.true"
        });
        if(scope==="personne"&&(!UUID.test(subject)||!people.some(p=>p.id===subject&&p.role!=="admin")))
          throw new Error("Personne non trouvée ou compte administrateur protégé.");
        if(scope==="fonction"&&!people.some(p=>normAccess(p.fonction)===subject))
          throw new Error("Ce poste n'est pas attribué à une personne active.");
        const rules=sanitizeAccessRules(req.body?.rules);
        const saved=await rpc("set",{p_scope:scope,p_subject:subject,p_rules:rules});
        resolveCache.clear();ruleList={rows:null,expires:0};
        res.json({ok:true,record:saved});
      }catch(e){fail(res,"Enregistrement des droits refusé : "+e.message);}
    });
  }
  const clearCache=()=>{resolveCache.clear();ruleList={rows:null,expires:0};stockList={ids:null,expires:0,promise:null};};
  return {resolve,listRules,rpc,register,admin,clearCache};
}
