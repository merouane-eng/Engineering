// AI MAINTENANCE INTELLIGENCE — module privé (Admin / Admin2), ouvert par Ctrl+Shift+M ou le menu profil.
// AI Technician Copilot : même module, accessible aussi aux comptes ayant le droit « AI Copilot » (sections Copilot seulement).
// L'accès est vérifié par le serveur à chaque appel ; ce composant ne fait qu'afficher.
import React, {useEffect, useMemo, useRef, useState} from "react";
import {ArrowLeft, Brain, LayoutDashboard, MessageSquareText, Repeat, GitBranch, ListChecks, Radar, History, FileText, Settings2, Bell, Cpu, Clock, RefreshCw, Menu, X, PanelLeftClose, PanelLeftOpen, ChevronRight, Bot, Stethoscope, BookOpenCheck, Search, BookOpen} from "lucide-react";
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
import Copilot from "./sections/Copilot.jsx";
import CopilotDiagnostic from "./sections/CopilotDiagnostic.jsx";
import {CopilotHistory, CopilotKnowledge} from "./sections/CopilotKnowledge.jsx";
import Manuals from "./sections/Manuals.jsx";
import "./aiIntelligence.css";

const NAV=[
  ["dashboard","AI Dashboard",LayoutDashboard],["assistant","AI Assistant",MessageSquareText],["failures","Failure Detection",Repeat],
  ["rca","Root Cause Analysis",GitBranch],["actions","Corrective Actions",ListChecks],["predictive","Predictive Maintenance",Radar],
  ["history","Historical Intelligence",History],["reports","AI Reports",FileText],["settings","AI Usage & Settings",Settings2],
  ["copilot","AI Copilot Chat",Bot],["diagnostic","Diagnostic guidé",Stethoscope],["copilot-history","Historique des pannes",Search],["knowledge","Mémoire de réparation",BookOpenCheck],["manuals","Manuels techniques",BookOpen]
];
// Regroupement de la navigation (index dans NAV).
const GROUPS=[["Pilotage","Overview",[0,1]],["Copilot technicien","Technician Copilot",[9,10,11,12,13]],["Analyse","Analysis",[2,3,4,5,6]],["Rapports & réglages","Reports & settings",[7,8]]];
const COPILOT_GROUPS=[["Copilot technicien","Technician Copilot",[9,10,11,12,13]]];

// Téléphone : barre du bas, les 4 écrans les plus utiles + le menu complet.
const TABS_FULL=[["dashboard","Tableau","Dashboard",LayoutDashboard],["copilot","Copilot","Copilot",Bot],["failures","Pannes","Failures",Repeat],["manuals","Manuels","Manuals",BookOpen]];
const TABS=[["copilot","Copilot","Copilot",Bot],["diagnostic","Diagnostic","Diagnosis",Stethoscope],["copilot-history","Historique","History",Search],["manuals","Manuels","Manuals",BookOpen]];

/** Téléphone : chaque cellule porte le nom de sa colonne, pour afficher les tableaux en cartes (voir aiIntelligence.css). */
function useCardTables(){
  const ref=useRef(null);
  useEffect(()=>{
    const el=ref.current;if(!el)return;let frame=0;
    const label=()=>{frame=0;for(const table of el.querySelectorAll(".aimi-table")){const heads=[...table.querySelectorAll("thead th")].map(h=>h.textContent.trim());if(!heads.length)continue;
      table.dataset.cards="1";for(const row of table.querySelectorAll("tbody tr"))[...row.children].forEach((td,i)=>{if(heads[i]&&td.dataset.label!==heads[i])td.dataset.label=heads[i];});}};
    const obs=new MutationObserver(()=>{if(!frame)frame=requestAnimationFrame(label);});
    label();obs.observe(el,{childList:true,subtree:true});return ()=>{obs.disconnect();cancelAnimationFrame(frame);};
  },[]);
  return ref;
}

