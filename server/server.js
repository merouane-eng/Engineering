import {createEgressMeter,createMetricsReader,keepAlive} from "./supabaseHealth.js";
import {createUsageMeter,createVercelReader} from "./vercelHealth.js";
import {VERCEL_PLAN,vercelUsage} from "../client/src/controlCenter/vercelHealthModel.js";
import {blockingRisk} from "../client/src/controlCenter/supabaseHealthModel.js";
import { withLiveStops } from "./operatingStops.js";
import express from "express";
import initSqlJs from "sql.js";
import fs from "fs";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import path from "path";
import { fileURLToPath } from "url";
import { registerExcelRoutes } from "./bulkExcel.js";
import { samePmFrequency } from "./pmFrequency.js";
import {availableUsername} from "./accountCredentials.js";
import {referenceConsumedPiece} from "./partsReference.js";
import {registerMachinePartsRoutes,HISTORY_TABLE} from "./machineParts.js";
import {createCalcCache} from "./calcCache.js";
import {registerNotificationRoutes,panneAlertFilter,pmAlertFilter,STATE_TABLE,SUB_TABLE} from "./notifications.js";
import {registerStockRoutes,STOCK_TABLES,stockMethods} from "./stock.js";
import {registerMachineDossierRoutes} from "./machineDossier.js";
import {registerSkillRoutes} from "./skills.js";
import {PIECES_BUCKET} from "./stockDocuments.js";
import {registerStockAccessRoutes} from "./stockAccess.js";
import {registerProjectRoutes} from "./projects.js";
import {createLoginGuard,createRateLimit,clientIp,waitMessage} from "./loginSecurity.js";
import {createBackups,registerBackupRoutes} from "./sauvegarde.js";
import { readAllSupabase } from "./paginatedSupabase.js";
import {isClosedPanne,canonicalPanneStatus} from "../client/src/panneStatus.js";
import {endsBeforeStart} from "../client/src/failure/interventionDuration.js";
import { localisationSite, SITES, LOCALISATION_CODES, LOCALISATION_GROUPS, canonicalLocalisationCode, localisationName, sortLocalisations } from "../client/src/locationModel.js";
import {pmNeedsValidation,isPMOverdue,pmPunctuality,realizationPunctuality,uniqueRealizations} from "../client/src/pmCalendarModel.js";
import {isAdmin,isLead,isInstrumentation,resolvePermissions,pmLocationsForUser,permittedModule,permissionAllowed,sameDepartment,machineInDepartment,panneInDepartment,pmInDepartment,employeeOwnsPanne,panneEditable,nameAccess} from "../client/src/accessPolicy.js";
import {createAccessManager} from "./accessSettings.js";
import {pmVisibility} from "../client/src/pmVisibility.js";
import { createSettingsHandlers } from "./desktopSettings.js";
import { registerCompanyRoutes } from "./companySettings.js";
import { machineAllowedForEntry, postgrestInList } from "./operatingCritical.js";
import { parseLines, planEntries } from "../client/src/operating/entryModel.js";
import { registerAiRoutes } from "./ai/routes.js";
import { MANUALS_BUCKET } from "./ai/manuals.js";
import { createNeonDatabase } from "./neonDatabase.js";
import { createNeonFiles } from "./neonFiles.js";
import { createDbSwitch } from "./dbSwitch.js";
import { registerProductionRoutes } from "./production.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 5178);
const DB_PATH = process.env.DB_PATH || (process.env.VERCEL
  ? path.join("/tmp", "engineering-data.db")
  : path.resolve(__dirname, "../../data.db"));
let db;
let SQL;

function readPythonSetting(name) {
  const configPath = path.resolve(__dirname, "../../config.py");
  if (process.env.VERCEL || !fs.existsSync(configPath)) return "";
  const source = fs.readFileSync(configPath, "utf8");
  const match = source.match(new RegExp(`^${name}\\s*=\\s*[\"']([^\"']+)`, "m"));
  return match ? match[1].trim() : "";
}

const SUPABASE_URL = (process.env.SUPABASE_URL || readPythonSetting("SUPABASE_URL")).replace(/\/$/, "");
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || readPythonSetting("SUPABASE_ANON_KEY");
// Production already uses this server-only variable for its Data API credential.
const serverKey = process.env.ENGINEERING_DB_SERVER_KEY?.trim() ||
  process.env.ENGINEERING_DB_SERVICE_ROLE_KEY?.trim();

function isPrivateSupabaseKey(key) {
  if (!key || key === SUPABASE_ANON_KEY) return false;
  if (key.startsWith("sb_secret_")) return true;
  // Supabase verifies the signature, expiration, and project of legacy API keys.
  const jwt = key.split(".");
  if (jwt.length !== 3 || jwt.some(part => !/^[A-Za-z0-9_-]+$/.test(part))) return false;
  try {
    return JSON.parse(Buffer.from(jwt[1], "base64url").toString("utf8"))?.role === "service_role";
  } catch {
    return false;
  }
}
const SUPABASE_KEY = serverKey || (process.env.VERCEL ? "" : SUPABASE_ANON_KEY);
const sessionSecret = process.env.SESSION_SECRET || (process.env.VERCEL ? "" : "engineering-local-session");
// Base Neon : NEON_DATABASE_URL active la copie de secours et la bascule d'urgence (Centre de contrôle).
// ENGINEERING_DB_PROVIDER=neon|supabase impose une base et désactive la bascule.
const forcedProvider = ["neon","supabase"].includes(String(process.env.ENGINEERING_DB_PROVIDER||"").toLowerCase()) ? String(process.env.ENGINEERING_DB_PROVIDER).toLowerCase() : null;
const forcedNeon = Boolean(process.env.NEON_DATABASE_URL) && forcedProvider === "neon";
const hasRemoteDatabase = Boolean(SUPABASE_URL && SUPABASE_KEY) || forcedNeon;
const invalidVercelSettings = [];
if (!forcedNeon && !SUPABASE_URL) invalidVercelSettings.push("SUPABASE_URL absente");
if (!forcedNeon && !isPrivateSupabaseKey(serverKey)) invalidVercelSettings.push("Clé serveur Supabase absente ou invalide");
if (sessionSecret.length < 32 || sessionSecret === serverKey || sessionSecret === SUPABASE_ANON_KEY)
  invalidVercelSettings.push("SESSION_SECRET invalide");

// The server credential is used only for the original Engineering Data API resources.
const remoteResources = new Map([
  ["effectif", "GET POST PATCH DELETE"],
  ["notifications_etat", "GET POST"],
  ["engineering_presence", "GET POST"],
  ["engineering_control_events", "GET POST DELETE"],
  ["rpc/engineering_db_capacity", "POST"],
  ["rpc/engineering_db_health", "POST"],
  ["rpc/engineering_db_versions", "POST"],
  ["rpc/engineering_sortie_ajouter", "POST"],
  ["rpc/engineering_usage_vercel_ajouter", "POST"],
  ["rpc/engineering_usage_vercel_lire", "POST"],
  ["rpc/engineering_login_essai", "POST"],
  ["rpc/engineering_login_liberer", "POST"],
  ["rpc/engineering_sauvegarde_complete", "POST"],
  ["effectif_unites", "GET POST DELETE"],
  ["machines", "GET POST PATCH DELETE"],
  ["pannes", "GET POST PATCH DELETE"],
  ["pm_programmees", "GET POST PATCH DELETE"],
  ["pm_realisees", "GET POST PATCH DELETE"],
  ["operating_time", "GET POST PATCH"],
  ["operating_machines_critiques", "GET POST DELETE"],
  ["pieces", "GET POST"],
  ["machine_pieces", "GET POST DELETE"],
  ["panne_pieces", "GET POST DELETE"],
  ["pieces_historique", "GET POST PATCH DELETE"],
  [STATE_TABLE, "GET POST"],
  [SUB_TABLE, "GET POST DELETE"],
  ["sop", "GET POST PATCH DELETE"],
  ["ref_listes", "GET"],
  ["app_societe", "GET POST"],
  ["rpc/engineering_permissions_rpc", "POST"],
  ["rpc/engineering_permissions_rpc_v2", "POST"],
  ["rpc/engineering_references_rpc", "POST"],
  // Module Stock : tables et suppressions autorisées dans server/stock.js.
  ...STOCK_TABLES.map(table=>[table,stockMethods(table)]),
  ["rpc/stk_appliquer", "POST"],
  ["rpc/stk_ranger", "POST"],
  // Neon : bcrypt calculé par la base (pgcrypto), pour tenir dans les 10 ms de Cloudflare gratuit.
  ["rpc/gmao_verifier_mots_de_passe", "POST"],
  ["rpc/gmao_hacher_mot_de_passe", "POST"],
  ["stk_acces", "GET POST DELETE"],
  ["stk_magasin_personnes", "GET POST DELETE"],
  ["stk_taux_change", "GET POST PATCH"],
  ["stk_fournisseurs", "GET POST PATCH DELETE"], // fournisseurs du stock (suppression : admins, server/stockFournisseurs.js) // taux USD/EUR → DA (server/stockDevise.js) // responsables et magasiniers de chaque magasin // liste nominative d'accès au Stock (admins seuls, server/stockAccess.js)
  // Skill matrix : l'admin peut supprimer un élément (ses évaluations partent avec, l'historique reste).
  ["skm_elements", "GET POST PATCH DELETE"],
  ["skm_evaluations", "GET POST PATCH DELETE"],
  ["skm_historique", "GET POST"],
  ["skm_exclusions", "GET POST DELETE"],
  // AI Maintenance Intelligence : aucune suppression (archivage des analyses), accès Admin/Admin2 vérifié dans server/ai/routes.js.
  ["ai_parametres", "GET POST PATCH"],
  ["ai_analyses", "GET POST PATCH"],
  ["ai_recommandations", "GET POST PATCH"],
  ["ai_usage", "GET POST"],
  ["ai_journal", "GET POST"],
  // AI Technician Copilot : conversations, diagnostics guidés, base de connaissances validée (archivage, pas de suppression).
  ["ai_conversations", "GET POST PATCH"],
  ["ai_messages", "GET POST"],
  ["ai_diagnostics", "GET POST PATCH"],
  ["ai_connaissances", "GET POST PATCH"],
  // Manuels techniques : le texte des pages est dans le schéma privé, accessible par ces deux fonctions seulement.
  ["ai_manuels", "GET POST PATCH"],
  ["ai_manuels_machines", "GET POST DELETE"],
  ["rpc/ai_manuels_ecrire_pages", "POST"],
  ["rpc/ai_manuels_rechercher", "POST"],
  // Gestion de projets : suppression limitée aux éléments d'un projet (droit Modifier) et au projet entier (admins), voir server/projects.js.
  ["prj_projets", "GET POST PATCH DELETE"],
  ["prj_membres", "GET POST DELETE"],
  ["prj_taches", "GET POST PATCH DELETE"],
  ["prj_dependances", "GET POST DELETE"],
  ["prj_jalons", "GET POST PATCH DELETE"],
  ["prj_depenses", "GET POST PATCH DELETE"],
  ["prj_ressources", "GET POST PATCH DELETE"],
  ["prj_risques", "GET POST PATCH DELETE"],
  ["prj_problemes", "GET POST PATCH DELETE"],
  ["prj_documents", "GET POST DELETE"],
  ["prj_reunions", "GET POST PATCH DELETE"],
  ["prj_commentaires", "GET POST DELETE"],
  ["prj_historique", "GET POST"],
  ["prj_checklist", "GET POST PATCH DELETE"],
  ["prj_etapes", "GET"],
  ["prj_v_synthese", "GET"],
  // Production (TRS) : accès nominatif vérifié dans server/production.js.
  ["prd_saisies", "GET POST PATCH DELETE"],
  ["prd_cadences", "GET POST PATCH DELETE"],
  ["prd_parametres", "GET PATCH"],
  ["prd_acces", "GET POST DELETE"],
  ["prd_unites", "GET POST"]
]);

// Stockage Supabase : buckets privés « projets » et « pieces », par URL signées de courte durée.
// Le fichier part directement du navigateur vers le stockage (pas de passage par la fonction Vercel).
const storagePath=p=>String(p).split("/").map(encodeURIComponent).join("/");
async function storageCall(pathPart,{method="POST",body}={}){
  if(!hasRemoteDatabase)throw new Error("Configuration Supabase serveur manquante");
  const response=await fetch(`${SUPABASE_URL}/storage/v1/${pathPart}`,{method,redirect:"error",
    headers:{apikey:SUPABASE_KEY,...(SUPABASE_KEY.startsWith("sb_")?{}:{Authorization:`Bearer ${SUPABASE_KEY}`}),"Content-Type":"application/json"},
    body:body===undefined?undefined:JSON.stringify(body)});
  const text=await response.text();
  if(!response.ok){await recordControlEvent("error","storage",`Stockage ${method} · HTTP ${response.status}`,{error:String(text||"").slice(0,300)});throw new Error("Stockage des documents indisponible.");}
  return text?JSON.parse(text):null;
}
const supabaseBucket=bucket=>({
  signUpload:async p=>{const r=await storageCall(`object/upload/sign/${bucket}/${storagePath(p)}`,{body:{}});return `${SUPABASE_URL}/storage/v1${r.url}`;},
  signDownload:async(p,name)=>{const r=await storageCall(`object/sign/${bucket}/${storagePath(p)}`,{body:{expiresIn:600}});
    return `${SUPABASE_URL}/storage/v1${r.signedURL||r.signedUrl}`+(name?`&download=${encodeURIComponent(name)}`:"");},
  // Taille du fichier réellement reçu (0 s'il n'existe pas).
  size:async p=>{try{const r=await storageCall(`object/info/${bucket}/${storagePath(p)}`,{method:"GET"});return Number(r?.size??r?.metadata?.size)||0;}catch{return 0;}},
  remove:async paths=>storageCall(`object/${bucket}`,{method:"DELETE",body:{prefixes:paths}})
});

// Stockage d'un bucket : Supabase, ou la copie Neon quand Neon est la base active (bascule d'urgence).
async function storageFetch(pathPart,{method="POST",body,type="application/json",upsert=false}={}){
  const response=await fetch(`${SUPABASE_URL}/storage/v1/${pathPart}`,{method,redirect:"error",body,
    headers:{apikey:SUPABASE_KEY,...(SUPABASE_KEY.startsWith("sb_")?{}:{Authorization:`Bearer ${SUPABASE_KEY}`}),...(body===undefined?{}:{"Content-Type":type}),...(upsert?{"x-upsert":"true"}:{})}});
  if(!response.ok)throw new Error(`Stockage ${method} ${pathPart.split("/").slice(0,3).join("/")} : HTTP ${response.status}`);
  return response;
}
let neonFiles=null;
const onNeonNow=async()=>Boolean(neonFiles)&&(await dbSwitch.current()).base==="neon";
const bucketStorage=bucket=>{
  const s=supabaseBucket(bucket),n=()=>neonFiles.bucket(bucket);
  return {
    signUpload:async p=>(await onNeonNow())?n().signUpload(p):s.signUpload(p),
    signDownload:async(p,name)=>(await onNeonNow())?n().signDownload(p,name):s.signDownload(p,name),
    size:async p=>(await onNeonNow())?n().size(p):s.size(p),
    remove:async paths=>(await onNeonNow())?n().remove(paths):s.remove(paths)
  };
};

// Date du jour en Algérie : le serveur tourne en UTC, donc avec une heure de retard autour de minuit.
const algiersDay=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Algiers",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());

function localTimestamp() {
  const now = new Date();
  const pad = value => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

// Petit cache mémoire des référentiels lus à chaque navigation (machines, affectations aux
// localisations). Durée courte, vidé dès qu'une écriture touche la table sur cette instance :
// une modification faite ailleurs apparaît au plus tard après READ_CACHE_TTL_MS.
const READ_CACHE_TABLES=new Set(["machines","effectif_unites","stk_magasins","stk_magasin_unites","stk_magasin_personnes","stk_emplacements","stk_categories"]);
const READ_CACHE_TTL_MS=15000;
const readCache=new Map();
// Calculs (tableaux de bord, statistiques, IA, cloche) : refaits seulement si les données ont changé.
const calcCache=createCalcCache({readVersions:tables=>supabaseRequest("rpc/engineering_db_versions",{method:"POST",body:{p_tables:tables}})});
// Clé d'un calcul personnel : un changement de rôle, d'unité ou de droits donne une autre clé.
const calcUserKey=user=>JSON.stringify([user.supabase_id||user.id,user.role,user.fonction,user.service,user.site,user.toutes_unites,user.permissions]);
// Fonctions SQL qui ne touchent à aucune donnée affichée (connexion, mots de passe).
const NEUTRAL_RPC=/^rpc\/(?:engineering_login_|engineering_sauvegarde_|gmao_)/;
// Compte connecté relu au plus toutes les 15 s pour les lectures ; toujours relu avant une écriture.
const personCache=new Map();
function invalidateReadCache(table){
  if(!NEUTRAL_RPC.test(table))calcCache.bump(String(table).startsWith("rpc/")?null:table);
  if(table==="effectif"||String(table).startsWith("rpc/"))personCache.clear();
  if(String(table).startsWith("rpc/")){readCache.clear();return;}
  for(const key of readCache.keys())if(key.startsWith(table+"?")||key===table)readCache.delete(key);
}
const readOnlyRpc=(table,options)=>/^rpc\/(?:engineering_(?:db_|sortie_|usage_)|ai_manuels_rechercher$)/.test(table)||
  /^rpc\/engineering_permissions_rpc/.test(table)&&["resolve","list"].includes(options?.body?.p_action);

async function supabaseRequest(table, options = {}) {
  if (!hasRemoteDatabase) throw new Error("Configuration Supabase serveur manquante");
  const method = options.method ?? "GET";
  if (!remoteResources.get(table)?.split(" ").includes(method)) {
    throw new Error("Opération Supabase non configurée pour SOPHAL GMAO.");
  }
  if (options.query && !options.query.startsWith("?")) throw new Error("Requête Supabase invalide.");
  if (method !== "GET") {
    if(!readOnlyRpc(table,options))invalidateReadCache(table);
  } else if (READ_CACHE_TABLES.has(table) && !options.prefer) {
    const key = table + (options.query || "");
    const hit = readCache.get(key);
    if (hit && hit.expires > Date.now()) return structuredClone(await hit.promise);
    const promise = supabaseFetch(table, method, options);
    readCache.set(key, { expires: Date.now() + READ_CACHE_TTL_MS, promise });
    promise.catch(() => readCache.delete(key));
    return structuredClone(await promise);
  }
  return supabaseFetch(table, method, options);
}

const neonDb = process.env.NEON_DATABASE_URL ? createNeonDatabase(process.env.NEON_DATABASE_URL) : null;
neonFiles = neonDb && SUPABASE_URL && SUPABASE_KEY ? createNeonFiles({ neonDb, storageFetch, secret: sessionSecret }) : null;
const dbSwitch = createDbSwitch({
  neonDb, supabaseRestFetch, files: neonFiles, supabaseConfigured: Boolean(SUPABASE_URL && SUPABASE_KEY),
  forced: forcedProvider === "neon" && !neonDb ? null : forcedProvider, production: process.env.VERCEL_ENV === "production",
  // Changement de base : les caches de lecture et de calcul de cette instance repartent de zéro.
  onChange: () => { readCache.clear(); personCache.clear(); calcCache.bump(null); }
});
const usingNeon = async () => Boolean(neonDb) && (await dbSwitch.current()).base === "neon";

// Mots de passe : avec Neon, bcrypt est calculé par la base (pgcrypto) au lieu de la fonction.
async function passwordMatches(hash, candidates) {
  if (!hash) return candidates.map(() => false);
  if (await usingNeon()) {
    const result = await supabaseRequest("rpc/gmao_verifier_mots_de_passe", { method: "POST", body: { p_hash: String(hash), p_candidats: candidates.map(String) } });
    return candidates.map((_, i) => result?.[i] === true);
  }
  return candidates.map(candidate => bcrypt.compareSync(String(candidate), hash));
}
async function hashPassword(password, cost) {
  if (await usingNeon()) return supabaseRequest("rpc/gmao_hacher_mot_de_passe", { method: "POST", body: { p_mot: String(password), p_cout: cost } });
  return bcrypt.hashSync(String(password), cost);
}

async function supabaseFetch(table, method, options) {
  return databaseFetch(table, method, options);
}

// Écritures internes de suivi, permises pendant une bascule.
const SWITCH_EXEMPT = new Set(["engineering_control_events","engineering_presence","rpc/engineering_usage_vercel_ajouter","rpc/engineering_sortie_ajouter"]);
async function databaseFetch(table, method, options) {
  const state = neonDb ? await dbSwitch.current() : { base: "supabase", statut: "normal" };
  if (state.statut === "transfert" && method !== "GET" && !SWITCH_EXEMPT.has(table) && !readOnlyRpc(table, options)) {
    const error = new Error("Changement de base de données en cours : réessayez dans une minute.");
    error.status = 503;
    throw error;
  }
  if (state.base === "neon") {
    try { return await neonDb.request(table, method, options); }
    catch (error) {
      if (table !== "engineering_control_events") await recordControlEvent("error","neon",`Neon ${method} ${table}`,{error:String(error?.message||"").slice(0,500)});
      throw error;
    }
  }
  return supabaseRestFetch(table, method, options);
}

async function supabaseRestFetch(table, method, options) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${table}${options.query || ""}`, {
    method,
    redirect: "error",
    headers: {
      apikey: SUPABASE_KEY,
      ...(SUPABASE_KEY.startsWith("sb_") ? {} : {Authorization: `Bearer ${SUPABASE_KEY}`}),
      "Content-Type": "application/json",
      ...(options.prefer ? { Prefer: options.prefer } : {})
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body)
  });
  const text = await response.text();
  if (!response.ok) {
    await recordControlEvent("error","supabase",`Supabase ${method} ${table} · HTTP ${response.status}`,{error:String(text||"").slice(0,500)});
    throw new Error(text || `Erreur Supabase ${response.status}`);
  }
  return text ? JSON.parse(text) : null;
}



// Quotas du forfait Supabase (Free par défaut ; ENGINEERING_SUPABASE_PLAN=pro pour le forfait Pro).
const SUPABASE_PLAN_LIMITS=(process.env.ENGINEERING_SUPABASE_PLAN||"").toLowerCase()==="pro"
  ?{name:"Pro",database_bytes:8*1024**3,storage_bytes:100*1024**3,egress_bytes:250*1024**3,auth_mau:100000}
  :{name:"Free",database_bytes:500*1024**2,storage_bytes:1024**3,egress_bytes:5*1024**3,auth_mau:50000,pause_after_days:7};

// Centralisation des erreurs techniques visibles dans le Centre de contrôle.
async function recordControlEvent(severity, source, message, details = {}) {
  if (!hasRemoteDatabase || !SUPABASE_URL || !SUPABASE_KEY) return;
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/engineering_control_events`, {
      method: "POST", redirect: "error",
      headers: { apikey: SUPABASE_KEY, ...(SUPABASE_KEY.startsWith("sb_") ? {} : {Authorization: `Bearer ${SUPABASE_KEY}`}), "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify([{severity,source,message:String(message||"Erreur inconnue").slice(0,1000),details}])
    });
  } catch {}
}

