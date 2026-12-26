// Module Production (TRS) : routes /api/production/*.
// Phase de développement : réservé aux comptes « admin » et « admin2 » (même liste que le module IA).
// Les autres comptes reçoivent 404, comme si le module n'existait pas.
import {isAiAdmin} from "./ai/routes.js";
import {lireCadence,lireSaisie,nbJours} from "../client/src/production/trsModel.js";
import {validDate} from "../client/src/operating/entryModel.js";

export const canUseProduction=user=>isAiAdmin(user);
export const isProductionUnit=unite=>/^U\d/i.test(String(unite||""));

const enc=encodeURIComponent;
const author=u=>[u?.nom,u?.prenom].filter(Boolean).join(" ")||u?.username||"Admin";
const algiersToday=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Algiers",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const refuse=(status,message)=>Object.assign(new Error(message),{status});

export function registerProductionRoutes(app,{requireAuth,supabaseRequest,supabaseReadAll,readCriticalTags,today=algiersToday}){
  const guard=(req,res,next)=>{
    if(!canUseProduction(req.user))return res.status(404).json({error:"Introuvable"});
    res.set("Cache-Control","no-store");next();
  };
  const route=(method,path,handler)=>app[method]("/api/production"+path,requireAuth,guard,async(req,res)=>{
    try{await handler(req,res);}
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
  async function machineOf(tag){
    const rows=await supabaseRequest("machines",{query:"?select=tag,unite,actif&tag=eq."+enc(tag)+"&limit=1"});
    if(!rows[0]||Number(rows[0].actif)!==1||!isProductionUnit(rows[0].unite))throw refuse(400,"Machine de production introuvable ou inactive.");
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

  route("get","/context",async(_req,res)=>{
    const [machines,critical,cadences,settings]=await Promise.all([
      supabaseReadAll("machines","?select=id,tag,designation,unite&actif=eq.1&order=tag.asc"),
      readCriticalTags(),
      supabaseReadAll("prd_cadences","?select=*&order=machine_tag.asc,produit.asc"),
      supabaseRequest("prd_parametres",{query:"?select=objectif_trs&id=eq.1"})
    ]);
    res.json({aujourdhui:today(),objectif:Number(settings[0]?.objectif_trs??85),cadences,
      machines:machines.filter(m=>isProductionUnit(m.unite)).map(m=>({tag:m.tag,designation:m.designation||"",unite:m.unite,critique:critical.has(m.tag)}))});
  });
  route("get","/saisies",async(req,res)=>{
    const {du,au}=req.query;
    if(!validDate(du)||!validDate(au)||du>au||nbJours(du,au)>735)throw refuse(400,"Période invalide.");
    res.json({saisies:await supabaseReadAll("prd_saisies","?select=*&date_jour=gte."+du+"&date_jour=lte."+au+"&order=date_jour.desc")});
  });
  // Pannes déclarées ce jour-là sur la machine : évite de ressaisir le temps d'arrêt.
  route("get","/pannes",async(req,res)=>{
    const machine=String(req.query.machine||""),date=String(req.query.date||"");
    if(!machine||!validDate(date))throw refuse(400,"Machine et date obligatoires.");
    const rows=await supabaseReadAll("pannes","?select=id,wo,probleme,downtime&machine=eq."+enc(machine)+"&date_panne=gte."+date+"&date_panne=lte."+date+"T99&order=id.asc");
    res.json({pannes:rows.filter(p=>Number(p.downtime)>0).map(p=>({wo:p.wo,probleme:p.probleme,minutes:Math.round(Number(p.downtime))}))});
  });
  route("post","/saisies",async(req,res)=>{
    const {row,error}=lireSaisie(req.body,today());
    if(error)throw refuse(400,error);
    const machine=await machineOf(row.machine_tag);
    await checkDay(row);
    const by=author(req.user);
    const saved=await insert("prd_saisies",{...row,unite:machine.unite,cree_par:by});
    if(req.body.memoriser===true)await remember(row,by);
    res.status(201).json(saved);
  });
  route("put","/saisies/:id",async(req,res)=>{
    const id=idOf(req),{row,error}=lireSaisie(req.body,today());
    if(error)throw refuse(400,error);
    const old=await one("prd_saisies",id);
    // Une machine devenue inactive garde ses anciennes saisies modifiables.
    const unite=old.machine_tag===row.machine_tag?old.unite:(await machineOf(row.machine_tag)).unite;
    await checkDay(row,id);
    const by=author(req.user);
    const saved=await patch("prd_saisies",id,{...row,unite,modifie_par:by});
    if(req.body.memoriser===true)await remember(row,by);
    res.json(saved);
  });
  route("post","/cadences",async(req,res)=>{
    const {row,error}=lireCadence(req.body);
    if(error)throw refuse(400,error);
    await machineOf(row.machine_tag);
    res.status(201).json(await insert("prd_cadences",{...row,modifie_par:author(req.user)}));
  });
  route("put","/cadences/:id",async(req,res)=>{
    const id=idOf(req),{row,error}=lireCadence(req.body);
    if(error)throw refuse(400,error);
    const old=await one("prd_cadences",id);
    if(old.machine_tag!==row.machine_tag)await machineOf(row.machine_tag);
    res.json(await patch("prd_cadences",id,{...row,modifie_par:author(req.user)}));
  });
  for(const [path,table] of [["/saisies/:id","prd_saisies"],["/cadences/:id","prd_cadences"]])
    route("delete",path,async(req,res)=>{
      const rows=await supabaseRequest(table,{method:"DELETE",query:"?select=id&id=eq."+idOf(req),prefer:"return=representation"});
      if(!rows?.length)throw refuse(404,"Élément introuvable.");
      res.json({ok:true});
    });
  route("put","/objectif",async(req,res)=>{
    const objectif=Number(req.body?.objectif_trs);
    if(!Number.isFinite(objectif)||objectif<1||objectif>100)throw refuse(400,"L’objectif TRS doit être compris entre 1 et 100 %.");
    const saved=await patch("prd_parametres",1,{objectif_trs:objectif,modifie_par:author(req.user)});
    res.json({objectif:Number(saved.objectif_trs)});
  });
}
