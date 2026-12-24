/* Import/export Excel administrateur pour Engineering PC/mobile.
   Aucun remplacement silencieux des données existantes. */
import { normalizePmFrequency } from "./pmFrequency.js";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import {availableUsername} from "./accountCredentials.js";
import { readXlsx, makeXlsx } from "./excel.js";
import {localisationSite,SITES,LOCALISATION_CODES} from "../client/src/locationModel.js";
import {isPMDone} from "../client/src/pmCalendarModel.js";
import {PM_FIELDS,PM_ALIASES,PM_IGNORED,pmFrequencyCell,pmMoment,pmFromRow,pmExportRows,savePmAction} from "./pmExcel.js";

export const EXCEL_MODULES = {
  machines: {
    title:"Machines",table:"machines",key:["tag"],
    fields:["tag","designation","site","unite","zone","marque","modele","numero_serie","date_mise_service","actif","commentaire"],
    required:["tag","designation","unite"],
    help:["Une machine existante (même TAG) est ignorée par défaut ; activer explicitement « Mettre à jour les TAG existants » pour actualiser les champs non vides.","Site 01 ou Site 02. Actif : Oui ou Non.","Localisations Microbiologie et QC : code interne distinct par site (ex : QC__S02)."]
  },
  effectif:{
    title:"Effectif",table:"effectif",key:["matricule"],
    fields:["matricule","nom","prenom","initiale","service","fonction","telephone","email","date_recrutement","date_depart","unites","toutes_unites","site","type_contrat","date_debut_contrat","date_fin_contrat","commentaire_depart","actif"],
    required:["matricule"],
    help:["Matricule existant : le département (service), la fonction, le site et les localisations peuvent être mis à jour ; le rôle, le nom, le mot de passe et le compte sont conservés.",
      "Nouveau salarié : nom, prénom, service et fonction obligatoires ; identifiant nom.prenom, mot de passe initial matricule et changement obligatoire au premier accès.",
      "CDI sans date de fin ; CDD avec date de fin obligatoire ; Apprentissage et Autre autorisés avec une fin facultative.","Initiale facultative ; les cellules vides ne suppriment pas les valeurs existantes.",
      "Localisations séparées par ; (exemple U3-1;QC__S02). Toutes_unites=Oui : toutes les localisations, y compris QC et Microbiologie sur les deux sites."]
  },
  pannes:{
    title:"Pannes / Work Orders",table:"pannes",key:["wo"],
    fields:["wo","date_panne","heure_panne","date_debut","date_fin","site","unite","machine","area","service","probleme","technicien","downtime","statut","commentaire","pieces_consommees"],
    required:["wo","date_panne","unite","machine","probleme"],
    help:["Le numéro WO identifie les doublons.","Les dates et les heures d'intervention restent dans les colonnes dédiées.",
      "Durée d'arrêt (downtime) en minutes.","Les pièces consommées sont conservées sous forme de texte."]
  },
  pm:{
    title:"Maintenance préventive",table:"pm_programmees",key:["machine_tag","date_prevue","frequence"],
    fields:PM_FIELDS,aliases:PM_ALIASES,ignored:PM_IGNORED,maxRows:5000,
    required:["machine_tag","frequence","date_prevue"],
    help:["Une ligne = une PM prévue avec sa réalisation. Le fichier exporté peut être réimporté tel quel.",
      "PM déjà réalisée (mois passés compris) : statut Réalisée, date_debut_realisation et technicien obligatoires ; date de fin, durée (minutes), ponctualité et commentaire_realisation facultatifs.",
      "PM à venir : statut Planifiée et service_intervenant obligatoire ; laisser les colonnes de réalisation vides.",
      "Les plannings habituels sont acceptés tels quels : Equipment ID, Frequency (MONTHLY-/+7), Plan Date, Start Date & Time, End Date & Time, Done By, Comment. Sans Localisation, celle de la machine est utilisée.",
      "Dates : AAAA-MM-JJ ou JJ/MM/AAAA, avec l'heure si besoin (exemple 2026-11-15 14:30).",
      "Vérificateur : personne qui a validé la PM. date_verification est obligatoire avec lui à partir de décembre 2026.",
      "PM déjà présente (machine + date prévue + fréquence) : si elle est encore planifiée et réalisée dans le fichier, sa réalisation est ajoutée ; sinon la ligne est ignorée. Une PM déjà réalisée n'est jamais modifiée."]
  },
  operating:{
    title:"Operating Time",table:"operating_time",key:["machine","date_jour"],
    fields:["machine","date_jour","heures_planifiees","heures_marche","heures_arret","commentaire","saisi_par"],
    required:["machine","date_jour","heures_marche"],
    help:["Un relevé déjà existant (machine + jour) est ignoré.","Heures planifiées, de marche et d'arrêt exprimées en heures.",
      "Le total ne peut pas dépasser 24 h par jour."]
  }
};
const MAX_ROWS=1000;
const FORBIDDEN=new Set(["id","uuid","role","username","password","password_hash","created_at","updated_at","date_creation","date_modification"]);
const coerce = value => String(value??"").trim();
const cleanHeader = value => String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()
  .replace(/[^a-z0-9]+/g,"_").replace(/^_|_$/g,"");