// Sortie de données Supabase : cumul par jour, affiché dans le Centre de contrôle.
const egressMeter=createEgressMeter({origin:SUPABASE_URL,save:({bytes,count})=>
  supabaseRequest("rpc/engineering_sortie_ajouter",{method:"POST",body:{p_octets:bytes,p_requetes:count}})});
if(hasRemoteDatabase)egressMeter.start();
const readSupabaseMetrics=createMetricsReader({url:SUPABASE_URL,key:SUPABASE_KEY});

// Consommation Vercel : mesurée par le serveur lui-même, puis cumulée par jour (le quota est commun au test et à la production).
const usageMeter=process.env.VERCEL&&hasRemoteDatabase?createUsageMeter({
  memoryMb:Number(process.env.AWS_LAMBDA_FUNCTION_MEMORY_SIZE)||2048,
  save:u=>supabaseRequest("rpc/engineering_usage_vercel_ajouter",{method:"POST",body:{p_env:process.env.VERCEL_ENV||"inconnu",
    p_cpu_ms:u.cpu_ms,p_appels:u.appels,p_memoire_mo_ms:u.memoire_mo_ms,p_octets:u.octets}})}):null;
// Vercel laisse 500 ms avant d'arrêter une instance : le reste non enregistré part à ce moment.
if(usageMeter||hasRemoteDatabase)process.on("SIGTERM",()=>{usageMeter?.flush(true);egressMeter.flush(true);});
const readVercelOfficial=createVercelReader({token:process.env.ENGINEERING_VERCEL_TOKEN||"",teamId:process.env.ENGINEERING_VERCEL_TEAM||"team_KmUtvI7OH07FXXZtaB9bsk1Z"});

const supabaseReadAll=(table,query,options)=>readAllSupabase(supabaseRequest,table,query,options);
const accessManager=createAccessManager({supabaseRequest});

// Tables contrôlées par l'Accueil (/api/supabase/status) et le Centre de contrôle : elles doivent
// exister dans Supabase, sinon chaque contrôle échoue et ajoute une erreur au journal.
const SUPABASE_TABLES = {
  machines: "machines",
  techniciens: "effectif",
  pannes: "pannes",
  pm_programmees: "pm_programmees",
  pm_realisees: "pm_realisees",
  operating_time: "operating_time",
  pieces: "pieces",
  machine_pieces: "machine_pieces",
  panne_pieces: "panne_pieces",
  pieces_historique: "pieces_historique"
};

if(usageMeter)app.use(usageMeter.middleware);
app.use(express.json({ limit: "10mb" }));
app.use("/api",(req,res,next)=>{
  keepAlive(egressMeter.flush());
  res.on("finish",()=>{
    // Après la réponse : les octets de cette requête sont comptés tout de suite (instance arrêtée = rien de perdu).
    keepAlive(egressMeter.flush());
    if(res.statusCode>=500)recordControlEvent("error","api",`HTTP ${res.statusCode} ${req.method} ${req.path}`).catch(()=>{});
  });
  next();
});
app.use("/api", (req, res, next) => {
  if (process.env.VERCEL && invalidVercelSettings.length && req.path !== "/health") {
    res.set("Cache-Control", "no-store");
    return res.status(503).json({
      error:"Configuration serveur SOPHAL GMAO incomplète.",
      ...(req.path === "/supabase/status" ? {settings:invalidVercelSettings} : {})
    });
  }
  next();
});

const sessions = new Map();

function base64Url(value) {
  return Buffer.from(value).toString("base64url");
}

function issueSessionToken(user) {
  const payload = base64Url(JSON.stringify({
    user,
    exp: Date.now() + 12 * 60 * 60 * 1000
  }));
  const signature = crypto.createHmac("sha256", sessionSecret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

function readSessionToken(token) {
  if (!token || !token.includes(".")) return null;
  const [payload, signature] = token.split(".");
  const expected = crypto.createHmac("sha256", sessionSecret).update(payload).digest("base64url");
  if (signature.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!data.user || data.exp < Date.now()) return null;
    return data.user;
  } catch {
    return null;
  }
}
const modules = {
  accueil: ["admin", "superviseur", "technicien", "magasinier"],
  machines: ["admin", "superviseur", "technicien", "magasinier"],
  effectif: ["admin", "superviseur", "technicien", "magasinier"],
  saisie: ["admin", "superviseur", "technicien", "magasinier"],
  liste: ["admin", "superviseur", "technicien", "magasinier"],
  pm: ["admin", "superviseur", "technicien", "magasinier"],
  operating: ["admin", "superviseur", "technicien", "magasinier"],
  stats: ["admin", "superviseur", "technicien", "magasinier"],
  stock: ["admin", "superviseur", "technicien", "magasinier"],
  skills: ["admin", "superviseur", "technicien", "magasinier"],
  sop: [], // SOP désactivé pour tous les comptes.
  parametres: ["admin"]
};

const writableTables = new Set(["machines", "techniciens", "pannes", "pm_programmees", "pm_realisees", "operating_time", "sop", "ref_listes"]);

const SCHEMA_SQL = `
-- 1) Référentiel machines
CREATE TABLE IF NOT EXISTS machines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    uuid TEXT UNIQUE NOT NULL,
    tag TEXT UNIQUE NOT NULL,
    designation TEXT NOT NULL,
    unite TEXT NOT NULL,
    groupe TEXT,
    zone TEXT,
    marque TEXT,
    modele TEXT,
    numero_serie TEXT,
    date_mise_service TEXT,
    actif INTEGER DEFAULT 1,
    commentaire TEXT,
    date_creation TEXT NOT NULL,
    date_modification TEXT
);

-- 2) Référentiel techniciens
CREATE TABLE IF NOT EXISTS techniciens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    uuid TEXT UNIQUE NOT NULL,
    matricule TEXT UNIQUE,
    nom TEXT NOT NULL,
    prenom TEXT,
    service TEXT NOT NULL,
    fonction TEXT NOT NULL,
    telephone TEXT,
    email TEXT,
    actif INTEGER DEFAULT 1,
    date_creation TEXT NOT NULL,
    date_modification TEXT
);

CREATE TABLE IF NOT EXISTS technicien_unites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    id_technicien INTEGER NOT NULL,
    unite TEXT NOT NULL,
    date_creation TEXT,
    UNIQUE(id_technicien, unite)
);

-- 3) Pannes
CREATE TABLE IF NOT EXISTS pannes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    uuid TEXT UNIQUE NOT NULL,
    wo TEXT UNIQUE NOT NULL,
    date_panne TEXT NOT NULL,
    date_debut TEXT,
    date_fin TEXT,
    unite TEXT NOT NULL,
    machine TEXT NOT NULL,
    probleme TEXT NOT NULL,
    area TEXT,
    service TEXT,
    mois TEXT,
    technicien TEXT,
    downtime INTEGER DEFAULT 0,
    statut TEXT NOT NULL DEFAULT 'Open',
    commentaire TEXT,
    pieces_consommees TEXT,
    date_creation TEXT NOT NULL,
    date_modification TEXT
);
CREATE INDEX IF NOT EXISTS idx_pannes_date ON pannes(date_panne);
CREATE INDEX IF NOT EXISTS idx_pannes_machine ON pannes(machine);
CREATE INDEX IF NOT EXISTS idx_pannes_statut ON pannes(statut);

-- 4) PM programmées
CREATE TABLE IF NOT EXISTS pm_programmees (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    uuid TEXT UNIQUE NOT NULL,
    machine_tag TEXT NOT NULL,
    machine_designation TEXT,
    unite TEXT NOT NULL,
    groupe TEXT,
    frequence TEXT NOT NULL,
    tolerance_jours INTEGER DEFAULT 7,
    date_prevue TEXT NOT NULL,
    mois TEXT,
    annee INTEGER,
    id_sop INTEGER,
    statut TEXT NOT NULL DEFAULT 'Planifiée',
    responsable TEXT,
    commentaire TEXT,
    motif_report TEXT,
    date_creation TEXT NOT NULL,
    date_modification TEXT,
    UNIQUE(machine_tag, date_prevue)
);
CREATE INDEX IF NOT EXISTS idx_pmprog_date ON pm_programmees(date_prevue);
CREATE INDEX IF NOT EXISTS idx_pmprog_statut ON pm_programmees(statut);
CREATE INDEX IF NOT EXISTS idx_pmprog_machine ON pm_programmees(machine_tag);
CREATE INDEX IF NOT EXISTS idx_pmprog_unite ON pm_programmees(unite);

-- 5) PM réalisées
CREATE TABLE IF NOT EXISTS pm_realisees (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    uuid TEXT UNIQUE NOT NULL,
    id_pm_prog INTEGER NOT NULL,
    code_pm TEXT NOT NULL,
    machine_tag TEXT NOT NULL,
    machine_designation TEXT,
    unite TEXT,
    date_prevue TEXT NOT NULL,
    date_debut TEXT NOT NULL,
    date_fin TEXT NOT NULL,
    downtime INTEGER DEFAULT 0,
    technicien TEXT NOT NULL,
    id_technicien INTEGER,
    ponctualite TEXT DEFAULT 'À l''heure',
    commentaire TEXT,
    statut TEXT NOT NULL DEFAULT 'Réalisée',
    date_creation TEXT NOT NULL,
    date_modification TEXT,
    FOREIGN KEY (id_pm_prog) REFERENCES pm_programmees(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_pmreal_date ON pm_realisees(date_fin);
CREATE INDEX IF NOT EXISTS idx_pmreal_pm ON pm_realisees(id_pm_prog);
CREATE INDEX IF NOT EXISTS idx_pmreal_machine ON pm_realisees(machine_tag);

-- 6) Operating time
CREATE TABLE IF NOT EXISTS operating_time (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    uuid TEXT UNIQUE NOT NULL,
    machine TEXT NOT NULL,
    date_jour TEXT NOT NULL,
    heures_planifiees REAL DEFAULT 24.0,
    heures_marche REAL DEFAULT 0.0,
    heures_arret REAL DEFAULT 0.0,
    commentaire TEXT,
    saisi_par TEXT,
    source TEXT DEFAULT 'manuel',
    date_creation TEXT NOT NULL,
    date_modification TEXT,
    UNIQUE(machine, date_jour)
);
CREATE INDEX IF NOT EXISTS idx_op_date ON operating_time(date_jour);
CREATE INDEX IF NOT EXISTS idx_op_machine ON operating_time(machine);

-- 7) SOP
CREATE TABLE IF NOT EXISTS sop (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    uuid TEXT UNIQUE NOT NULL,
    code TEXT UNIQUE NOT NULL,
    titre TEXT NOT NULL,
    version TEXT,
    machine TEXT,
    unite TEXT,
    date_application TEXT,
    date_revision TEXT,
    validateur TEXT,
    chemin_fichier TEXT,
    commentaire TEXT,
    actif INTEGER DEFAULT 1,
    date_creation TEXT NOT NULL,
    date_modification TEXT
);

-- 8) Machines critiques
CREATE TABLE IF NOT EXISTS machines_critiques (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    machine TEXT UNIQUE NOT NULL,
    actif INTEGER DEFAULT 1,
    date_creation TEXT NOT NULL
);

-- 9) Listes de référence
CREATE TABLE IF NOT EXISTS ref_listes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type_liste TEXT NOT NULL,
    valeur TEXT NOT NULL,
    parent TEXT,
    ordre INTEGER DEFAULT 0,
    actif INTEGER DEFAULT 1,
    date_creation TEXT NOT NULL,
    date_modification TEXT,
    UNIQUE(type_liste, valeur)
);

-- 10) Audit log
CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date_action TEXT NOT NULL,
    utilisateur TEXT,
    action TEXT NOT NULL,
    table_cible TEXT NOT NULL,
    id_cible INTEGER,
    details TEXT
);

-- 11) Meta app
CREATE TABLE IF NOT EXISTS app_meta (
    cle TEXT PRIMARY KEY,
    valeur TEXT,
    date_modification TEXT
);

-- 12) Version de schéma
CREATE TABLE IF NOT EXISTS schema_version (
    version INTEGER PRIMARY KEY,
    date_application TEXT NOT NULL
);

-- 13) Pièces de rechange — référentiel
CREATE TABLE IF NOT EXISTS pieces_rechange (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    uuid TEXT UNIQUE NOT NULL,
    reference TEXT UNIQUE,
    nom TEXT NOT NULL,
    description TEXT,
    fournisseur TEXT,
    actif INTEGER DEFAULT 1,
    date_creation TEXT NOT NULL,
    date_modification TEXT
);
CREATE INDEX IF NOT EXISTS idx_pieces_nom ON pieces_rechange(nom);
CREATE INDEX IF NOT EXISTS idx_pieces_ref ON pieces_rechange(reference);

-- 14) Pièces utilisées — traçabilité
CREATE TABLE IF NOT EXISTS pieces_utilisees (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    uuid TEXT UNIQUE NOT NULL,
    id_panne INTEGER,
    id_pm_realisee INTEGER,
    wo TEXT,
    machine TEXT NOT NULL,
    unite TEXT,
    id_piece INTEGER,
    nom_piece TEXT NOT NULL,
    reference_piece TEXT,
    description_piece TEXT,
    quantite INTEGER DEFAULT 1,
    date_utilisation TEXT NOT NULL,
    technicien TEXT,
    commentaire TEXT,
    date_creation TEXT NOT NULL,
    FOREIGN KEY (id_panne) REFERENCES pannes(id) ON DELETE CASCADE,
    FOREIGN KEY (id_pm_realisee) REFERENCES pm_realisees(id) ON DELETE CASCADE,
    FOREIGN KEY (id_piece) REFERENCES pieces_rechange(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_pu_panne ON pieces_utilisees(id_panne);
CREATE INDEX IF NOT EXISTS idx_pu_pmreal ON pieces_utilisees(id_pm_realisee);
CREATE INDEX IF NOT EXISTS idx_pu_machine ON pieces_utilisees(machine);
CREATE INDEX IF NOT EXISTS idx_pu_date ON pieces_utilisees(date_utilisation);
CREATE INDEX IF NOT EXISTS idx_pu_wo ON pieces_utilisees(wo);

-- 15) Pièces ↔ machines
CREATE TABLE IF NOT EXISTS pieces_machines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    id_piece INTEGER NOT NULL,
    machine TEXT NOT NULL,
    commentaire TEXT,
    date_creation TEXT NOT NULL,
    UNIQUE(id_piece, machine),
    FOREIGN KEY (id_piece) REFERENCES pieces_rechange(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_pm_machine ON pieces_machines(machine);
`;

function initSchema() {
  try {
    db.exec(SCHEMA_SQL);
    for (const [column, definition] of [
      ["username", "TEXT"],
      ["password_hash", "TEXT"],
      ["is_admin", "INTEGER DEFAULT 0"],
      ["toutes_unites", "INTEGER DEFAULT 0"],
      ["date_recrutement", "TEXT"],
      ["date_depart", "TEXT"],
      ["role", "TEXT"],
      ["site", "TEXT"], ["initiale", "TEXT"], ["type_contrat", "TEXT"], ["date_fin_contrat", "TEXT"]
    ]) {
      const exists = db.exec(`SELECT 1 FROM pragma_table_info('techniciens') WHERE name = '${column}'`).length > 0;
      if (!exists) db.exec(`ALTER TABLE techniciens ADD COLUMN ${column} ${definition}`);
    }
    console.log("[DB] Schéma initialisé avec succès sur Render");
  } catch (err) {
    console.error("[DB] Erreur initialisation schéma:", err.message);
  }
}

async function loadSupabaseDatabase() {
  if (process.env.VERCEL || !hasRemoteDatabase) return;

  const insertRows = (table, rows, transform = row => row) => {
    if (!rows.length) return;
    const available = dbAll(`PRAGMA table_info(${table})`).map(column => column.name);
    let skippedLegacyRows = 0;
    for (const row of rows) {
      const source = transform(row);

      // The remote Supabase pm_realisees table predates the local code_pm
      // column. Keep those authoritative records in Supabase, but do not let
      // this schema mismatch abort the remaining local cache import.
      if (table === "pm_realisees" && !source.code_pm) {
        skippedLegacyRows += 1;
        continue;
      }

      const fields = Object.keys(source).filter(key =>
        available.includes(key) && source[key] !== undefined
      );
      if (!fields.length) continue;
      try {
        db.run(
          `INSERT OR REPLACE INTO ${table} (${fields.join(",")}) VALUES (${fields.map(() => "?").join(",")})`,
          fields.map(key => {
            const value = source[key];
            if (value === null || value === undefined) return null;
            if (typeof value === "boolean") return value ? 1 : 0;
            if (typeof value === "object") return JSON.stringify(value);
            return value;
          })
        );
      } catch (error) {
        console.error(`[DB] Ligne ${table} ignorée dans le cache local:`, error.message);
      }
    }
    if (skippedLegacyRows) {
      console.warn(`[DB] ${skippedLegacyRows} PM réalisées sans code_pm conservées dans Supabase et ignorées dans le cache SQLite local.`);
    }
  };

  try {
    const employees = await supabaseRequest("effectif", { query: "?select=*&order=id.asc" });
    const employeeUuidById = new Map();
    insertRows("techniciens", employees, employee => {
      const localUuid = crypto.randomUUID();
      employeeUuidById.set(String(employee.id), localUuid);
      return ({
      uuid: localUuid,
      matricule: employee.matricule,
      nom: employee.nom || "",
      prenom: employee.prenom || "",
      service: employee.service || "",
      fonction: employee.fonction || "",
      telephone: employee.telephone || null,
      email: employee.email || null,
      actif: employee.actif === false ? 0 : 1,
      is_admin: employee.role === "admin" || employee.is_admin === true ? 1 : 0,
      toutes_unites: employee.toutes_unites ? 1 : 0,
      username: employee.username || null,
      password_hash: employee.password_hash || null,
      date_recrutement: employee.date_recrutement || null,
      date_depart: employee.date_depart || null,
      site: employee.site || null,
      initiale: employee.initiale || null,
      type_contrat: employee.type_contrat || null,
      date_fin_contrat: employee.date_fin_contrat || null,
      date_creation: employee.created_at || employee.date_creation || localTimestamp(),
      date_modification: employee.updated_at || employee.date_modification || null,
      role: employee.role || "technicien"
    });
    });

    const employeeUnits = await supabaseRequest("effectif_unites", { query: "?select=*&order=effectif_id.asc" });
    for (const unit of employeeUnits) {
      const employeeUuid = employeeUuidById.get(String(unit.effectif_id));
      const statement = db.prepare("SELECT id FROM techniciens WHERE uuid = ?");
      statement.bind([employeeUuid]);
      if (!statement.step()) {
        statement.free();
        continue;
      }
      const id = statement.get()[0];
      statement.free();
      db.run(
        "INSERT OR IGNORE INTO technicien_unites (id_technicien, unite, date_creation) VALUES (?, ?, ?)",
        [id, unit.unite, unit.created_at || localTimestamp()]
      );
    }

    const remoteTables = {
      machines: "machines",
      pannes: "pannes",
      pm_programmees: "pm_programmees",
      pm_realisees: "pm_realisees",
      operating_time: "operating_time",
      ref_listes: "ref_listes"
    };
    for (const [remoteTable, localTable] of Object.entries(remoteTables)) {
      try {
        const rows = await supabaseRequest(remoteTable, { query: "?select=*" });
        insertRows(localTable, rows);
      } catch (error) {
        if (!String(error.message || "").includes("PGRST205")) {
          console.error(`[DB] Impossible de charger ${remoteTable}:`, error.message);
        }
      }
    }
  } catch (error) {
    console.error("[DB] Chargement Supabase impossible:", error.message);
  }
}

async function initDatabase() {
  SQL = await initSqlJs();
  db = new SQL.Database(fs.existsSync(DB_PATH) ? fs.readFileSync(DB_PATH) : undefined);
  initSchema();
  await loadSupabaseDatabase();
  persistDatabase();
}
function persistDatabase() {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  fs.writeFileSync(DB_PATH, Buffer.from(db.export()));
}

function reloadDatabase() {
  if (fs.existsSync(DB_PATH)) db = new SQL.Database(fs.readFileSync(DB_PATH));
}

const dbAll = (sql, params = []) => {
  reloadDatabase();
  const statement = db.prepare(sql);
  statement.bind(params);
  const rows = [];
  while (statement.step()) rows.push(statement.getAsObject());
  statement.free();
  return rows;
};
const dbGet = (sql, params = []) => dbAll(sql, params)[0] || undefined;
const dbRun = (sql, params = []) => {
  reloadDatabase();
  const statement = db.prepare(sql);
  statement.run(params);
  statement.free();
  let idRow;
  let changesRow;
  let query = db.prepare("SELECT last_insert_rowid() AS id");
  if (query.step()) idRow = query.getAsObject();
  query.free();
  query = db.prepare("SELECT changes() AS changes");
  if (query.step()) changesRow = query.getAsObject();
  query.free();
  persistDatabase();
  return { id: idRow?.id, changes: changesRow?.changes };
};

function roleFor(user) {
  if (user.role && ["admin", "superviseur", "technicien", "magasinier"].includes(user.role)) return user.role;
  if (user.is_admin) return "admin";
  const fonction = String(user.fonction || "").toLowerCase();
  return fonction.includes("superviseur") || fonction.includes("supervisor") ? "superviseur" : /magasinier|storekeeper/.test(fonction) ? "magasinier" : "technicien";
}

async function userUnits(user){return allowedUnitsForUser(user);}


// Isolation métier : le service est issu exclusivement du compte authentifié.
const normService = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
const isElectrician = user => user?.role !== "admin" && normService(user?.service)==="electricite";
const normPerson = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g,"")
  .toLowerCase().replace(/[^a-z0-9]+/g," ").trim().replace(/\s+/g," ");
