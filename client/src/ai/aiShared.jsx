// AI Maintenance Intelligence — éléments partagés (API, traduction, petits composants).
import React, {createContext, useContext, useEffect, useState} from "react";
import {X, ExternalLink, Loader2, AlertTriangle, SlidersHorizontal, ChevronDown, BookOpen, Wrench} from "lucide-react";

export const AiContext=createContext({lang:"fr",api:null});
export const useAi=()=>useContext(AiContext);
export const useT=()=>{const {lang}=useAi();return (fr,en)=>lang==="en"?en:fr;};

export function fmtDate(v){const s=String(v||"");const m=s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);if(!m)return s||"—";return `${m[3]}/${m[2]}/${m[1]}${m[4]?` ${m[4]}:${m[5]}`:""}`;}
export const fmtNum=(v,d=1)=>v==null||v===""||!Number.isFinite(Number(v))?"—":Number(v).toLocaleString("fr-FR",{maximumFractionDigits:d});
export const qs=o=>Object.entries(o).filter(([,v])=>v!==undefined&&v!==null&&v!=="").map(([k,v])=>encodeURIComponent(k)+"="+encodeURIComponent(v)).join("&");

/** Appel GET/POST avec états chargement / erreur. */
export function useFetch(path,deps=[]){
  const {api}=useAi();const [state,setState]=useState({loading:true,data:null,error:""});
  const [tick,setTick]=useState(0);
  useEffect(()=>{if(!path){setState({loading:false,data:null,error:""});return;}let alive=true;setState(s=>({...s,loading:true,error:""}));
    api(path).then(data=>{if(alive)setState({loading:false,data,error:""});}).catch(e=>{if(alive)setState({loading:false,data:null,error:e.message||"Erreur"});});
    return ()=>{alive=false;};},[path,tick,...deps]);
  return {...state,reload:()=>setTick(x=>x+1)};
}

export const LEVEL_TONE={LOW:"ok",MEDIUM:"warn",HIGH:"high",CRITICAL:"crit",INSUFFICIENT_DATA:"muted"};
export function Level({value}){const t=useT();const label=value==="INSUFFICIENT_DATA"?t("DONNÉES INSUFFISANTES","INSUFFICIENT DATA"):value;return <span className={"aimi-level "+(LEVEL_TONE[value]||"muted")}>{label}</span>;}
export function Confidence({value}){const t=useT();const m={faible:[t("Confiance faible","Low confidence"),"muted"],moyenne:[t("Confiance moyenne","Medium confidence"),"warn"],elevee:[t("Confiance élevée (statistique)","High confidence (statistical)"),"ok"]}[value]||[value||"—","muted"];return <span className={"aimi-chip "+m[1]}>{m[0]}</span>;}

export function Loading({label}){const t=useT();return <div className="aimi-loading"><Loader2 className="spin"/><span>{label||t("Analyse des données réelles…","Analysing real data…")}</span></div>;}
export function ErrorBox({error,onRetry}){const t=useT();if(!error)return null;return <div className="aimi-error"><AlertTriangle/><span>{error}</span>{onRetry&&<button type="button" onClick={onRetry}>{t("Réessayer","Retry")}</button>}</div>;}
export function Empty({children}){return <div className="aimi-empty">{children}</div>;}
/** Carte : titre, sous-titre (unité, période, méthode), actions, largeur dans la grille (span = 4 à 12 colonnes). */
export function Card({title,sub,icon:Icon,actions,children,className="",span}){return <section className={"aimi-card "+className+(span?" span-"+span:"")}>{(title||actions)&&<header>{Icon&&<span className="aimi-card-icon"><Icon/></span>}<div className="aimi-card-title"><h3>{title}</h3>{sub&&<p>{sub}</p>}</div><div className="aimi-card-actions">{actions}</div></header>}{children}</section>;}
export function Kpi({label,value,sub,tone="",icon:Icon,onClick}){const Tag=onClick?"button":"div";return <Tag type={onClick?"button":undefined} onClick={onClick} className={"aimi-kpi "+tone+(onClick?" link":"")}><div className="aimi-kpi-top"><span>{label}</span>{Icon&&<i className="aimi-kpi-icon"><Icon/></i>}</div><b>{value}</b>{sub&&<small>{sub}</small>}</Tag>;}

