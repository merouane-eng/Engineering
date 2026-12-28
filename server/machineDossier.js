/* Dossier d'une machine pour le scan intelligent (QR code) : fiche, indicateurs,
   pannes / WO, PM prévues et réalisées, alertes. Lecture seule.
   Chaque bloc respecte les droits habituels : machine dans le périmètre de l'utilisateur,
   pannes si le module Liste ou Saisie est autorisé, PM selon les règles de visibilité PM. */
import {isClosedPanne} from "../client/src/panneStatus.js";
import {coveredMonths,isCovered} from "../client/src/stats/statsModel.js";
import {isPMDone,isPMOverdue,realizationPunctuality,uniqueRealizations} from "../client/src/pmCalendarModel.js";

const DAY=86400000;
const day=v=>String(v||"").slice(0,10);
const toTime=v=>{const t=Date.parse(String(v||"").replace(" ","T"));return Number.isFinite(t)?t:NaN;};
// Date de la panne d'abord, comme dans Statistiques ; début d'intervention à défaut.
const panneDay=p=>day(p.date_panne||p.date_debut);
const panneTime=p=>{const t=p.date_panne?toTime(day(p.date_panne)+(/^\d{2}:\d{2}/.test(p.heure_panne||"")?" "+String(p.heure_panne).slice(0,5):"")):NaN;return Number.isFinite(t)?t:toTime(p.date_debut);};

/* Indicateurs calculés uniquement sur les données réelles de la machine, avec les règles du module Statistiques :
   12 mois calendaires, MTTR = minutes des pannes clôturées ÷ pannes clôturées, MTBF = heures de marche ÷ pannes
   des mois avec relevés. Sans relevé Operating Time, MTBF = temps calendaire moyen entre deux pannes. */
export function machineKpis(pannes,pms,today,operating=[]){
  const start=new Date(Date.UTC(+today.slice(0,4),+today.slice(5,7)-12,1)).toISOString().slice(0,10);
  const now=toTime(today+" 23:59"),from=toTime(start+" 00:00");
  const recent=pannes.filter(p=>{const t=panneTime(p);return Number.isFinite(t)&&t>=from&&t<=now;}).sort((a,b)=>panneTime(a)-panneTime(b));
  const downtime=recent.reduce((s,p)=>s+Math.max(0,Number(p.downtime)||0),0);
  const closed=recent.filter(p=>isClosedPanne(p.statut));
  const mttr=closed.length?Math.round(closed.reduce((s,p)=>s+Math.max(0,Number(p.downtime)||0),0)/closed.length):null;
  const ops=operating.filter(o=>day(o.date_jour)>=start&&day(o.date_jour)<=today),covered=coveredMonths(operating);
  const run=ops.reduce((s,o)=>s+Math.max(0,Number(o.heures_marche)||0),0),counted=recent.filter(p=>isCovered(covered,p.machine,panneDay(p))).length;
  let mtbf=null;
  if(ops.length)mtbf=counted?Math.round(run/counted*10)/10:null;
  else if(recent.length>=2){const gaps=[];for(let i=1;i<recent.length;i++)gaps.push((panneTime(recent[i])-panneTime(recent[i-1]))/3600000);
    mtbf=Math.round(gaps.reduce((a,b)=>a+b,0)/gaps.length);}
  const last=[...pannes].sort((a,b)=>(panneTime(b)||0)-(panneTime(a)||0))[0]||null;
  const open=pannes.filter(p=>!isClosedPanne(p.statut));
  const due=pms.filter(p=>{const d=day(p.date_prevue);return d&&toTime(d)>=from&&d<=today;});
  const doneDue=due.filter(isPMDone);
  const late=pms.filter(p=>isPMOverdue(p,today));
  const next=pms.filter(p=>!isPMDone(p)&&day(p.date_prevue)>=today).sort((a,b)=>day(a.date_prevue).localeCompare(day(b.date_prevue)))[0]||null;
  const months=[];const ref=new Date(today+"T12:00:00");
  for(let i=11;i>=0;i--){const d=new Date(ref.getFullYear(),ref.getMonth()-i,1);const key=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");
    const ps=pannes.filter(p=>panneDay(p).startsWith(key));
    months.push({mois:key,pannes:ps.length,arret:ps.reduce((s,p)=>s+Math.max(0,Number(p.downtime)||0),0)});}
  return {periode_debut:start,pannes:recent.length,arret_minutes:downtime,mttr_minutes:mttr,mtbf_heures:mtbf,mtbf_base:ops.length?"marche":"calendaire",
    wo_ouverts:open.length,derniere_panne:last?{id:last.id,wo:last.wo,date:panneDay(last),probleme:last.probleme}:null,
    pm_dues:due.length,pm_faites:doneDue.length,conformite_pm:due.length?Math.round(doneDue.length/due.length*100):null,
    pm_en_retard:late.length,prochaine_pm:next?{id:next.id,date:day(next.date_prevue),frequence:next.frequence}:null,mois:months};
}