function personNames(employee) {
  const first = String(employee.prenom || "").trim(), last = String(employee.nom || "").trim();
  return [normPerson(first+" "+last),normPerson(last+" "+first)].filter(Boolean);
}
async function electricServiceNames() {
  const employees = await supabaseRequest("effectif", { query: "?select=nom,prenom,service&order=id.asc" });
  const byName = new Map(),electric = new Set();
  for (const person of employees) for (const name of personNames(person)) {
    if (!byName.has(name)) byName.set(name,new Set());
    byName.get(name).add(normService(person.service));
    if (normService(person.service)==="electricite") electric.add(name);
  }
  // Ne pas divulguer une intervention si le nom existe dans plusieurs services.
  return new Set([...electric].filter(name=>byName.get(name)?.size===1));
}
const electricPanne = (row,names) => normService(row.service)==="electricite" ||
  (normService(row.service)==="maintenance" && names.has(normPerson(row.technicien)));
const electricPM = (row,names) => normService(row.service_intervenant)==="electricite" ||
  (!row.service_intervenant && names.has(normPerson(row.responsable)));

async function remoteEffectifWithUnits(user) {
  // Admin : tout l'effectif. Autres comptes autorisés à voir l'Effectif (responsables par défaut,
  // ou permission personnalisée) : uniquement les salariés de LEUR département ET d'une de leurs localisations.
  if(!isAdmin(user) && !permissionAllowed(user,"effectif","view"))return [];
  const [employees, associations] = await Promise.all([
    supabaseRequest("effectif", { query: isAdmin(user)
      ? "?select=*&order=nom.asc,prenom.asc"
      : "?select=id,nom,prenom,fonction,service,site,toutes_unites,actif,date_depart,masquer_effectif&order=nom.asc,prenom.asc" }),
    supabaseRequest("effectif_unites", { query: "?select=effectif_id,unite&order=unite.asc" })
  ]);
  const unitsByEmployee = new Map();
  for (const association of associations) {
    const key = String(association.effectif_id);
    if (!unitsByEmployee.has(key)) unitsByEmployee.set(key, []);
    unitsByEmployee.get(key).push(association.unite);
  }
  const units=new Set(await allowedUnitsForUser(user));
  return employees.filter(employee=>{
    if(isAdmin(user))return true;
    if(!permissionAllowed(user,"effectif","view"))return false;
    if(!sameDepartment(user,employee.service))return false;
    // Personnes masquées par l'administrateur (case « Masquer de l'effectif » de la fiche).
    if(employee.masquer_effectif===true)return false;
    // Les non-administrateurs ne voient que les salariés actifs (pas ceux qui ont quitté).
    if(employee.actif!==true&&String(employee.actif).toLowerCase()!=="true"&&String(employee.actif)!=="1")return false;
    const depart=String(employee.date_depart||"").slice(0,10);
    if(/^\d{4}-\d{2}-\d{2}$/.test(depart)&&depart<=new Date().toISOString().slice(0,10))return false;
    const linked=unitsByEmployee.get(String(employee.id))||[];
    const overlapping=linked.some(unit=>units.has(unit));
    // Un superviseur ne consulte que les salariés partageant une localisation autorisée.
    // Les salariés globaux restent visibles sur les sites couverts par le superviseur.
    return overlapping||
      (employee.toutes_unites&&SITES.some(site=>String(employee.site||"").includes(site)&&[...units].some(unit=>localisationSite(unit)===site)));
  }).map(employee => {
    const linked=unitsByEmployee.get(String(employee.id))||[];
    if(!isAdmin(user))return {
      id:employee.id,nom:employee.nom||"",prenom:employee.prenom||"",fonction:employee.fonction||"",service:employee.service||"",
      ...(employee.actif!==undefined?{actif:employee.actif}:{}),
      units:linked.filter(unit=>units.has(unit)),
      ...(employee.toutes_unites?{units:[...units].filter(unit=>SITES.some(site=>String(employee.site||"").includes(site)&&localisationSite(unit)===site))}:{})
    };
    const { password_hash, ...safeEmployee } = employee;
    return { ...safeEmployee, is_admin: employee.role==="admin", units: linked };
  });
}

function machineFieldsFromBody(body, includeCreation = false) {
  const allowed = ["tag", "designation", "site", "unite", "departement", "zone", "marque", "modele",
    "numero_serie", "date_mise_service", "actif", "commentaire"];
  const payload = {};
  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(body, key)) payload[key] = body[key];
  }
  if (includeCreation) {
    payload.uuid = crypto.randomUUID();
    payload.date_creation = new Date().toISOString();
    payload.source = "web";
    if (payload.actif === undefined) payload.actif = 1;
  } else {
    payload.date_modification = new Date().toISOString();
  }
  return payload;
}


async function allowedUnitsForUser(user){
  if(isAdmin(user)||user?.toutes_unites){
    // Un droit global inclut aussi les localisations sans machine (QC et Microbiologie).
    // Les codes ajoutés au référentiel sont accessibles sans affectation individuelle.
    const [machines,refs]=await Promise.all([
      supabaseReadAll("machines","?select=id,unite,site&order=id.asc"),
      supabaseRequest("effectif_unites",{query:"?select=effectif_id,unite"})
    ]);
    const sites=isAdmin(user)?SITES:SITES.filter(site=>String(user.site||"").includes(site));
    return [...new Set([...machines,...refs,...LOCALISATION_CODES].map(row=>row.unite||row.code).filter(Boolean)
      .filter(code=>!sites.length||sites.includes(localisationSite(code))))].sort();
  }
  const id=user?.supabase_id||user?.id;
  if(!id)return [];
  let assigned=[];
  if(String(id).includes("-")){
    assigned=await supabaseRequest("effectif_unites",{
      query:"?select=unite&effectif_id=eq."+encodeURIComponent(id)+"&order=unite.asc"
    });
  }else{
    assigned=dbAll("SELECT unite FROM technicien_unites WHERE id_technicien=? ORDER BY unite",[id]);
  }
  let units=[...new Set(assigned.map(row=>row.unite).filter(Boolean))];
  const sites=SITES.filter(site=>String(user.site||"").includes(site));
  if(sites.length)units=units.filter(loc=>sites.includes(localisationSite(loc)));
  return [...new Set(units)].sort();
}

async function visibleMachineRows(user){
  const [unitList,rows]=await Promise.all([
    allowedUnitsForUser(user),supabaseReadAll("machines","?select=*&order=tag.asc,id.asc")
  ]);
  const units=new Set(unitList);
  return rows.filter(row=>isAdmin(user)||(units.has(row.unite)&&(String(user.service||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()==="electricite"||machineInDepartment(user,row))));
}

async function visibleEmployees(user){
  const rows=await remoteEffectifWithUnits(user);
  return rows;
}

// Historical WOs have no creator id. Names are accepted only when unambiguous
// across the entire staff directory, including reverse first/last display order.
async function legacyPanneOwnerNames(user){
  if(isAdmin(user)||isLead(user))return new Set();
  const employees=await supabaseRequest("effectif",{query:"?select=id,nom,prenom,service"});
  const owners=new Map();
  for(const employee of employees){
    for(const candidate of [
      nameAccess([employee.nom,employee.prenom].join(" ")),
      nameAccess([employee.prenom,employee.nom].join(" "))
    ]){
      if(!candidate)continue;
      if(!owners.has(candidate))owners.set(candidate,new Set());
      owners.get(candidate).add(String(employee.id));
    }
  }
  const current=String(user.supabase_id||user.id||"");
  return new Set([...owners.entries()].filter(([name,ids])=>ids.size===1&&ids.has(current)).map(([name])=>name));
}
async function panneCanBeEdited(user,panne,legacyNames=null){
  if(!panneEditable(user,panne))return false;
  if(isLead(user)||isAdmin(user)||panne.cree_par_effectif_id)return true;
  const allowed=legacyNames||await legacyPanneOwnerNames(user);
  return allowed.has(nameAccess(panne.technicien));
}

// Lecture allégée pour la cloche : seules les lignes utiles aux alertes, une page à la fois.
// Si le filtre est refusé par la base, on relit tout comme avant (aucune alerte perdue).
// Lignes partagées entre les utilisateurs et le balayage push (chacun est ensuite filtré selon ses droits).
const readAlertRows=(table,order,filter)=>calcCache.get("alertes|"+table+"|"+filter,[table],()=>readAlertRowsNow(table,order,filter));
async function readAlertRowsNow(table,order,filter){
  try{return await supabaseReadAll(table,"?select=*&"+filter+"&order="+order,{parallel:1});}
  catch(error){
    console.error("[notifications] lecture filtrée impossible, lecture complète :",table,error?.message);
    return supabaseReadAll(table,"?select=*&order="+order);
  }
}

// alertesSeules : utilisé par les notifications (mêmes droits, lignes anciennes exclues, sans peut_modifier).
async function remoteModuleRows(module,user,{alertesSeules=false}={}){
  // Les lectures indépendantes partent en même temps (au lieu de s'enchaîner).
  if(module==="liste"||module==="saisie"){
    const [unitList,rows,legacy]=await Promise.all([
      allowedUnitsForUser(user),
      alertesSeules?readAlertRows("pannes","id.desc",panneAlertFilter()):supabaseReadAll("pannes","?select=*&order=id.desc"),
      !alertesSeules&&!isLead(user)?legacyPanneOwnerNames(user):null
    ]);
    const units=new Set(unitList);
    const visible=rows.filter(row=>units.has(row.unite)&&panneInDepartment(user,row));
    if(alertesSeules)return visible;
    return visible.map(row=>({...row,peut_modifier:isLead(user)||isAdmin(user)?true:
      Boolean(panneEditable(user,row)&&(row.cree_par_effectif_id||legacy.has(nameAccess(row.technicien))))}));
  }
  if(module==="pm"){
    const [unitList,rows,machines]=await Promise.all([
      allowedUnitsForUser(user),
      alertesSeules?readAlertRows("pm_programmees","date_prevue.desc,id.desc",pmAlertFilter()):supabaseReadAll("pm_programmees","?select=*&order=date_prevue.desc,id.desc"),
      isInstrumentation(user)
        ? supabaseReadAll("machines","?select=tag,unite,departement,designation,actif&order=tag.asc")
        : visibleMachineRows(user)
    ]);
    const scopedUnits=new Set(pmLocationsForUser(user,new Set(unitList)));
    const machineIndex=new Map(machines.map(machine=>[machine.tag,machine]));
    return rows.flatMap(row=>{
      const access=pmVisibility(user,row,scopedUnits,machineIndex.get(row.machine_tag));
      return access.visible?[{...row,consultation_seule:access.readOnly,
        attribution_requise:access.reason==="legacy-unassigned"}]:[];
    });
  }
  if(module==="operating"){
    if(isInstrumentation(user))return [];
    const [entries,machines,pannes]=await Promise.all([
      supabaseReadAll("operating_time","?select=*&order=date_jour.desc,id.desc"),
      visibleMachineRows(user),
      supabaseReadAll("pannes","?select=id,machine,date_panne,downtime&order=id.asc")
    ]);
    const accessibleTags=new Set(machines.map(m=>m.tag));
    return withLiveStops(entries.filter(row=>accessibleTags.has(row.machine)),pannes);
  }
  if(module==="sop"){
    const [unitList,rows]=await Promise.all([allowedUnitsForUser(user),supabaseReadAll("sop","?select=*&order=id.desc")]);
    const units=new Set(unitList);
    return rows.filter(row=>!row.unite||units.has(row.unite));
  }
  throw new Error("Module non pris en charge");
}

function currentUser(req) {
  const token = req.headers.authorization?.replace(/^Bearer /i, "");
  return readSessionToken(token);
}

async function requireAuth(req,res,next){
  const tokenUser=currentUser(req);
  if(!tokenUser)return res.status(401).json({error:"Session expirée"});
  try{
    if(hasRemoteDatabase){
      const id=tokenUser.supabase_id||tokenUser.id;
      if(!id)return res.status(403).json({error:"Compte non identifié."});
      const hit=req.method==="GET"?personCache.get(String(id)):null;
      let person=hit&&hit.expires>Date.now()?hit.person:null;
      if(!person){
        const rows=await supabaseRequest("effectif",{query:"?select=id,matricule,nom,prenom,role,fonction,service,site,toutes_unites,actif&id=eq."+encodeURIComponent(id)+"&limit=1"});
        person=rows[0];
        if(person?.actif===true)personCache.set(String(id),{person,expires:Date.now()+15000});else personCache.delete(String(id));
        if(personCache.size>300)personCache.delete(personCache.keys().next().value);
      }
      if(!person||person.actif!==true)return res.status(403).json({error:"Compte désactivé ou inconnu."});
      req.user={...tokenUser,...person,supabase_id:person.id,role:person.role||"technicien"};
    }else{
      const localEmployee=tokenUser.matricule?dbGet("SELECT id FROM techniciens WHERE matricule=? LIMIT 1",[tokenUser.matricule]):null;
      req.user={...tokenUser,id:localEmployee?.id??tokenUser.id,role:roleFor(tokenUser)};
    }
    req.user.permissions=await accessManager.resolve(req.user);
    if(tokenUser.must_change_password&&!["/api/auth/change-password","/api/me","/api/auth/logout"].includes(req.path))
      return res.status(403).json({error:"Modification du mot de passe initial obligatoire.",mustChangePassword:true});
    next();
  }catch(error){
    console.error("[auth] vérification du compte impossible :",req.method,req.path,error?.message||error);
    return res.status(503).json({error:"Vérification du compte indisponible."});
  }
}

function requireModule(module) {
  return async (req, res, next) => {
    if (!modules[module]?.includes(req.user.role)||!permittedModule(req.user,module)) return res.status(403).json({ error: "Accès refusé" });
    if (module === "parametres") {
      try {
        const id=req.user.supabase_id||req.user.id;
        if (!id) return res.status(403).json({error:"Administrateur non vérifié."});
        const active=await supabaseRequest("effectif",{query:"?select=id,role,actif&id=eq."+encodeURIComponent(id)+"&limit=1"});
        if (active[0]?.role!=="admin" || active[0]?.actif!==true)
          return res.status(403).json({error:"Accès administrateur révoqué."});
      }catch{
        return res.status(503).json({error:"Vérification des droits indisponible."});
      }
    }
    next();
  };
}
function requirePermission(module,action){
  return (req,res,next)=>permissionAllowed(req.user,module,action)?next():
    res.status(403).json({error:"Action non autorisée pour ce module."});
}


// Un signal toutes les 3 min (client/src/main.jsx) : en ligne si vu depuis moins de 7 min.
const PRESENCE_ONLINE_MS=7*60000;
// Présence utilisateur : heartbeat léger, aucune donnée de session ni secret stocké.
app.post("/api/control-center/presence", requireAuth, async (req,res) => {
  try {
    const u=req.user;
    await supabaseRequest("engineering_presence",{method:"POST",query:"?on_conflict=effectif_id",prefer:"resolution=merge-duplicates,return=minimal",body:[{
      effectif_id:String(u.supabase_id||u.id),nom:u.nom||"",prenom:u.prenom||"",role:u.role||"technicien",
      service:u.service||null,site:u.site||null,last_seen_at:new Date().toISOString(),updated_at:new Date().toISOString()
    }]});
    return res.json({ok:true});
  } catch(err) {
    await recordControlEvent("warning","presence","Heartbeat utilisateur impossible",{error:String(err.message||err).slice(0,400)});
    return res.status(503).json({error:"Enregistrement de présence indisponible."});
  }
});

app.get("/api/admin/control-center", requireAuth, requireModule("parametres"), async (req,res) => {
  if(!isAdmin(req.user))return res.status(403).json({error:"Centre de contrôle réservé aux administrateurs."});
  const now=Date.now();
  const tableNames=[...Object.values(SUPABASE_TABLES),"effectif_unites","notifications_etat","engineering_presence","engineering_control_events"];
  const checks=await Promise.all(tableNames.map(async table=>{
    const started=Date.now();
    try {
      await supabaseRequest(table,{query:"?select=*&limit=0"});
      return {name:table,ok:true,latency_ms:Date.now()-started};
    } catch(err) {
      return {name:table,ok:false,latency_ms:Date.now()-started,error:String(err.message||err).slice(0,240)};
    }
  }));
  let presence=[],events=[],users=[];
  try {
    [presence,events,users]=await Promise.all([
      supabaseRequest("engineering_presence",{query:"?select=effectif_id,nom,prenom,role,service,site,last_seen_at&order=last_seen_at.desc&limit=200"}),
      supabaseRequest("engineering_control_events",{query:"?select=id,severity,source,message,details,created_at&order=created_at.desc&limit=60"}),
      supabaseRequest("effectif",{query:"?select=id,nom,prenom,role,service,actif&order=nom.asc&limit=1000"})
    ]);
  } catch(err) {
    await recordControlEvent("error","control-center","Lecture des indicateurs administrateur impossible",{error:String(err.message||err).slice(0,400)});
    return res.status(503).json({error:"Impossible de charger les indicateurs du Centre de contrôle."});
  }
  // Capacité réelle : lecture seule via la fonction engineering_db_capacity (service_role uniquement).
  let capacity=null;
  // Charge, activité et sortie de données : chaque mesure peut manquer sans bloquer les autres.
  await Promise.all([egressMeter.flush(true),usageMeter?.flush(true)]);
  const [capacityResult,healthResult,metrics,vercelRaw,vercelOfficial]=await Promise.all([
    supabaseRequest("rpc/engineering_db_capacity",{method:"POST",body:{}}).catch(()=>null),
    supabaseRequest("rpc/engineering_db_health",{method:"POST",body:{}}).catch(()=>null),
    readSupabaseMetrics(),
    supabaseRequest("rpc/engineering_usage_vercel_lire",{method:"POST",body:{}}).catch(()=>null),
    readVercelOfficial()
  ]);
  capacity=capacityResult;
  const risk=blockingRisk({capacity,egress:healthResult?.egress,plan:SUPABASE_PLAN_LIMITS},now);
  // Alerte au journal, une fois par jour tant que le risque dure.
  if(risk.level==="bad"&&!events.some(e=>e.source==="quota-supabase"&&now-Date.parse(e.created_at)<86400000))
    await recordControlEvent("warning","quota-supabase",`Forfait ${SUPABASE_PLAN_LIMITS.name} : risque de blocage Supabase`,{quota:risk.worst,pourcentage:risk.percent});
  const vercel=vercelUsage(vercelRaw,now);
  if(vercel?.level==="bad"&&!events.some(e=>e.source==="quota-vercel"&&now-Date.parse(e.created_at)<86400000))
    await recordControlEvent("warning","quota-vercel",`Forfait ${VERCEL_PLAN.name} : risque de mise en pause Vercel`,{quota:vercel.worst,pourcentage:vercel.percent});
  const cutoff=now-PRESENCE_ONLINE_MS;
  const active=presence.filter(p=>Date.parse(p.last_seen_at||"")>=cutoff);
  const onlineIds=new Set(active.map(p=>String(p.effectif_id)));
  const tableOk=checks.filter(t=>t.ok).length;
  const recentErrors=events.filter(e=>["error","critical"].includes(e.severity)).length;
  return res.json({
    generated_at:new Date(now).toISOString(),
    database:{linked:hasRemoteDatabase,healthy:checks.every(t=>t.ok),tables_ok:tableOk,tables_total:checks.length,tables:checks},
    users:{total:users.length,enabled:users.filter(u=>u.actif===true).length,disabled:users.filter(u=>u.actif!==true).length,online:active.length,online_users:active.map(p=>({...p,online:true})),recent_presence:presence.slice(0,50).map(p=>({...p,online:Date.parse(p.last_seen_at||"")>=cutoff}))},
    errors:{recent:events,recent_count:events.length,unresolved_count:recentErrors},
    capacity:capacity?{...capacity,plan:SUPABASE_PLAN_LIMITS}:null,
    health:{metrics,activity:healthResult?.activity||null,egress:healthResult?.egress||null,risk,plan:SUPABASE_PLAN_LIMITS},
    vercel:{usage:vercel,plan:VERCEL_PLAN,official:vercelOfficial,version:(process.env.VERCEL_GIT_COMMIT_SHA||"").slice(0,7)||null}
  });
});

// Journal des événements & erreurs : suppression réservée aux administrateurs (une ligne ou tout le journal).
app.delete("/api/admin/control-center/events/:id?", requireAuth, requireModule("parametres"), async (req,res) => {
  if(!isAdmin(req.user))return res.status(403).json({error:"Centre de contrôle réservé aux administrateurs."});
  const id=req.params.id;
  if(id!==undefined&&!/^\d{1,19}$/.test(id))return res.status(400).json({error:"Identifiant d'événement invalide."});
  try {
    const removed=await supabaseRequest("engineering_control_events",{method:"DELETE",query:(id?`?id=eq.${id}`:"?id=not.is.null")+"&select=id",prefer:"return=representation"});
    const who=[req.user.prenom,req.user.nom].filter(Boolean).join(" ")||req.user.username||"admin";
    if(!id)await recordControlEvent("info","control-center",`Journal vidé par ${who}`,{supprimes:Array.isArray(removed)?removed.length:0});
    return res.json({ok:true,deleted:Array.isArray(removed)?removed.length:0});
  } catch(err) {
    return res.status(503).json({error:"Suppression du journal impossible."});
  }
});

// Bascule d'urgence Supabase ↔ Neon et copie de secours (administrateurs).
const switchError = (res, err) => res.status(err?.status || 502).json({ error: String(err?.message || err).slice(0, 600) });
// Compte administrateur vérifié dans la base active, ou dans Neon si elle ne répond pas :
// la bascule doit rester possible quand Supabase est bloqué.
async function requireBaseAdmin(req, res, next) {
  const tokenUser = currentUser(req);
  if (!tokenUser) return res.status(401).json({ error: "Session expirée" });
  const id = tokenUser.supabase_id || tokenUser.id;
  const query = "?select=id,nom,prenom,username,role,actif&id=eq." + encodeURIComponent(id) + "&limit=1";
  let person = null;
  try { person = (await supabaseRequest("effectif", { query }))[0]; }
  catch { try { person = neonDb ? (await neonDb.request("effectif", "GET", { query }))[0] : null; } catch { person = null; } }
  if (!person) return res.status(503).json({ error: "Vérification du compte impossible dans Supabase et dans Neon." });
  if (person.role !== "admin" || person.actif !== true) return res.status(403).json({ error: "Réservé aux administrateurs." });
  req.user = { ...tokenUser, ...person, supabase_id: person.id };
  next();
}
const whoIs = user => [user?.prenom, user?.nom].filter(Boolean).join(" ") || user?.username || "admin";
neonFiles?.registerRoutes(app, express);
app.get("/api/admin/base/etat", requireBaseAdmin, async (req, res) => {
  res.set("Cache-Control", "no-store");
  try { return res.json(await dbSwitch.status()); } catch (err) { return switchError(res, err); }
});
app.post("/api/admin/base/copie", requireBaseAdmin, async (req, res) => {
  if (!neonDb) return res.status(503).json({ error: "NEON_DATABASE_URL absente." });
  try { return res.json(await dbSwitch.copyNow(whoIs(req.user))); } catch (err) { return switchError(res, err); }
});
app.post("/api/admin/base/basculer", requireBaseAdmin, async (req, res) => {
  if (!neonDb) return res.status(503).json({ error: "NEON_DATABASE_URL absente." });
  try {
    const result = await dbSwitch.switchTo(String(req.body?.vers || ""), whoIs(req.user), { sansCopie: req.body?.sansCopie === true });
    await recordControlEvent("warning", "base", `Base active : ${result.base === "neon" ? "Neon" : "Supabase"} (par ${whoIs(req.user)})`, {});
    return res.json(result);
  } catch (err) { return switchError(res, err); }
});
// Copie de secours de nuit (Vercel Cron) ; au plus une fois toutes les 20 h.
app.get("/api/cron/neon-copie", async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (process.env.CRON_SECRET && req.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) return res.status(401).json({ error: "Non autorisé." });
  if (!neonDb) return res.json({ ignoree: "NEON_DATABASE_URL absente." });
  try { return res.json(await dbSwitch.nightly()); }
  catch (err) { await recordControlEvent("error", "base", "Copie de secours Neon échouée", { error: String(err?.message || err).slice(0, 500) }); return switchError(res, err); }
});