/** Thème unique des graphiques (axes, grille, infobulle, couleurs). */
export const CHART={
  axis:{fontSize:11,fill:"var(--apx-muted)"},axisLine:{stroke:"var(--apx-border)"},grid:"var(--apx-chart-grid)",
  tooltip:{contentStyle:{background:"var(--apx-surface)",border:"1px solid var(--apx-border)",borderRadius:10,color:"var(--apx-text)",fontSize:12,boxShadow:"var(--apx-shadow)",padding:"8px 10px"},labelStyle:{color:"var(--apx-text)",fontWeight:600,marginBottom:4},itemStyle:{padding:0},cursor:{fill:"rgba(79,140,255,.08)"}},
  blue:"var(--apx-primary)",cyan:"var(--apx-primary)",violet:"var(--apx-violet)",amber:"var(--apx-warning)",orange:"var(--apx-warning-solid)",red:"var(--apx-danger)",green:"var(--apx-success)",slate:"var(--apx-secondary)",
  level:{LOW:"var(--apx-success)",MEDIUM:"var(--apx-warning)",HIGH:"var(--apx-warning-solid)",CRITICAL:"var(--apx-danger)",INSUFFICIENT_DATA:"var(--apx-secondary)"}
};
/** Dégradés SVG réutilisables par les graphiques Recharts. */
export function chartDefs(){return <defs>
  <linearGradient id="aimiBarH" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor="var(--apx-primary-solid)" stopOpacity={.55}/><stop offset="100%" stopColor="var(--apx-primary)"/></linearGradient>
  <linearGradient id="aimiBarV" x1="0" y1="1" x2="0" y2="0"><stop offset="0%" stopColor="var(--apx-primary-solid)" stopOpacity={.55}/><stop offset="100%" stopColor="var(--apx-primary)"/></linearGradient>
  <linearGradient id="aimiAreaAmber" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--apx-warning)" stopOpacity={.35}/><stop offset="100%" stopColor="var(--apx-warning)" stopOpacity={0}/></linearGradient>
  <linearGradient id="aimiAreaOrange" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--apx-warning-solid)" stopOpacity={.3}/><stop offset="100%" stopColor="var(--apx-warning-solid)" stopOpacity={0}/></linearGradient>
  <linearGradient id="aimiAreaRed" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--apx-danger)" stopOpacity={.35}/><stop offset="100%" stopColor="var(--apx-danger)" stopOpacity={0}/></linearGradient>
</defs>;}
export function Legend2({items}){return <div className="aimi-legend">{items.map(([label,color,kind])=><span key={label}><i className={kind||""} style={{background:color}}/>{label}</span>)}</div>;}

