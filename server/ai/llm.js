// AI Maintenance Intelligence : couche fournisseur IA interchangeable (Cloudflare Workers AI gratuit, Anthropic Claude, OpenAI).
// La clé API reste côté serveur : variable d'environnement, ou clé saisie dans AI Settings chiffrée (AES-256-GCM).
// Le navigateur ne reçoit jamais la clé, seulement un aperçu masqué.
import crypto from "crypto";
import Anthropic from "@anthropic-ai/sdk";

export const PROVIDERS={
  // Offre gratuite : 10 000 neurones par jour (remise à zéro à 00:00 UTC). Clé = « ID de compte:jeton API ».
  cloudflare:{label:"Cloudflare Workers AI (gratuit)",defaultModel:"@cf/meta/llama-3.3-70b-instruct-fp8-fast",models:["@cf/meta/llama-3.3-70b-instruct-fp8-fast","@cf/meta/llama-3.1-8b-instruct"]},
  anthropic:{label:"Anthropic Claude",defaultModel:"claude-opus-5-5",models:["claude-opus-5-5","claude-sonnet-5-5","claude-haiku-5-5","claude-fable-5-2"]},
  openai:{label:"OpenAI",defaultModel:"gpt-5",models:[]}
};
// Prix publics en USD par million de jetons (entrée / sortie). Modifiables dans AI Settings.
// Cloudflare : gratuit dans la limite journalière, donc coût 0 ; la consommation est suivie en neurones.
export const CLOUDFLARE_FREE_NEURONS=10000;
// Neurones par million de jetons (entrée / sortie), barème Workers AI.
export const NEURONS={"@cf/meta/llama-3.3-70b-instruct-fp8-fast":[26668,204805],"@cf/meta/llama-3.1-8b-instruct":[25608,75147]};
export const estimateNeurons=(model,tin,tout)=>{const n=NEURONS[model];return n?Math.ceil(((tin||0)*n[0]+(tout||0)*n[1])/1e6):0;};
export const DEFAULT_PRICES={"@cf/meta/llama-3.3-70b-instruct-fp8-fast":[0,0],"@cf/meta/llama-3.1-8b-instruct":[0,0],"claude-opus-5-5":[4,20],"claude-sonnet-5-5":[2,10],"claude-haiku-5-5":[0.1,0.5],"claude-fable-5-2":[8,40]};
// Modèles acceptant le repli automatique côté serveur en cas de refus.
const FALLBACK_MODELS=new Set(["claude-opus-5-5","claude-sonnet-5-5","claude-fable-5-2"]);

export const DEFAULT_CONFIG={
  fournisseur:"cloudflare",modele:"",effort:"medium",langue:"auto",
  limites:{requetesJour:60,coutMoisUsd:25,maxSources:40,copilotParJour:15},
  seuils:{minOccurrences:3,similarity:0.4},
  prix:{}
};

export function mergeConfig(stored){
  const s=stored&&typeof stored==="object"?stored:{};
  return {...DEFAULT_CONFIG,...s,limites:{...DEFAULT_CONFIG.limites,...(s.limites||{})},seuils:{...DEFAULT_CONFIG.seuils,...(s.seuils||{})},prix:{...(s.prix||{})}};
}

/** Validation des paramètres envoyés par AI Settings (valeurs bornées). */
export function sanitizeConfig(body,current){
  const c=mergeConfig(current);
  const out={...c};
  if(body.fournisseur!==undefined)out.fournisseur=["cloudflare","anthropic","openai",""].includes(body.fournisseur)?body.fournisseur:c.fournisseur;
  if(body.modele!==undefined)out.modele=String(body.modele||"").trim().slice(0,80).replace(/[^a-zA-Z0-9._:/@-]/g,"");
  if(body.effort!==undefined)out.effort=["low","medium","high","xhigh","max"].includes(body.effort)?body.effort:c.effort;
  if(body.langue!==undefined)out.langue=["auto","fr","en"].includes(body.langue)?body.langue:c.langue;
  const n=(v,min,max,d)=>{const x=Number(v);return Number.isFinite(x)?Math.min(max,Math.max(min,x)):d;};
  if(body.limites)out.limites={requetesJour:n(body.limites.requetesJour,0,2000,c.limites.requetesJour),coutMoisUsd:n(body.limites.coutMoisUsd,0,10000,c.limites.coutMoisUsd),maxSources:n(body.limites.maxSources,5,120,c.limites.maxSources),copilotParJour:n(body.limites.copilotParJour,0,500,c.limites.copilotParJour??15)};
  if(body.seuils)out.seuils={minOccurrences:Math.round(n(body.seuils.minOccurrences,2,20,c.seuils.minOccurrences)),similarity:n(body.seuils.similarity,0.2,0.9,c.seuils.similarity)};
  if(body.prix&&typeof body.prix==="object"){const p={};for(const [k,v] of Object.entries(body.prix).slice(0,20)){if(Array.isArray(v)&&v.length===2)p[String(k).slice(0,80)]=[n(v[0],0,1000,0),n(v[1],0,1000,0)];}out.prix=p;}
  return out;
}