app.get("/api/health", (_req, res) => res.json({ ok: true, database: DB_PATH }));

let statusCache = { body: null, expires: 0 };
app.get("/api/supabase/status", async (_req, res) => {
  if (!hasRemoteDatabase) {
    return res.status(503).json({ linked: false });
  }
  try {
    if (statusCache.expires > Date.now()) return res.json(statusCache.body);
    const tables = {};
    await Promise.all(Object.values(SUPABASE_TABLES).map(async table => {
      try {
        await supabaseRequest(table, { query: "?select=id&limit=0" });
        tables[table] = true;
      } catch {
        tables[table] = false;
      }
    }));
    const body = { linked: true, tables };
    // Contrôle des dix tables au plus toutes les 5 min (il était refait à chaque ouverture de l'Accueil).
    if (Object.values(tables).every(Boolean)) statusCache = { body, expires: Date.now() + 5 * 60000 };
    res.json(body);
  } catch (error) {
    res.status(502).json({ linked: false });
  }
});

const loginGuard=createLoginGuard({supabaseRequest,secret:sessionSecret,
  onError:error=>console.error("[auth] compteur d'essais indisponible :",error?.message||error)});
const allowSuggestion=createRateLimit({max:120,windowMs:60000});

app.get("/api/auth/usernames", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const prefix = typeof req.query.prefix === "string" ? req.query.prefix.trim().toLowerCase() : "";
  // Trois caractères minimum : la liste des comptes ne se parcourt plus lettre par lettre.
  if (!/^[a-z0-9.-]{3,64}$/.test(prefix) || !allowSuggestion(clientIp(req))) return res.json([]);
  try {
    const rows = hasRemoteDatabase
      ? await supabaseRequest("effectif", {
          query: "?" + new URLSearchParams({select:"username", actif:"eq.true",
            username:"ilike.%" + prefix + "%", order:"username.asc", limit:"5"})
        })
      : dbAll("SELECT username FROM techniciens WHERE actif=1 AND LOWER(username) LIKE ? ORDER BY LOWER(username) LIMIT 5", ["%" + prefix + "%"]);
    const names = rows.map(row => row.username).filter(value => typeof value === "string");
    // Les identifiants qui commencent par la saisie passent en premier.
    names.sort((a, b) => Number(!a.toLowerCase().startsWith(prefix)) - Number(!b.toLowerCase().startsWith(prefix)));
    return res.json(names);
  } catch {
    return res.status(502).json({error:"Suggestions d’identifiants indisponibles."});
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const username = String(req.body.username || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    if (!username || !password) return res.status(400).json({ error: "Identifiants requis" });
    if (hasRemoteDatabase) {
      // Refuse les jokers (* % _) de la recherche ilike, qui contourneraient la limite d'essais par compte.
      if (!/^[a-z0-9.-]{1,64}$/.test(username) || password.length > 128) return res.status(401).json({ error: "Identifiants incorrects" });
      const attempt = loginGuard.start(username, clientIp(req));
      const tooMany = seconds => res.set("Retry-After", String(seconds)).status(429).json({ error: waitMessage(seconds) });
      const wait = await attempt.check();
      if (wait) return tooMany(wait);
      const loginQuery = `?select=*&username=ilike.${encodeURIComponent(username)}&actif=eq.true&limit=1`;
      let rows, secours = false;
      try { rows = await supabaseRequest("effectif", { query: loginQuery }); }
      catch (error) {
        // Base active injoignable : seuls les administrateurs peuvent entrer, depuis la copie Neon, pour basculer.
        if (!neonDb) throw error;
        rows = (await neonDb.request("effectif", "GET", { query: loginQuery })).filter(row => row.role === "admin");
        if (!rows.length) throw error;
        secours = true;
      }
      const user = rows[0];
      const [passwordOk, matriculeOk] = await passwordMatches(user?.password_hash, [password, String(user?.matricule || "")]);
      const initial = Boolean(user?.matricule && matriculeOk);
      if (initial) {
        const dayWait = await attempt.checkMatricule();
        if (dayWait) return tooMany(dayWait);
      }
      if (!user?.password_hash || !passwordOk) {
        return res.status(401).json({ error: "Identifiants incorrects" });
      }
      const publicUser = {
        ...user,
        role: user.role || (user.is_admin ? "admin" : String(user.fonction || "").toLowerCase().includes("supervisor") ? "superviseur" : "technicien"),
        toutes_unites: Boolean(user.toutes_unites)
      };
      delete publicUser.password_hash;
      publicUser.must_change_password=initial;
      await attempt.success();
      publicUser.permissions=secours?null:await accessManager.resolve(publicUser);
      if(secours)publicUser.connexion_secours=true;
      const token = issueSessionToken(publicUser);
      res.json({ token, user: publicUser });
      return;
    }
    const user = dbGet("SELECT * FROM techniciens WHERE LOWER(username)=? AND actif=1", [username]);
    if (!user?.password_hash || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ error: "Identifiants incorrects" });
    }
    const publicUser = { ...user, role: roleFor(user) };
    publicUser.must_change_password=Boolean(user.matricule&&bcrypt.compareSync(String(user.matricule),user.password_hash));
    delete publicUser.password_hash;
    const token = issueSessionToken(publicUser);
    res.json({ token, user: publicUser });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Un mot de passe initial dérivé du matricule doit être changé dès la première connexion.
app.post("/api/auth/change-password", requireAuth, async(req,res)=>{
  const current=String(req.body.currentPassword||"");
  const next=String(req.body.newPassword||"");
  if(next.length<10||next.length>128||next===current)
    return res.status(400).json({error:"Choisir un nouveau mot de passe de 10 caractères minimum, différent du précédent."});
  try{
    const id=req.user.supabase_id||req.user.id;
    if(hasRemoteDatabase){
      const rows=await supabaseRequest("effectif",{
        query:"?select=id,matricule,password_hash,actif&id=eq."+encodeURIComponent(id)+"&limit=1"
      });
      const account=rows[0];
      if(!account?.actif||!account.password_hash||!(await passwordMatches(account.password_hash,[current]))[0])
        return res.status(401).json({error:"Mot de passe actuel incorrect."});
      if(next===String(account.matricule))
        return res.status(400).json({error:"Le nouveau mot de passe ne peut pas être le matricule."});
      await supabaseRequest("effectif",{method:"PATCH",
        query:"?id=eq."+encodeURIComponent(id),prefer:"return=minimal",
        body:{password_hash:await hashPassword(next,12),updated_at:new Date().toISOString()}});
    }else{
      const account=dbGet("SELECT id,matricule,password_hash FROM techniciens WHERE id=?",[id]);
      if(!account?.password_hash||!bcrypt.compareSync(current,account.password_hash))
        return res.status(401).json({error:"Mot de passe actuel incorrect."});
      if(next===String(account.matricule))return res.status(400).json({error:"Le nouveau mot de passe ne peut pas être le matricule."});
      dbRun("UPDATE techniciens SET password_hash=? WHERE id=?",[bcrypt.hashSync(next,12),id]);
    }
    const nextUser={...req.user,must_change_password:false};
    delete nextUser.password_hash;
    const token=issueSessionToken(nextUser);
    return res.json({ok:true,token,user:nextUser});
  }catch(e){return res.status(502).json({error:"Modification du mot de passe impossible : "+e.message});}
});

app.post("/api/auth/logout", requireAuth, (req, res) => {
  const token = req.headers.authorization?.replace(/^Bearer /i, "");
  if (token) sessions.delete(token);
  res.json({ ok: true });
});

app.get("/api/me", requireAuth, async (req, res) => res.json({...req.user,production:await production.role(req.user)}));

app.get("/api/saisie/context", requireAuth, requireModule("saisie"), async (req, res) => {
  try {
    const [units, allMachines, employees, references] = await Promise.all([
      allowedUnitsForUser(req.user),
      visibleMachineRows(req.user),
      supabaseRequest("effectif", { query: "?select=nom,prenom,service,actif&actif=eq.true&order=nom.asc,prenom.asc" }),
      desktopSettings.list()
    ]);
    const machines = allMachines.filter(row => Number(row.actif)===1 && units.includes(row.unite));
    const technician = [req.user.nom, req.user.prenom].filter(Boolean).join(" ").trim();
    const refVals=type=>references.filter(r=>r.actif&&r.type_liste===type).map(r=>r.valeur);
    const services = isAdmin(req.user)?[...new Set([...refVals("service"),...employees.map(row => row.service)].filter(Boolean))].sort():[req.user.service].filter(Boolean);
    const zones = [...new Set([...refVals("zone"),...machines.map(row => String(row.zone || "").trim())].filter(Boolean))].sort();
    const technicians = req.user.role === "admin"
      ? employees.map(row => ({ name: [row.nom, row.prenom].filter(Boolean).join(" ").trim(), service: row.service || "" }))
      : [{ name: technician, service: req.user.service || "" }];
    res.json({ units, machines, services, zones, technicians, technician, statuses: refVals("statut_panne"), service: req.user.service || "" });
  } catch (error) {
    res.status(502).json({ error: `Chargement du contexte Supabase impossible: ${error.message}` });
  }
});



// Responsables de PM : superviseurs, managers / shift leaders et admins actifs.
// Le responsable choisi valide la PM après sa réalisation (exigence d'audit).
// Un autre compte peut l'être aussi si l'admin lui donne le droit « pm_validation », pour son service seulement.
async function pmResponsables(employees){
  const rules=await accessManager.listRules();
  const today=new Date().toISOString().slice(0,10);
  return (employees||[]).filter(row=>row.actif!==false&&(!row.date_depart||String(row.date_depart).slice(0,10)>today)
    &&resolvePermissions({id:row.id,role:row.role,fonction:row.fonction},rules).pm_validation.view)
    .map(row=>({name:[row.nom,row.prenom].filter(Boolean).join(" ").trim(),service:row.service||"",role:row.role||"",delegue:!isLead({role:row.role,fonction:row.fonction})}))
    .filter(row=>row.name);
}
const validatorAllowed=(row,service)=>!row?.delegue||normService(row.service)===normService(service);
const userFullName=user=>[user?.nom,user?.prenom].filter(Boolean).join(" ").trim();
const canValidatePM=(user,pm)=>Boolean(pm&&pmNeedsValidation(pm)&&
  (isAdmin(user)||(normPerson(pm.responsable)&&normPerson(pm.responsable)===normPerson(userFullName(user)))));

app.get("/api/pm/context", requireAuth, requireModule("pm"), async (req, res) => {
  try {
    const [units, allMachines, employees, programmes, references, teamRows, unitAssociations] = await Promise.all([
      userUnits(req.user).then(units=>pmLocationsForUser(req.user,units)),
      isInstrumentation(req.user)
        ? supabaseReadAll("machines","?select=tag,unite,designation,actif,departement&order=tag.asc")
        : visibleMachineRows(req.user),
      supabaseRequest("effectif", { query: "?select=id,nom,prenom,service,actif,role,fonction,date_depart&actif=eq.true&order=nom.asc,prenom.asc" }),
      supabaseReadAll("pm_programmees","?select=id,frequence&order=id.asc"),
      desktopSettings.list(),
      isAdmin(req.user) ? Promise.resolve(null) : remoteEffectifWithUnits(req.user),
      supabaseRequest("effectif_unites", { query: "?select=effectif_id,unite&order=unite.asc" })
    ]);
    const machines = allMachines.filter(row => Number(row.actif)===1 && units.includes(row.unite));
    const responsables = await pmResponsables(employees);
    const technician = [req.user.nom, req.user.prenom].filter(Boolean).join(" ").trim();
    const associationsById = new Map();
    for (const association of unitAssociations) {
      const key=String(association.effectif_id);
      if(!associationsById.has(key))associationsById.set(key,[]);
      associationsById.get(key).push(association.unite);
    }
    const technicians = isAdmin(req.user)
      ? employees.map(row => ({ id: row.id, name: [row.nom, row.prenom].filter(Boolean).join(" ").trim(), units: associationsById.get(String(row.id)) || [] }))
      : isLead(req.user)
        ? (teamRows || []).map(row => ({ id: [row.nom,row.prenom].join("-"), name: [row.nom,row.prenom].filter(Boolean).join(" ").trim(), units: row.units || [] }))
        : [{ id: req.user.id, name: technician, units }];
    res.json({
      units, machines, technician,
      technicians,
      responsables,
      frequencies: [...new Set([...references.filter(r=>r.type_liste==="frequence_pm"&&r.actif).map(r=>r.valeur),...programmes.map(row => row.frequence)].filter(Boolean))].sort(),
      services: req.user.role==="admin" ? [...new Set([...references.filter(r=>r.type_liste==="service"&&r.actif).map(r=>r.valeur),...employees.map(row=>row.service)].filter(Boolean))].sort() : [req.user.service].filter(Boolean)
    });
  } catch (error) {
    res.status(502).json({ error: `Chargement du contexte Supabase impossible: ${error.message}` });
  }
});

app.get("/api/operating/context", requireAuth, requireModule("operating"), async (req, res) => {
  try {
    const units = await allowedUnitsForUser(req.user);
    const [allMachines, critical, everyActive] = await Promise.all([
      visibleMachineRows(req.user),
      readCriticalTags(),
      supabaseReadAll("machines","?select=tag,unite&actif=eq.1&order=id.asc")
    ]);
    // Les localisations « configurées » sont calculées sur tout le parc, pas seulement
    // sur les machines visibles par l'utilisateur.
    const configured = new Set(everyActive.filter(m => critical.has(m.tag)).map(m => m.unite));
    const visible = allMachines.filter(row => Number(row.actif)===1 && units.includes(row.unite));
    // machines : parc visible (filtres et historique) ; entryMachines : machines proposées à l'ajout.
    const entryMachines = visible.filter(row => !configured.has(row.unite) || critical.has(row.tag));
    res.json({ units, machines: visible, entryMachines, criticalUnits: [...configured].sort(), operator: [req.user.nom, req.user.prenom].filter(Boolean).join(" ").trim() });
  } catch (error) { res.status(502).json({ error: `Chargement Operating Time impossible: ${error.message}` }); }
});

async function readCriticalTags(){
  // Table sans colonne id : lecture directe (supabaseReadAll trie sur id).
  const rows = await supabaseRequest("operating_machines_critiques",{query:"?select=machine_tag&order=machine_tag.asc&limit=5000"});
  return new Set(rows.map(row => row.machine_tag).filter(Boolean));
}

// Administration des machines critiques Operating Time (administrateurs uniquement).
app.get("/api/operating/critiques", requireAuth, async (req, res) => {
  if (!isAdmin(req.user)) return res.status(403).json({ error: "Réservé aux administrateurs." });
  try {
    const [units, machines, critical] = await Promise.all([
      allowedUnitsForUser(req.user),
      supabaseReadAll("machines","?select=tag,designation,unite,departement,actif&actif=eq.1&order=tag.asc"),
      readCriticalTags()
    ]);
    res.json({ units, machines: machines.map(m => ({ tag: m.tag, designation: m.designation || "", unite: m.unite, departement: m.departement || "", critique: critical.has(m.tag) })) });
  } catch (error) { res.status(502).json({ error: `Chargement des machines critiques impossible: ${error.message}` }); }
});

app.put("/api/operating/critiques", requireAuth, async (req, res) => {
  if (!isAdmin(req.user)) return res.status(403).json({ error: "Réservé aux administrateurs." });
  try {
    const unit = String(req.body?.unite || "").trim();
    if (!unit) return res.status(400).json({ error: "Localisation obligatoire." });
    if (!Array.isArray(req.body?.tags)) return res.status(400).json({ error: "Liste des machines invalide." });
    const machines = await supabaseReadAll("machines", `?select=tag,unite&actif=eq.1&unite=eq.${encodeURIComponent(unit)}&order=id.asc`);
    const unitTags = new Set(machines.map(m => m.tag).filter(Boolean));
    const wanted = [...new Set(req.body.tags.map(String))];
    const unknown = wanted.filter(tag => !unitTags.has(tag));
    if (unknown.length) return res.status(400).json({ error: "Machines hors de la localisation : " + unknown.slice(0,5).join(", ") });
    const keep = new Set(wanted);
    const toRemove = [...unitTags].filter(tag => !keep.has(tag));
    for (let i = 0; i < toRemove.length; i += 50) {
      await supabaseRequest("operating_machines_critiques", { method: "DELETE", query: "?machine_tag=in." + encodeURIComponent(postgrestInList(toRemove.slice(i, i+50))) });
    }
    if (wanted.length) {
      const by = [req.user.nom, req.user.prenom].filter(Boolean).join(" ").trim() || String(req.user.username || "");
      await supabaseRequest("operating_machines_critiques", {
        method: "POST", query: "?on_conflict=machine_tag", prefer: "resolution=merge-duplicates,return=minimal",
        body: wanted.map(tag => ({ machine_tag: tag, modifie_par: by, updated_at: new Date().toISOString() }))
      });
    }
    res.json({ unite: unit, tags: wanted });
  } catch (error) { res.status(502).json({ error: `Enregistrement des machines critiques impossible: ${error.message}` }); }
});

// Machine autorisée pour un ajout Operating Time : null, ou { status, error }.
async function operatingEntryRefusal(user, unit, machine) {
  const allowed = await allowedUnitsForUser(user);
  if (!allowed.includes(unit)) return { status: 403, error: "Localisation non autorisée" };
  const [machineRows, critical, unitMachines] = await Promise.all([
    supabaseRequest("machines", { query: `?select=tag,unite,actif,departement&tag=eq.${encodeURIComponent(machine)}&limit=1` }),
    readCriticalTags(),
    supabaseReadAll("machines", `?select=tag,unite&actif=eq.1&unite=eq.${encodeURIComponent(unit)}&order=id.asc`)
  ]);
  if (!machineRows[0] || machineRows[0].unite !== unit || Number(machineRows[0].actif) !== 1 || !machineInDepartment(user, machineRows[0])) return { status: 403, error: "Machine ou département non autorisé" };
  if (!machineAllowedForEntry(machineRows[0], unitMachines, critical)) return { status: 403, error: "Cette machine n'est pas une machine critique de la localisation" };
  return null;
}

// Plusieurs jours pour une même machine, enregistrés en une seule écriture (tout ou rien).
app.post("/api/operating/lot", requireAuth, requirePermission("operating","create"), async (req, res) => {
  try {
    const unit = String(req.body?.unite || ""), machine = String(req.body?.machine || "");
    if (!unit || !machine) return res.status(400).json({ error: "Localisation, machine et date sont obligatoires" });
    const { lines, error } = parseLines(req.body.lignes);
    if (error) return res.status(400).json({ error });
    const refusal = await operatingEntryRefusal(req.user, unit, machine);
    if (refusal) return res.status(refusal.status).json({ error: refusal.error });
    const dates = lines.map(line => line.date_jour).sort(), tag = encodeURIComponent(machine);
    const [existing, pannes] = await Promise.all([
      supabaseRequest("operating_time", { query: `?select=uuid,date_jour,commentaire,date_creation&machine=eq.${tag}&date_jour=in.${encodeURIComponent(postgrestInList(dates))}` }),
      supabaseReadAll("pannes", `?select=id,date_panne,downtime&machine=eq.${tag}&date_panne=gte.${dates[0]}&date_panne=lte.${dates.at(-1)}T99&order=id.asc`)
    ]);
    const plan = planEntries({
      machine, lines, existing, pannes, now: localTimestamp(), uuid: () => crypto.randomUUID(),
      operator: [req.user.nom, req.user.prenom].filter(Boolean).join(" ")
    });
    if (plan.error) return res.status(plan.status).json({ error: plan.error });
    const saved = await supabaseRequest("operating_time", {
      method: "POST", query: "?on_conflict=machine,date_jour&select=*",
      prefer: "resolution=merge-duplicates,return=representation", body: plan.rows
    });
    return res.status(201).json({ lignes: saved });
  } catch (error) { return res.status(502).json({ error: `Enregistrement Operating Time impossible: ${error.message}` }); }
});

app.post("/api/operating", requireAuth, requirePermission("operating","create"), async (req, res) => {
  try {
    const unit = String(req.body.unite || ""), machine = String(req.body.machine || ""), date = String(req.body.date_jour || "");
    if (!unit || !machine || !date) return res.status(400).json({ error: "Localisation, machine et date sont obligatoires" });
    const refusal = await operatingEntryRefusal(req.user, unit, machine);
    if (refusal) return res.status(refusal.status).json({ error: refusal.error });
    const hours = Number(req.body.heures_marche);
    if (!Number.isFinite(hours) || hours < 0 || hours > 24) return res.status(400).json({ error: "Heures de marche invalides" });
    const failures = await supabaseRequest("pannes", { query: `?select=downtime&machine=eq.${encodeURIComponent(machine)}&date_panne=eq.${encodeURIComponent(date)}` });
    const downtimeMinutes = failures.reduce((sum,row)=>sum+Number(row.downtime||0),0);
    if (hours*60+downtimeMinutes>1440) return res.status(400).json({ error: "Le temps de marche et les arrêts dépassent 24 heures" });
    const existing = await supabaseRequest("operating_time", { query: `?select=id,uuid&machine=eq.${encodeURIComponent(machine)}&date_jour=eq.${encodeURIComponent(date)}&limit=1` });
    const payload = {
      machine, date_jour: date, heures_planifiees: 24, heures_marche: hours, heures_arret: downtimeMinutes/60,
      commentaire: req.body.commentaire || "", saisi_par: req.body.saisi_par || [req.user.nom,req.user.prenom].filter(Boolean).join(" "),
      source: "web", date_modification: localTimestamp()
    };
    let saved;
    if (existing.length) {
      const rows = await supabaseRequest("operating_time", { method: "PATCH", query: `?id=eq.${encodeURIComponent(existing[0].id)}&select=*`, prefer: "return=representation", body: payload });
      saved = rows?.[0] || { ...payload, id: existing[0].id, uuid: existing[0].uuid };
    } else {
      payload.uuid = crypto.randomUUID(); payload.date_creation = localTimestamp();
      const rows = await supabaseRequest("operating_time", { method: "POST", query: "?select=*", prefer: "return=representation", body: [payload] });
      saved = rows?.[0] || payload;
    }
    return res.status(201).json(saved);
  } catch (error) { return res.status(502).json({ error: `Enregistrement Operating Time impossible: ${error.message}` }); }
});



async function attachPieceToMachine(piece, machine) {
  if (!piece || !machine) return;
  const existing = await supabaseRequest("machine_pieces", {
    query: `?select=id&machine=eq.${encodeURIComponent(machine)}&piece_id=eq.${encodeURIComponent(piece.id)}&limit=1`
  });
  if (existing.length) return;
  await supabaseRequest("machine_pieces", {
    method: "POST",
    query: "?select=*",
    prefer: "return=representation",
    body: [{ machine, piece_id: piece.id, reference: piece.reference || null, nom: piece.nom, created_at: new Date().toISOString() }]
  });
}

app.put("/api/operating/:id",requireAuth,requirePermission("operating","edit"),async(req,res)=>{
  try{
    const existing=await supabaseRequest("operating_time",{query:"?select=*&id=eq."+encodeURIComponent(req.params.id)+"&limit=1"});
    const entry=existing[0];
    if(!entry)return res.status(404).json({error:"Relevé introuvable."});
    const [units,machines]=await Promise.all([
      allowedUnitsForUser(req.user),
      supabaseRequest("machines",{query:"?select=tag,unite,departement&tag=eq."+encodeURIComponent(entry.machine)+"&limit=1"})
    ]);
    const machine=machines[0];
    if(!machine||!units.includes(machine.unite)||!machineInDepartment(req.user,machine))
      return res.status(403).json({error:"Relevé hors de votre localisation ou département."});
    const running=Number(req.body.heures_marche),stopped=Number(entry.heures_arret||0);
    if(!Number.isFinite(running)||running<0||running>24||running+stopped>24.001)
      return res.status(400).json({error:"Heures de marche invalides (0 à 24 h)."});
    const updated=await supabaseRequest("operating_time",{
      method:"PATCH",query:"?id=eq."+encodeURIComponent(req.params.id)+"&select=*",
      prefer:"return=representation",
      body:{heures_marche:running,commentaire:String(req.body.commentaire||"").slice(0,2000)}
    });
    return res.json(updated?.[0]||{...entry,heures_marche:running});
  }catch(e){return res.status(502).json({error:"Modification Operating Time impossible : "+e.message});}
});

app.get("/api/pieces/context", requireAuth, (req,res,next)=>["saisie","pm"].some(m=>modules[m]?.includes(req.user.role)&&permittedModule(req.user,m))?next():res.status(403).json({error:"Accès refusé"}), async (req, res) => {
  try {
    const machine = String(req.query.machine || "").trim();
    if(machine){
      const found=await supabaseRequest("machines",{query:"?select=tag,unite,departement&tag=eq."+encodeURIComponent(machine)+"&limit=1"});
      const units=await allowedUnitsForUser(req.user);
      if(!found[0]||!units.includes(found[0].unite)||!machineInDepartment(req.user,found[0]))
        return res.status(403).json({error:"Machine hors de votre périmètre."});
    }
    let [catalog, links, history] = await Promise.all([
      supabaseRequest("pieces", { query: "?select=id,reference,nom,description,actif&actif=eq.true&order=nom.asc&limit=500" }),
      machine
        ? supabaseRequest("machine_pieces", { query: `?select=id,piece_id,reference,nom,machine&machine=eq.${encodeURIComponent(machine)}&order=nom.asc` })
        : Promise.resolve([]),
      machine
        ? supabaseRequest("panne_pieces", { query: `?select=id,panne_id,piece_id,machine,wo,reference,nom,quantite,date_utilisation,technicien&machine=eq.${encodeURIComponent(machine)}&order=date_utilisation.desc,id.desc&limit=200` })
        : Promise.resolve([])
    ]);
    const visiblePannes=machine&&!isAdmin(req.user)?await remoteModuleRows("liste",req.user):[];
    const ids=new Set(visiblePannes.map(row=>String(row.id)));
    const visibleHistory=isAdmin(req.user)?history:history.filter(h=>ids.has(String(h.panne_id)));
    // Rattrapage des anciennes pannes : les pièces étaient présentes dans
    // panne_pieces, mais pas encore dans pieces / machine_pieces.
    // Uniquement pour une machine autorisée ; aucune ligne d'historique n'est modifiée.
    if(machine && visibleHistory.length){
      const norm=value=>String(value||"").normalize("NFD")
        .replace(/[\u0300-\u036f]/g,"").trim().replace(/\s+/g," ").toLowerCase();
      const signature=(reference,nom)=>norm(reference)
        ? "ref:"+norm(reference) : "nom:"+norm(nom);
      const known=new Set(links.map(link=>signature(link.reference,link.nom)));
      let repaired=false;
      for(const previous of visibleHistory){
        const signaturePart=signature(previous.reference,previous.nom);
        if(!norm(previous.nom)||known.has(signaturePart))continue;
        await referenceConsumedPiece({
          piece_id:previous.piece_id,
          nom_piece:previous.nom,
          reference_piece:previous.reference
        },machine,{supabaseRequest,attachPieceToMachine});
        known.add(signaturePart);
        repaired=true;
      }
      if(repaired){
        [catalog,links]=await Promise.all([
          supabaseRequest("pieces",{query:"?select=id,reference,nom,description,actif&actif=eq.true&order=nom.asc&limit=500"}),
          supabaseRequest("machine_pieces",{query:`?select=id,piece_id,reference,nom,machine&machine=eq.${encodeURIComponent(machine)}&order=nom.asc`})
        ]);
      }
    }
    const catalogById = new Map(catalog.map(piece => [String(piece.id), piece]));
    const machineParts = links.map(link => ({
      ...catalogById.get(String(link.piece_id)),
      id: link.piece_id,
      reference: link.reference || catalogById.get(String(link.piece_id))?.reference || "",
      nom: link.nom || catalogById.get(String(link.piece_id))?.nom || ""
    })).filter(piece => piece.nom);
    const extra=machine?await supabaseReadAll(HISTORY_TABLE,"?select=*&machine=eq."+encodeURIComponent(machine)+"&order=id.desc").catch(()=>[]):[];
    const fullHistory=[...visibleHistory.map(row=>({...row,source:"Panne"})),...extra.filter(row=>row.source!=="Panne").map(row=>({...row,source:row.source||"PM"}))]
      .sort((a,b)=>String(b.date_utilisation||"").localeCompare(String(a.date_utilisation||"")));
    res.json({catalog,machineParts,history:fullHistory});
  } catch (error) {
    res.status(502).json({ error: `Chargement du référentiel pièces impossible: ${error.message}` });
  }
});

app.post("/api/pieces", requireAuth, requirePermission("machines","edit"), async (req, res) => {
  try {
    const nom = String(req.body.nom || "").trim();
    const reference = String(req.body.reference || "").trim() || null;
    const description = String(req.body.description || "").trim() || null;
    const machine = String(req.body.machine || "").trim();
    if (!nom) return res.status(400).json({ error: "Le nom de la pièce est obligatoire" });
    if (reference) {
      const duplicate = await supabaseRequest("pieces", { query: `?select=id&reference=eq.${encodeURIComponent(reference)}&limit=1` });
      if (duplicate.length) return res.status(409).json({ error: "Cette référence existe déjà" });
    }
    const duplicateName = await supabaseRequest("pieces", { query: `?select=id&nom=ilike.${encodeURIComponent(nom)}&limit=1` });
    if (duplicateName.length) return res.status(409).json({ error: "Cette pièce existe déjà dans le référentiel" });
    if (machine) {
      const machines = await supabaseRequest("machines", { query: `?select=tag,unite,departement&tag=eq.${encodeURIComponent(machine)}&limit=1` });
      const allowed = await allowedUnitsForUser(req.user);
      if (!machines[0] || !allowed.includes(machines[0].unite) || !machineInDepartment(req.user,machines[0])) return res.status(403).json({ error: "Machine non autorisée" });
    }
    const rows = await supabaseRequest("pieces", {
      method: "POST", query: "?select=*", prefer: "return=representation",
      body: [{ reference, nom, description, actif: true }]
    });
    const piece = rows?.[0];
    if (!piece) throw new Error("Supabase n'a pas retourné la pièce créée");
    if (machine) await attachPieceToMachine(piece, machine);
    return res.status(201).json(piece);
  } catch (error) {
    res.status(502).json({ error: `Création pièce impossible: ${error.message}` });
  }
});

app.post("/api/pieces/:id/machines", requireAuth, requirePermission("machines","edit"), async (req, res) => {
  try {
    const machine = String(req.body.machine || "").trim();
    if (!machine) return res.status(400).json({ error: "Machine obligatoire" });
    const machines = await supabaseRequest("machines", { query: `?select=tag,unite,departement&tag=eq.${encodeURIComponent(machine)}&limit=1` });
    const allowed = await allowedUnitsForUser(req.user);
    if (!machines[0] || !allowed.includes(machines[0].unite) || !machineInDepartment(req.user,machines[0])) return res.status(403).json({ error: "Machine non autorisée" });
    const pieces = await supabaseRequest("pieces", { query: `?select=id,reference,nom&actif=eq.true&id=eq.${encodeURIComponent(req.params.id)}&limit=1` });
    if (!pieces[0]) return res.status(404).json({ error: "Pièce introuvable" });
    await attachPieceToMachine(pieces[0], machine);
    return res.json({ ok: true });
  } catch (error) {
    res.status(502).json({ error: `Association de la pièce impossible: ${error.message}` });
  }
});



// Tableau statistique unique : mêmes restrictions d'unités et métier que les modules.
// Aucun rôle ne peut élargir son périmètre via des paramètres de requête.
app.get("/api/stats/overview", requireAuth, requireModule("stats"), async (req,res)=>{
  try{
    // Calculé à l'ouverture du module, puis réutilisé tant que les données n'ont pas changé.
    const text=await calcCache.get("stats|"+calcUserKey(req.user),["pannes","pm_programmees","pm_realisees","operating_time","operating_machines_critiques","machines","effectif_unites"],async()=>{
    const [units,pannes,pm,operating,machines,critical,realisations]=await Promise.all([
      allowedUnitsForUser(req.user),
      remoteModuleRows("liste",req.user),
      remoteModuleRows("pm",req.user),
      remoteModuleRows("operating",req.user),
      visibleMachineRows(req.user),
      readCriticalTags().catch(()=>new Set()),
      supabaseReadAll("pm_realisees","?select=id,id_pm_prog,machine_tag,unite,date_prevue,date_fin,downtime,technicien,ponctualite,statut,source&order=id.desc").catch(()=>[])
    ]);
    const allowed=new Set(units);
    // Le périmètre d'un électricien s'applique aux WO/PM avant la consolidation.
    // Les relevés Operating Time concernent l'utilisation physique de la machine.
    const assets=machines.filter(m=>allowed.has(m.unite));
    const tags=new Set(assets.map(m=>m.tag));
    const safeOperating=operating.filter(o=>tags.has(o.machine));
    // Réalisations PM limitées aux PM visibles (ou, à défaut de lien, aux localisations autorisées).
    const pmIds=new Map(pm.map(p=>[String(p.id),p]));
    const safeRealisations=uniqueRealizations(realisations).filter(r=>r.id_pm_prog!=null&&r.id_pm_prog!==""?pmIds.has(String(r.id_pm_prog)):allowed.has(r.unite));
    // Classement individuel des techniciens : administrateurs et superviseurs uniquement.
    const teamAccess=isAdmin(req.user)||roleFor(req.user)==="superviseur";
    return JSON.stringify({
      pannes:pannes.map(p=>({
        id:p.id,wo:p.wo,machine:p.machine,unite:p.unite,service:p.service,
        date_panne:p.date_panne,heure_panne:p.heure_panne,statut:p.statut,downtime:p.downtime,
        technicien:p.technicien,probleme:p.probleme
      })),
      pm:pm.map(p=>({
        id:p.id,machine_tag:p.machine_tag,unite:p.unite,date_prevue:p.date_prevue,
        statut:p.statut,frequence:p.frequence,service_intervenant:p.service_intervenant,tolerance_jours:p.tolerance_jours
      })),
      operating:safeOperating.map(o=>({
        machine:o.machine,date_jour:o.date_jour,heures_marche:o.heures_marche,
        heures_planifiees:o.heures_planifiees,heures_arret:o.heures_arret
      })),
      machines:assets.map(m=>({...m,critique:critical.has(m.tag)})),
      realisations:safeRealisations.map(r=>({
        id:r.id,id_pm_prog:r.id_pm_prog,machine_tag:r.machine_tag,unite:r.unite,
        date_prevue:r.date_prevue,date_fin:r.date_fin,downtime:r.downtime,ponctualite:realizationPunctuality(r,pmIds.get(String(r.id_pm_prog))),
        ...(teamAccess?{technicien:r.technicien}:{})
      })),
      units:[...allowed].sort((a,b)=>a.localeCompare(b,"fr")),
      scope:{electricite:isElectrician(req.user),site:"Unités autorisées",equipe:teamAccess}
    });
    });
    return res.type("json").send(text);
  }catch(err){
    return res.status(502).json({error:"Statistiques : "+String(err.message||"Données indisponibles")});
  }
});

// Banc de mesure de vitesse (test/Preview uniquement, jamais en production) :
// rejoue côté serveur les lectures d'une navigation (auth + modules) et ne renvoie que des durées.
app.get("/api/perf/bench",async(req,res)=>{
  res.set("Cache-Control","no-store");
  if(process.env.VERCEL_ENV==="production"||!hasRemoteDatabase)return res.status(404).json({error:"Introuvable"});
  const timed=async(label,fn)=>{const t=performance.now();const out=await fn();return [label,Math.round(performance.now()-t),out];};
  try{
    const result={region:process.env.VERCEL_REGION||"local",steps:{},metriques_supabase:await readSupabaseMetrics()};
    const admin=(await supabaseRequest("effectif",{query:"?select=id,matricule,nom,prenom,role,fonction,service,site,toutes_unites,actif&role=eq.admin&actif=eq.true&limit=1"}))[0];
    const authStep=async()=>{
      const rows=await supabaseRequest("effectif",{query:"?select=id,matricule,nom,prenom,role,fonction,service,site,toutes_unites,actif&id=eq."+encodeURIComponent(admin.id)+"&limit=1"});
      const user={...rows[0],supabase_id:rows[0].id};
      user.permissions=await accessManager.resolve(user);
      return user;
    };
    const ping=[];
    for(let i=0;i<3;i++){const t=performance.now();await supabaseRequest("effectif",{query:"?select=id&limit=1"});ping.push(Math.round(performance.now()-t));}
    result.steps.aller_retour_supabase_ms=ping;
    for(const [label,mod] of [["accueil",null],["machines","machines"],["liste_pannes","liste"],["pm","pm"],["operating","operating"]]){
      const runs=[];
      for(let i=0;i<2;i++){
        const [,ms]=await timed(label,async()=>{
          const user=await authStep();
          if(!mod)return Promise.all([allowedUnitsForUser(user),visibleMachineRows(user),remoteEffectifWithUnits(user),remoteModuleRows("liste",user),remoteModuleRows("pm",user)]);
          if(mod==="machines")return visibleMachineRows(user);
          return remoteModuleRows(mod,user);
        });
        runs.push(ms);
      }
      result.steps[label+"_ms"]=runs;
    }
    result.sortie_mesuree=egressMeter.pending();
    return res.json(result);
  }catch(error){return res.status(500).json({error:String(error?.message||error).slice(0,200)});}
});

app.get("/api/dashboard",requireAuth,requireModule("accueil"),async(req,res)=>{
  try{
    const text=await calcCache.get("accueil|"+algiersDay()+"|"+calcUserKey(req.user),["pannes","pm_programmees","machines","effectif","effectif_unites"],async()=>{
    const [units,machines,employees,pannes,pm]=await Promise.all([
      allowedUnitsForUser(req.user),visibleMachineRows(req.user),remoteEffectifWithUnits(req.user),
      remoteModuleRows("liste",req.user),remoteModuleRows("pm",req.user)
    ]);
    const today=algiersDay(),month=today.slice(0,7),realized=["Réalisée","Non conforme"];
    const aFaire=pm.filter(row=>!realized.includes(row.statut)&&!/^annul/i.test(String(row.statut||"")));
    const allowedMachines=machines.filter(row=>Number(row.actif)===1);
    return JSON.stringify({
      machines:allowedMachines.length,
      techniciens:employees.filter(row=>row.actif===true).length,
      pannesOuvertes:pannes.filter(row=>!isClosedPanne(row.statut)).length,
      pannesFermees:pannes.filter(row=>isClosedPanne(row.statut)&&String(row.date_panne||"").startsWith(month)).length,
      pmProgrammee:aFaire.filter(row=>(String(row.date_prevue||"").startsWith(month)||String(row.date_prevue||"")<month+"-01")).length,
      pmRealisees:pm.filter(row=>realized.includes(row.statut)&&String(row.date_prevue||"").startsWith(month)).length,
      // Tendance des 14 derniers jours (pannes déclarées par jour) et PM en retard.
      tendance:Array.from({length:14},(_,i)=>{const d=new Date(Date.parse(today+"T12:00:00Z")-(13-i)*86400000).toISOString().slice(0,10);
        return {date:d,count:pannes.filter(row=>String(row.date_panne||"").slice(0,10)===d).length};}),
      pmRetard:aFaire.filter(row=>isPMOverdue(row,today)).length,
      recentPannes:pannes.slice().sort((a,b)=>String(b.date_panne||"").localeCompare(String(a.date_panne||""))).slice(0,6),
      upcomingPM:aFaire.slice().sort((a,b)=>String(a.date_prevue||"").localeCompare(String(b.date_prevue||""))).slice(0,5),
      scope:{department:isAdmin(req.user)?"Tous les départements":req.user.service||"Non affecté",
             locations:units,lead:isLead(req.user),admin:isAdmin(req.user)},month
    });
    });
    return res.type("json").send(text);
  }catch(error){return res.status(502).json({error:"Chargement du tableau de bord impossible : "+error.message});}
});


app.get("/api/modules/:module", requireAuth, (req, res, next) => requireModule(req.params.module)(req, res, next), async (req, res) => {
  const module = req.params.module;
  if (module === "machines") {
    try { return res.json(await visibleMachineRows(req.user)); }
    catch (error) { return res.status(502).json({ error: `Chargement machines impossible: ${error.message}` }); }
  }
  if (module === "effectif") {
    if(!isAdmin(req.user)&&!permissionAllowed(req.user,"effectif","view"))return res.status(403).json({error:"Module Effectif non autorisé pour ce compte."});
    try { return res.json(await remoteEffectifWithUnits(req.user)); }
    catch (error) { return res.status(502).json({ error: `Chargement effectif impossible: ${error.message}` }); }
  }
  try {
    if (["liste", "saisie", "pm", "operating", "sop"].includes(module)) {
      return res.json(await remoteModuleRows(module, req.user));
    }
    if (module === "parametres") {
      return res.json(await desktopSettings.list());
    }
    return res.status(404).json({ error: "Module inconnu" });
  } catch (error) {
    return res.status(502).json({ error: `Chargement ${module} depuis Supabase impossible: ${error.message}` });
  }
});



app.post("/api/pm", requireAuth, requirePermission("pm","create"), async (req, res) => {
  try {
    const unit = String(req.body.unite || "");
    const tag = String(req.body.machine_tag || "");
    const allowed = pmLocationsForUser(req.user,await allowedUnitsForUser(req.user));
    if (!allowed.includes(unit)) return res.status(403).json({ error: "Localisation non autorisée" });
    const machines = await supabaseRequest("machines", { query: `?select=tag,designation,unite,departement&tag=eq.${encodeURIComponent(tag)}&actif=eq.1&limit=1` });
    const machine = machines[0];
    if (!machine || machine.unite !== unit || !machineInDepartment(req.user,machine)) return res.status(403).json({ error: "Machine ou département non autorisé" });
    const date = String(req.body.date_prevue || "");
    const match = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match || !req.body.frequence) return res.status(400).json({ error: "Date et fréquence obligatoires" });
    const sameDay = await supabaseRequest("pm_programmees", { query: `?select=id,frequence&machine_tag=eq.${encodeURIComponent(tag)}&date_prevue=eq.${date}` });
    if (sameDay.some(row => samePmFrequency(row.frequence, req.body.frequence))) return res.status(409).json({ error: "Cette PM existe déjà pour cette machine, cette date et cette fréquence" });
    // Une PM sans service intervenant ne peut être réalisée par aucun technicien :
    // le service est donc obligatoire dès la programmation.
    const service = req.user.role==="admin" ? String(req.body.service_intervenant || "").trim() : String(req.user.service || "").trim();
    if (!service) return res.status(400).json({ error: req.user.role==="admin" ? "Service intervenant obligatoire" : "Votre compte n'est rattaché à aucun département : contactez un administrateur." });
    // Le responsable (valideur) doit être un superviseur / manager / admin actif.
    const leads=await pmResponsables(await supabaseRequest("effectif",{query:"?select=id,nom,prenom,service,actif,role,fonction,date_depart&actif=eq.true"}));
    const askedResponsable=String(req.body.responsable||"").trim();
    const chosen=leads.find(row=>normPerson(row.name)===normPerson(askedResponsable)&&validatorAllowed(row,service));
    const responsable=chosen?.name||(isLead(req.user)&&!askedResponsable?userFullName(req.user):"");
    if(!responsable)return res.status(400).json({error:"Responsable de validation obligatoire (superviseur ou admin actif)."});
    const months = ["Janvier","Février","Mars","Avril","Mai","Juin","Juillet","Août","Septembre","Octobre","Novembre","Décembre"];
    const payload = {
      uuid: crypto.randomUUID(), machine_tag: tag, machine_designation: machine.designation || "",
      unite: unit, frequence: String(req.body.frequence),
      tolerance_jours: Number(req.body.tolerance_jours || 7), date_prevue: date,
      mois: months[Number(match[2])-1] || "", annee: Number(match[1]),
      statut: "Planifiée", responsable,
      service_intervenant: service,
      commentaire: req.body.commentaire || "", motif_report: req.body.motif_report || "",
      date_creation: localTimestamp(), source: "web"
    };
    const created = await supabaseRequest("pm_programmees", { method: "POST", query: "?select=*", prefer: "return=representation", body: [payload] });
    return res.status(201).json(created?.[0] || payload);
  } catch (error) { return res.status(502).json({ error: `Création PM Supabase impossible: ${error.message}` }); }
});

