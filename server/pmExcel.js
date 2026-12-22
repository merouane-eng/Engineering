// Import / export Excel des PM : une ligne = une PM prévue avec, si elle existe, sa réalisation.
// Le fichier exporté est directement réimportable (mêmes colonnes, mêmes valeurs).
import { localisationSite, LOCALISATION_CODES } from "../client/src/locationModel.js";
import { isPMDone, addDays, PM_VALIDATION_START } from "../client/src/pmCalendarModel.js";
import { normalizePmFrequency } from "./pmFrequency.js";

export const PM_FIELDS = ["machine_tag","machine_designation","site","unite","frequence","tolerance_jours","date_prevue","statut",
  "date_debut_realisation","date_fin_realisation","duree_minutes","technicien","ponctualite","commentaire_realisation",
  "responsable","verificateur","date_verification","service_intervenant","commentaire","motif_report"];

// En-têtes usuels acceptés en plus de ceux du modèle (après suppression des accents et de la casse).
export const PM_ALIASES = {
  tag:"machine_tag",tag_machine:"machine_tag",machine:"machine_tag",code_machine:"machine_tag",equipement:"machine_tag",
  designation:"machine_designation",designation_machine:"machine_designation",
  date_planifiee:"date_prevue",date_programmee:"date_prevue",date_de_planification:"date_prevue",
  tolerance:"tolerance_jours",status:"statut",etat:"statut",
  date_realisation:"date_debut_realisation",date_realisee:"date_debut_realisation",date_de_realisation:"date_debut_realisation",
  realisee_le:"date_debut_realisation",date_debut:"date_debut_realisation",debut_realisation:"date_debut_realisation",
  date_fin:"date_fin_realisation",fin_realisation:"date_fin_realisation",
  duree:"duree_minutes",duree_min:"duree_minutes",downtime:"duree_minutes",
  realise_par:"technicien",realisee_par:"technicien",intervenant:"technicien",technicien_intervenant:"technicien",
  verifie_par:"verificateur",verifiee_par:"verificateur",valide_par:"verificateur",validee_par:"verificateur",valideur:"verificateur",
  date_validation:"date_verification",verifie_le:"date_verification",valide_le:"date_verification",
  service:"service_intervenant",departement:"service_intervenant",
  equipment_id:"machine_tag",name_of_equipment:"machine_designation",equipment_name:"machine_designation",
  frequency:"frequence",plan_date:"date_prevue",planned_date:"date_prevue",
  start_date_time:"date_debut_realisation",start_date:"date_debut_realisation",end_date_time:"date_fin_realisation",end_date:"date_fin_realisation",
  done_by:"technicien",technician:"technicien",verified_by:"verificateur",checked_by:"verificateur",validated_by:"verificateur",
  comment:"commentaire",comments:"commentaire",
  observation:"commentaire",observations:"commentaire",remarque:"commentaire",remarques:"commentaire"
};

// Colonnes des plannings existants sans équivalent dans l'application.
export const PM_IGNORED = ["task_list_number","task_list","numero","n","no"];

// « MONTHLY-/+7 » → fréquence MONTHLY et tolérance 7 jours ; libellé aligné sur celui déjà en base.
export function pmFrequencyCell(raw,{frequencies=new Map()}={}){
  const cell=text(raw.frequence),match=cell.match(/^(.*?)\s*(?:-\s*\/\s*\+|\+\s*\/\s*-|±)\s*(\d+)\s*(?:j|jours?|days?)?$/i);
  const name=(match?match[1]:cell).trim().replace(/^quartely$/i,"QUARTERLY");
  const result={frequence:frequencies.get(normalizePmFrequency(name))||name};
  if(match&&!text(raw.tolerance_jours))result.tolerance_jours=match[2];
  return result;
}