const keyMaterial=()=>crypto.createHash("sha256").update(String(process.env.AI_KEY_SECRET||process.env.SESSION_SECRET||"engineering-local-session")+"|ai-api-key").digest();
export function encryptKey(plain){
  const iv=crypto.randomBytes(12),c=crypto.createCipheriv("aes-256-gcm",keyMaterial(),iv);
  const enc=Buffer.concat([c.update(String(plain),"utf8"),c.final()]);
  return [iv.toString("base64url"),c.getAuthTag().toString("base64url"),enc.toString("base64url")].join(".");
}
export function decryptKey(blob){
  try{const [iv,tag,enc]=String(blob||"").split(".");const d=crypto.createDecipheriv("aes-256-gcm",keyMaterial(),Buffer.from(iv,"base64url"));
    d.setAuthTag(Buffer.from(tag,"base64url"));return Buffer.concat([d.update(Buffer.from(enc,"base64url")),d.final()]).toString("utf8");}catch{return "";}
}
export const maskKey=k=>k?String(k).slice(0,6)+"…"+String(k).slice(-4):"";

/** Clé et fournisseur effectifs : la variable d'environnement prime sur la clé enregistrée. */
export function resolveCredentials(config,storedKey){
  const provider=config.fournisseur||(process.env.ANTHROPIC_API_KEY?"anthropic":process.env.OPENAI_API_KEY?"openai":storedKey?.fournisseur||"");
  const cfEnv=process.env.CLOUDFLARE_ACCOUNT_ID&&process.env.CLOUDFLARE_AI_TOKEN?process.env.CLOUDFLARE_ACCOUNT_ID+":"+process.env.CLOUDFLARE_AI_TOKEN:"";
  const envKey=provider==="anthropic"?process.env.ANTHROPIC_API_KEY:provider==="openai"?process.env.OPENAI_API_KEY:provider==="cloudflare"?cfEnv:"";
  const generic=provider==="cloudflare"?"":process.env.AI_API_KEY;
  const stored=storedKey?.chiffre&&storedKey.fournisseur===provider?decryptKey(storedKey.chiffre):"";
  const key=(envKey||generic||stored||"").trim();
  const list=PROVIDERS[provider]?.models||[];
  // Un modèle d'un autre fournisseur (ex. claude-… avec Cloudflare) est ignoré.
  const model=(config.modele&&(provider!=="cloudflare"||list.includes(config.modele))?config.modele:"")||PROVIDERS[provider]?.defaultModel||"";
  return {provider,key,model,source:envKey||generic?"environnement":stored?"parametres":"",configured:Boolean(provider&&key&&model)};
}

export function estimateCost(config,model,tin,tout){
  const p=config.prix?.[model]||DEFAULT_PRICES[model];
  if(!p)return null;
  return Math.round(((tin||0)*p[0]+(tout||0)*p[1])/1e6*1e6)/1e6;
}

export class AiNotConfigured extends Error{constructor(){super("Moteur IA non configuré");this.code="AI_NOT_CONFIGURED";}}

/**
 * Appel structuré : renvoie {json, usage:{in,out}, model}. `schema` = JSON Schema strict.
 * Les données de maintenance sont placées dans le message utilisateur, entre balises, et traitées comme données.
 */