// Attribution explicite des PM historiques (administrateur uniquement).
// N'altère ni les dates, ni les résultats, ni les affectations de techniciens.
app.put("/api/pm/:id/service", requireAuth, requireModule("parametres"), async (req,res) => {
  try {
    const service=String(req.body.service_intervenant || "").trim();
    const effectifs=await supabaseRequest("effectif",{query:"?select=service&limit=1000"});
    const permitted=new Set(effectifs.map(row=>normService(row.service)).filter(Boolean));
    if (service && !permitted.has(normService(service))) return res.status(400).json({error:"Service non référencé."});
    const updated=await supabaseRequest("pm_programmees",{
      method:"PATCH",query:`?id=eq.${encodeURIComponent(req.params.id)}&select=id,service_intervenant`,
      prefer:"return=representation",body:{service_intervenant:service || null}
    });
    if (!updated?.length) return res.status(404).json({error:"PM introuvable."});
    return res.json(updated[0]);
  } catch(err){return res.status(502).json({error:`Attribution du service impossible : ${err.message}`});}
});

app.post("/api/pm/:id/realiser", requireAuth, requirePermission("pm","edit"), async (req, res) => {
  try {
    const found = await supabaseRequest("pm_programmees", { query: `?select=*&id=eq.${encodeURIComponent(req.params.id)}&limit=1` });
    const pm = found[0];
    if (!pm) return res.status(404).json({ error: "PM introuvable" });
    if (pm.statut !== "Planifiée") return res.status(400).json({ error: "Cette PM n'est pas planifiée" });
    const allowed = pmLocationsForUser(req.user,await allowedUnitsForUser(req.user));
    if (!allowed.includes(pm.unite)) return res.status(403).json({ error: "Localisation non autorisée" });
    if (!pmInDepartment(req.user,pm)) return res.status(403).json({ error: "PM réservée à un autre département" });
    const machineRows=await supabaseRequest("machines",{query:"?select=tag,unite,departement&tag=eq."+encodeURIComponent(pm.machine_tag)+"&limit=1"});
    if(!machineRows[0]||machineRows[0].unite!==pm.unite||!machineInDepartment(req.user,machineRows[0]))
      return res.status(403).json({error:"Machine PM hors de votre département."});
    const startText = String(req.body.date_debut || "").replace("T", " ").slice(0,16);
    const endText = String(req.body.date_fin || "").replace("T", " ").slice(0,16);
    const start = new Date(startText.replace(" ","T")), end = new Date(endText.replace(" ","T"));
    if (!startText || !endText || !Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end < start) {
      return res.status(400).json({ error: "Les dates de début et de fin sont invalides" });
    }
    const technician = String(req.body.technicien || "").trim();
    if (!technician) return res.status(400).json({ error: "Technicien obligatoire" });
    if (isAdmin(req.user)) {
      const staff = await supabaseRequest("effectif",{query:"?select=nom,prenom,actif&actif=eq.true"});
      if (!staff.some(row => [row.nom,row.prenom].filter(Boolean).join(" ").trim() === technician))
        return res.status(400).json({error:"Technicien sélectionné introuvable ou inactif."});
    } else if (isLead(req.user)) {
      const staff = await remoteEffectifWithUnits(req.user);
      const matches = staff.filter(row => [row.nom,row.prenom].filter(Boolean).join(" ").trim() === technician && (row.units || []).includes(pm.unite));
      if (matches.length !== 1) return res.status(403).json({error:"Le technicien doit appartenir à votre équipe dans cette localisation."});
    } else if (technician !== [req.user.nom,req.user.prenom].filter(Boolean).join(" ").trim()) {
      return res.status(403).json({error:"Vous pouvez uniquement sélectionner votre propre compte."});
    }
    const now = localTimestamp();
    const payload = {
      uuid: crypto.randomUUID(), id_pm_prog: pm.id, machine_tag: pm.machine_tag,
      machine_designation: pm.machine_designation || "", unite: pm.unite, date_prevue: pm.date_prevue,
      date_debut: startText, date_fin: endText, downtime: Math.max(0, Math.round((end-start)/60000)),
      technicien: technician, ponctualite: pmPunctuality(pm, endText) || "À l'heure", commentaire: req.body.commentaire || "",
      statut: "Réalisée", date_creation: now, source: "web"
    };
    // Le statut change d'abord, et seulement si la PM est encore planifiée : un double clic ne crée plus deux réalisations.
    const claimed = await supabaseRequest("pm_programmees", { method: "PATCH", query: `?id=eq.${encodeURIComponent(pm.id)}&statut=eq.${encodeURIComponent("Planifiée")}&select=id`, prefer: "return=representation", body: { statut: "Réalisée", date_modification: now, validation_requise: true } });
    if (!claimed?.length) return res.status(409).json({ error: "Cette PM vient déjà d'être réalisée. Actualisez la page." });
    let realized;
    try { realized = await supabaseRequest("pm_realisees", { method: "POST", query: "?select=*", prefer: "return=representation", body: [payload] }); }
    catch (error) {
      await supabaseRequest("pm_programmees", { method: "PATCH", query: `?id=eq.${encodeURIComponent(pm.id)}`, prefer: "return=minimal", body: { statut: "Planifiée", date_modification: pm.date_modification || null, validation_requise: Boolean(pm.validation_requise) } }).catch(()=>{});
      throw error;
    }
    const usedParts=(Array.isArray(req.body.pieces)?req.body.pieces:[]).filter(part=>String(part.nom_piece||"").trim()).slice(0,50);
    let piecesWarning="";
    if(usedParts.length){
      try{
        await machineParts.recordHistory(usedParts.map(part=>({
          source:"PM",pm_realisee_id:realized?.[0]?.id||null,pm_programmee_id:pm.id,piece_id:part.piece_id?Number(part.piece_id)||null:null,
          machine:pm.machine_tag,wo:null,reference:String(part.reference_piece||"").trim().slice(0,120)||null,
          nom:String(part.nom_piece).trim().slice(0,300),quantite:Math.max(1,Math.round(Number(part.quantite)||1)),
          date_utilisation:endText.slice(0,10),technicien:technician,commentaire:null,cree_par:technician
        })));
      }catch(error){piecesWarning="PM enregistrée, mais les pièces n'ont pas pu être historisées : "+error.message;}
    }
    let stockBons=[];
    try{stockBons=await stock.requestForPM(req.user,pm,req.body.stock_conso);}
    catch(error){piecesWarning=(piecesWarning?piecesWarning+" ":"")+"PM enregistrée, mais la demande de pièces du stock a échoué : "+error.message;}
    await notifications.sweep({force:true,only:["pm"]}).catch(()=>{});
    return res.status(201).json({...(realized?.[0] || payload),...(stockBons.length?{bons:stockBons.map(b=>b.numero)}:{}),...(piecesWarning?{avertissement:piecesWarning}:{})});
  } catch (error) { return res.status(502).json({ error: `Réalisation PM Supabase impossible: ${error.message}` }); }
});