const aliases = {
  type_de_contrat:"type_contrat",date_de_debut_de_contrat:"date_debut_contrat",date_debut_de_contrat:"date_debut_contrat",date_de_fin_de_contrat:"date_fin_contrat",date_fin_contrat:"date_fin_contrat",motif_de_sortie:"commentaire_depart",commentaire_de_depart:"commentaire_depart",
  fin_de_contrat:"date_fin_contrat",unite_s:"unites",unit_s:"unites",
  localisation:"unite",localisations:"unites",location:"unite",
  date_de_panne:"date_panne",date_d_intervention:"date_debut",numero_wo:"wo",
  work_order:"wo",initiales:"initiale",initials:"initiale",
  heures_de_marche:"heures_marche",
  machine_tag:"machine_tag",site_01_ou_02:"site"
};
const num = value => {
  if(value===""||value==null)return null;
  const n=Number(String(value).replace(",","."));
  return Number.isFinite(n)?n:null;
};
const bool = (value,def=false) => {
  const x=coerce(value).toLowerCase();
  if(!x)return def;
  if(["oui","yes","1","true","vrai","actif"].includes(x))return true;
  if(["non","no","0","false","faux","inactif"].includes(x))return false;
  throw new Error("booléen invalide : utiliser Oui ou Non");
};
function dateValue(value) {
  if(value===null||value===undefined||value==="")return null;
  const str=coerce(value);
  if(typeof value==="number" || /^\d{5}$/.test(str)) {
    const day=new Date(Date.UTC(1899,11,30)+Number(value)*86400000);
    if(Number.isNaN(day.getTime()))throw new Error("Date Excel invalide.");
    return day.toISOString().slice(0,10);
  }
  let result=str.match(/^(\d{4}-\d{2}-\d{2})/);
  if(!result){
    const fr=str.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if(fr)result=[str,fr[3]+"-"+fr[2]+"-"+fr[1]];
  }
  if(!result) throw new Error("Date invalide : AAAA-MM-JJ attendu.");
  const date=result[1],d=new Date(date+"T12:00:00Z");
  if(Number.isNaN(d.valueOf())||d.toISOString().slice(0,10)!==date)throw new Error("Date calendrier invalide.");
  return date;
}
const dateFields = new Set(["date_mise_service","date_recrutement","date_depart","date_debut_contrat","date_fin_contrat","date_panne","date_jour","date_prevue"]);
function normalizeRow(row,fields){
  const payload={};
  for(const field of fields){
    const value=row[field];
    if(value===undefined||value===null||value==="")continue;
    payload[field]=dateFields.has(field)?dateValue(value):typeof value==="string"?value.trim():value;
  }
  return payload;
}
const monthNames=["Janvier","Février","Mars","Avril","Mai","Juin","Juillet","Août","Septembre","Octobre","Novembre","Décembre"];
const siteForUnit = localisationSite;
const siteBoth="Site 01; Site 02";
function normalizeSite(value){
  const s=coerce(value);
  if(!s)return null;
  if(s===siteBoth||s==="Site 01"||s==="Site 02")return s;
  throw new Error("Site invalide (Site 01, Site 02 ou Site 01; Site 02).");
}
function contract(type,start,end,recruitment,existing=null){
  const t=coerce(type||existing?.type_contrat).toUpperCase()||null;
  const began=start?dateValue(start):existing?.date_debut_contrat||null;
  let finished=end?dateValue(end):existing?.date_fin_contrat||null;
  if(t&&!["CDI","CDD","APPRENTISSAGE","AUTRE"].includes(t))throw new Error("Type de contrat invalide.");
  if(t==="CDD"&&!finished)throw new Error("Date de fin obligatoire pour CDD.");
  if(t==="CDI"&&finished)throw new Error("Un CDI ne peut pas avoir de date de fin.");
  if(began&&finished&&finished<began)throw new Error("Fin du contrat antérieure à son début.");
  if(finished&&recruitment&&finished<dateValue(recruitment))throw new Error("Fin du contrat antérieure au recrutement.");
  return {type_contrat:t,date_debut_contrat:began,date_fin_contrat:finished};
}
function normalizeForSave(module,row,context,existing){
  const now=new Date().toISOString();
  const common={uuid:crypto.randomUUID(),date_creation:now.replace("T"," ").slice(0,19),source:"web-import"};
  if(module==="machines"){
    const site=coerce(row.site)||localisationSite(row.unite);
    if(!SITES.includes(site)||site!==localisationSite(row.unite))
      throw new Error("Site incohérent avec la localisation.");
    const data=Object.fromEntries(Object.entries(row).filter(([k])=>EXCEL_MODULES.machines.fields.includes(k)));
    return {...common,...data,site,actif:bool(row.actif,true)?1:0};
  }
  if(module==="effectif"){
    const unitCodes=[...new Set(coerce(row.unites).split(/[;,]/).map(s=>s.trim()).filter(Boolean))];
    const all=bool(row.toutes_unites,false);
    const known=new Set(["U1","U2","U3-1","U3-2","U4","U5","U6","SG01","SG02",
      ...LOCALISATION_CODES.map(v=>v.code)]);
    if(unitCodes.some(code=>!known.has(code)))throw new Error("Code localisation inconnu : "+
      unitCodes.filter(code=>!known.has(code)).join(", "));
    if(all&&unitCodes.length)throw new Error("Toutes les localisations : laisser la colonne unites vide.");
    const siteDerived=all?siteBoth:[...new Set(unitCodes.map(siteForUnit))].sort().join("; ");
    const s=normalizeSite(row.site);
    if(siteDerived&&s&&s!==siteDerived)throw new Error("Site incohérent avec les localisations affectées.");
    const desiredSite=siteDerived||s||null;
    if(existing) {
      const changed={};
      if(coerce(row.initiale)&&coerce(row.initiale)!==coerce(existing.initiale))changed.initiale=coerce(row.initiale);
      if(coerce(row.service)&&coerce(row.service)!==coerce(existing.service))changed.service=coerce(row.service);
      if(coerce(row.fonction)&&coerce(row.fonction)!==coerce(existing.fonction))changed.fonction=coerce(row.fonction);
      const scopeProvided=row.site!==undefined||row.unites!==undefined||row.toutes_unites!==undefined;
      const scopeUnitsProvided=row.unites!==undefined||row.toutes_unites!==undefined;
      if(scopeProvided){
        if(desiredSite!==existing.site)changed.site=desiredSite;
        if(row.toutes_unites!==undefined&&all!==bool(existing.toutes_unites,false))changed.toutes_unites=all;
      }
      if(row.type_contrat||row.date_debut_contrat||row.date_fin_contrat)
        Object.assign(changed,contract(row.type_contrat,row.date_debut_contrat,row.date_fin_contrat,row.date_recrutement,existing));
      if(coerce(row.commentaire_depart)&&coerce(row.commentaire_depart)!=="/")changed.commentaire_depart=coerce(row.commentaire_depart).slice(0,2000);
      const previousUnits=[...new Set(existing.units||[])].sort();
      const desiredUnits=all?[]:row.unites!==undefined?unitCodes.sort():previousUnits;
      const associationsChanged=scopeUnitsProvided&&JSON.stringify(previousUnits)!==JSON.stringify(desiredUnits);
      return {update:changed,units:associationsChanged?desiredUnits:null,previousUnits};
    }
    const contractData=contract(row.type_contrat,row.date_debut_contrat,row.date_fin_contrat,row.date_recrutement);
    for(const f of ["nom","prenom","service","fonction"])if(!coerce(row[f]))throw new Error(f+" obligatoire pour un nouveau collaborateur.");
    // Ne pas fabriquer des identifiants ou secrets de connexion pendant un import Excel.
    return {insert:{matricule:coerce(row.matricule),nom:coerce(row.nom),prenom:coerce(row.prenom),
      initiale:coerce(row.initiale)||null,service:coerce(row.service),fonction:coerce(row.fonction),
      telephone:coerce(row.telephone)||null,email:coerce(row.email)||null,
      date_recrutement:row.date_recrutement||null,date_depart:row.date_depart||null,
      role:"technicien",actif:true,commentaire_depart:coerce(row.commentaire_depart)&&coerce(row.commentaire_depart)!=="/"?coerce(row.commentaire_depart).slice(0,2000):null,
      toutes_unites:all,site:desiredSite, ...contractData},
      units:unitCodes};
  }
  if(module==="pannes"){
    if(coerce(row.site)&&coerce(row.site)!==localisationSite(row.unite))throw new Error("Site incompatible avec la localisation.");
    const machine=context.machines.get(coerce(row.machine));
    if(machine&&machine.unite!==coerce(row.unite))throw new Error("Machine affectée à une autre localisation.");
    if(!machine&&!["SG01","SG02"].includes(coerce(row.unite)))
      throw new Error("Machine inconnue : importer le parc Machines d'abord.");
    const downtime=num(row.downtime??0);
    if(downtime===null||downtime<0||downtime>1440)throw new Error("Downtime invalide (minutes, 0 à 1440).");
    return {...common,wo:coerce(row.wo),date_panne:dateValue(row.date_panne),heure_panne:coerce(row.heure_panne)||null,
      date_debut:coerce(row.date_debut)||null,date_fin:coerce(row.date_fin)||null,
      unite:coerce(row.unite),machine:coerce(row.machine),area:coerce(row.area)||machine?.zone||null,
      service:coerce(row.service)||null,probleme:coerce(row.probleme),technicien:coerce(row.technicien)||null,
      downtime,statut:coerce(row.statut)||"Open",commentaire:coerce(row.commentaire)||null,
      pieces_consommees:coerce(row.pieces_consommees)||null,
      mois:monthNames[Number(dateValue(row.date_panne).slice(5,7))-1]||null};
  }
  if(module==="operating"){
    const machine=context.machines.get(coerce(row.machine));
    if(!machine)throw new Error("Machine inconnue.");
    const date=dateValue(row.date_jour),run=num(row.heures_marche),planned=num(row.heures_planifiees??24),stop=num(row.heures_arret??0);
    if(run===null||stop===null||planned===null||[run,planned,stop].some(n=>n<0||n>24)||run+stop>24.001)
      throw new Error("Heures hors plage de 0 à 24 heures.");
    return {...common,machine:coerce(row.machine),date_jour:date,heures_planifiees:planned,
      heures_marche:run,heures_arret:stop,commentaire:coerce(row.commentaire)||null,saisi_par:coerce(row.saisi_par)||null};
  }
  throw new Error("Module non importable.");
}
function keyOf(module,row){
  return EXCEL_MODULES[module].key.map(key=>module==="pm"&&key==="frequence"?normalizePmFrequency(row[key]):coerce(row[key]).toLowerCase()).join("\u001f");
}
async function getRows(module,supabaseRequest,remoteEffectifWithUnits,user){
  if(module==="effectif"){
    const employees=await remoteEffectifWithUnits(user);
    return employees.map(e=>({...e,unites:(e.units||[]).join("; "),actif:e.actif?"Oui":"Non",
      toutes_unites:e.toutes_unites?"Oui":"Non"}));
  }
  return readTable(EXCEL_MODULES[module].table,supabaseRequest);
}
async function readTable(table,supabaseRequest){
  const rows=[];
  for(let offset=0;offset<10000;offset+=1000){
    const page=await supabaseRequest(table,{
      query:"?select=*&order=id.asc&limit=1000&offset="+offset
    });
    rows.push(...page);
    if(page.length<1000)return rows;
  }
  throw new Error("Export de plus de 10 000 lignes : contacter l'administrateur.");
}
function spreadsheet(module,rows,template=false) {
  const schema=EXCEL_MODULES[module];
  const values=template?[]:rows.map(row=>schema.fields.map(key=>{
    const value=key==="site"&&row.site===undefined?localisationSite(row.unite):row[key];
    if(typeof value==="boolean")return value?"Oui":"Non";
    return value===null||value===undefined?"":value;
  }));
  const notes=[["Usage","Gabarit compatible avec le module "+schema.title],
    ["Import","Contrôle préalable obligatoire ; doublons ignorés ; aucune suppression automatique."],
    ["Lignes",(schema.maxRows||MAX_ROWS).toLocaleString("fr-FR")+" maximum par import. Les fichiers sont traités par petits lots pour éviter les délais d'attente."],
    ...schema.required.map(field=>[field,"Obligatoire pour un nouvel enregistrement."]),
    ...schema.help.map((s,i)=>["Note "+(i+1),s])];
  return makeXlsx(schema.fields.map(key=>key==="unite"?"Localisation":key==="unites"?"Localisations":key),values,{name:schema.title.replace(/\//g,"-"),instructions:notes});
}
function filename(module,suffix){
  const day=new Date().toISOString().slice(0,10);
  return "SOPHAL_GMAO_"+module+"_"+suffix+"_"+day+".xlsx";
}
async function parseValidated(module,encoded,deps){
  const updateMachines=module==="machines"&&deps.mode==="update-existing";
  if(typeof encoded!=="string"||encoded.length>4_200_000||!/^[a-z0-9+/=\r\n]+$/i.test(encoded))
    throw new Error("Fichier XLSX manquant ou trop volumineux.");
  const bytes=Buffer.from(encoded,"base64");
  if(bytes.length<100||bytes.subarray(0,2).toString()!=="PK")throw new Error("Sélectionner un véritable fichier .xlsx.");
  const schema=EXCEL_MODULES[module],maxRows=schema.maxRows||MAX_ROWS;
  const cells=readXlsx(bytes,schema.maxRows?{maxRows}:{});
  const headersOf=row=>Array.from(row,value=>{
    const header=cleanHeader(value);
    return schema.fields.includes(header)?header:schema.aliases?.[header]||aliases[header]||header;
  });
  // Les plannings PM ont souvent un titre au-dessus du tableau : chercher la ligne d'en-têtes.
  const headerRow=module==="pm"?Math.max(0,cells.slice(0,15).findIndex(row=>{
    const found=headersOf(row);return found.includes("machine_tag")&&found.includes("date_prevue");})):0;
  const headers=headersOf(cells[headerRow]);
  if(headers.some(h=>FORBIDDEN.has(h)))throw new Error("Colonnes de connexion ou système interdites : utiliser le template Excel.");
  const unknown=headers.filter(h=>h&&!schema.fields.includes(h)&&h!=="groupe"&&!schema.ignored?.includes(h));
  if(unknown.length)throw new Error("Colonnes non reconnues : "+unknown.slice(0,5).join(", ")+". Télécharger le template.");
  if(new Set(headers.filter(Boolean)).size!==headers.filter(Boolean).length)throw new Error("Colonnes en double.");
  for(const required of schema.required)if(!headers.includes(required))throw new Error("Colonne obligatoire absente : "+required);
  const list=cells.slice(headerRow+1).filter(row=>row.some(c=>c!==""&&c!==undefined&&c!==null));
  if(list.length>maxRows)throw new Error("Maximum "+maxRows+" lignes par import.");
  const [existing, machines]=await Promise.all([
    getRows(module,deps.supabaseRequest,deps.remoteEffectifWithUnits,deps.user),
    module==="machines"||module==="effectif"?Promise.resolve([]):deps.supabaseRequest("machines",{query:"?select=tag,unite,designation,groupe,zone&limit=5000"})
  ]);
  const keys=new Map(existing.map(row=>[keyOf(module,row),row]));
  const context={machines:new Map(machines.map(m=>[m.tag,m]))};
  if(module==="pm"){
    // Reprendre l'écriture déjà utilisée en base évite deux libellés pour une même fréquence.
    context.frequencies=new Map(existing.map(row=>[normalizePmFrequency(row.frequence),row.frequence]));
    context.stamp=deps.localTimestamp();
    context.uuid=()=>crypto.randomUUID();
  }
  const seen=new Set(),actions=[],errors=[];let duplicates=0,updates=0,creations=0;
  list.forEach((cells,i)=>{
    const line=cells.line||i+2;
    try{
      const raw=Object.fromEntries(headers.map((key,j)=>[key,cells[j]]).filter(([key])=>key));
      if(module==="pm")Object.assign(raw,pmFrequencyCell(raw,context));
      if(module==="pm"&&coerce(raw.date_prevue))raw.date_prevue=pmMoment(raw.date_prevue,"Date prévue").slice(0,10);
      const row=normalizeRow(raw,schema.fields);
      const key=keyOf(module,row);
      if(!key||key.split("\u001f").some(x=>!x))throw new Error("Clé unique manquante ("+schema.key.join("+")+").");
      if(seen.has(key))throw new Error("Doublon de clé dans le fichier.");
      seen.add(key);
      for(const required of schema.required)if(!coerce(row[required]))throw new Error(required+" obligatoire.");
      const found=keys.get(key);
      if(module==="pm"){
        // Déjà réalisée (ou rien de nouveau) : jamais modifiée, donc pas de contrôle supplémentaire.
        if(found&&isPMDone(found)){duplicates++;return;}
        const {pm,realization}=pmFromRow({...row,separateComments:headers.includes("commentaire_realisation")},context);
        if(!found){creations++;actions.push({kind:"insert-pm",values:pm,realization,line});return;}
        if(!realization){duplicates++;return;}
        const values={statut:"Réalisée",date_modification:context.stamp,validation_requise:pm.validation_requise,
          valide_par:pm.valide_par,date_validation:pm.date_validation};
        if(!coerce(found.service_intervenant)&&pm.service_intervenant)values.service_intervenant=pm.service_intervenant;
        updates++;actions.push({kind:"complete-pm",id:found.id,previousStatus:found.statut,values,realization,line});
        return;
      }
      const payload=normalizeForSave(module,row,context,found);
      if(found && module==="machines" && updateMachines){
        const site=coerce(row.site)||localisationSite(row.unite);
        if(coerce(found.site)&&coerce(found.site)!==site)
          throw new Error("Changement de site interdit en import : ancien "+found.site+", nouveau "+site+". Vérifier physiquement le TAG.");
        const fields=["designation","site","unite","zone","marque","modele","numero_serie","date_mise_service","actif","commentaire"];
        const patch={};
        for(const f of fields){
          if(!Object.prototype.hasOwnProperty.call(row,f)||row[f]===null||coerce(row[f])==="")continue;
          const v=f==="actif"?bool(row[f],true)?1:0:row[f];
          if(String(v)!==String(found[f]??""))patch[f]=v;
        }
        if(Object.keys(patch).length){updates++;actions.push({kind:"update-machine",id:found.id,values:patch,line});}
        else duplicates++;
        return;
      }
      if(found && module!=="effectif"){duplicates++;return;}
      if(found && module==="effectif"){
        if(Object.keys(payload.update).length||payload.units!==null){updates++;actions.push({kind:"update",id:found.id,values:payload.update,units:payload.units,previousUnits:payload.previousUnits,line});}
        else duplicates++;
        return;
      }
      creations++;actions.push({kind:"insert",values:module==="effectif"?payload.insert:payload,
        units:module==="effectif"?payload.units:[],line});
    }catch(e){errors.push({line,message:e.message});}
  });
  // Position dans la liste importée : sert au découpage en lots, indépendamment des lignes vides du fichier.
  const positions=new Map(list.map((cells,i)=>[cells.line||i+2,i]));
  for(const action of actions)action.position=positions.get(action.line);
  return {module,total:list.length,creations,updates,duplicates,errors,actions,hash:crypto.createHash("sha256").update(bytes).update(module==="machines"?(updateMachines?"update-existing":"insert-only"):"standard").digest("hex")};
}
export function registerExcelRoutes(app,{requireAuth,supabaseRequest,remoteEffectifWithUnits,localTimestamp,hashPassword}){
  // Contrôle côté serveur : le client ne peut pas débloquer ces routes.
  const admin=async(req,res,next)=>{
    if(req.user.role!=="admin")return res.status(403).json({error:"Fonction réservée aux administrateurs."});
    try{
      const id=req.user.supabase_id || req.user.id;
      if(!id)return res.status(403).json({error:"Administrateur non vérifié."});
      const rows=await supabaseRequest("effectif",{
        query:"?select=id,role,actif&id=eq."+encodeURIComponent(id)+"&limit=1"
      });
      if(rows[0]?.role!=="admin" || rows[0]?.actif!==true)
        return res.status(403).json({error:"Accès administrateur révoqué ou compte inactif."});
      return next();
    }catch(e){return res.status(503).json({error:"Vérification administrateur indisponible."});}
  };
  app.get("/api/excel/catalogue",requireAuth,admin,(_req,res)=>{
    res.json(Object.entries(EXCEL_MODULES).map(([id,s])=>({id,label:s.title})));
  });
  // Ancien module « Planification PM », fusionné avec « Maintenance préventive » (écrans encore ouverts).
  const moduleOf=req=>req.params.module==="pm_planification"?"pm":req.params.module;
  app.get("/api/excel/:module/:action",requireAuth,admin,async(req,res)=>{
    try{
      const {action}=req.params,module=moduleOf(req);
      if(!EXCEL_MODULES[module]||!["export","template"].includes(action))return res.status(404).json({error:"Module Excel introuvable."});
      let rows=action==="export"?await getRows(module,supabaseRequest,remoteEffectifWithUnits,req.user):[];
      if(module==="pm"&&action==="export")rows=pmExportRows(rows,await readTable("pm_realisees",supabaseRequest));
      const buffer=spreadsheet(module,rows,action==="template");
      res.set("Content-Type","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.set("Content-Disposition","attachment; filename=\""+filename(module,action)+"\"");
      res.set("Cache-Control","private, no-store");
      return res.send(buffer);
    }catch(e){return res.status(502).json({error:"Excel : "+e.message});}
  });
  app.post("/api/excel/:module/:action",requireAuth,admin,async(req,res)=>{
    const {action}=req.params,module=moduleOf(req);
    if(!EXCEL_MODULES[module]||!["preview","import"].includes(action))
      return res.status(404).json({error:"Module ou opération Excel introuvable."});
    try{
      const mode=req.body.mode==="update-existing"?"update-existing":"insert-only";
      if(req.body.mode && !["update-existing","insert-only"].includes(req.body.mode))
        return res.status(400).json({error:"Mode d’import inconnu."});
      if(mode==="update-existing"&&module!=="machines")
        return res.status(400).json({error:"Mise à jour réservée au module Machines."});
      const preview=await parseValidated(module,req.body.file,{supabaseRequest,remoteEffectifWithUnits,localTimestamp,user:req.user,mode});
      if(action==="preview")return res.json(Object.fromEntries(Object.entries(preview).filter(([k])=>k!=="actions")));
      if(preview.errors.length)return res.status(422).json({error:"Corriger les erreurs indiquées avant import.",...Object.fromEntries(Object.entries(preview).filter(([k])=>k!=="actions"))});
      if(preview.hash!==req.body.hash)return res.status(409).json({error:"Le fichier a changé depuis la prévisualisation."});
      // Import par plages : limite le temps d'exécution de chaque fonction Vercel.
      const hasBatch=req.body.batchStart!==undefined||req.body.batchSize!==undefined;
      let selected=preview.actions;
      if(hasBatch){
        const start=req.body.batchStart,size=req.body.batchSize;
        if(!Number.isInteger(start)||!Number.isInteger(size)||start<0||start>=preview.total||size<1||size>100)
          return res.status(400).json({error:"Lot d'import invalide (100 lignes maximum par requête)."});
        selected=selected.filter(a=>a.position>=start&&a.position<start+size);
      }
      let imported=0,updated=0;const failures=[];
      for(const action of selected){
        try{
          if(module==="pm"){
            if(await savePmAction(action,supabaseRequest)==="updated")updated++;else imported++;
            continue;
          }
          if(action.kind==="update-machine"){
            if(module!=="machines")throw new Error("Mise à jour machine invalide.");
            const result=await supabaseRequest("machines",{
              method:"PATCH",query:"?id=eq."+encodeURIComponent(action.id)+"&select=id",
              prefer:"return=representation",body:action.values
            });
            if(!result?.length)throw new Error("Équipement introuvable pendant la mise à jour.");
            updated++;continue;
          }
          if(action.kind==="update"){
            // Ajouter d'abord les nouvelles affectations ; ne jamais vider les anciennes
            // si un ajout Supabase échoue. Une relance peut reprendre les opérations.
            if(action.units!==null){
              const before=new Set(action.previousUnits||[]);
              const after=new Set(action.units);
              const toAdd=[...after].filter(u=>!before.has(u));
              if(toAdd.length)await supabaseRequest("effectif_unites",{
                method:"POST",prefer:"return=minimal",
                body:toAdd.map(unite=>({effectif_id:action.id,unite}))
              });
              for(const unite of before){
                if(after.has(unite))continue;
                await supabaseRequest("effectif_unites",{
                  method:"DELETE",prefer:"return=minimal",
                  query:"?effectif_id=eq."+encodeURIComponent(action.id)+"&unite=eq."+encodeURIComponent(unite)
                });
              }
            }
            if(Object.keys(action.values).length){
              const result=await supabaseRequest("effectif",{
                method:"PATCH",query:"?id=eq."+encodeURIComponent(action.id)+"&select=id",
                prefer:"return=representation",body:{...action.values,updated_at:new Date().toISOString()}
              });
              if(!result?.length)throw new Error("Collaborateur introuvable.");
            }
            updated++;continue;
          }
          if(module==="effectif"){
            const data={...action.values};
            if(!data.matricule||!data.nom||!data.prenom)
              throw new Error("Matricule, nom et prénom obligatoires pour le compte.");
            data.username=await availableUsername(data.nom,data.prenom,data.matricule,supabaseRequest);
            data.password_hash=hashPassword?await hashPassword(data.matricule,10):bcrypt.hashSync(String(data.matricule),10);
            const created=await supabaseRequest("effectif",{
              method:"POST",query:"?select=id",prefer:"return=representation",body:[data]
            });
            if(!created?.[0]?.id)throw new Error("Création collaborateur non confirmée.");
            if(action.units.length){
              try{
                await supabaseRequest("effectif_unites",{method:"POST",
                  body:action.units.map(unite=>({effectif_id:created[0].id,unite}))});
              }catch(e){
                failures.push({line:action.line,message:"Collaborateur créé, mais localisations non associées : "+e.message});
              }
            }
            imported++;continue;
          }
          await supabaseRequest(EXCEL_MODULES[module].table,{method:"POST",body:[action.values]});
          imported++;
        }catch(e){failures.push({line:action.line,message:e.message});}
      }
      return res.json({imported,updated,duplicates:preview.duplicates,errors:failures,total:preview.total,
        message:failures.length?"Import partiel : vérifier les erreurs de lignes.":"Import terminé."});
    }catch(e){return res.status(400).json({error:"Import impossible : "+e.message});}
  });
}
