// Pièces importées : prix saisi en dollar (ou euro) converti automatiquement en dinar (DA).
// Le taux vient d'un service public gratuit (open.er-api.com, sans clé), relu au plus toutes les 6 h et gardé dans
// stk_taux_change. Un utilisateur autorisé peut aussi fixer le taux à la main (taux officiel de la banque, par exemple).
export const DEVISES=["DZD","USD","EUR"];
export const ORIGINES=["Locale","Importée"];
// Mode d'achat selon l'origine (sans origine connue : les trois sont acceptés).
export const MODES_ACHAT={"Importée":["Bagage personnel","Expédition"],"Locale":["Cash","Supply chain"]};
// Ancienne valeur « Acheteur » : Expédition pour l'importé, Supply chain pour le local, gardée telle quelle sans origine.
export const modeAchat=(value,origine)=>{const modes=MODES_ACHAT[origine];
  if(value==="Acheteur")return modes?modes[1]:value;
  return (modes||Object.values(MODES_ACHAT).flat()).includes(value)?value:null;};
const RATE_URL="https://open.er-api.com/v6/latest/USD";
const MAX_AGE=6*3600*1000;
const round=(v,d=2)=>Math.round(v*10**d)/10**d;

// Prix en DA à partir d'un prix en devise et d'un taux (1 devise = taux DA).
export function convertir(prix,taux){
  const p=Number(prix),t=Number(taux);
  if(!(p>=0)||!(t>0))return null;
  return round(p*t);
}
// Taux vers le DA tirés de la réponse du service (base USD) : USD→DZD, EUR→DZD = DZD/EUR.
export function tauxDepuisApi(json){
  const r=json?.rates||{},dzd=Number(r.DZD),eur=Number(r.EUR);
  if(!(dzd>0))return null;
  return {USD:round(dzd,4),...(eur>0?{EUR:round(dzd/eur,4)}:{})};
}

export function createRateService({get,supabaseRequest,fetchImpl=globalThis.fetch,now=()=>Date.now()}){
  let pending=null;
  async function stored(){
    try{return await get("stk_taux_change","?select=*");}catch{return [];}
  }
  async function refresh(rows){
    if(!pending)pending=(async()=>{
      const res=await fetchImpl(RATE_URL,{headers:{accept:"application/json"},signal:AbortSignal.timeout?.(6000)});
      if(!res.ok)throw new Error("Service de taux indisponible ("+res.status+")");
      const t=tauxDepuisApi(await res.json());
      if(!t)throw new Error("Taux DZD absent de la réponse");
      const stamp=new Date(now()).toISOString();
      // Un taux fixé à la main n'est jamais écrasé par le taux automatique.
      const manual=new Set(rows.filter(r=>r.source==="manuel").map(r=>r.devise));
      const up=Object.entries(t).filter(([d])=>!manual.has(d)).map(([devise,taux])=>({devise,taux,source:"auto",maj_le:stamp,maj_par:"open.er-api.com"}));
      if(up.length)await supabaseRequest("stk_taux_change",{method:"POST",query:"?on_conflict=devise",prefer:"resolution=merge-duplicates,return=minimal",body:up});
      return up;
    })().finally(()=>{pending=null;});
    return pending;
  }
  // Tous les taux connus ; rafraîchit les taux automatiques s'ils ont plus de 6 h (le dernier taux connu sert en cas de panne).
  async function taux({force=false}={}){
    let rows=await stored();
    const stale=DEVISES.filter(d=>d!=="DZD").some(d=>{const r=rows.find(x=>x.devise===d);return !r||(r.source==="auto"&&(force||now()-Date.parse(r.maj_le)>MAX_AGE));});
    let erreur=null;
    if(stale){try{await refresh(rows);rows=await stored();}catch(e){erreur=String(e?.message||e);}}
    const out={};
    for(const r of rows)out[r.devise]={taux:Number(r.taux),source:r.source,maj_le:r.maj_le,maj_par:r.maj_par||null};
    return {taux:out,erreur};
  }
  async function tauxPour(devise){
    if(devise==="DZD")return {taux:1,maj_le:new Date(now()).toISOString()};
    const {taux:t}=await taux();
    if(!t[devise])throw Object.assign(new Error("Taux "+devise+" → DA indisponible. Fixez-le dans Stock › Paramètres › Taux de change."),{status:409});
    return t[devise];
  }
  return {taux,tauxPour};
}

export function registerDeviseRoutes(app,{requireAuth,need,rates,supabaseRequest,who,audit,fail}){
  app.get("/api/stock/taux",requireAuth,need("stock_couts","view"),async(req,res)=>{
    try{res.json(await rates.taux({force:req.query.actualiser==="1"}));}catch(e){fail(res,e,"Taux de change indisponibles");}
  });
  // Fixer un taux à la main ({taux}) ou revenir au taux automatique ({auto:true}).
  app.put("/api/stock/taux/:devise",requireAuth,need("stock_couts","edit"),async(req,res)=>{
    try{
      const devise=String(req.params.devise||"").toUpperCase();
      if(!["USD","EUR"].includes(devise))return res.status(400).json({error:"Devise non gérée."});
      if(req.body?.auto){
        await supabaseRequest("stk_taux_change",{method:"PATCH",query:"?devise=eq."+devise,prefer:"return=minimal",body:{source:"auto",maj_le:new Date(0).toISOString()}});
      }else{
        const t=Number(String(req.body?.taux??"").replace(",","."));
        if(!(t>0&&t<100000))return res.status(400).json({error:"Taux invalide."});
        await supabaseRequest("stk_taux_change",{method:"POST",query:"?on_conflict=devise",prefer:"resolution=merge-duplicates,return=minimal",
          body:[{devise,taux:Math.round(t*10000)/10000,source:"manuel",maj_le:new Date().toISOString(),maj_par:who(req.user).nom}]});
      }
      audit?.(req.user,"taux_change","stk_taux_change",devise,req.body||{});
      res.json(await rates.taux());
    }catch(e){fail(res,e,"Enregistrement du taux impossible");}
  });
}