// Modification d'une PM planifiée (date, fréquence, tolérance, responsable, service, commentaire, machine).
// Réservé aux administrateurs (demande de Merouane, 16 déc 2026).
app.put("/api/pm/:id", requireAuth, async (req, res) => {
  if (!isAdmin(req.user)) return res.status(403).json({ error: "Modification réservée aux administrateurs." });
  try {
    const found = await supabaseRequest("pm_programmees", { query: `?select=*&id=eq.${encodeURIComponent(req.params.id)}&limit=1` });
    const pm = found[0];
    if (!pm) return res.status(404).json({ error: "PM introuvable" });
    const admin = isAdmin(req.user);
    const allowed = pmLocationsForUser(req.user,await allowedUnitsForUser(req.user));
    if (!admin) {
      if (String(pm.statut||"").trim() !== "Planifiée") return res.status(400).json({ error: "Seule une PM encore planifiée peut être modifiée." });
      if (!allowed.includes(pm.unite) || !pmInDepartment(req.user,pm)) return res.status(403).json({ error: "PM hors de votre périmètre." });
    }
    const unit = String(req.body.unite ?? pm.unite ?? "");
    const tag = String(req.body.machine_tag ?? pm.machine_tag ?? "");
    if (!admin && !allowed.includes(unit)) return res.status(403).json({ error: "Localisation non autorisée" });
    let designation = pm.machine_designation || "";
    if (tag !== pm.machine_tag || unit !== pm.unite) {
      const machines = await supabaseRequest("machines", { query: `?select=tag,designation,unite,departement&tag=eq.${encodeURIComponent(tag)}&actif=eq.1&limit=1` });
      const machine = machines[0];
      if (!machine || machine.unite !== unit || !machineInDepartment(req.user,machine)) return res.status(403).json({ error: "Machine ou département non autorisé" });
      designation = machine.designation || "";
    }
    const date = String(req.body.date_prevue ?? pm.date_prevue ?? "");
    const match = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const frequence = String(req.body.frequence ?? pm.frequence ?? "").trim();
    if (!match || !frequence) return res.status(400).json({ error: "Date et fréquence obligatoires" });
    const sameDay = await supabaseRequest("pm_programmees", { query: `?select=id,frequence&machine_tag=eq.${encodeURIComponent(tag)}&date_prevue=eq.${date}&id=neq.${pm.id}` });
    if (sameDay.some(row => samePmFrequency(row.frequence, frequence))) return res.status(409).json({ error: "Une autre PM existe déjà pour cette machine, cette date et cette fréquence" });
    const service = admin ? String(req.body.service_intervenant ?? pm.service_intervenant ?? "").trim() : String(pm.service_intervenant || "").trim();
    if (!service) return res.status(400).json({ error: "Service intervenant obligatoire" });
    let responsable = String(pm.responsable || "").trim();
    if (req.body.responsable !== undefined && normPerson(req.body.responsable) !== normPerson(responsable)) {
      const leads=await pmResponsables(await supabaseRequest("effectif",{query:"?select=id,nom,prenom,service,actif,role,fonction,date_depart&actif=eq.true"}));
      const chosen=leads.find(row=>normPerson(row.name)===normPerson(req.body.responsable)&&validatorAllowed(row,service));
      if (!chosen) return res.status(400).json({ error: "Responsable de validation obligatoire (superviseur ou admin actif)." });
      responsable = chosen.name;
    }
    if (!responsable) return res.status(400).json({ error: "Responsable de validation obligatoire (superviseur ou admin actif)." });
    const months = ["Janvier","Février","Mars","Avril","Mai","Juin","Juillet","Août","Septembre","Octobre","Novembre","Décembre"];
    const tolerance = Number(req.body.tolerance_jours ?? pm.tolerance_jours ?? 7);
    const body = {
      machine_tag: tag, machine_designation: designation, unite: unit, frequence,
      tolerance_jours: Number.isFinite(tolerance) && tolerance >= 0 ? Math.round(tolerance) : 7,
      date_prevue: date, mois: months[Number(match[2])-1] || "", annee: Number(match[1]),
      responsable, service_intervenant: service,
      commentaire: String(req.body.commentaire ?? pm.commentaire ?? ""),
      date_modification: localTimestamp()
    };
    const updated = await supabaseRequest("pm_programmees", { method: "PATCH", query: `?id=eq.${pm.id}&select=*`, prefer: "return=representation", body });
    if (!updated?.length) return res.status(404).json({ error: "PM introuvable" });
    return res.json(updated[0]);
  } catch (error) { return res.status(502).json({ error: `Modification PM impossible : ${error.message}` }); }
});

// Réalisation d'une PM : lecture, modification et suppression.
async function pmRealizationFor(user,id){
  const found = await supabaseRequest("pm_programmees", { query: `?select=*&id=eq.${encodeURIComponent(id)}&limit=1` });
  const pm = found[0];
  if (!pm) return { error: [404,"PM introuvable"] };
  if (!isAdmin(user)) {
    const allowed = pmLocationsForUser(user,await allowedUnitsForUser(user));
    if (!allowed.includes(pm.unite) || !pmInDepartment(user,pm)) return { error: [403,"PM hors de votre périmètre."] };
  }
  const rows = await supabaseRequest("pm_realisees", { query: `?select=*&id_pm_prog=eq.${pm.id}&order=date_fin.desc,id.desc` });
  return { pm, rows: rows || [], last: rows?.[0] || null };
}
// Modification d'une réalisation : réservée aux administrateurs (demande de Merouane, 16 déc 2026).
const canEditRealization=user=>isAdmin(user);

app.put("/api/pm/:id/realisation", requireAuth, async (req, res) => {
  if (!isAdmin(req.user)) return res.status(403).json({ error: "Modification réservée aux administrateurs." });
  try {
    const { pm, last, error } = await pmRealizationFor(req.user, req.params.id);
    if (error) return res.status(error[0]).json({ error: error[1] });
    if (!last) return res.status(404).json({ error: "Aucune réalisation enregistrée pour cette PM." });
    if (!canEditRealization(req.user)) return res.status(403).json({ error: "Modification réservée aux administrateurs." });
    const startText = String(req.body.date_debut ?? last.date_debut ?? "").replace("T", " ").slice(0,16);
    const endText = String(req.body.date_fin ?? last.date_fin ?? "").replace("T", " ").slice(0,16);
    const start = new Date(startText.replace(" ","T")), end = new Date(endText.replace(" ","T"));
    if (!startText || !endText || !Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end < start)
      return res.status(400).json({ error: "Les dates de début et de fin sont invalides" });
    const technician = isAdmin(req.user) ? String(req.body.technicien ?? last.technicien ?? "").trim() : String(last.technicien || "").trim();
    if (!technician) return res.status(400).json({ error: "Technicien obligatoire" });
    const body = { date_debut: startText, date_fin: endText, downtime: Math.max(0, Math.round((end-start)/60000)),
      ponctualite: pmPunctuality(pm, endText) || last.ponctualite,
      technicien: technician, commentaire: String(req.body.commentaire ?? last.commentaire ?? ""), date_modification: localTimestamp() };
    const updated = await supabaseRequest("pm_realisees", { method: "PATCH", query: `?id=eq.${last.id}&select=*`, prefer: "return=representation", body });
    await supabaseRequest("pm_programmees", { method: "PATCH", query: `?id=eq.${pm.id}`, prefer: "return=minimal", body: { date_modification: localTimestamp() } }).catch(()=>{});
    return res.json(updated?.[0] || { ...last, ...body });
  } catch (error) { return res.status(502).json({ error: `Modification de la réalisation impossible : ${error.message}` }); }
});

// Suppression de la réalisation (admins) : la PM redevient « Planifiée » et sa validation est effacée.
// Les pièces hors stock saisies avec la réalisation sont retirées de l'historique.
// Les sorties de stock déjà passées ne sont PAS annulées (mouvements tracés) : faire un retour en stock si besoin.
app.post("/api/pm/:id/realisation/supprimer", requireAuth, async (req, res) => {
  if (!isAdmin(req.user)) return res.status(403).json({ error: "Suppression réservée aux administrateurs." });
  try {
    const { pm, rows, error } = await pmRealizationFor(req.user, req.params.id);
    if (error) return res.status(error[0]).json({ error: error[1] });
    if (!rows.length && String(pm.statut||"").trim() !== "Réalisée") return res.status(404).json({ error: "Aucune réalisation enregistrée pour cette PM." });
    const ids = rows.map(r => Number(r.id)).filter(Boolean);
    if (ids.length) {
      const list = "in.(" + ids.join(",") + ")";
      // Les lignes issues d'une sortie de stock restent dans l'historique (le mouvement de stock existe toujours) :
      // elles sont détachées de la réalisation avant suppression (la clé étrangère est en ON DELETE CASCADE).
      await supabaseRequest(HISTORY_TABLE,{method:"PATCH",query:"?pm_realisee_id="+list+"&commentaire=eq."+encodeURIComponent("Sortie stock PM"),prefer:"return=minimal",body:{pm_realisee_id:null}});
      await supabaseRequest("pm_realisees",{method:"DELETE",query:"?id="+list});
    }
    const updated = await supabaseRequest("pm_programmees", { method: "PATCH", query: `?id=eq.${pm.id}&select=*`, prefer: "return=representation",
      body: { statut: "Planifiée", validation_requise: false, valide_par: null, date_validation: null, date_modification: localTimestamp() } });
    await notifications.sweep({force:true,only:["pm"]}).catch(()=>{});
    return res.json({ ok: true, supprimees: ids.length, pm: updated?.[0] || null });
  } catch (error) { return res.status(502).json({ error: `Suppression de la réalisation impossible : ${error.message}` }); }
});

// Suppression de PM (admins uniquement) : la réalisation et les pièces saisies
// avec la PM sont supprimées avec elle ; le référentiel machine est conservé.
app.post("/api/pm/supprimer", requireAuth, async (req, res) => {
  if(!isAdmin(req.user))return res.status(403).json({error:"Suppression réservée aux administrateurs."});
  const ids=[...new Set((Array.isArray(req.body?.ids)?req.body.ids:[]).map(Number).filter(id=>Number.isInteger(id)&&id>0))];
  if(!ids.length)return res.status(400).json({error:"Aucune PM sélectionnée."});
  if(ids.length>500)return res.status(400).json({error:"500 PM maximum par suppression."});
  try{
    const list="in.("+ids.join(",")+")";
    // Les réservations de kit des PM supprimées retournent au stock disponible.
    await stock.releaseForPM(req.user,ids).catch(()=>{});
    await supabaseRequest(HISTORY_TABLE,{method:"DELETE",query:"?pm_programmee_id="+list});
    const deleted=await supabaseRequest("pm_programmees",{method:"DELETE",query:"?id="+list+"&select=id",prefer:"return=representation"});
    return res.json({ok:true,supprimees:Array.isArray(deleted)?deleted.length:ids.length});
  }catch(e){return res.status(502).json({error:"Suppression impossible : "+e.message});}
});

// Validation d'une PM réalisée par son responsable (ou un admin).
app.post("/api/pm/:id/valider", requireAuth, requireModule("pm"), async (req, res) => {
  try {
    const found = await supabaseRequest("pm_programmees", { query: `?select=*&id=eq.${encodeURIComponent(req.params.id)}&limit=1` });
    const pm = found[0];
    if (!pm) return res.status(404).json({ error: "PM introuvable" });
    if (pm.date_validation) return res.status(409).json({ error: "Cette PM est déjà validée." });
    const lastRealization = await supabaseRequest("pm_realisees", { query: `?select=date_fin&id_pm_prog=eq.${encodeURIComponent(pm.id)}&order=date_fin.desc&limit=1` });
    pm.realisation_date = String(lastRealization?.[0]?.date_fin || "").slice(0,10);
    if (!pmNeedsValidation(pm)) return res.status(400).json({ error: "Cette PM n'est pas en attente de validation (réalisée avant décembre 2026 : considérée comme validée)." });
    if (!canValidatePM(req.user, pm)) return res.status(403).json({ error: "Seul le responsable de la PM ou un administrateur peut la valider." });
    const updated = await supabaseRequest("pm_programmees", { method: "PATCH", query: `?id=eq.${encodeURIComponent(pm.id)}&date_validation=is.null&select=id,valide_par,date_validation`, prefer: "return=representation",
      body: { valide_par: userFullName(req.user), date_validation: localTimestamp(), date_modification: localTimestamp() } });
    if (!updated?.length) return res.status(409).json({ error: "Cette PM est déjà validée." });
    return res.json(updated[0]);
  } catch (error) { return res.status(502).json({ error: `Validation PM impossible : ${error.message}` }); }
});

// Activation explicite des comptes existants sans identifiants.
// Les comptes déjà protégés ne sont jamais réinitialisés automatiquement.
app.post("/api/users/:id/activate-login",requireAuth,requireModule("parametres"),async(req,res)=>{
 try{
  const id=String(req.params.id||"").trim();
  if(!id)return res.status(400).json({error:"Identifiant manquant."});
  const rows=await supabaseRequest("effectif",{
   query:"?select=id,matricule,nom,prenom,username,password_hash,role,actif&id=eq."+encodeURIComponent(id)+"&limit=1"
  });
  const account=rows[0];
  if(!account)return res.status(404).json({error:"Collaborateur introuvable."});
  if(!account.matricule||!account.nom||!account.prenom)
   return res.status(400).json({error:"Matricule, nom et prénom obligatoires."});
  if(account.username&&account.password_hash)
   return res.status(409).json({error:"Ce compte possède déjà des identifiants : aucune modification effectuée."});
  const username=account.username||
   await availableUsername(account.nom,account.prenom,account.matricule,supabaseRequest);
  const patch={
   username,
   ...(!account.password_hash?{password_hash:await hashPassword(account.matricule,10)}:{}),
   updated_at:new Date().toISOString()
  };
  const updated=await supabaseRequest("effectif",{method:"PATCH",
    query:"?id=eq."+encodeURIComponent(id)+"&select=id,username,matricule,actif",
    prefer:"return=representation",body:patch});
  if(!updated?.length)throw new Error("Activation non confirmée.");
  return res.json({ok:true,username,actif:updated[0].actif,requiresPasswordChange:true});
 }catch(e){return res.status(502).json({error:"Activation du compte impossible : "+e.message});}
});

app.put("/api/users/:id/password", requireAuth, requireModule("parametres"), async (req, res) => {
  const password = String(req.body.password || "");
  try {
    const account = (await supabaseRequest("effectif", { query: `?select=matricule,username&id=eq.${encodeURIComponent(req.params.id)}&limit=1` }))[0];
    if (!account) return res.status(404).json({ error: "Collaborateur introuvable." });
    // Le matricule reste accepté : il force le changement de mot de passe à la connexion suivante.
    if (password !== String(account.matricule || "") && (password.length < 10 || password.length > 128))
      return res.status(400).json({ error: "Mot de passe trop court : 10 caractères minimum, ou le matricule pour le réinitialiser." });
    const updated = await supabaseRequest("effectif", {
      method: "PATCH",
      query: `?id=eq.${encodeURIComponent(req.params.id)}`,
      prefer: "return=minimal",
      body: { password_hash: await hashPassword(password, 10), updated_at: new Date().toISOString() }
    });
    await loginGuard.unlock(account.username);
    return res.json({ ok: true });
  } catch (error) {
    return res.status(502).json({ error: `Mise à jour du mot de passe impossible: ${error.message}` });
  }
});