function Shell({onClose,access}){
  const mainRef=useCardTables();
  const t=useT();
  const full=Boolean(access?.allowed);// Admin / Admin2 : tout le module ; sinon Copilot seulement.
  const [section,setSection]=useState(full?"dashboard":"copilot");
  const [focus,setFocus]=useState(null); // sujet transmis entre sections (machine, panne répétitive…)
  const [navOpen,setNavOpen]=useState(false);
  const [collapsed,setCollapsed]=useState(()=>{try{return localStorage.getItem("aimi_nav_collapsed")==="1";}catch{return false;}});
  const toggleCollapsed=()=>setCollapsed(v=>{try{localStorage.setItem("aimi_nav_collapsed",v?"0":"1");}catch{}return !v;});
  const [notifOpen,setNotifOpen]=useState(false);
  const status=useFetch(full?"/api/ai/status":null);
  const filtres=useFetch(full?"/api/ai/filtres":null);
  const copilotAccess=useFetch("/api/ai/copilot/access");
  const go=(id,next=null)=>{setFocus(next?{...next,ts:Date.now()}:null);setSection(id);setNavOpen(false);window.scrollTo?.(0,0);};
  useEffect(()=>{const onKey=e=>{if(e.key==="Escape"&&!document.querySelector(".aimi-modal"))onClose();};window.addEventListener("keydown",onKey);return ()=>window.removeEventListener("keydown",onKey);},[onClose]);
  const s=status.data;const notifs=s?.notifications||[];
  const props={options:filtres.data,focus,go,status:s,reloadStatus:status.reload,access:copilotAccess.data};
  const Section={dashboard:Dashboard,assistant:Assistant,failures:Failures,rca:RootCause,actions:Actions,predictive:Predictive,history:Historical,reports:Reports,settings:UsageSettings,
    copilot:Copilot,diagnostic:CopilotDiagnostic,"copilot-history":CopilotHistory,knowledge:CopilotKnowledge,manuals:Manuals}[section];
  const groups=full?GROUPS:COPILOT_GROUPS;
  const current=NAV.find(n=>n[0]===section);const label=current?(LABELS[current[0]]?t(current[1],LABELS[current[0]]):current[1]):"";
  return <div data-section={section} className={"aimi"+(collapsed?" nav-collapsed":"")} role="dialog" aria-label="AI Maintenance Intelligence">
    <header className="aimi-top">
      <button type="button" className="aimi-back" onClick={onClose}><ArrowLeft/><span>{t("Retour à SOPHAL GMAO","Back to SOPHAL GMAO")}</span></button>
      <button type="button" className="aimi-icon aimi-burger" aria-label="Menu" onClick={()=>setNavOpen(v=>!v)}>{navOpen?<X/>:<Menu/>}</button>
      <div className="aimi-brand"><Brain/><div><strong>{full?"AI MAINTENANCE INTELLIGENCE":"AI TECHNICIAN COPILOT"}</strong><small>SOPHAL GMAO · ENGINEERING</small><b className="aimi-brand-here">{label}</b></div></div>
      {full?<div className="aimi-top-right">
        <span className={"aimi-engine "+(s?.moteur?.configure?"on":"off")} title={s?.moteur?.configure?(s.moteur.fournisseurLabel+" · "+s.moteur.modele):t("Aucune clé API : analyses statistiques seulement","No API key: statistical analysis only")}>
          <Cpu/><span>{s?(s.moteur?.configure?t("Moteur IA connecté","AI engine connected")+" · "+s.moteur.modele:t("Moteur IA non configuré","AI engine not configured")):"…"}</span></span>
        <span className="aimi-last"><Clock/><span>{t("Dernière analyse","Last analysis")} : {s?.derniereAnalyse?fmtDate(s.derniereAnalyse.cree_le):"—"}</span></span>
        <div className="aimi-notif"><button type="button" className="aimi-icon" aria-label={t("Notifications IA","AI notifications")} onClick={()=>setNotifOpen(v=>!v)}><Bell/>{notifs.length>0&&<em>{notifs.length}</em>}</button>
          {notifOpen&&<div className="aimi-notif-pop">{notifs.length?notifs.map((n,i)=><button type="button" key={i} className={"aimi-notif-item "+n.niveau} onClick={()=>{setNotifOpen(false);go("predictive",{machine:n.machine});}}>{n.texte}</button>):<p>{t("Aucune alerte IA.","No AI alerts.")}</p>}</div>}</div>
        <button type="button" className="aimi-icon" title={t("Recharger les données","Reload data")} onClick={()=>{status.reload();filtres.reload();}}><RefreshCw/></button>
      </div>:<div className="aimi-top-right"><span className="aimi-engine on"><Bot/><span>{t("Données de vos unités","Your units' data")}</span></span></div>}
    </header>
    <div className="aimi-body">
      {navOpen&&<button type="button" className="aimi-scrim" aria-label={t("Fermer le menu","Close menu")} onClick={()=>setNavOpen(false)}/>}
      <nav className={"aimi-nav "+(navOpen?"open":"")} aria-label="AI Intelligence">
        {groups.map(([fr,en,idx],g)=><div className="aimi-nav-group" key={fr}><p className="aimi-nav-label">{t(fr,en)}</p>
          {idx.map(i=>{const [id,label,Icon]=NAV[i];const lab=LABELS[id]?t(label,LABELS[id]):label;return <button type="button" key={id} title={collapsed?lab:undefined} aria-current={section===id?"page":undefined} className={section===id?"active":""} onClick={()=>go(id)}><Icon/><span>{lab}</span><i>{groups.slice(0,g).reduce((n,x)=>n+x[2].length,0)+idx.indexOf(i)+1}</i></button>;})}</div>)}
        <button type="button" className="aimi-nav-collapse" onClick={toggleCollapsed} aria-label={collapsed?t("Déplier le menu","Expand menu"):t("Réduire le menu","Collapse menu")}>{collapsed?<PanelLeftOpen/>:<PanelLeftClose/>}<span>{t("Réduire le menu","Collapse menu")}</span></button>
        <p className="aimi-nav-foot">{s?.donnees?t(`${s.donnees.pannes} WO · ${s.donnees.machines} machines · ${s.donnees.releves} relevés`,`${s.donnees.pannes} WOs · ${s.donnees.machines} machines · ${s.donnees.releves} readings`):""}</p></nav>
      <main className="aimi-main" ref={mainRef}>
        <div className="aimi-crumbs"><span>{full?"AI Intelligence":"AI Copilot"}</span><ChevronRight/><b>{label}</b>{s?.donnees?.charge&&<em>{t("Données du","Data as of")} {fmtDate(s.donnees.charge)}</em>}</div>
        {status.error&&<ErrorBox error={status.error} onRetry={status.reload}/>}
        {full&&!filtres.data&&filtres.loading?<Loading/>:<Section key={section+(focus?.ts||"")} {...props}/>}
      </main>
    </div>
    <nav className="aimi-tabs" aria-label={t("Accès rapide","Quick access")}>{(full?TABS_FULL:TABS).map(([id,fr,en,Icon])=><button type="button" key={id} aria-current={section===id?"page":undefined} className={section===id?"active":""} onClick={()=>go(id)}><Icon/><span>{t(fr,en)}</span></button>)}
      <button type="button" className={navOpen?"active":""} aria-expanded={navOpen} onClick={()=>setNavOpen(v=>!v)}><Menu/><span>{t("Menu","Menu")}</span></button></nav>
  </div>;
}

const LABELS={diagnostic:"Guided diagnosis","copilot-history":"Breakdown history",knowledge:"Repair knowledge",manuals:"Technical manuals"};

export default function AIIntelligence({api,language,onClose,via,access}){
  const value=useMemo(()=>({api,lang:language==="en"?"en":"fr"}),[api,language]);
  useEffect(()=>{if(access?.allowed)api("/api/ai/ouverture",{method:"POST",body:JSON.stringify({via})}).catch(()=>{});document.body.classList.add("aimi-open");return ()=>document.body.classList.remove("aimi-open");},[]);
  return <AiContext.Provider value={value}><Shell onClose={onClose} access={access}/></AiContext.Provider>;
}