/** Page de manuel : extrait lu par l'analyse, puis ouverture du PDF à la bonne page (téléchargé seulement sur clic). */
function ManualModal({manuel,onClose}){
  const t=useT();const {data,error}=useFetch("/api/ai/copilot/manuels/"+manuel.manuel_id+"/lien");
  return <div className="aimi-modal" role="dialog" aria-modal="true" onClick={e=>e.target===e.currentTarget&&onClose()}><div className="aimi-modal-box">
    <header><BookOpen/><h3>{manuel.titre}{manuel.page?" — page "+manuel.page:""}</h3><button type="button" className="aimi-icon" onClick={onClose} aria-label={t("Fermer","Close")}><X/></button></header>
    {manuel.extrait&&<blockquote className="man-quote" dir="auto">{manuel.extrait}</blockquote>}
    {error?<ErrorBox error={error}/>:!data?<Loading label={t("Préparation du document…","Preparing document…")}/>:
      <div className="aimi-actions-row"><a className="aimi-btn primary" href={data.url+(manuel.page?"#page="+manuel.page:"")} target="_blank" rel="noopener noreferrer"><ExternalLink/>{manuel.page?t("Ouvrir le PDF à la page ","Open the PDF at page ")+manuel.page:t("Ouvrir le PDF","Open the PDF")}</a><span className="aimi-note">{data.pages} pages · {(data.taille/1048576).toFixed(1)} Mo</span></div>}
    <p className="aimi-note">{t("Sur téléphone, le PDF peut s'ouvrir à la première page : allez au numéro indiqué. C'est le numéro de page du fichier PDF, il peut différer du numéro imprimé.","On a phone the PDF may open at the first page: go to the number shown. It is the PDF file page number and may differ from the printed one.")}</p>
  </div></div>;
}
export const isDoc=k=>String(k).startsWith("DOC-");
/** « DOC-12-p45 » → « Manuel p. 45 ». */
export const docLabel=k=>"Manuel p. "+String(k).split("-p")[1];
/** Clé de source → source à ouvrir (work order ou page de manuel). */
export function sourceOf(key,pages=[],copilot=true){
  if(isDoc(key)){const m=String(key).match(/^DOC-(\d+)-p(\d+)$/);return {manuel:pages.find(p=>p.cle===key)||{manuel_id:Number(m?.[1]),page:Number(m?.[2]),titre:"Manuel technique"}};}
  return {wo:String(key).replace(/^WO-/,""),copilot};
}
/** Pages de manuel trouvées pour la panne, avec document et numéro de page. */
export function ManualPages({pages,onSource}){
  const t=useT();
  return <div className="man-pages">{pages.map(p=><article key={p.cle}><header><BookOpen/><b>{p.titre}</b><span className="aimi-chip ai">page {p.page}</span></header><p dir="auto">{p.extrait}</p><button type="button" className="aimi-btn xs" onClick={()=>onSource({manuel:p})}><ExternalLink/>{t("Voir la page","View page")}</button></article>)}</div>;
}
/** Solutions des work orders : ce qui a été fait et si la panne est revenue dans les 30 jours. */
export function WorkOrderSolutions({rows,onSource}){
  const t=useT();
  return <div className="man-sols">{rows.map((s,i)=><article key={s.id}><header><span className="cop-rank">{i+1}</span><b>{s.action}</b>{s.taux_tenue!=null&&s.tenues+s.recidives>=2&&<span className={"aimi-chip "+(s.taux_tenue>=75?"ok":s.taux_tenue>=50?"warn":"crit")}>{t(`a tenu ${s.taux_tenue} %`,`held ${s.taux_tenue}%`)}</span>}</header>
    <p className="aimi-note">{t(`Fait ${s.fois} fois · ${s.tenues} sans récidive à 30 jours · ${s.recidives} avec récidive`,`Done ${s.fois} times · ${s.tenues} without recurrence at 30 days · ${s.recidives} with recurrence`)}{s.arret_median_min?" · "+t("arrêt médian ","median downtime ")+s.arret_median_min+" min":""}</p>
    <ul>{s.exemples.map(e=><li key={e.cle}><button type="button" className="aimi-src" onClick={()=>onSource({id:e.id,wo:e.wo,type:"WO"})}><Wrench/>{e.cle}</button><span dir="auto">{e.action}</span></li>)}</ul></article>)}</div>;
}

/** Fenêtre « VIEW SOURCE » : l'intervention réelle lue dans la base, ou la page de manuel. */
export function SourceModal(props){return props.source.manuel?<ManualModal manuel={props.source.manuel} onClose={props.onClose}/>:<WoModal {...props}/>;}
function WoModal({source,onClose}){
  const t=useT();const {api}=useAi();
  const [state,setState]=useState({loading:true});
  useEffect(()=>{let alive=true;
    (async()=>{try{
      let id=source.id,type=source.type==="PM"?"PM":"WO";
      // Copilot : lecture limitée au périmètre de l'utilisateur.
      if(source.copilot){const d=await api("/api/ai/copilot/source?"+qs({id,wo:source.wo}));if(alive)setState({data:d});return;}
      if(!id&&source.wo){const r=await api("/api/ai/source-wo/"+encodeURIComponent(source.wo));id=r.id;}
      const d=await api(`/api/ai/source/${type}/${id}`);if(alive)setState({data:d});
    }catch(e){if(alive)setState({error:e.message});}})();return ()=>{alive=false;};},[source]);
  const l=state.data?.ligne||{};
  const rows=state.data?.type==="PM"?[[t("Machine","Machine"),l.machine_tag+" "+(l.machine_designation||"")],[t("Localisation","Location"),l.unite],[t("Date prévue","Planned"),fmtDate(l.date_prevue)],[t("Réalisée","Done"),fmtDate(l.date_fin||l.date_debut)],[t("Technicien","Technician"),l.technicien],[t("Arrêt (min)","Downtime (min)"),l.downtime],[t("Commentaire","Comment"),l.commentaire]]:
    [["WO",l.wo],[t("Date","Date"),fmtDate(l.date_panne)+(l.heure_panne?" "+l.heure_panne:"")],[t("Machine","Machine"),l.machine],[t("Localisation","Location"),l.unite],["Area",l.area],[t("Service","Department"),l.service],[t("Problème","Problem"),l.probleme],[t("Action / commentaire","Action / comment"),l.commentaire],[t("Technicien","Technician"),l.technicien],[t("Arrêt (min)","Downtime (min)"),l.downtime],[t("Statut","Status"),l.statut],[t("Pièces consommées","Parts used"),l.pieces_consommees]];
  return <div className="aimi-modal" role="dialog" aria-modal="true" onClick={e=>e.target===e.currentTarget&&onClose()}>
    <div className="aimi-modal-box">
      <header><ExternalLink/><h3>{t("Source vérifiée","Verified source")} — {source.type==="PM"?"PM":"WO "+(l.wo||source.wo||"")}</h3><button type="button" className="aimi-icon" onClick={onClose} aria-label={t("Fermer","Close")}><X/></button></header>
      {state.error?<ErrorBox error={state.error}/>:!state.data?<Loading label={t("Lecture de l'intervention…","Loading intervention…")}/>:
        <dl className="aimi-dl">{rows.map(([k,v])=><React.Fragment key={k}><dt>{k}</dt><dd>{v===null||v===undefined||v===""?"—":String(v)}</dd></React.Fragment>)}
          {state.data.pieces?.length>0&&<><dt>{t("Pièces (historique)","Parts (history)")}</dt><dd>{state.data.pieces.map(p=>`${p.reference||""} ${p.nom||""} ×${p.quantite}`).join(" ; ")}</dd></>}</dl>}
      <p className="aimi-note">{t("Donnée lue directement dans la base SOPHAL GMAO (lecture seule).","Read directly from the SOPHAL GMAO database (read-only).")}</p>
    </div></div>;
}