app.put("/api/users/:id/role", requireAuth, requireModule("parametres"), async (req, res) => {
  const role = String(req.body.role || "");
  if (!["admin", "superviseur", "technicien", "magasinier"].includes(role)) return res.status(400).json({ error: "Rôle invalide" });
  try {
    const current = await supabaseRequest("effectif", {
      query: `?select=fonction&id=eq.${encodeURIComponent(req.params.id)}&limit=1`
    });
    if (!current.length) return res.status(404).json({ error: "Employé introuvable" });
    const fonction = role === "superviseur" ? "Superviseur" : role === "magasinier" ? "Magasinier" :
      role === "admin" && current[0].fonction ? current[0].fonction : "Technicien";
    await supabaseRequest("effectif", {
      method: "PATCH",
      query: `?id=eq.${encodeURIComponent(req.params.id)}`,
      prefer: "return=minimal",
      body: { role, fonction, updated_at: new Date().toISOString() }
    });
    return res.json({ ok: true });
  } catch (error) {
    return res.status(502).json({ error: `Mise à jour du rôle impossible: ${error.message}` });
  }
});

app.get("/api/effectif/context", requireAuth, requireModule("effectif"), (req,res,next)=>isAdmin(req.user)?next():res.status(403).json({error:"Référentiel RH réservé à l’administrateur."}), async (req, res) => {
  try {
    const [machines, employees, references] = await Promise.all([
      Promise.all([supabaseRequest("machines", { query: "?select=unite&actif=eq.1" }),
                   supabaseRequest("effectif_unites", { query: "?select=unite" })]).then(parts=>parts.flat()),
      supabaseRequest("effectif", { query: "?select=service,fonction&actif=eq.true" }),
      desktopSettings.list()
    ]);
    const scoped=isAdmin(req.user)?employees:employees.filter(row=>sameDepartment(req.user,row.service));
    res.json({
      units: isAdmin(req.user)?[...new Set([...machines.map(row => row.unite),...references.filter(r=>r.type_liste==="unite"&&r.actif).map(r=>r.valeur),...LOCALISATION_CODES.map(r=>r.code),"SG01","SG02"].filter(Boolean))].sort():await allowedUnitsForUser(req.user),
      services: [...new Set([...(!isAdmin(req.user)?[]:references.filter(r=>r.type_liste==="service"&&r.actif).map(r=>r.valeur)),...scoped.map(row => row.service)].filter(Boolean))].sort(),
      functions: [...new Set([...(!isAdmin(req.user)?[]:references.filter(r=>r.type_liste==="fonction"&&r.actif).map(r=>r.valeur)),...scoped.map(row => row.fonction)].filter(Boolean))].sort()
    });
  } catch (error) {
    res.status(502).json({ error: `Chargement du référentiel Supabase impossible: ${error.message}` });
  }
});

async function syncEffectifToSupabase(employee) {
  const payload = {
    matricule: employee.matricule,
    nom: employee.nom || "",
    prenom: employee.prenom || "",
    service: employee.service || "",
    fonction: employee.fonction || "",
    role: employee.is_admin ? "admin" : "technicien",
    actif: Boolean(employee.actif),
    date_recrutement: employee.date_recrutement || null,
    date_depart: employee.date_depart || null,
    site: employee.site || null,
    initiale: employee.initiale || null,
    type_contrat: employee.type_contrat || null,
    date_fin_contrat: employee.date_fin_contrat || null,
    toutes_unites: Boolean(employee.toutes_unites)
  };
  const existing = await supabaseRequest("effectif", {
    query: `?select=id&matricule=eq.${encodeURIComponent(employee.matricule)}`
  });
  let effectifId;
  if (existing.length) {
    effectifId = existing[0].id;
    await supabaseRequest("effectif", {
      method: "PATCH",
      query: `?id=eq.${encodeURIComponent(effectifId)}`,
      prefer: "return=minimal",
      body: payload
    });
  } else {
    const created = await supabaseRequest("effectif", {
      method: "POST",
      prefer: "return=representation",
      body: [payload]
    });
    effectifId = created?.[0]?.id;
  }
  if (!effectifId) return null;

  await supabaseRequest("effectif_unites", {
    method: "DELETE",
    query: `?effectif_id=eq.${encodeURIComponent(effectifId)}`
  });
  const units = employee.toutes_unites
    ? []
    : dbAll("SELECT unite FROM technicien_unites WHERE id_technicien=?", [employee.id]).map(row => row.unite);
  if (units.length) {
    await supabaseRequest("effectif_unites", {
      method: "POST",
      prefer: "return=minimal",
      body: units.map(unite => ({ effectif_id: effectifId, unite }))
    });
  }
  return effectifId;
}


const EF_SITES = ["Site 01", "Site 02"];
const EF_BOTH = "Site 01; Site 02";
const efSiteUnit = localisationSite;
function effectifRHPayload(body) {
  const units = body.toutes_unites ? [] : [...new Set((Array.isArray(body.units) ? body.units : []).map(x => String(x).trim()).filter(Boolean))];
  const affected = body.toutes_unites || body.is_admin ? EF_SITES : EF_SITES.filter(s => units.some(u => efSiteUnit(u) === s));
  const derived = affected.join("; ");
  const requested = String(body.site || "").trim();
  if (requested && ![...EF_SITES, EF_BOTH].includes(requested)) throw new Error("Site invalide.");
  if (derived && requested && derived !== requested) throw new Error("Le site ne correspond pas aux localisations affectées.");
  const type = String(body.type_contrat || "").trim().toUpperCase() || null;
  const start = String(body.date_debut_contrat || "").trim() || null;
  const end = String(body.date_fin_contrat || "").trim() || null;
  const dateValid = d => d && /^\d{4}-\d{2}-\d{2}$/.test(d) &&
    !Number.isNaN(new Date(d+"T12:00:00Z").valueOf()) &&
    new Date(d+"T12:00:00Z").toISOString().slice(0,10) === d;
  if (type && !["CDI","CDD","APPRENTISSAGE","AUTRE"].includes(type))
    throw new Error("Type de contrat invalide.");
  if (start && !dateValid(start)) throw new Error("Début de contrat invalide (AAAA-MM-JJ).");
  if (end && !dateValid(end)) throw new Error("Fin de contrat invalide (AAAA-MM-JJ).");
  if (type === "CDD" && !end) throw new Error("Date de fin du CDD obligatoire.");
  if (type === "CDI" && end) throw new Error("Un CDI ne peut pas avoir de date de fin.");
  if (start && end && end < start) throw new Error("Date de fin antérieure au début du contrat.");
  if (end && body.date_recrutement && end < String(body.date_recrutement).slice(0,10))
    throw new Error("Date de fin antérieure au recrutement.");
  return { units, rh: { site: derived || requested || null,
    initiale: String(body.initiale || "").trim() || null,
    type_contrat: type, date_debut_contrat: start, date_fin_contrat: end,
    commentaire_depart: String(body.commentaire_depart || "").trim().slice(0,2000) || null } };
}

app.post("/api/effectif", requireAuth, requirePermission("effectif","create"), (req,res,next)=>isAdmin(req.user)?next():res.status(403).json({error:"Gestion RH réservée à l’administrateur."}), async (req, res) => {
  const matricule = String(req.body.matricule || "").trim();
  const nom = String(req.body.nom || "").trim();
  const prenom = String(req.body.prenom || "").trim();
  const service = String(req.body.service || "").trim();
  const fonction = String(req.body.fonction || "").trim();
  if (!matricule || !nom || !service || !fonction) {
    return res.status(400).json({ error: "Matricule, nom, service et fonction sont obligatoires" });
  }
  try {
    if(!isAdmin(req.user)&&(!sameDepartment(req.user,service)||req.body.is_admin||req.body.toutes_unites))
      return res.status(403).json({error:"Création RH limitée à votre département, sans privilèges administrateur."});
    if(!isAdmin(req.user)){
      const allowed=await allowedUnitsForUser(req.user);
      if(!Array.isArray(req.body.units)||req.body.units.some(u=>!allowed.includes(u)))
        return res.status(403).json({error:"Localisations RH non autorisées."});
    }
    const duplicate = await supabaseRequest("effectif", {
      query: `?select=id&matricule=eq.${encodeURIComponent(matricule)}&limit=1`
    });
    if (duplicate.length) return res.status(409).json({ error: "Ce matricule existe déjà" });

    const username=await availableUsername(nom,prenom,matricule,supabaseRequest);

    const role = req.body.is_admin ? "admin" :
      (/superviseur|supervisor/i.test(fonction) ? "superviseur" : /magasinier|storekeeper/i.test(fonction) ? "magasinier" : "technicien");
    const { rh, units } = effectifRHPayload(req.body);
    const payload = {
      matricule, nom, prenom, service, fonction, role, ...rh,
      ...(Object.prototype.hasOwnProperty.call(req.body,"telephone")?{telephone:String(req.body.telephone||"").trim()||null}:{}),
      ...(Object.prototype.hasOwnProperty.call(req.body,"email")?{email:String(req.body.email||"").trim()||null}:{}),
      actif: isAdmin(req.user)?req.body.actif !== false:false,
      date_recrutement: req.body.date_recrutement || null,
      date_depart: req.body.date_depart || null,
      toutes_unites: Boolean(req.body.toutes_unites),
      ...(isAdmin(req.user)&&Object.prototype.hasOwnProperty.call(req.body,"masquer_effectif")?{masquer_effectif:Boolean(req.body.masquer_effectif)}:{}),
      username,
      password_hash: await hashPassword(matricule, 10)
    };
    const created = await supabaseRequest("effectif", {
      method: "POST", prefer: "return=representation", body: [payload]
    });
    const employee = created?.[0];
    if (!employee?.id) throw new Error("Supabase n'a pas retourné l'identifiant du nouvel employé");

    if (units.length) {
      await supabaseRequest("effectif_unites", {
        method: "POST", prefer: "return=minimal",
        body: units.map(unite => ({ effectif_id: employee.id, unite }))
      });
    }
    const {password_hash,...safeEmployee}=employee;
    return res.status(201).json({ ...safeEmployee, is_admin: role === "admin", units });
  } catch (error) {
    return res.status(502).json({ error: `Création Supabase impossible: ${error.message}` });
  }
});

// La suppression RH est une opération administrative explicite.
// Les liens historiques/FK Supabase empêchent toute suppression dangereuse.
app.delete("/api/effectif/:id", requireAuth, (req,res,next)=>
  isAdmin(req.user)?next():res.status(403).json({error:"Suppression RH réservée aux administrateurs."}),
  async (req,res)=>{
    const id=String(req.params.id||"").trim();
    if(!id)return res.status(400).json({error:"Identifiant manquant."});
    if(id===String(req.user.supabase_id||req.user.id))
      return res.status(403).json({error:"Vous ne pouvez pas supprimer votre propre compte."});
    try{
      const rows=await supabaseRequest("effectif",{
        query:"?select=id,role,actif,username&id=eq."+encodeURIComponent(id)+"&limit=1"
      });
      const employee=rows?.[0];
      if(!employee)return res.status(404).json({error:"Collaborateur introuvable."});
      if(employee.role==="admin")return res.status(409).json({error:"Compte administrateur protégé : modifier son rôle séparément."});
      if(employee.actif||employee.username)
        return res.status(409).json({error:"Désactiver le compte et retirer ses accès avant toute suppression définitive."});
      const linked=await supabaseRequest("effectif_unites",{
        query:"?select=unite&effectif_id=eq."+encodeURIComponent(id)
      });
      if(linked?.length)return res.status(409).json({error:"Retirer les affectations de localisation avant suppression."});
      await supabaseRequest("effectif",{method:"DELETE",query:"?id=eq."+encodeURIComponent(id),prefer:"return=minimal"});
      return res.json({ok:true});
    }catch(error){return res.status(409).json({error:"Suppression impossible : ce collaborateur est peut-être lié à des historiques. "+error.message});}
  });

app.put("/api/effectif/:id", requireAuth, requirePermission("effectif","edit"), (req,res,next)=>isAdmin(req.user)?next():res.status(403).json({error:"Gestion RH réservée à l’administrateur."}), async (req, res) => {
  const id = String(req.params.id || "");
  const matricule = String(req.body.matricule || "").trim();
  const nom = String(req.body.nom || "").trim();
  const prenom = String(req.body.prenom || "").trim();
  const service = String(req.body.service || "").trim();
  const fonction = String(req.body.fonction || "").trim();
  if (!id || !matricule || !nom || !service || !fonction) {
    return res.status(400).json({ error: "Matricule, nom, service et fonction sont obligatoires" });
  }
  try {
    if(!isAdmin(req.user)){
      // RH déléguée : seules les coordonnées sont modifiables ; jamais le rôle, les sites ni les comptes.
      const existing=await supabaseRequest("effectif",{query:"?select=id,role,service&id=eq."+encodeURIComponent(id)+"&limit=1"});
      if(!existing[0]||existing[0].role==="admin"||!sameDepartment(req.user,existing[0].service))
        return res.status(403).json({error:"Collaborateur hors département ou compte protégé."});
      const payload={initiale:String(req.body.initiale||"").trim()||null,
        telephone:String(req.body.telephone||"").trim()||null,
        email:String(req.body.email||"").trim()||null,updated_at:new Date().toISOString()};
      const updated=await supabaseRequest("effectif",{method:"PATCH",query:"?id=eq."+encodeURIComponent(id)+"&select=*",prefer:"return=representation",body:payload});
      const {password_hash,...safe}=updated?.[0]||{};
      return res.json(safe);
    }
    const duplicate = await supabaseRequest("effectif", {
      query: `?select=id&matricule=eq.${encodeURIComponent(matricule)}&id=neq.${encodeURIComponent(id)}&limit=1`
    });
    if (duplicate.length) return res.status(409).json({ error: "Ce matricule existe déjà" });
    // Un magasinier qui garde son poste de technicien ne perd pas son rôle à l'enregistrement de sa fiche.
    const [before] = await supabaseRequest("effectif", { query: `?select=role&id=eq.${encodeURIComponent(id)}&limit=1` });
    const role = req.body.is_admin ? "admin" :
      (/superviseur|supervisor/i.test(fonction) ? "superviseur" : /magasinier|storekeeper/i.test(fonction) || before?.role === "magasinier" ? "magasinier" : "technicien");
    const { rh, units } = effectifRHPayload(req.body);
    const payload = {
      matricule, nom, prenom, service, fonction, role, ...rh,
      ...(Object.prototype.hasOwnProperty.call(req.body,"telephone")?{telephone:String(req.body.telephone||"").trim()||null}:{}),
      ...(Object.prototype.hasOwnProperty.call(req.body,"email")?{email:String(req.body.email||"").trim()||null}:{}),
      actif: req.body.actif !== false,
      date_recrutement: req.body.date_recrutement || null,
      date_depart: req.body.date_depart || null,
      toutes_unites: Boolean(req.body.toutes_unites),
      ...(Object.prototype.hasOwnProperty.call(req.body,"masquer_effectif")?{masquer_effectif:Boolean(req.body.masquer_effectif)}:{}),
      updated_at: new Date().toISOString()
    };
    const updated = await supabaseRequest("effectif", {
      method: "PATCH", query: `?id=eq.${encodeURIComponent(id)}&select=*`,
      prefer: "return=representation", body: payload
    });
    if (!updated?.length) return res.status(404).json({ error: "Employé introuvable" });

    await supabaseRequest("effectif_unites", {
      method: "DELETE", query: `?effectif_id=eq.${encodeURIComponent(id)}`
    });
    if (units.length) {
      await supabaseRequest("effectif_unites", {
        method: "POST", prefer: "return=minimal",
        body: units.map(unite => ({ effectif_id: id, unite }))
      });
    }
    return res.json({ ...updated[0], is_admin: role === "admin", units });
  } catch (error) {
    return res.status(502).json({ error: `Modification Supabase impossible: ${error.message}` });
  }
});

app.post("/api/pannes", requireAuth, requirePermission("saisie","create"), async (req, res) => {
  try {
    const body = { ...req.body };
    const required = ["wo","date_panne","unite","machine","area","probleme","commentaire","statut"];
    const missing = required.filter(key => String(body[key] ?? "").trim() === "");
    if (missing.length) return res.status(400).json({ error: `Champs obligatoires manquants : ${missing.join(", ")}` });
    const allowed = await allowedUnitsForUser(req.user);
    if (!allowed.includes(body.unite)) return res.status(403).json({ error: "Localisation non autorisée" });
    const machineRows = await supabaseRequest("machines", { query: `?select=tag,unite,zone,departement&tag=eq.${encodeURIComponent(body.machine)}&limit=1` });
    const machine = machineRows[0];
    if (!machine || machine.unite !== body.unite || !machineInDepartment(req.user,machine)) return res.status(403).json({ error: "Machine ou département non autorisé" });
    const duplicate = await supabaseRequest("pannes", { query: `?select=id&wo=eq.${encodeURIComponent(String(body.wo).trim())}&limit=1` });
    if (duplicate.length) return res.status(409).json({ error: "Ce numéro WO existe déjà" });
    const split = value => {
      const text = String(value || "").trim().replace("T", " ");
      const match = text.match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2})(?::\d{2})?)?/);
      return match ? { date: match[1], time: match[2] || "" } : { date: text.slice(0,10), time: "" };
    };
    const panneDate = split(body.date_panne);
    const dateStart = split(body.date_debut), dateEnd = split(body.date_fin);
    const monthNames = ["Janvier","Février","Mars","Avril","Mai","Juin","Juillet","Août","Septembre","Octobre","Novembre","Décembre"];
    const startDate = dateStart.date && dateStart.time ? `${dateStart.date} ${dateStart.time}` : String(body.date_debut || "");
    const endDate = dateEnd.date && dateEnd.time ? `${dateEnd.date} ${dateEnd.time}` : String(body.date_fin || "");
    const selectedParts = Array.isArray(body.pieces) ? body.pieces.filter(piece => String(piece.nom_piece || "").trim()) : [];
    const payload = {
      uuid: crypto.randomUUID(), wo: String(body.wo).trim(), date_panne: panneDate.date,
      heure_panne: body.heure_panne || panneDate.time || null,
      date_debut: startDate || null, date_fin: endDate || null, unite: body.unite,
      cree_par_effectif_id:req.user.supabase_id||null,
      machine: body.machine, probleme: body.probleme, area: String(body.area || machine.zone || "").trim(),
      service: req.user.role === "admin" ? body.service : (req.user.service || ""),
      mois: monthNames[Number(panneDate.date.slice(5,7))-1] || "",
      technicien: req.user.role === "admin" ? body.technicien : [req.user.nom,req.user.prenom].filter(Boolean).join(" "),
      downtime: Number(body.downtime || 0), statut: canonicalPanneStatus(body.statut),
      commentaire: body.commentaire,
      pieces_consommees: selectedParts.map(piece => `${piece.reference_piece ? piece.reference_piece+" — " : ""}${piece.nom_piece} (x${Math.max(1,Number(piece.quantite||1))})`).join("; ") || null,
      date_creation: localTimestamp(), source: "web"
    };
    if (!payload.heure_panne || !payload.date_debut || !payload.date_fin || !payload.service || !payload.technicien) {
      return res.status(400).json({ error: "Date/heure, début, fin, service et technicien sont obligatoires" });
    }
    if (endsBeforeStart(payload.date_debut, payload.date_fin)) return res.status(400).json({ error: "La fin de l'intervention est avant le début. Corrigez les dates." });
    const createdRows = await supabaseRequest("pannes", { method: "POST", query: "?select=*", prefer: "return=representation", body: [payload] });
    const created = createdRows?.[0];
    if (!created) throw new Error("La panne a été envoyée mais Supabase n'a retourné aucun enregistrement");
    if (selectedParts.length) {
      const historyRows = [];
      for (const part of selectedParts) {
        const referenced=await referenceConsumedPiece(part,body.machine,{supabaseRequest,attachPieceToMachine});
        historyRows.push({
          panne_id: created.id, piece_id: referenced.id, machine: body.machine, wo: payload.wo,
          reference: part.reference_piece || null, nom: String(part.nom_piece).trim(),
          quantite: Math.max(1, Number(part.quantite || 1)), date_utilisation: panneDate.date,
          technicien: payload.technicien || null
        });
      }
      const savedParts=await supabaseRequest("panne_pieces", { method: "POST", query: "?select=*", prefer: "return=representation", body: historyRows });
      // Historique unique (pannes + PM) : copie dans pieces_historique, liée à la ligne panne_pieces.
      try{
        if(Array.isArray(savedParts)&&savedParts.length)await supabaseRequest(HISTORY_TABLE,{method:"POST",query:"?select=id",prefer:"return=representation",
          body:savedParts.map(row=>({source:"Panne",panne_id:row.panne_id,panne_piece_id:row.id,pm_realisee_id:null,pm_programmee_id:null,piece_id:row.piece_id,machine:row.machine,
            wo:row.wo,reference:row.reference,nom:row.nom,quantite:row.quantite,date_utilisation:row.date_utilisation,technicien:row.technicien,commentaire:null,cree_par:row.technicien}))});
      }catch(error){console.warn("Copie historique pièces impossible :",error.message);}
    }
    // Demande de pièces du stock faite directement depuis la saisie (toujours un bon de sortie à approuver).
    let stockResult=null,stockWarning="";
    const stockLines=Array.isArray(body.stock_demande?.lignes)?body.stock_demande.lignes:[];
    if(stockLines.length&&permissionAllowed(req.user,"stock","create")){
      try{stockResult=await stock.createDemandeForPanne(req.user,created,body.stock_demande);}
      catch(error){stockWarning="Panne enregistrée, mais la demande de pièces du stock a échoué : "+error.message;}
    }
    await notifications.sweep({force:true,only:["wo"]}).catch(()=>{});
    return res.status(201).json({...created,...(stockResult?{stock:stockResult}:{}),...(stockWarning?{avertissement:stockWarning}:{})});
  } catch (error) {
    return res.status(502).json({ error: `Enregistrement panne Supabase impossible: ${error.message}` });
  }
});



app.all("/api/tables/:table", requireAuth, async (req, res, next) => {
  const table = req.params.table;
  if (!writableTables.has(table)) return res.status(404).json({ error: "Table non disponible" });
  if (["techniciens", "ref_listes"].includes(table) && req.user.role !== "admin") {
    return res.status(403).json({ error: "Réservé aux administrateurs" });
  }
  next();
});

