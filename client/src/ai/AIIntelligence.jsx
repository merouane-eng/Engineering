// AI MAINTENANCE INTELLIGENCE — module privé (Admin / Admin2), ouvert par Ctrl+Shift+M ou le menu profil.
// L'accès est vérifié par le serveur à chaque appel ; ce composant ne fait qu'afficher.
import React, {useEffect, useMemo, useState} from "react";
import {ArrowLeft, Brain, LayoutDashboard, MessageSquareText, Repeat, GitBranch, ListChecks, Radar, History, FileText, Settings2, Bell, Cpu, Clock, RefreshCw, Menu, X, PanelLeftClose, PanelLeftOpen, ChevronRight} from "lucide-react";
import {AiContext, useT, useFetch, Loading, ErrorBox, fmtDate, qs} from "./aiShared.jsx";
import Dashboard from "./sections/Dashboard.jsx";
import Assistant from "./sections/Assistant.jsx";
import Failures from "./sections/Failures.jsx";
import RootCause from "./sections/RootCause.jsx";
import Actions from "./sections/Actions.jsx";
import Predictive from "./sections/Predictive.jsx";
import Historical from "./sections/Historical.jsx";
import Reports from "./sections/Reports.jsx";
import UsageSettings from "./sections/UsageSettings.jsx";
import "./aiIntelligence.css";

const NAV=[
  ["dashboard","AI Dashboard",LayoutDashboard],["assistant","AI Assistant",MessageSquareText],["failures","Failure Detection",Repeat],
  ["rca","Root Cause Analysis",GitBranch],["actions","Corrective Actions",ListChecks],["predictive","Predictive Maintenance",Radar],
  ["history","Historical Intelligence",History],["reports","AI Reports",FileText],["settings","AI Usage & Settings",Settings2]
];
// Regroupement de la navigation (index dans NAV).
const GROUPS=[["Pilotage","Overview",[0,1]],["Analyse","Analysis",[2,3,4,5,6]],["Rapports & réglages","Reports & settings",[7,8]]];