/** Filtres communs : site, localisation, machine, période, type, criticité. */
export function Filters({filters,setFilters,options,show=["site","unite","machine","start","end","type","criticite"]}){
  const t=useT();const o=options||{};const f=filters;
  const set=(k,v)=>setFilters({...f,[k]:v||undefined,...(k==="site"?{unite:undefined,machine:undefined}:k==="unite"?{machine:undefined}:{})});
  const machines=(o.machines||[]).filter(m=>(!f.site||m.site===f.site)&&(!f.unite||m.unite===f.unite));
  const unites=(o.unites||[]).filter(u=>!f.site||(o.machines||[]).some(m=>m.unite===u&&m.site===f.site));
  const active=Object.values(f).filter(Boolean).length;
  const [open,setOpen]=useState(false);
  return <div className={"aimi-filterbar "+(open?"open":"")}>
    <button type="button" className="aimi-filter-toggle" aria-expanded={open} onClick={()=>setOpen(v=>!v)}><SlidersHorizontal/><span>{t("Filtres","Filters")}</span>{active>0&&<em>{active}</em>}<ChevronDown className="chev"/></button>
    <div className="aimi-filters">
    {show.includes("site")&&<label><span>Site</span><select value={f.site||""} onChange={e=>set("site",e.target.value)}><option value="">{t("Tous","All")}</option>{(o.sites||[]).map(s=><option key={s} value={s}>{s}</option>)}</select></label>}
    {show.includes("unite")&&<label><span>{t("Unité","Unit")}</span><select value={f.unite||""} onChange={e=>set("unite",e.target.value)}><option value="">{t("Toutes","All")}</option>{unites.map(u=><option key={u} value={u}>{u}</option>)}</select></label>}
    {show.includes("machine")&&<label className="wide"><span>{t("Équipement","Equipment")}</span><select value={f.machine||""} onChange={e=>set("machine",e.target.value)}><option value="">{t("Tous","All")}</option>{machines.map(m=><option key={m.tag} value={m.tag}>{m.tag} — {m.designation}</option>)}</select></label>}
    {show.includes("start")&&<label><span>{t("Du","From")}</span><input type="date" value={f.start||""} onChange={e=>set("start",e.target.value)}/></label>}
    {show.includes("end")&&<label><span>{t("Au","To")}</span><input type="date" value={f.end||""} onChange={e=>set("end",e.target.value)}/></label>}
    {show.includes("type")&&<label><span>{t("Type de panne","Failure type")}</span><select value={f.type||""} onChange={e=>set("type",e.target.value)}><option value="">{t("Tous","All")}</option>{(o.types||[]).map(x=><option key={x.id} value={x.id}>{x.label} ({x.n})</option>)}</select></label>}
    {show.includes("criticite")&&<label><span>{t("Criticité","Criticality")}</span><select value={f.criticite||""} onChange={e=>set("criticite",e.target.value)}><option value="">{t("Toutes","All")}</option>{["LOW","MEDIUM","HIGH","CRITICAL"].map(x=><option key={x} value={x}>{x}</option>)}</select></label>}
    {active>0&&<button type="button" className="aimi-link" onClick={()=>setFilters({})}>{t("Effacer","Clear")}</button>}
  </div></div>;
}