export async function callStructured(creds,config,{system,messages,schema,schemaName="reponse",maxTokens=16000}){
  if(!creds.configured)throw new AiNotConfigured();
  if(creds.provider==="anthropic"){
    const client=new Anthropic({apiKey:creds.key,maxRetries:1,timeout:240000});
    const base={model:creds.model,max_tokens:maxTokens,system,messages,
      output_config:{effort:config.effort||"medium",format:{type:"json_schema",schema}}};
    let response;
    try{
      response=FALLBACK_MODELS.has(creds.model)
        ?await client.beta.messages.create({...base,betas:["server-side-fallback-2026-07-01"],fallbacks:"default"})
        :await client.messages.create(base);
    }catch(error){
      if(error instanceof Anthropic.BadRequestError&&FALLBACK_MODELS.has(creds.model)&&/fallback/i.test(error.message))response=await client.messages.create(base);
      else throw error;
    }
    if(response.stop_reason==="refusal")throw new Error("Le modèle a refusé de répondre à cette demande.");
    if(response.stop_reason==="max_tokens")throw new Error("Réponse IA tronquée (limite de longueur atteinte).");
    const text=response.content.filter(b=>b.type==="text").map(b=>b.text).join("");
    return {json:JSON.parse(text),usage:{in:response.usage?.input_tokens||0,out:response.usage?.output_tokens||0},model:response.model||creds.model};
  }
  if(creds.provider==="cloudflare"){
    const sep=creds.key.indexOf(":");
    const account=creds.key.slice(0,sep),token=creds.key.slice(sep+1);
    if(sep<1||!/^[0-9a-f]{32}$/i.test(account)||!token)throw new Error("Clé Cloudflare invalide : format attendu « ID de compte:jeton API ».");
    const r=await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${creds.model}`,{method:"POST",
      headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},signal:AbortSignal.timeout(240000),
      body:JSON.stringify({messages:[{role:"system",content:system+"\nRéponds uniquement avec un objet JSON conforme au schéma demandé."},...messages],
        response_format:{type:"json_schema",json_schema:schema},max_tokens:Math.min(maxTokens,4096),temperature:0.2})});
    const body=await r.json().catch(()=>({}));
    if(!r.ok||body.success===false){
      const e=(body.errors||[])[0]||{};const msg=String(e.message||"");
      if(r.status===401||r.status===403||e.code===10000)throw new Error("Jeton Cloudflare refusé (invalide, expiré ou sans la permission Workers AI).");
      if(r.status===429||/daily|neuron|allocation|quota/i.test(msg))throw new Error("Quota gratuit Cloudflare du jour atteint : il revient à 1 h (heure d'Algérie). Les moteurs statistiques restent disponibles.");
      if(/JSON Mode couldn't be met/i.test(msg))throw new Error("Le modèle gratuit n'a pas réussi à produire une réponse structurée : reformulez ou réessayez.");
      throw new Error("Cloudflare Workers AI "+r.status+" : "+msg.slice(0,160));
    }
    const resp=body.result?.response;
    const json=typeof resp==="string"?JSON.parse(resp.replace(/^```(?:json)?\s*|\s*```$/g,"")):resp;
    if(!json||typeof json!=="object")throw new SyntaxError("Réponse vide");
    const u=body.result?.usage||{};
    return {json,usage:{in:u.prompt_tokens||0,out:u.completion_tokens||0},model:creds.model};
  }
  if(creds.provider==="openai"){
    const r=await fetch("https://api.openai.com/v1/chat/completions",{method:"POST",headers:{Authorization:"Bearer "+creds.key,"Content-Type":"application/json"},
      body:JSON.stringify({model:creds.model,messages:[{role:"system",content:system},...messages],
        response_format:{type:"json_schema",json_schema:{name:schemaName,strict:true,schema}}}),signal:AbortSignal.timeout(240000)});
    const body=await r.json().catch(()=>({}));
    if(!r.ok)throw new Error("OpenAI "+r.status+" : "+String(body?.error?.message||"erreur").slice(0,200));
    const msg=body.choices?.[0]?.message;
    if(msg?.refusal)throw new Error("Le modèle a refusé de répondre à cette demande.");
    return {json:JSON.parse(msg?.content||"{}"),usage:{in:body.usage?.prompt_tokens||0,out:body.usage?.completion_tokens||0},model:body.model||creds.model};
  }
  throw new AiNotConfigured();
}

/** Message d'erreur affichable (sans fuite de clé ni de détails internes). */
export function aiErrorMessage(error){
  if(error?.code==="AI_NOT_CONFIGURED")return "Moteur IA non configuré : choisissez un fournisseur et une clé API dans AI Settings.";
  if(error instanceof Anthropic.AuthenticationError)return "Clé API refusée par le fournisseur (invalide ou révoquée).";
  if(error instanceof Anthropic.RateLimitError)return "Limite de débit du fournisseur IA atteinte : réessayez dans une minute.";
  if(error instanceof Anthropic.NotFoundError)return "Modèle IA introuvable : vérifiez le nom du modèle dans AI Settings.";
  if(error instanceof Anthropic.APIConnectionError)return "Fournisseur IA injoignable (réseau).";
  if(error instanceof Anthropic.APIError)return "Erreur du fournisseur IA ("+(error.status||"?")+").";
  if(error instanceof SyntaxError)return "Réponse IA illisible (format inattendu).";
  const m=String(error?.message||error||"Erreur IA");
  return m.replace(/(sk-|sk_)[A-Za-z0-9_-]{6,}/g,"[clé masquée]").replace(/[0-9a-f]{32}:[A-Za-z0-9_-]{20,}/gi,"[clé masquée]").slice(0,240);
}
