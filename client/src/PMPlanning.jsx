import React,{useMemo,useState} from "react";
import LocalisationOptions from "./LocalisationOptions.jsx";
import {CalendarDays,ChevronLeft,ChevronRight,CheckCircle2,Clock3,AlertTriangle,MapPin,UserRound,Wrench,CalendarCheck,Layers,ArrowUpRight,Search,SlidersHorizontal,X,RotateCcw,Pencil,Trash2} from "lucide-react";
import {gridDays,monthKey,moveMonth,monthFromKey,validDay,pmStatus,initials,isPMDone,pmNeedsValidation,isPMAlert,pmToleranceEnd} from "./pmCalendarModel.js";
import {localisationName} from "./locationModel.js";
import "./pmPlanning.css";

const DAYS=["Lun","Mar","Mer","Jeu","Ven","Sam","Dim"];
const STATUSES={done:"Réalisée",planned:"Planifiée",tolerance:"Dans la tolérance",urgent:"Expire bientôt",late:"Tolérance dépassée",postponed:"Reportée",cancelled:"Annulée"};
const uiLocale=()=>{try{return localStorage.getItem("engineering_language")==="en"?"en-GB":"fr-FR";}catch{return "fr-FR";}};
const dateLabel=value=>validDay(value)?new Date(value.slice(0,10)+"T12:00:00").toLocaleDateString(uiLocale(),{day:"numeric",month:"long",year:"numeric"}):"Date non renseignée";
const formatMonth=key=>monthFromKey(key).toLocaleDateString(uiLocale(),{month:"long",year:"numeric"});
const todayLocal=()=>{
 const d=new Date();
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
};