const MONTHS=["Janvier","Février","Mars","Avril","Mai","Juin","Juillet","Août","Septembre","Octobre","Novembre","Décembre"];
const text=value=>String(value??"").trim();
const plain=value=>text(value).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[’`]/g,"'");
const pad=n=>String(n).padStart(2,"0");

// Date Excel (numéro de série), AAAA-MM-JJ ou JJ/MM/AAAA, avec heure facultative → "AAAA-MM-JJ[ HH:MM]".
export function pmMoment(value,label="Date"){
  const str=text(value);
  if(!str)return null;
  if(/^\d{5}(\.\d+)?$/.test(str)){
    const d=new Date(Date.UTC(1899,11,30)+Math.round(Number(str)*1440)*60000);
    const day=d.toISOString().slice(0,10);
    return str.includes(".")?day+" "+d.toISOString().slice(11,16):day;
  }
  let y,m,d,rest;
  const iso=str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(.*)$/),fr=str.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(.*)$/);
  if(iso)[,y,m,d,rest]=iso;
  else if(fr){
    [,d,m,y,rest]=fr;
    if(Number(m)>12&&Number(d)<=12)[d,m]=[m,d]; // 4/19/2026 : sans ambiguïté, mois en premier
  }else throw new Error(label+" invalide : « "+str+" » (AAAA-MM-JJ ou JJ/MM/AAAA attendu).");
  const day=[y,pad(m),pad(d)].join("-"),check=new Date(day+"T12:00:00Z");
  if(Number.isNaN(check.valueOf())||check.toISOString().slice(0,10)!==day)throw new Error(label+" : jour inexistant (« "+str+" »).");
  if(!rest.trim())return day;
  const time=rest.match(/^[T\s]+(\d{1,2})[:hH](\d{2})?(?::\d{2}(?:\.\d+)?)?Z?\s*$/);
  if(!time||Number(time[1])>23||Number(time[2]||0)>59)throw new Error(label+" : heure invalide (« "+str+" »).");
  return day+" "+pad(time[1])+":"+pad(time[2]||0);
}

const DONE_WORDS=new Set(["fait","faite","effectue","effectuee","termine","terminee","cloture","cloturee"]);
const PLANNED_WORDS=new Set(["planifiee","planifie","programmee","programme","prevue","planned"]);
const PUNCTUALITY=["À l'heure","En avance","En retard"];
const asMillis=moment=>Date.parse((moment.length>10?moment.replace(" ","T"):moment+"T00:00")+":00Z");

function punctuality(given,due,tolerance,end){
  if(text(given)){
    const known=PUNCTUALITY.find(value=>plain(value)===plain(given));
    if(!known)throw new Error("Ponctualité invalide : "+PUNCTUALITY.join(", ")+".");
    return known;
  }
  const day=end.slice(0,10);
  return day>addDays(due,tolerance)?"En retard":day<addDays(due,-tolerance)?"En avance":"À l'heure";
}

// Ligne Excel → PM à enregistrer et, si elle est réalisée, sa réalisation.
export function pmFromRow(row,{machines,stamp,uuid}){
  const tag=text(row.machine_tag),date=text(pmMoment(row.date_prevue,"Date prévue")).slice(0,10);
  const status=plain(row.statut),hasRealization=Boolean(text(row.date_debut_realisation)||text(row.date_fin_realisation));
  const done=isPMDone({statut:row.statut})||DONE_WORDS.has(status)||(!status&&hasRealization);
  if(hasRealization&&!done)throw new Error("Statut « "+text(row.statut)+" » incompatible avec une date de réalisation : mettre Réalisée.");
  if(!done&&(text(row.verificateur)||text(row.date_verification)))throw new Error("Une PM non réalisée ne peut pas avoir de vérificateur.");
  const machine=machines.get(tag);
  if(!machine)throw new Error("Machine inconnue : "+tag+" (l'ajouter d'abord dans Machines).");
  const unite=text(row.unite)||machine.unite;
  // Une PM déjà réalisée garde la localisation de l'époque, même si la machine a changé d'affectation depuis.
  const known=done&&[...machines.values()].some(m=>m.unite===unite)||done&&LOCALISATION_CODES.some(l=>l.code===unite);
  if(machine.unite!==unite&&!known)throw new Error("Localisation incohérente : "+tag+" est en "+machine.unite+", pas en "+unite+".");
  if(text(row.site)&&text(row.site)!==localisationSite(unite))throw new Error("Site incompatible avec la localisation.");
  const tolerance=text(row.tolerance_jours)===""?7:Number(text(row.tolerance_jours).replace(",","."));
  if(!Number.isInteger(tolerance)||tolerance<0||tolerance>365)throw new Error("Tolérance PM invalide (0 à 365 jours).");
  const service=text(row.service_intervenant);
  if(!done&&!service)throw new Error("Service intervenant obligatoire (sinon la PM ne peut pas être réalisée).");
  const pm={machine_tag:tag,machine_designation:text(row.machine_designation)||machine.designation||"",unite,frequence:text(row.frequence),
    tolerance_jours:tolerance,date_prevue:date,annee:Number(date.slice(0,4)),mois:MONTHS[Number(date.slice(5,7))-1],
    statut:done?"Réalisée":!status||PLANNED_WORDS.has(status)?"Planifiée":text(row.statut),
    responsable:text(row.responsable)||null,service_intervenant:service||null,
    commentaire:text(row.commentaire)||null,motif_report:text(row.motif_report)||null,
    uuid:uuid(),date_creation:stamp,source:"web-import"};
  if(!done)return {pm,realization:null};

  const end=pmMoment(row.date_fin_realisation,"Date de fin de réalisation")||pmMoment(row.date_debut_realisation,"Date de réalisation");
  if(!end)throw new Error("PM réalisée : date de réalisation obligatoire.");
  const start=pmMoment(row.date_debut_realisation,"Date de réalisation")||end;
  // Un jour sans heure et un jour avec heure se comparent sur le jour seulement.
  const timed=start.length>10&&end.length>10;
  if(timed?end<start:end.slice(0,10)<start.slice(0,10))throw new Error("Fin de réalisation antérieure au début.");
  const technicien=text(row.technicien);
  if(!technicien)throw new Error("PM réalisée : technicien obligatoire.");
  const given=text(row.duree_minutes).replace(",",".");
  const minutes=given===""?(timed?(asMillis(end)-asMillis(start))/60000:0):Number(given);
  if(!Number.isFinite(minutes)||minutes<0)throw new Error("Durée invalide (minutes).");
  const verificateur=text(row.verificateur),verifiedOn=pmMoment(row.date_verification,"Date de vérification");
  if(verifiedOn&&!verificateur)throw new Error("Vérificateur obligatoire avec une date de vérification.");
  // À partir de décembre 2026 la validation est tracée pour l'audit : on n'invente pas sa date.
  const audited=end.slice(0,10)>=PM_VALIDATION_START;
  if(audited&&verificateur&&!verifiedOn)throw new Error("Date de vérification obligatoire pour une PM vérifiée réalisée à partir de décembre 2026.");
  pm.validation_requise=audited;
  pm.valide_par=verificateur||null;
  pm.date_validation=verifiedOn;
  // Fichier avec une seule colonne commentaire : c'est celui de la réalisation.
  const single=row.commentaire_realisation===undefined&&!row.separateComments;
  if(single)pm.commentaire=null;
  return {pm,realization:{machine_tag:tag,machine_designation:pm.machine_designation,unite,date_prevue:date,
    date_debut:start,date_fin:end,downtime:Math.round(minutes),technicien,
    ponctualite:punctuality(row.ponctualite,date,tolerance,end),
    commentaire:text(single?row.commentaire:row.commentaire_realisation),
    statut:"Réalisée",uuid:uuid(),date_creation:stamp,source:"web-import"}};
}

// PM + dernière réalisation enregistrée (celle que l'application affiche) → ligne d'export.
export function pmExportRows(programmes,realizations){
  const last=new Map();
  for(const r of realizations){
    const previous=last.get(String(r.id_pm_prog));
    if(!previous||text(r.date_fin)>=text(previous.date_fin))last.set(String(r.id_pm_prog),r);
  }
  return programmes.map(pm=>{
    const r=last.get(String(pm.id));
    return {...pm,date_debut_realisation:r?.date_debut,date_fin_realisation:r?.date_fin,duree_minutes:r?.downtime,
      technicien:r?.technicien,ponctualite:r?.ponctualite,commentaire_realisation:r?.commentaire,
      verificateur:pm.valide_par,date_verification:pm.date_validation};
  }).sort((a,b)=>text(a.date_prevue).localeCompare(text(b.date_prevue)));
}

// Enregistre une PM importée. En cas d'échec à mi-chemin, rien d'incomplet n'est laissé en base.
export async function savePmAction(action,supabaseRequest){
  const byId=id=>"?id=eq."+encodeURIComponent(id);
  const addRealization=id=>supabaseRequest("pm_realisees",{method:"POST",query:"?select=id",prefer:"return=representation",body:[{...action.realization,id_pm_prog:id}]});
  if(action.kind==="complete-pm"){
    const created=await addRealization(action.id);
    try{
      // Le filtre sur le statut évite d'écraser une PM réalisée entre-temps par un technicien.
      const updated=await supabaseRequest("pm_programmees",{method:"PATCH",query:byId(action.id)+"&statut=eq."+encodeURIComponent(action.previousStatus)+"&select=id",prefer:"return=representation",body:action.values});
      if(!updated?.length)throw new Error("PM modifiée entre-temps : relancer l'import.");
    }catch(error){
      if(created?.[0]?.id)await supabaseRequest("pm_realisees",{method:"DELETE",query:byId(created[0].id)});
      throw error;
    }
    return "updated";
  }
  const created=await supabaseRequest("pm_programmees",{method:"POST",query:"?select=id",prefer:"return=representation",body:[action.values]});
  if(action.realization){
    const id=created?.[0]?.id;
    if(!id)throw new Error("Création de la PM non confirmée.");
    try{await addRealization(id);}
    catch(error){await supabaseRequest("pm_programmees",{method:"DELETE",query:byId(id)});throw error;}
  }
  return "imported";
}