async function tableColumns(table) {
  const columns = dbAll(`PRAGMA table_info(${table})`);
  return new Set(columns.map(column => column.name));
}

app.put("/api/tables/pannes/:id",requireAuth,requirePermission("liste","edit"),async(req,res)=>{
  try{
    const found=await supabaseRequest("pannes",{query:"?select=*&id=eq."+encodeURIComponent(req.params.id)+"&limit=1"});
    const panne=found[0];
    if(!panne)return res.status(404).json({error:"Panne introuvable."});
    const units=await allowedUnitsForUser(req.user);
    if(!units.includes(panne.unite)||!panneInDepartment(req.user,panne))
      return res.status(403).json({error:"Panne hors de votre localisation ou département."});
    if(!await panneCanBeEdited(req.user,panne))
      return res.status(403).json({error:"Seul l'auteur ou un responsable de ce département peut modifier cette panne."});
    const newUnit=String(req.body.unite??panne.unite);
    if(!units.includes(newUnit))return res.status(403).json({error:"Localisation non autorisée."});
    const newTag=String(req.body.machine??panne.machine);
    const match=await supabaseRequest("machines",{query:"?select=tag,unite,departement&tag=eq."+encodeURIComponent(newTag)+"&limit=1"});
    if(!match[0]||match[0].unite!==newUnit||!machineInDepartment(req.user,match[0]))
      return res.status(403).json({error:"Machine ou département non autorisé."});
    const fields=isAdmin(req.user)?
      ["wo","date_panne","heure_panne","date_debut","date_fin","unite","machine","probleme","area","service","mois","technicien","downtime","statut","commentaire","pieces_consommees"]:
      isLead(req.user)?
      ["date_panne","heure_panne","date_debut","date_fin","unite","machine","probleme","area","mois","technicien","downtime","statut","commentaire","pieces_consommees"]:
      ["date_debut","date_fin","probleme","area","downtime","statut","commentaire","pieces_consommees"];
    const payload=Object.fromEntries(Object.entries(req.body).filter(([k])=>fields.includes(k)));
    if(!Object.keys(payload).length)return res.status(400).json({error:"Aucun champ modifiable fourni."});
    if(Object.prototype.hasOwnProperty.call(payload,"statut"))payload.statut=canonicalPanneStatus(payload.statut);
    if(("date_debut" in payload||"date_fin" in payload)&&endsBeforeStart(payload.date_debut??panne.date_debut,payload.date_fin??panne.date_fin)
      &&(String(payload.date_debut??panne.date_debut)!==String(panne.date_debut)||String(payload.date_fin??panne.date_fin)!==String(panne.date_fin)))
      return res.status(400).json({error:"La fin de l'intervention est avant le début. Corrigez les dates."});
    payload.date_modification=localTimestamp();
    const rows=await supabaseRequest("pannes",{method:"PATCH",query:"?id=eq."+encodeURIComponent(req.params.id)+"&select=*",prefer:"return=representation",body:payload});
    // WO clôturé : les pièces réservées et non consommées retournent au stock disponible.
    let stockWarning="";
    if(rows[0]&&isClosedPanne(rows[0].statut)&&!isClosedPanne(panne.statut))
      await stock.releaseForPanne(req.user,panne.id).catch(error=>{stockWarning="Réservations de stock non libérées : "+error.message;});
    return res.json({...rows[0],peut_modifier:true,...(stockWarning?{avertissement:stockWarning}:{})});
  }catch(e){return res.status(502).json({error:"Modification panne impossible : "+e.message});}
});


app.get("/api/tables/:table", requireAuth, async (req, res) => {
  const table = req.params.table;
  const key=({pannes:"liste",pm_programmees:"pm",pm_realisees:"pm",operating_time:"operating",ref_listes:"parametres"})[table]||table;
  if(!permissionAllowed(req.user,key,"view"))return res.status(403).json({error:"Lecture de ce module non autorisée."});
  if (!["machines","pannes","pm_programmees","pm_realisees","operating_time","sop","ref_listes"].includes(table)) return res.status(404).json({ error: "Table non disponible" });
  if(table==="ref_listes"&&!isAdmin(req.user))return res.status(403).json({error:"Réservé aux administrateurs."});
  try {
    if (["pannes","pm_programmees","operating_time","sop"].includes(table)) {
      const module = ({pannes:"liste",pm_programmees:"pm",operating_time:"operating",sop:"sop"})[table];
      return res.json(await remoteModuleRows(module, req.user));
    }
    if(table==="machines")return res.json(await visibleMachineRows(req.user));
    const rows=await supabaseReadAll(table,"?select=*&order=id.desc");
    if(table==="pm_realisees"&&!isAdmin(req.user)){
      const pms=await remoteModuleRows("pm",req.user);
      const allowedIds=new Set(pms.map(pm=>String(pm.id)));
      return res.json(rows.filter(row=>allowedIds.has(String(row.id_pm_prog))));
    }
    if(table==="ref_listes"&&!isAdmin(req.user))return res.status(403).json({error:"Réservé aux administrateurs."});
    return res.json(rows);
  } catch (error) { return res.status(502).json({ error: `Lecture Supabase impossible: ${error.message}` }); }
});




async function validateMachineLocation(body){
  const site=String(body.site||"").trim();
  const loc=String(body.unite||"").trim();
  if(!SITES.includes(site))throw new Error("Site obligatoire : Site 01 ou Site 02.");
  if(!loc||localisationSite(loc)!==site)throw new Error("La localisation doit correspondre au site choisi.");
  const refs=await desktopSettings.list();
  const valid=refs.some(x=>x.type_liste==="unite"&&x.valeur===loc&&x.actif);
  // When editing a legacy location, the existing machine list may contain a
  // code not yet registered in the shared settings. Preserve it when used.
  if(!valid){
    const existing=await supabaseRequest("machines",{query:"?select=id&unite=eq."+encodeURIComponent(loc)+"&limit=1"});
    if(!existing.length)throw new Error("Localisation non référencée dans Paramètres.");
  }
  return {site,unite:loc};
}

app.post("/api/tables/:table", requireAuth, async (req, res) => {
  const table = req.params.table;
  if(table==="machines"){
    if(!permissionAllowed(req.user,"machines","create"))return res.status(403).json({error:"Ajout de machine non autorisé."});
    try{
      const tag=String(req.body.tag||"").trim(),designation=String(req.body.designation||"").trim();
      if(!tag||!designation)return res.status(400).json({error:"Tag et désignation obligatoires."});
      const location=await validateMachineLocation(req.body);
      const allowed=await allowedUnitsForUser(req.user);
      if(!allowed.includes(location.unite))return res.status(403).json({error:"Localisation non autorisée."});
      if(!isAdmin(req.user)&&!req.user.service)return res.status(403).json({error:"Département non défini."});
      const duplicate=await supabaseRequest("machines",{query:"?select=id&tag=eq."+encodeURIComponent(tag)+"&limit=1"});
      if(duplicate.length)return res.status(409).json({error:"Ce tag machine existe déjà."});
      const body=machineFieldsFromBody({...req.body,...location,departement:isAdmin(req.user)?(String(req.body.departement||"").trim()||null):req.user.service},true);
      const rows=await supabaseRequest("machines",{method:"POST",query:"?select=*",prefer:"return=representation",body:[body]});
      return res.status(201).json(rows?.[0]||body);
    }catch(e){return res.status(400).json({error:"Machine : "+e.message});}
  }
  if (table === "sop") {
    if(!permissionAllowed(req.user,"sop","create"))return res.status(403).json({error:"Ajout SOP non autorisé."});
    try {
      const allowed=await allowedUnitsForUser(req.user);
      if(req.body.unite&&!allowed.includes(req.body.unite))return res.status(403).json({error:"Localisation non autorisée."});
      const payload = {
        uuid: crypto.randomUUID(), code: String(req.body.code || "").trim(),
        titre: String(req.body.titre || "").trim(), version: req.body.version || null,
        machine: req.body.machine || null, unite: req.body.unite || null,
        date_application: req.body.date_application || null, date_revision: req.body.date_revision || null,
        validateur: req.body.validateur || null, chemin_fichier: req.body.chemin_fichier || null,
        commentaire: req.body.commentaire || null, actif: Number(req.body.actif ?? 1),
        date_creation: localTimestamp(), source: "web"
      };
      if (!payload.code || !payload.titre) return res.status(400).json({ error: "Code et titre obligatoires" });
      const rows = await supabaseRequest("sop", { method: "POST", query: "?select=*", prefer: "return=representation", body: [payload] });
      return res.status(201).json(rows?.[0] || payload);
    } catch (error) { return res.status(502).json({ error: `Création SOP impossible: ${error.message}` }); }
  }
  if (table === "ref_listes" && req.user.role !== "admin") return res.status(403).json({ error: "Réservé aux administrateurs" });
  return res.status(400).json({ error: "Création non prise en charge pour cette table" });
});



app.put("/api/tables/:table/:id", requireAuth, async (req, res) => {
  const table = req.params.table;
  if(table==="machines"){
    if(!permissionAllowed(req.user,"machines","edit"))return res.status(403).json({error:"Modification de machine non autorisée."});
    try{
      const found=await supabaseRequest("machines",{query:"?select=*&id=eq."+encodeURIComponent(req.params.id)+"&limit=1"});
      if(!found.length)return res.status(404).json({error:"Machine introuvable."});
      const location=await validateMachineLocation({...found[0],...req.body});
      const allowed=await allowedUnitsForUser(req.user);
      if(!isAdmin(req.user)&&(!allowed.includes(found[0].unite)||!allowed.includes(location.unite)||!machineInDepartment(req.user,found[0])))return res.status(403).json({error:"Machine hors de votre localisation ou département."});
      const tag=String(req.body.tag??found[0].tag).trim(),designation=String(req.body.designation??found[0].designation).trim();
      if(!tag||!designation)return res.status(400).json({error:"Tag et désignation obligatoires."});
      // Changing the machine tag would disconnect all historical WO/PM/OT links.
      if(tag!==found[0].tag)return res.status(409).json({error:"Le tag d'une machine existante ne peut pas être changé : historique lié."});
      const newLoc=location.unite;
      if(newLoc!==found[0].unite){
        const [pannes,pm,ot]=await Promise.all([
          supabaseRequest("pannes",{query:"?select=id&machine=eq."+encodeURIComponent(tag)+"&limit=1"}),
          supabaseRequest("pm_programmees",{query:"?select=id&machine_tag=eq."+encodeURIComponent(tag)+"&limit=1"}),
          supabaseRequest("operating_time",{query:"?select=id&machine=eq."+encodeURIComponent(tag)+"&limit=1"})
        ]);
        if(pannes.length||pm.length||ot.length)
          return res.status(409).json({error:"Cette machine possède un historique : sa localisation ne peut pas être changée sans migration des interventions associées."});
      }
      const payload=machineFieldsFromBody({...req.body,...location,departement:isAdmin(req.user)?(String(req.body.departement??found[0].departement??"").trim()||null):found[0].departement},false);
      const rows=await supabaseRequest("machines",{method:"PATCH",query:"?id=eq."+encodeURIComponent(req.params.id)+"&select=*",prefer:"return=representation",body:payload});
      return res.json(rows?.[0]||{...found[0],...payload});
    }catch(e){return res.status(400).json({error:"Modification machine : "+e.message});}
  }
  if (table === "sop") {
    if(!permissionAllowed(req.user,"sop","edit"))return res.status(403).json({error:"Modification SOP non autorisée."});
    try {
      const existing=await supabaseRequest("sop",{query:"?select=unite&id=eq."+encodeURIComponent(req.params.id)+"&limit=1"});
      if(!existing[0])return res.status(404).json({error:"SOP introuvable."});
      const units=await allowedUnitsForUser(req.user);
      if((existing[0].unite&&!units.includes(existing[0].unite))||
         (req.body.unite&&!units.includes(req.body.unite)))return res.status(403).json({error:"SOP hors localisation."});
      const allowed = ["code","titre","version","machine","unite","date_application","date_revision","validateur","chemin_fichier","commentaire","actif"];
      const payload = Object.fromEntries(Object.entries(req.body).filter(([key])=>allowed.includes(key)));
      payload.date_modification = localTimestamp();
      const rows = await supabaseRequest("sop", { method: "PATCH", query: `?id=eq.${encodeURIComponent(req.params.id)}&select=*`, prefer: "return=representation", body: payload });
      if (!rows?.length) return res.status(404).json({ error: "SOP introuvable" });
      return res.json(rows[0]);
    } catch (error) { return res.status(502).json({ error: `Modification SOP impossible: ${error.message}` }); }
  }
  return res.status(400).json({ error: "Modification non prise en charge pour cette table" });
});



// Suppression de pannes (admins uniquement). Les pièces liées (panne_pieces et
// pieces_historique) sont supprimées avec la panne ; le référentiel machine est conservé.
app.post("/api/pannes/supprimer", requireAuth, async (req, res) => {
  if(!isAdmin(req.user))return res.status(403).json({error:"Suppression réservée aux administrateurs."});
  const ids=[...new Set((Array.isArray(req.body?.ids)?req.body.ids:[]).map(Number).filter(id=>Number.isInteger(id)&&id>0))];
  if(!ids.length)return res.status(400).json({error:"Aucune panne sélectionnée."});
  if(ids.length>500)return res.status(400).json({error:"500 pannes maximum par suppression."});
  try{
    const list="in.("+ids.join(",")+")";
    // Les réservations de stock des WO supprimés sont libérées (les mouvements de stock restent tracés).
    for(const id of ids)await stock.releaseForPanne(req.user,id);
    await supabaseRequest(HISTORY_TABLE,{method:"DELETE",query:"?panne_id="+list});
    await supabaseRequest("panne_pieces",{method:"DELETE",query:"?panne_id="+list});
    const deleted=await supabaseRequest("pannes",{method:"DELETE",query:"?id="+list+"&select=id",prefer:"return=representation"});
    return res.json({ok:true,supprimees:Array.isArray(deleted)?deleted.length:ids.length});
  }catch(e){return res.status(502).json({error:"Suppression impossible : "+e.message});}
});

// Techniciens actifs (pour distinguer les inactifs dans le filtre de la liste des pannes).
app.get("/api/pannes/techniciens-actifs", requireAuth, requireModule("liste"), async (_req, res) => {
  try{
    const today=new Date().toISOString().slice(0,10);
    const rows=await supabaseRequest("effectif",{query:"?select=nom,prenom,actif,date_depart&actif=eq.true"});
    res.json({actifs:rows.filter(r=>!r.date_depart||String(r.date_depart).slice(0,10)>today).map(r=>[r.nom,r.prenom].filter(Boolean).join(" ").trim()).filter(Boolean)});
  }catch(e){res.status(502).json({error:e.message});}
});

app.delete("/api/tables/:table/:id", requireAuth, async (req, res) => {
  if(req.params.table==="sop")return res.status(403).json({error:"Module SOP désactivé."});
  if(req.params.table==="machines"){
    if(req.user.role!=="admin")return res.status(403).json({error:"Réservé aux administrateurs."});
    try{
      const found=await supabaseRequest("machines",{query:"?select=tag&id=eq."+encodeURIComponent(req.params.id)+"&limit=1"});
      if(!found.length)return res.status(404).json({error:"Machine introuvable."});
      const tag=found[0].tag;
      const deps=await Promise.all([
        supabaseRequest("pannes",{query:"?select=id&machine=eq."+encodeURIComponent(tag)+"&limit=1"}),
        supabaseRequest("pm_programmees",{query:"?select=id&machine_tag=eq."+encodeURIComponent(tag)+"&limit=1"}),
        supabaseRequest("operating_time",{query:"?select=id&machine=eq."+encodeURIComponent(tag)+"&limit=1"})
      ]);
      if(deps.some(rows=>rows.length))return res.status(409).json({error:"Machine liée à des pannes, PM ou relevés : suppression interdite."});
      await supabaseRequest("machines",{method:"DELETE",query:"?id=eq."+encodeURIComponent(req.params.id)});
      return res.json({ok:true});
    }catch(e){return res.status(502).json({error:e.message});}
  }
  if (req.params.table !== "sop") return res.status(400).json({ error: "Suppression non prise en charge pour cette table" });
  if(!isAdmin(req.user))return res.status(403).json({error:"Suppression réservée aux administrateurs."});
  try {
    await supabaseRequest("sop", { method: "DELETE", query: `?id=eq.${encodeURIComponent(req.params.id)}` });
    return res.json({ ok: true });
  } catch (error) { return res.status(502).json({ error: `Suppression SOP impossible: ${error.message}` }); }
});



registerExcelRoutes(app,{requireAuth,supabaseRequest,remoteEffectifWithUnits,localTimestamp,hashPassword});
const machineParts=registerMachinePartsRoutes(app,{requireAuth,supabaseRequest,supabaseReadAll,visibleMachineRows,remoteModuleRows,isAdmin,isLead,permittedModule,permissionAllowed,localTimestamp});
// Alerte des administrateurs avant le blocage Supabase : dès 70 % du quota de sortie (30 jours glissants
// ou projection sur 7 jours), une notification par palier de 10 % et par mois, avec lien vers la bascule.
let quotaCache={at:0,percent:null};
async function egressPercent(){
  if(Date.now()-quotaCache.at<30*60*1000)return quotaCache.percent;
  quotaCache={at:Date.now(),percent:quotaCache.percent};
  try{
    const health=await supabaseRequest("rpc/engineering_db_health",{method:"POST",body:{}});
    const risk=blockingRisk({capacity:null,egress:health?.egress,plan:SUPABASE_PLAN_LIMITS});
    quotaCache.percent=risk.items.find(i=>i.id==="egress")?.percent??null;
  }catch{}
  return quotaCache.percent;
}
async function quotaAlertItems(user){
  if(!isAdmin(user))return [];
  const percent=await egressPercent();
  if(percent==null||percent<70)return [];
  const palier=Math.min(100,Math.floor(percent/10)*10),month=algiersDay().slice(0,7);
  return [{cle:`quota-supabase:${month}:${palier}`,type:"systeme",niveau:"alert",date:algiersDay(),link:{module:"control-center"},
    titre:`Sortie Supabase à ${Math.round(percent)} % du quota`,
    message:percent>=90?"Blocage proche : préparez la bascule. Centre de contrôle → « Passer sur Neon » si Supabase bloque."
      :"Risque de blocage ce mois-ci. Surveillez le Centre de contrôle ; en cas de blocage, « Passer sur Neon »."}];
}
const notifications=registerNotificationRoutes(app,{requireAuth,supabaseRequest,remoteModuleRows,canValidatePM,permittedModule,accessManager,localTimestamp,
  extraItems:async(user,kinds)=>(await Promise.all([kinds.has("stock")?stock.notificationsFor(user).catch(()=>[]):[],kinds.has("projet")?projects.notificationsFor(user).catch(()=>[]):[],quotaAlertItems(user)])).flat(),
  todayLocal:()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Algiers",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())});
registerStockAccessRoutes(app,{requireAuth,accessManager,supabaseRequest});
const stock=registerStockRoutes(app,{requireAuth,accessManager,supabaseRequest,supabaseReadAll,permissionAllowed,isAdmin,allowedUnitsForUser,visibleMachineRows,localTimestamp,
  storage:bucketStorage(PIECES_BUCKET),supabaseUrl:SUPABASE_URL,
  notify:()=>notifications.sweep({force:true,only:["stock"]}).catch(()=>{}),
  calc:(user,name,tables,compute)=>calcCache.get("stock|"+name+"|"+algiersDay()+"|"+calcUserKey(user),tables,compute),
  pmUnitsForUser:async user=>pmLocationsForUser(user,await allowedUnitsForUser(user))});
registerMachineDossierRoutes(app,{requireAuth,supabaseRequest,visibleMachineRows,allowedUnitsForUser,panneInDepartment,pmLocationsForUser,pmVisibility,isInstrumentation,permittedModule,
  todayLocal:()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Algiers",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())});
registerSkillRoutes(app,{requireAuth,supabaseRequest,supabaseReadAll,permissionAllowed,isAdmin,sameDepartment,allowedUnitsForUser});
registerBackupRoutes(app,{requireAuth,admin:requireModule("parametres"),
  backups:createBackups({supabaseRequest,supabaseUrl:SUPABASE_URL,key:SUPABASE_KEY,today:algiersDay}),
  onError:error=>recordControlEvent("error","sauvegarde","Sauvegarde automatique impossible",{error:String(error?.message||error).slice(0,300)})});
const projects=registerProjectRoutes(app,{requireAuth,accessManager,supabaseRequest,supabaseReadAll,permissionAllowed,storage:bucketStorage("projets"),supabaseUrl:SUPABASE_URL,
  localisations:()=>{const byKey=new Map();
    for(const code of sortLocalisations([...new Set(LOCALISATION_GROUPS.flatMap(g=>g.codes).map(canonicalLocalisationCode))])){
      const name=localisationName(code,{withSite:true}),k=name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/electricien/,"electricite");
      const prev=byKey.get(k);if(!prev||(prev[1]===prev[1].toUpperCase().replace(/ · SITE/," · Site")&&name!==name.toUpperCase()))byKey.set(k,[code,name]);
    }
    return [...byKey.values()];}});
accessManager.register(app,requireAuth);
registerAiRoutes(app,{requireAuth,supabaseRequest,supabaseReadAll,scope:{allowedUnitsForUser,visibleMachineRows,panneInDepartment,permissionAllowed,isLead,manualStorage:bucketStorage(MANUALS_BUCKET)},
  calc:(key,tables,compute)=>calcCache.get("ia|"+key,tables,compute)});
const production=registerProductionRoutes(app,{requireAuth,supabaseRequest,supabaseReadAll,readCriticalTags});
const desktopSettings=createSettingsHandlers({supabaseRequest,remoteEffectifWithUnits});
desktopSettings.register(app,requireAuth);
registerCompanyRoutes(app,{requireAuth,requireModule,supabaseRequest,remoteModuleRows,userName:userFullName});

const clientDist = path.resolve(__dirname, "../client/dist");
app.use(express.static(clientDist));
app.get("*", (_req, res) => res.sendFile(path.join(clientDist, "index.html")));

export { app };
export { initDatabase };
// On Vercel, Supabase-backed endpoints must not await the legacy SQLite cache hydrate.
export const remoteDatabaseConfigured=hasRemoteDatabase;

if (!process.env.VERCEL) {
  initDatabase().then(() => {
    app.listen(PORT, () => console.log(`Engineering Web API: http://localhost:${PORT}`));
  }).catch(error => { console.error(error); process.exit(1); });
}

// Le chargement du serveur est terminé : la mesure du CPU commence ici.
usageMeter?.start();