export default function PMPlanning({items=[],user,canRealize=false,onRealize,canPlan=false,onPlan,canAssign=false,onAssign,canValidate=()=>false,onValidate,canEdit=()=>false,onEdit,canEditRealization=()=>false,onEditRealization,canDelete=()=>false,onDelete,canDeleteRealization=()=>false,onDeleteRealization}){
  const [month,setMonth]=useState(()=>monthKey(new Date()));
  const [selected,setSelected]=useState(null);
  const [search,setSearch]=useState("");
  const [unit,setUnit]=useState("");
  const [service,setService]=useState("");
  const [status,setStatus]=useState("all");
  const [showFilters,setShowFilters]=useState(false);
  const today=todayLocal();
  const units=useMemo(()=>[...new Set(items.map(p=>p.unite).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"fr")),[items]);
  const services=useMemo(()=>[...new Set(items.map(p=>p.service_intervenant).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"fr")),[items]);
  const scoped=useMemo(()=>items.filter(p=>{
    const matches=[p.machine_tag,p.machine_designation,p.unite,p.responsable,p.frequence,p.service_intervenant,p.realisation_technicien].join(" ").toLocaleLowerCase("fr").includes(search.trim().toLocaleLowerCase("fr"));
    return matches&&(!unit||p.unite===unit)&&(!service||p.service_intervenant===service)&&
      (status==="all"||pmStatus(p,today)===status);
  }),[items,search,unit,service,status,today]);
  const monthly=useMemo(()=>scoped.filter(p=>validDay(p.date_prevue)?.startsWith(month))
    .sort((a,b)=>String(a.date_prevue).localeCompare(String(b.date_prevue))||
      String(a.machine_tag||"").localeCompare(String(b.machine_tag||""),"fr")),[scoped,month]);
  const byDate=useMemo(()=>{
    const map=new Map();
    for(const pm of monthly){const day=validDay(pm.date_prevue);if(!map.has(day))map.set(day,[]);map.get(day).push(pm);}
    return map;
  },[monthly]);
  const days=useMemo(()=>gridDays(month),[month]);
  const completed=monthly.filter(isPMDone).length,late=monthly.filter(p=>isPMAlert(pmStatus(p,today))).length;
  const [mobileDay,setMobileDay]=useState("");
  const [mobileAll,setMobileAll]=useState(false);
  const firstWithPM=monthly.length?validDay(monthly[0].date_prevue):"";
  const activeDay=mobileDay&&mobileDay.startsWith(month)?mobileDay:(today.startsWith(month)?today:firstWithPM||month+"-01");
  const mobileList=mobileAll?monthly:(byDate.get(activeDay)||[]);
  const upcoming=monthly.length-completed-late;
  const clearFilters=()=>{setSearch("");setUnit("");setService("");setStatus("all");};
  const open=pm=>setSelected(pm);
  const selectedStatus=selected?pmStatus(selected,today):"planned";

  return <section className="pmcal" aria-label="Planning mensuel de maintenance préventive">
    <div className="pmcal-hero">
      <div className="pmcal-heroMain">
        <span className="pmcal-kicker"><CalendarCheck size={15}/> VUE OPÉRATIONNELLE · MAINTENANCE PLANIFIÉE</span>
        <h2>Planning préventif</h2>
        <p>Un mois, une vision complète. Chaque intervention apparaît automatiquement à sa date prévue.</p>
        <div className="pmcal-heroStats">
          <div><span>Interventions du mois</span><strong>{monthly.length}</strong></div>
          <div><span>Réalisées</span><strong>{completed}</strong></div>
          <div><span>En alerte</span><strong>{late}</strong></div>
        </div>
      </div>
      <div className="pmcal-heroArt" aria-hidden="true">
        <div className="pmcal-heroArtRing"><CalendarDays size={57}/></div>
        <span className="pmcal-heroArtTag"><CheckCircle2 size={16}/> Pilotage en temps réel</span>
      </div>
    </div>

    <div className="pmcal-toolbar">
      <div className="pmcal-monthSwitch">
        <button type="button" title="Mois précédent" aria-label="Mois précédent" onClick={()=>setMonth(k=>moveMonth(k,-1))}><ChevronLeft size={19}/></button>
        <div className="pmcal-monthTitle"><span>CALENDRIER MENSUEL</span><strong>{formatMonth(month)}</strong></div>
        <button type="button" title="Mois suivant" aria-label="Mois suivant" onClick={()=>setMonth(k=>moveMonth(k,1))}><ChevronRight size={19}/></button>
        <button type="button" className="pmcal-today" onClick={()=>setMonth(monthKey(new Date()))}>Aujourd'hui</button>
      </div>
      <div className="pmcal-toolbarRight">
        <button type="button" className={"pmcal-filterButton "+(showFilters?"active":"")} onClick={()=>setShowFilters(v=>!v)} aria-expanded={showFilters}><SlidersHorizontal size={16}/> Filtres</button>
        {canPlan&&<button type="button" className="pmcal-new" onClick={()=>onPlan?.()}><CalendarDays size={17}/> Planifier une PM</button>}
      </div>
    </div>

    <div className="pmcal-legend" aria-label="Légende des statuts">
      <span><i className="pmcal-dot planned"/> Planifiée</span>
      <span><i className="pmcal-dot done"/> Réalisée</span>
      <span><i className="pmcal-dot tolerance"/> Dans la tolérance</span>
      <span><i className="pmcal-dot late"/> 3 jours avant expiration ou dépassée</span>
      <span><i className="pmcal-dot postponed"/> Reportée / annulée</span>
      <small>Le calendrier utilise la date prévue, même après réalisation.</small>
    </div>

    {showFilters&&<div className="pmcal-filters">
      <label className="pmcal-search"><Search size={16}/><input aria-label="Rechercher dans le planning" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Machine, responsable, fréquence..."/></label>
      <label>Localisation<select value={unit} onChange={e=>setUnit(e.target.value)}><option value="">Toutes</option><LocalisationOptions codes={units}/></select></label>
      <label>Service<select value={service} onChange={e=>setService(e.target.value)}><option value="">Tous</option>{services.map(v=><option key={v} value={v}>{v}</option>)}</select></label>
      <label>Statut<select value={status} onChange={e=>setStatus(e.target.value)}><option value="all">Tous</option>{Object.entries(STATUSES).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      <button type="button" onClick={clearFilters} title="Effacer les filtres"><RotateCcw size={15}/> Effacer</button>
    </div>}

    <div className="pmcal-monthOverview">
      <div><span className="pmcal-overviewIcon blue"><CalendarDays/></span><div><small>Programmées ce mois</small><strong>{monthly.length}</strong></div></div>
      <div><span className="pmcal-overviewIcon green"><CheckCircle2/></span><div><small>Terminées</small><strong>{completed}</strong></div></div>
      <div><span className="pmcal-overviewIcon orange"><Clock3/></span><div><small>À suivre</small><strong>{upcoming}</strong></div></div>
      <div><span className="pmcal-overviewIcon red"><AlertTriangle/></span><div><small>En alerte</small><strong>{late}</strong></div></div>
    </div>

    <div className="pmcal-mobile">
      <div className="pmcal-mini">
        {(uiLocale()==="en-GB"?["M","T","W","T","F","S","S"]:["L","M","M","J","V","S","D"]).map((d,i)=><b key={i}>{d}</b>)}
        {days.map(day=>{
          const list=day.inMonth?byDate.get(day.date)||[]:[];
          const states=list.map(pm=>pmStatus(pm,today));
          const tone=states.some(isPMAlert)?"late":states.includes("tolerance")?"tolerance":states.includes("planned")?"planned":states.length&&states.every(x=>x==="done")?"done":states.length?"postponed":"";
          return <button type="button" key={day.date} disabled={!day.inMonth} onClick={()=>{setMobileDay(day.date);setMobileAll(false);}}
            className={"pmcal-miniDay"+(!day.inMonth?" outside":"")+(day.date===today?" current":"")+(!mobileAll&&day.date===activeDay?" active":"")+(tone?" has "+tone:"")}>
            <span>{day.number}</span>{list.length>0&&<small>{list.length}</small>}
          </button>;
        })}
      </div>
      <div className="pmcal-agendaHead">
        <strong>{mobileAll?formatMonth(month):dateLabel(activeDay)}</strong>
        <button type="button" onClick={()=>setMobileAll(v=>!v)}>{mobileAll?"Voir le jour":"Tout le mois"}</button>
      </div>
      <div className="pmcal-agenda">
        {mobileList.map(pm=>{const state=pmStatus(pm,today),name=String(pm.realisation_technicien||"").trim();
          return <button type="button" key={pm.id} className={"pmcal-agendaItem "+state} onClick={()=>open(pm)}>
            <span className="pmcal-agendaMain"><strong>{pm.machine_tag||"Machine"}</strong><small>{pm.machine_designation||pm.frequence||""}</small></span>
            <span className="pmcal-agendaMeta">{mobileAll&&<small>{dateLabel(pm.date_prevue)}</small>}<em>{STATUSES[state]}</em>{state==="done"?<small>{name}</small>:!["planned","postponed","cancelled"].includes(state)&&<small><span>Limite</span> {dateLabel(pmToleranceEnd(pm))}</small>}</span>
          </button>;})}
        {!mobileList.length&&<div className="pmcal-agendaEmpty">Aucune PM ce jour-là.</div>}
      </div>
    </div>

    <div className="pmcal-calendarScroll">
      <div className="pmcal-calendar">
        <div className="pmcal-weekHeaders">{DAYS.map(d=><div key={d}>{d}</div>)}</div>
        <div className="pmcal-grid">
          {days.map(day=>{
            const list=day.inMonth?byDate.get(day.date)||[]:[];
            return <div key={day.date} className={"pmcal-day "+(!day.inMonth?"outside ":"")+(day.date===today?"current ":"")+(list.length?"hasPM":"")}>
              <div className="pmcal-dayTop">
                <span className="pmcal-dayNumber">{day.number}</span>
                {list.length>0&&<small>{list.length} PM</small>}
              </div>
              <div className="pmcal-dayItems">
                {list.map(pm=>{
                  const state=pmStatus(pm,today),name=String(pm.realisation_technicien||"").trim();
                  return <button type="button" key={pm.id} className={"pmcal-event "+state}
                    title={pm.machine_tag+" — "+STATUSES[state]+(name?" — "+name:"")}
                    onClick={()=>open(pm)}>
                    <span className="pmcal-eventTop"><strong>{pm.machine_tag||pm.machine_designation||"Machine"}</strong>{state==="done"?<CheckCircle2 size={13}/>:isPMAlert(state)?<AlertTriangle size={12}/>:<Clock3 size={12}/>}</span>
                    <span className="pmcal-eventDesc">{pm.machine_designation||pm.frequence||"Préventif"}</span>
                    <span className="pmcal-eventFoot">{state==="done"?
                      <><span className="pmcal-avatar">{initials(name)}</span>{name||"Réalisée"}</>:
                      <>{pm.frequence||STATUSES[state]} · {pm.unite||"—"}</>}</span>
                  </button>;
                })}
              </div>
            </div>;
          })}
        </div>
      </div>
    </div>
    {!monthly.length&&<div className="pmcal-empty"><CalendarDays size={28}/><strong>Aucune maintenance pour {formatMonth(month)}</strong><span>Utilise les flèches pour naviguer entre les mois ou ajuste les filtres.</span></div>}
    <div className="pmcal-footnote"><Layers size={15}/><span>{monthly.length} PM affichée(s) · {items.length} PM accessibles au total. Les droits de lecture et les localisations autorisées sont respectés.</span></div>

    {selected&&<div className="pmcal-dialogBack" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setSelected(null)}}>
      <section className="pmcal-dialog" role="dialog" aria-modal="true" aria-label={"Détail de la PM "+(selected.machine_tag||"")} >
        <header className="pmcal-dialogHead"><span>DÉTAIL DE L'INTERVENTION</span><button type="button" aria-label="Fermer" onClick={()=>setSelected(null)}><X size={18}/></button></header>
        <div className="pmcal-dialogTitle"><div className="pmcal-dialogMachine"><Wrench size={25}/></div><div><h3>{selected.machine_tag||"Machine"}</h3><p>{selected.machine_designation||"Maintenance préventive"}</p></div></div>
        <span className={"pmcal-status "+selectedStatus}>{selectedStatus==="done"?<CheckCircle2 size={15}/>:isPMAlert(selectedStatus)?<AlertTriangle size={15}/>:<Clock3 size={15}/>} {STATUSES[selectedStatus]}</span>
        <div className="pmcal-detailGrid">
          <div><small>Date prévue</small><strong>{dateLabel(selected.date_prevue)}</strong></div>
          <div><small>Fréquence</small><strong>{selected.frequence||"—"}</strong></div>
          {validDay(selected.date_prevue)&&<div><small>Limite de tolérance</small><strong>{dateLabel(pmToleranceEnd(selected))}</strong></div>}
          <div><small>Localisation</small><strong>{localisationName(selected.unite,{withSite:true})||"—"}</strong></div>
          <div><small>Service intervenant</small><strong>{selected.service_intervenant||"Non attribué"}</strong></div>
          <div><small>Responsable (validation)</small><strong>{selected.responsable||"—"}</strong></div>
          <div><small>Statut</small><strong>{selected.statut||"—"}</strong></div>
        </div>
        {selectedStatus==="done"&&<div className="pmcal-completed"><span className="pmcal-completedAvatar">{initials(selected.realisation_technicien)}</span><div><strong>Maintenance réalisée</strong><span>{selected.realisation_technicien||"Technicien non renseigné dans l'historique"}</span>{selected.realisation_date&&<small>Terminé le {dateLabel(selected.realisation_date)}</small>}</div><CheckCircle2 size={24}/></div>}
        {selectedStatus==="done"&&(selected.date_validation||pmNeedsValidation(selected))&&<div className={"pmcal-validation "+(selected.date_validation?"ok":"wait")}>{selected.date_validation?<><CheckCircle2 size={16}/> <span>Validée par</span> <strong>{selected.valide_par}</strong> <small>{String(selected.date_validation).slice(0,16)}</small></>:<><Clock3 size={16}/> <span>En attente de validation par</span> <strong>{selected.responsable||"—"}</strong></>}</div>}
        {selected.consultation_seule&&<div className="pmcal-readOnly"><AlertTriangle size={16}/> Consultation seule : attribution du service nécessaire pour intervenir.</div>}
        <div className="pmcal-dialogActions"><button type="button" onClick={()=>setSelected(null)}>Fermer</button>
          {canRealize&&["planned","tolerance","urgent","late"].includes(selectedStatus)&&String(selected.statut||"").trim()==="Planifiée"&&!selected.consultation_seule&&
            <button className="pmcal-go" type="button" onClick={()=>{onRealize?.(selected);setSelected(null)}}><CheckCircle2 size={16}/> Marquer réalisée</button>}
          {canValidate(selected)&&<button className="pmcal-go" type="button" onClick={()=>{onValidate?.(selected);setSelected(null)}}><CheckCircle2 size={16}/> Valider la PM</button>}
          {canEdit(selected)&&<button className="pmcal-edit" type="button" onClick={()=>{onEdit?.(selected);setSelected(null)}}><Pencil size={15}/> Modifier</button>}
          {canEditRealization(selected)&&<button className="pmcal-edit" type="button" onClick={()=>{onEditRealization?.(selected);setSelected(null)}}><Pencil size={15}/> Modifier la réalisation</button>}
          {canDeleteRealization(selected)&&<button className="pmcal-delete" type="button" onClick={()=>{onDeleteRealization?.(selected);setSelected(null)}}><Trash2 size={15}/> Supprimer la réalisation</button>}
          {canDelete(selected)&&<button className="pmcal-delete" type="button" onClick={()=>{onDelete?.(selected);setSelected(null)}}><Trash2 size={15}/> Supprimer</button>}
          {canAssign&&selected.attribution_requise&&<button className="pmcal-go" type="button" onClick={()=>{onAssign?.(selected);setSelected(null)}}>Voir dans la liste <ArrowUpRight size={15}/></button>}
        </div>
      </section>
    </div>}
  </section>;
}