function Shell({onClose}){
  const t=useT();
  const [section,setSection]=useState("dashboard");
  const [focus,setFocus]=useState(null); // sujet transmis entre sections (machine, panne répétitive…)
  const [navOpen,setNavOpen]=useState(false);
  const [collapsed,setCollapsed]=useState(()=>{try{return localStorage.getItem("aimi_nav_collapsed")==="1";}catch{return false;}});
  const toggleCollapsed=()=>setCollapsed(v=>{try{localStorage.setItem("aimi_nav_collapsed",v?"0":"1");}catch{}return !v;});
  const [notifOpen,setNotifOpen]=useState(false);
  const status=useFetch("/api/ai/status");
  const filtres=useFetch("/api/ai/filtres");
  const go=(id,next=null)=>{setFocus(next?{...next,ts:Date.now()}:null);setSection(id);setNavOpen(false);window.scrollTo?.(0,0);};
  useEffect(()=>{const onKey=e=>{if(e.key==="Escape"&&!document.querySelector(".aimi-modal"))onClose();};window.addEventListener("keydown",onKey);return ()=>window.removeEventListener("keydown",onKey);},[onClose]);
  const s=status.data;const notifs=s?.notifications||[];
  const props={options:filtres.data,focus,go,status:s,reloadStatus:status.reload};
  const Section={dashboard:Dashboard,assistant:Assistant,failures:Failures,rca:RootCause,actions:Actions,predictive:Predictive,history:Historical,reports:Reports,settings:UsageSettings}[section];
  const current=NAV.find(n=>n[0]===section);
  return <div className={"aimi"+(collapsed?" nav-collapsed":"")} role="dialog" aria-label="AI Maintenance Intelligence">
    <header className="aimi-top">
      <button type="button" className="aimi-back" onClick={onClose}><ArrowLeft/><span>{t("Retour à Engineering","Back to Engineering")}</span></button>
      <button type="button" className="aimi-icon aimi-burger" aria-label="Menu" onClick={()=>setNavOpen(v=>!v)}>{navOpen?<X/>:<Menu/>}</button>
      <div className="aimi-brand"><Brain/><div><strong>AI MAINTENANCE INTELLIGENCE</strong><small>Engineering · {t("Branche test","Test branch")}</small></div></div>
      <div className="aimi-top-right">
        <span className={"aimi-engine "+(s?.moteur?.configure?"on":"off")} title={s?.moteur?.configure?(s.moteur.fournisseurLabel+" · "+s.moteur.modele):t("Aucune clé API : analyses statistiques seulement","No API key: statistical analysis only")}>
          <Cpu/><span>{s?(s.moteur?.configure?t("Moteur IA connecté","AI engine connected")+" · "+s.moteur.modele:t("Moteur IA non configuré","AI engine not configured")):"…"}</span></span>
        <span className="aimi-last"><Clock/><span>{t("Dernière analyse","Last analysis")} : {s?.derniereAnalyse?fmtDate(s.derniereAnalyse.cree_le):"—"}</span></span>
        <div className="aimi-notif"><button type="button" className="aimi-icon" aria-label={t("Notifications IA","AI notifications")} onClick={()=>setNotifOpen(v=>!v)}><Bell/>{notifs.length>0&&<em>{notifs.length}</em>}</button>
          {notifOpen&&<div className="aimi-notif-pop">{notifs.length?notifs.map((n,i)=><button type="button" key={i} className={"aimi-notif-item "+n.niveau} onClick={()=>{setNotifOpen(false);go("predictive",{machine:n.machine});}}>{n.texte}</button>):<p>{t("Aucune alerte IA.","No AI alerts.")}</p>}</div>}</div>
        <button type="button" className="aimi-icon" title={t("Recharger les données","Reload data")} onClick={()=>{status.reload();filtres.reload();}}><RefreshCw/></button>
      </div>
    </header>
    <div className="aimi-body">
      {navOpen&&<button type="button" className="aimi-scrim" aria-label={t("Fermer le menu","Close menu")} onClick={()=>setNavOpen(false)}/>}
      <nav className={"aimi-nav "+(navOpen?"open":"")} aria-label="AI Intelligence">
        {GROUPS.map(([fr,en,idx])=><div className="aimi-nav-group" key={fr}><p className="aimi-nav-label">{t(fr,en)}</p>
          {idx.map(i=>{const [id,label,Icon]=NAV[i];return <button type="button" key={id} title={collapsed?label:undefined} aria-current={section===id?"page":undefined} className={section===id?"active":""} onClick={()=>go(id)}><Icon/><span>{label}</span><i>{i+1}</i></button>;})}</div>)}
        <button type="button" className="aimi-nav-collapse" onClick={toggleCollapsed} aria-label={collapsed?t("Déplier le menu","Expand menu"):t("Réduire le menu","Collapse menu")}>{collapsed?<PanelLeftOpen/>:<PanelLeftClose/>}<span>{t("Réduire le menu","Collapse menu")}</span></button>
        <p className="aimi-nav-foot">{s?.donnees?t(`${s.donnees.pannes} WO · ${s.donnees.machines} machines · ${s.donnees.releves} relevés`,`${s.donnees.pannes} WOs · ${s.donnees.machines} machines · ${s.donnees.releves} readings`):""}</p></nav>
      <main className="aimi-main">
        <div className="aimi-crumbs"><span>AI Intelligence</span><ChevronRight/><b>{current?.[1]}</b>{s?.donnees?.charge&&<em>{t("Données du","Data as of")} {fmtDate(s.donnees.charge)}</em>}</div>
        {status.error&&<ErrorBox error={status.error} onRetry={status.reload}/>}
        {!filtres.data&&filtres.loading?<Loading/>:<Section key={section+(focus?.ts||"")} {...props}/>}
      </main>
    </div>
  </div>;
}

export default function AIIntelligence({api,language,onClose,via}){
  const value=useMemo(()=>({api,lang:language==="en"?"en":"fr"}),[api,language]);
  useEffect(()=>{api("/api/ai/ouverture",{method:"POST",body:JSON.stringify({via})}).catch(()=>{});document.body.classList.add("aimi-open");return ()=>document.body.classList.remove("aimi-open");},[]);
  return <AiContext.Provider value={value}><Shell onClose={onClose}/></AiContext.Provider>;
}