/* Alertes lisibles, sans rien inventer : seulement ce que montrent les données. */
export function machineAlerts(k,pannes){
  const out=[];
  if(k.wo_ouverts)out.push({niveau:"haute",texte:k.wo_ouverts+" WO encore ouvert(s) sur cette machine."});
  if(k.pm_en_retard)out.push({niveau:"haute",texte:k.pm_en_retard+" PM en retard (tolérance dépassée)."});
  const last90=pannes.filter(p=>{const t=panneTime(p);return Number.isFinite(t)&&Date.now()-t<=90*DAY;});
  const byProblem=new Map();for(const p of last90){const key=String(p.probleme||"").trim().toLowerCase().slice(0,60);if(key)byProblem.set(key,(byProblem.get(key)||0)+1);}
  const rep=[...byProblem].filter(([,n])=>n>=3).sort((a,b)=>b[1]-a[1])[0];
  if(rep)out.push({niveau:"moyenne",texte:"Même problème signalé "+rep[1]+" fois en 90 jours : « "+rep[0]+" »."});
  if(last90.length>=5)out.push({niveau:"moyenne",texte:last90.length+" pannes en 90 jours : machine à surveiller."});
  if(k.conformite_pm!==null&&k.conformite_pm<80&&k.pm_dues>=3)out.push({niveau:"moyenne",texte:"Conformité PM de "+k.conformite_pm+" % sur 12 mois."});
  return out;
}

export function registerMachineDossierRoutes(app,{requireAuth,supabaseRequest,visibleMachineRows,allowedUnitsForUser,panneInDepartment,pmLocationsForUser,pmVisibility,isInstrumentation,permittedModule,todayLocal}){
  app.get("/api/machines/:tag/dossier",requireAuth,async(req,res)=>{
    try{
      const tag=String(req.params.tag||"").trim().slice(0,80);
      const machines=await visibleMachineRows(req.user);
      let machine=machines.find(m=>String(m.tag).toLowerCase()===tag.toLowerCase());
      // Instrumentation : PM visibles sur toutes les machines (même règle que le module PM).
      if(!machine&&isInstrumentation(req.user))machine=(await supabaseRequest("machines",{query:"?select=*&tag=ilike."+encodeURIComponent(tag)+"&limit=1"}))[0];
      if(!machine)return res.status(404).json({error:"Machine introuvable ou hors de votre périmètre (localisation / département)."});
      const enc=encodeURIComponent(machine.tag);
      const canPannes=permittedModule(req.user,"liste")||permittedModule(req.user,"saisie");
      const canPm=permittedModule(req.user,"pm");
      const units=new Set(await allowedUnitsForUser(req.user));
      const [pannesRaw,pmRaw,realRaw,operating]=await Promise.all([
        canPannes?supabaseRequest("pannes",{query:"?select=*&machine=eq."+enc+"&order=id.desc&limit=2000"}):[],
        canPm?supabaseRequest("pm_programmees",{query:"?select=*&machine_tag=eq."+enc+"&order=date_prevue.desc&limit=2000"}):[],
        canPm?supabaseRequest("pm_realisees",{query:"?select=id,id_pm_prog,date_debut,date_fin,downtime,technicien,ponctualite,commentaire,source&machine_tag=eq."+enc+"&order=id.desc&limit=2000"}):[],
        // Operating Time reste interdit au profil Instrumentation : MTBF calendaire dans ce cas.
        canPannes&&!isInstrumentation(req.user)?supabaseRequest("operating_time",{query:"?select=machine,date_jour,heures_marche&machine=eq."+enc+"&order=id.desc&limit=2000"}).catch(()=>[]):[]]);
      const pannes=pannesRaw.filter(p=>units.has(p.unite)&&panneInDepartment(req.user,p));
      const scoped=new Set(pmLocationsForUser(req.user,units));
      const index=new Map([[machine.tag,machine]]);
      const pms=pmRaw.filter(p=>pmVisibility(req.user,p,scoped,index.get(p.machine_tag)).visible);
      const realByPm=new Map();for(const r of uniqueRealizations(realRaw))if(r.id_pm_prog&&!realByPm.has(Number(r.id_pm_prog)))realByPm.set(Number(r.id_pm_prog),r);
      const today=todayLocal();
      const pmRows=pms.map(p=>{const r=realByPm.get(Number(p.id));return {id:p.id,date_prevue:day(p.date_prevue),frequence:p.frequence,statut:p.statut,
        tolerance_jours:p.tolerance_jours,service_intervenant:p.service_intervenant,responsable:p.responsable,commentaire:p.commentaire,
        valide_par:p.valide_par,date_validation:p.date_validation,
        realisation:r?{date_debut:r.date_debut,date_fin:r.date_fin,downtime:r.downtime,technicien:r.technicien,ponctualite:realizationPunctuality(r,p),commentaire:r.commentaire}:null};});
      const kpis=machineKpis(pannes,pmRows,today,operating);
      res.json({machine,aujourdhui:today,droits:{pannes:canPannes,pm:canPm},kpis,alertes:machineAlerts(kpis,pannes),
        pannes:pannes.map(p=>({id:p.id,wo:p.wo,date_debut:p.date_debut||p.date_panne,date_fin:p.date_fin,probleme:p.probleme,technicien:p.technicien,
          downtime:p.downtime,statut:p.statut,service:p.service,commentaire:p.commentaire,pieces_consommees:p.pieces_consommees})),
        pm:{prevues:pmRows.filter(p=>!isPMDone(p)).sort((a,b)=>a.date_prevue.localeCompare(b.date_prevue)),
          realisees:pmRows.filter(isPMDone).sort((a,b)=>String(b.realisation?.date_debut||b.date_prevue).localeCompare(String(a.realisation?.date_debut||a.date_prevue)))}});
    }catch(e){res.status(502).json({error:"Chargement du dossier machine impossible : "+String(e.message).slice(0,200)});}
  });
}
