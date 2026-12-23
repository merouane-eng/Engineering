import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "./registerSW";
import {
  Activity, CalendarClock, Gauge, LayoutDashboard, LogOut, Menu,
  Settings, Siren, Users, Wrench, ClipboardPlus, ClipboardList, Search, Plus, Save, X,
  ArrowUpRight, CalendarDays, CheckCircle2, CircleAlert, Clock3, PlusCircle, ClipboardCheck,
  Filter, TrendingUp, Trash2, Pencil, ScanLine, BarChart3, PieChart, Layers, MapPin, Boxes, RotateCcw, Sun, Moon, ShieldAlert, GraduationCap, Printer, Sparkles,
  ShieldCheck, Database, RefreshCw, AlertTriangle, CircleCheck, CircleX, Server, UsersRound, Bug, FolderKanban
} from "lucide-react";
import "./theme/apex.css";
import "./styles.css";
import Effectif from "./EffectifRH.jsx";
import {isClosedPanne,isOpenPanne,panneStatusLabel,canonicalPanneStatus} from "./panneStatus.js";
import HomeDashboard from "./home/HomeDashboard.jsx";
import LocalisationOptions from "./LocalisationOptions.jsx";
import QrPrintPanel from "./qr/QrPrintPanel.jsx";
import MachineQrModal from "./qr/MachineQrModal.jsx";
import {scannedTag,clearScanFromUrl,scannedPart,clearPartFromUrl} from "./qr/qrModel.js";
import PartsPicker from "./parts/PartsPicker.jsx";
import "./failure/panneForm.css";
import "./theme/apexShell.css";
import "./theme/moduleKit.css";
import NotificationBell from "./notifications/NotificationBell.jsx";
import { installSaveConfirmation } from "./saveConfirm/saveConfirm.js";
const MachineScan = React.lazy(() => import("./qr/MachineScan.jsx"));
const QrScanner = React.lazy(() => import("./qr/QrScanner.jsx"));
import MachineCombo from "./failure/MachineCombo.jsx";
import MachinePartsPanel from "./parts/MachinePartsPanel.jsx";
import PmStockConsumption from "./stock/PmStockConsumption.jsx";
import StockRequestPicker from "./stock/StockRequestPicker.jsx";
// Module Stock chargé à la demande.
const StockModule = React.lazy(() => import("./stock/StockModule.jsx"));
const SkillMatrix = React.lazy(() => import("./skills/SkillMatrix.jsx"));
const ProjectsModule = React.lazy(() => import("./projects/ProjectsModule.jsx"));
const WoStockPanel = React.lazy(() => import("./stock/WoStockPanel.jsx"));
const PartScan = React.lazy(() => import("./stock/StockParts.jsx").then(m => ({ default: m.PartScan })));
// Statistiques chargées à la demande (Recharts dans un fichier séparé).
const StatsMaster = React.lazy(() => import("./StatsMaster.jsx"));
// Module privé AI Maintenance Intelligence (Admin / Admin2 uniquement, vérifié par le serveur).
const AIIntelligence = React.lazy(() => import("./ai/AIIntelligence.jsx"));
import MachineForm from "./MachineForm.jsx";
import { useRowLimit, RowLimitBar } from "./table/RowLimit.jsx";
import "./table/dataTable.css";
import {SITES, localisationSite, localisationLabel, localisationName, localisationsForSite, sortLocalisations} from "./locationModel.js";
import {isAdmin,isLead,canManageMachines,canPlanPM,permittedModule,permissionAllowed} from "./accessPolicy.js";
import DesktopSettings from "./DesktopSettings.jsx";
import AccessPermissions from "./AccessPermissions.jsx";
import AdminExcelBar from "./AdminExcelBar.jsx";
import PrintDialog from "./print/PrintDialog.jsx";
import CompanySettings,{CompanyPrintBand} from "./print/CompanySettings.jsx";
import PMPlanning from "./PMPlanning.jsx";
import {mergeRealizations,pmNeedsValidation,pmValidatedBeforeRule} from "./pmCalendarModel.js";
import { useLanguage, LanguageSwitch } from "./i18n.jsx";

const languageForUI=()=>localStorage.getItem("engineering_language")==="en"?"en-GB":"fr-FR";

const modules = [
  ["accueil", "Accueil", LayoutDashboard],
  ["machines", "Machines", Wrench],
  ["effectif", "Effectif", Users],
  ["saisie", "Saisie panne", ClipboardPlus],
  ["liste", "Liste des pannes", ClipboardList],
  ["pm", "Maintenance préventive", CalendarClock],
  ["operating", "Operating Time", Gauge],
  // SOP masqué pour tous les comptes, y compris les administrateurs.
  ["stats", "Statistiques", Activity],
  ["stock", "Stock", Boxes],
  ["skills", "Skill matrix", GraduationCap],
  ["projets", "Gestion de projets", FolderKanban],
  ["control-center", "Centre de contrôle", ShieldCheck],
  ["parametres", "Paramètres", Settings]
];

const fieldsByModule = {
  machines: [
    ["tag", "Tag"], ["designation", "Désignation"], ["site", "Site"], ["unite", "Localisation"],
    ["zone", "Zone"], ["marque", "Marque"], ["modele", "Modèle"], ["actif", "Actif", true]
  ],
  effectif: [
    ["matricule", "Matricule"], ["nom", "Nom"], ["prenom", "Prénom"], ["service", "Service"],
    ["fonction", "Fonction"], ["telephone", "Téléphone"], ["email", "Email"], ["actif", "Actif", true]
  ],
  saisie: [
    ["wo", "WO"], ["date_panne", "Date panne", "date"], ["unite", "Localisation"], ["machine", "Machine"],
    ["probleme", "Problème"], ["service", "Service"], ["statut", "Statut"], ["technicien", "Technicien"]
  ],
  liste: [
    ["wo", "WO"], ["date_panne", "Date panne", "date"], ["unite", "Localisation"], ["service", "Département"], ["area", "Area"], ["machine", "Machine"],
    ["probleme", "Problème"], ["technicien", "Technicien"], ["statut", "Statut"], ["commentaire", "Commentaire"], ["pieces_consommees", "Pièces consommées"]
  ],
  pm: [
    ["machine_tag", "Machine"], ["machine_designation", "Désignation"], ["unite", "Localisation"],
    ["frequence", "Fréquence"], ["date_prevue", "Date prévue", "date"], ["responsable", "Responsable"], ["statut", "Statut"]
  ],
  operating: [
    ["machine", "Machine"], ["date_jour", "Date", "date"], ["heures_planifiees", "Heures planifiées", "number"],
    ["heures_marche", "Heures marche", "number"], ["heures_arret", "Heures arrêt", "number"], ["commentaire", "Commentaire"]
  ],
  sop: [
    ["code","Code"],["titre","Titre"],["version","Version"],["machine","Machine"],
    ["unite","Localisation"],["date_application","Application","date"],["actif","Actif",true]
  ],
  parametres: [
    ["type_liste", "Type"], ["valeur", "Valeur"], ["parent", "Parent"], ["ordre", "Ordre", "number"], ["actif", "Actif", true]
  ]
};

const tables = {
  machines: "machines", effectif: "techniciens", saisie: "pannes", liste: "pannes",
  pm: "pm_programmees", operating: "operating_time", sop: "sop", parametres: "ref_listes"
};

// Cache mémoire des dernières listes chargées (jamais stocké sur le disque) : en revenant sur un
// module, l'écran s'affiche tout de suite avec les données précédentes puis se met à jour.
// Il est vidé après chaque enregistrement (POST/PUT/DELETE) pour ne jamais montrer d'ancienne donnée modifiée.
const apiCache = new Map();
const CACHED_GET = /^\/api\/(modules\/|dashboard$|tables\/pm_realisees$|saisie\/context$|pm\/context$|operating\/context$|effectif\/context$|references\/active$|supabase\/status$)/;
function cachedApi(path) { return apiCache.get(path); }
async function api(path, options = {}) {
  const method = String(options.method || "GET").toUpperCase();
  if (method !== "GET") apiCache.clear();
  const token = localStorage.getItem("engineering_token");
  const response = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) }
  });
  const body = await response.json().catch(() => ({}));
  if (response.status === 401 && token) {
    localStorage.removeItem("engineering_token");
    localStorage.removeItem("engineering_user");
    window.location.reload();
  }
  if (!response.ok) throw new Error(body.error || "Erreur serveur");
  if (method === "GET" && CACHED_GET.test(path)) apiCache.set(path, body);
  else if (method !== "GET") apiCache.clear();
  return body;
}
api.cached = cachedApi;

function Login({ onLogin, language, setLanguage }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [matches, setMatches] = useState({ prefix: "", usernames: [] });
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const passwordInput = useRef(null);
  const [error, setError] = useState("");
  const prefix = username.trim().toLowerCase();
  const suggestions = matches.prefix === prefix ? matches.usernames.filter(value => value.toLowerCase() !== prefix) : [];

  useEffect(() => {
    if (!showSuggestions || prefix.length < 1) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const names = await api("/api/auth/usernames?prefix=" + encodeURIComponent(prefix), {signal:controller.signal});
        if (!controller.signal.aborted) setMatches({prefix, usernames:Array.isArray(names) ? names : []});
      } catch {
        if (!controller.signal.aborted) setMatches({prefix, usernames:[]});
      }
    }, 120);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [prefix, showSuggestions]);

  const expanded = showSuggestions && suggestions.length > 0;
  const suggestionId = index => "login-username-option-" + index;

  function chooseUsername(value) {
    setUsername(value);
    setShowSuggestions(false);
    setActiveSuggestion(-1);
    passwordInput.current?.focus();
  }

  function onUsernameKeyDown(event) {
    if (event.key === "Escape" && expanded) {
      event.preventDefault();
      setShowSuggestions(false);
      setActiveSuggestion(-1);
    } else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && suggestions.length) {
      event.preventDefault();
      setShowSuggestions(true);
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActiveSuggestion(index => index < 0
        ? (step > 0 ? 0 : suggestions.length - 1)
        : (index + step + suggestions.length) % suggestions.length);
    } else if (event.key === "Enter" && expanded && suggestions[activeSuggestion]) {
      event.preventDefault();
      chooseUsername(suggestions[activeSuggestion]);
    }
  }

  const submit = async event => {
    event.preventDefault();
    setError("");
    try {
      const result = await api("/api/auth/login", { method: "POST", body: JSON.stringify({ username, password }) });
      localStorage.setItem("engineering_token", result.token);
      onLogin(result.user);
    } catch (err) {
      setError(err.message);
    }
  };
  return <main className="loginPage">
    <LanguageSwitch language={language} setLanguage={setLanguage} className="loginLanguage" />
    <form className="loginCard" onSubmit={submit}>
      <div className="loginBrand"><img src="/engineering-logo.svg" alt="SOPHAL GMAO" /></div>
      <h1 className="apxLoginTitle">SOPHAL GMAO</h1>
      <p className="apxLoginSubtitle">ENGINEERING MANAGEMENT SYSTEM</p>
      <p className="apxLoginSlogan">Engineering Excellence. Industrial Performance.</p>
      <label id="login-username-label" htmlFor="login-username">Nom d'utilisateur</label>
      <div className="usernameField">
        <input id="login-username" name="username" value={username}
          role="combobox" aria-autocomplete="list" aria-expanded={expanded}
          aria-controls={expanded ? "login-username-suggestions" : undefined}
          aria-activedescendant={expanded && suggestions[activeSuggestion] ? suggestionId(activeSuggestion) : undefined}
          onChange={e => { setUsername(e.target.value); setShowSuggestions(true); setActiveSuggestion(-1); }}
          onFocus={() => setShowSuggestions(true)}
          onBlur={() => { setShowSuggestions(false); setActiveSuggestion(-1); }}
          onKeyDown={onUsernameKeyDown}
          autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus />
        {expanded && <ul className="usernameSuggestions" id="login-username-suggestions" role="listbox"
          aria-labelledby="login-username-label">
          {suggestions.map((value, index) => <li key={value} id={suggestionId(index)} role="option"
            aria-selected={index === activeSuggestion} onPointerDown={event => event.preventDefault()}
            onClick={() => chooseUsername(value)}>{value}</li>)}
        </ul>}
      </div>
      <label htmlFor="login-password">Mot de passe</label>
      <input ref={passwordInput} id="login-password" name="password" type="password" autoComplete="current-password"
        value={password} onChange={e => setPassword(e.target.value)} />
      {error && <div className="formError" role="alert">{error}</div>}
      <button className="primary" type="submit">Se connecter</button>
    </form>
  </main>;
}

function FirstPasswordChange({onComplete,onLogout}) {
 const [current,setCurrent]=useState("");
 const [next,setNext]=useState("");
 const [confirm,setConfirm]=useState("");
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const submit=async e=>{
  e.preventDefault();setError("");
  if(next!==confirm){setError("La confirmation ne correspond pas au nouveau mot de passe.");return;}
  if(next.length<10){setError("Le mot de passe doit contenir au moins 10 caractères.");return;}
  setBusy(true);
  try{
   const result=await api("/api/auth/change-password",{
     method:"POST",body:JSON.stringify({currentPassword:current,newPassword:next})
   });
   localStorage.setItem("engineering_token",result.token);
   onComplete(result.user);
  }catch(e){setError(e.message);}finally{setBusy(false);}
 };
 return <main className="loginPage"><form className="loginCard" onSubmit={submit}>
  <h1>Changer le mot de passe initial</h1>
  <p>Votre matricule sert uniquement à la première connexion. Choisissez maintenant un mot de passe personnel d’au moins 10 caractères.</p>
  <label htmlFor="pwd-current">Mot de passe initial</label>
  <input id="pwd-current" type="password" autoComplete="current-password" required value={current} onChange={e=>setCurrent(e.target.value)}/>
  <label htmlFor="pwd-next">Nouveau mot de passe</label>
  <input id="pwd-next" type="password" autoComplete="new-password" minLength={10} required value={next} onChange={e=>setNext(e.target.value)}/>
  <label htmlFor="pwd-confirm">Confirmer le nouveau mot de passe</label>
  <input id="pwd-confirm" type="password" autoComplete="new-password" minLength={10} required value={confirm} onChange={e=>setConfirm(e.target.value)}/>
  {error&&<div className="formError" role="alert">{error}</div>}
  <button className="primary" type="submit" disabled={busy}>{busy?"Enregistrement…":"Enregistrer mon mot de passe"}</button>
  <button type="button" onClick={onLogout} disabled={busy}>Se déconnecter</button>
 </form></main>;
}

// Bandeau « filtre appliqué depuis l'Accueil », avec bouton pour le retirer.
function PresetBanner({ label, onClear }) {
  if(!label) return null;
  return <div className="presetBanner" role="status"><Filter/><span>Filtre depuis l’Accueil : <strong>{label}</strong></span><button type="button" onClick={onClear} aria-label="Retirer le filtre"><X/> Retirer</button></div>;
}
function StatsAncien() {
  const [dataset,setDataset]=useState({pannes:[],pm:[],operating:[],machines:[],units:[]});
  const [period,setPeriod]=useState("30"),[unit,setUnit]=useState("Toutes les localisations"),[loading,setLoading]=useState(true),[error,setError]=useState("");
  const load=async()=>{
    setLoading(true);setError("");
    const names=["liste","pm","operating","machines","operating/context"],keys=["pannes","pm","operating","machines","units"];
    const results=await Promise.allSettled(names.map(name=>api("/api/modules/"+name)));
    const next={pannes:[],pm:[],operating:[],machines:[],units:[]};
    results.forEach((r,i)=>{if(r.status!=="fulfilled")return;if(keys[i]==="units")next.units=Array.isArray(r.value?.units)?r.value.units:[];else if(Array.isArray(r.value))next[keys[i]]=r.value;});
    if(results.every(r=>r.status==="rejected"))setError("Impossible de charger les statistiques. Vérifiez la connexion puis réessayez.");
    else if(results.some(r=>r.status==="rejected"))setError("Certaines données ne sont pas accessibles. Les indicateurs concernés peuvent être incomplets.");
    setDataset(next);setLoading(false);
  };
  useEffect(()=>{load();},[]);
  const today=new Date(),todayKey=today.toISOString().slice(0,10);
  const dateOf=value=>{if(!value)return null;const d=new Date(String(value).slice(0,10)+"T00:00:00");return Number.isNaN(d.getTime())?null:d;};
  const cutoff=new Date(today);cutoff.setHours(0,0,0,0);
  if(period!=="all")cutoff.setDate(cutoff.getDate()-(period==="year"?364:Number(period)-1));
  const inPeriod=value=>{const d=dateOf(value);return d&&d<=new Date(todayKey+"T23:59:59")&&(period==="all"||d>=cutoff);};
  const inUnit=row=>unit==="Toutes les localisations"||row.unite===unit;
  const pannes=dataset.pannes.filter(row=>inUnit(row)&&inPeriod(row.date_panne));
  const pm=dataset.pm.filter(row=>inUnit(row)&&inPeriod(row.date_prevue));
  const operating=dataset.operating.filter(row=>inPeriod(row.date_jour)&&dataset.machines.some(machine=>machine.tag===row.machine&&dataset.units.includes(machine.unite)&&(unit==="Toutes les localisations"||machine.unite===unit)));
  const open=pannes.filter(row=>isOpenPanne(row.statut));
  const closed=pannes.filter(row=>isClosedPanne(row.statut));
  const realized=["réalisée","realisee","non conforme"];
  const completedPM=pm.filter(row=>realized.includes(String(row.statut||"").toLowerCase()));
  const overduePM=dataset.pm.filter(row=>inUnit(row)&&dateOf(row.date_prevue)&&dateOf(row.date_prevue)<new Date(todayKey+"T00:00:00")&&!realized.includes(String(row.statut||"").toLowerCase()));
  const totalDowntime=pannes.reduce((sum,row)=>sum+Math.max(0,Number(row.downtime||0)),0);
  const operatingHours=operating.reduce((sum,row)=>sum+Math.max(0,Number(row.heures_marche||0)),0);
  const plannedHours=operating.reduce((sum,row)=>sum+Math.max(0,Number(row.heures_planifiees||0)),0);
  const stopHours=operating.reduce((sum,row)=>sum+Math.max(0,Number(row.heures_arret||0)),0);
  const closedDowntime=closed.reduce((sum,row)=>sum+Math.max(0,Number(row.downtime||0)),0);
  const availability=plannedHours>0?Math.max(0,Math.min(100,operatingHours/plannedHours*100)):null;
  const closureRate=pannes.length?closed.length/pannes.length*100:0;
  const pmRate=pm.length?completedPM.length/pm.length*100:0;
  const mttr=closed.length?closedDowntime/closed.length:null;
  const mtbf=pannes.length?operatingHours/pannes.length:null;
  const fmt=value=>new Intl.NumberFormat(languageForUI(),{maximumFractionDigits:1}).format(value);
  const units=["Toutes les localisations",...dataset.units].sort((a,b)=>a.localeCompare(b,"fr"));
  const months=Array.from({length:6},(_,i)=>{const d=new Date(today.getFullYear(),today.getMonth()-5+i,1);return {key:d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0"),label:new Intl.DateTimeFormat(languageForUI(),{month:"short"}).format(d)};});
  const monthly=months.map(m=>({...m,count:dataset.pannes.filter(r=>inUnit(r)&&String(r.date_panne||"").slice(0,7)===m.key).length}));
  const maxMonth=Math.max(1,...monthly.map(m=>m.count));
  const topMachines=Object.entries(pannes.reduce((acc,r)=>{const k=r.machine||"Non renseignée";acc[k]=(acc[k]||0)+1;return acc;},{})).sort((a,b)=>b[1]-a[1]).slice(0,6);
  const maxMachine=Math.max(1,...topMachines.map(r=>r[1]));
  const cards=[
    ["Total des pannes",pannes.length,"Ordres de travail sur la période",ClipboardList,"blue"],
    ["Pannes ouvertes",open.length,"Interventions encore en cours",Siren,"orange"],
    ["Pannes clôturées",closed.length,fmt(closureRate)+" % de clôture",CheckCircle2,"green"],
    ["Temps d’arrêt panne",fmt(totalDowntime/60)+" h","Durée cumulée des WO",Clock3,"red"],
    ["MTTR",mttr===null?"—":fmt(mttr)+" min","Moyenne par panne clôturée",Activity,"violet"],
    ["MTBF estimé",mtbf===null?"—":fmt(mtbf)+" h","Marche / nombre de pannes",Gauge,"cyan"],
    ["Disponibilité",availability===null?"—":fmt(availability)+" %","Marche / heures planifiées saisies",TrendingUp,"green"],
    ["Heures de marche",fmt(operatingHours)+" h","Operating Time enregistré",Gauge,"blue"],
    ["Heures d’arrêt OT",fmt(stopHours)+" h","Heures d’arrêt saisies dans Operating Time",Clock3,"orange"],
    ["PM planifiées",pm.length,"Préventif prévu sur la période",CalendarClock,"cyan"],
    ["PM réalisées",completedPM.length,fmt(pmRate)+" % du planning",CheckCircle2,"green"],
    ["PM en retard",overduePM.length,"À réaliser avant aujourd’hui",CircleAlert,"red"]
  ];
  return <div className="statsPage">
    <div className="statsHero"><div><span className="eyebrow">SOPHAL GMAO · PERFORMANCE & FIABILITÉ</span><h1>Centre de pilotage</h1><p>Une vision consolidée de la performance de maintenance, des arrêts et du préventif.</p><div className="statsHeroMeta"><span><Activity/> Analyse opérationnelle</span><span><CalendarDays/> {new Intl.DateTimeFormat(languageForUI(),{day:"2-digit",month:"long",year:"numeric"}).format(today)}</span></div></div><div className="statsHeroMark"><div className="statsHeroOrbit"/><div className="statsHeroIcon"><BarChart3/></div><span>ENGINEERING</span></div></div>
    <div className="statsToolbar"><div className="statsFilterGroup"><label><CalendarDays/> Période</label><div className="statsPeriod">{[["7","7 jours"],["30","30 jours"],["90","90 jours"],["year","12 mois"],["all","Tout"]].map(([v,l])=><button key={v} className={period===v?"active":""} onClick={()=>setPeriod(v)}>{l}</button>)}</div></div><div className="statsFilterGroup statsUnitFilter"><label><Filter/> Localisation</label><select value={unit} onChange={e=>setUnit(e.target.value)}><LocalisationOptions codes={units}/></select></div><button className="statsReload" onClick={load} disabled={loading}><Activity/> {loading?"Chargement…":"Actualiser"}</button></div>
    {error&&<div className="statsNotice"><CircleAlert/>{error}<button onClick={load}>Réessayer</button></div>}
    <div className="statsSectionTitle"><div><span className="eyebrow">SYNTHÈSE DE PERFORMANCE</span><h2>Indicateurs clés</h2></div><span className="statsScope">{unit} · {period==="all"?"Toutes les périodes":period==="year"?"12 derniers mois":"Derniers "+period+" jours"}</span></div>
    <section className="statsKpiGrid">{cards.map(([label,value,detail,Icon,tone])=><article className="statsKpi" key={label}><div className="statsKpiTop"><span className={"statsKpiIcon "+tone}><Icon/></span><span className="statsKpiTag">KPI</span></div><strong>{loading?"—":value}</strong><b>{label}</b><small>{detail}</small></article>)}</section>
    <section className="statsChartsGrid">
      <article className="statsPanel"><div className="statsPanelHead"><div><span className="eyebrow">TENDANCE</span><h3>Évolution des pannes</h3><p>Nombre de WO déclarés par mois · 6 derniers mois</p></div><span className="statsPanelIcon"><TrendingUp/></span></div><div className="statsBarChart">{monthly.map(m=><div className="statsBarColumn" key={m.key}><strong>{m.count}</strong><div className="statsBarTrack"><span style={{height:Math.max(m.count?5:0,m.count/maxMonth*100)+"%"}}/></div><small>{m.label}</small></div>)}</div></article>
      <article className="statsPanel"><div className="statsPanelHead"><div><span className="eyebrow">ÉTAT DES INTERVENTIONS</span><h3>Répartition des pannes</h3><p>Ouvertes vs clôturées</p></div><span className="statsPanelIcon"><PieChart/></span></div><div className="statsStatusContent"><div className="statsDonut" style={{"--closed":(pannes.length?closed.length/pannes.length*100:0)+"%"}}><div><strong>{pannes.length}</strong><small>Total WO</small></div></div><div className="statsLegend"><div><span className="statsLegendDot open"/><span>Ouvertes</span><strong>{open.length}</strong></div><div><span className="statsLegendDot closed"/><span>Clôturées</span><strong>{closed.length}</strong></div></div></div><div className="statsProgress"><div><span>Taux de clôture</span><strong>{fmt(closureRate)}%</strong></div><span className="statsProgressTrack"><i style={{width:closureRate+"%"}}/></span></div></article>
      <article className="statsPanel"><div className="statsPanelHead"><div><span className="eyebrow">ANALYSE ÉQUIPEMENT</span><h3>Machines les plus en panne</h3><p>Top 6 sur la période sélectionnée</p></div><span className="statsPanelIcon"><Wrench/></span></div>{topMachines.length?<div className="statsRanking">{topMachines.map(([name,value],i)=><div className="statsRankRow" key={name}><span className="statsRankNumber">{String(i+1).padStart(2,"0")}</span><div className="statsRankBody"><div><strong>{name}</strong><b>{value}</b></div><span className="statsRankTrack"><i style={{width:value/maxMachine*100+"%"}}/></span></div></div>)}</div>:<div className="statsEmpty">Aucune panne sur cette sélection.</div>}</article>
      <article className="statsPanel"><div className="statsPanelHead"><div><span className="eyebrow">MAINTENANCE PRÉVENTIVE</span><h3>Respect du planning PM</h3><p>État des interventions préventives</p></div><span className="statsPanelIcon"><CalendarClock/></span></div><div className="statsPmSummary"><div><strong>{pm.length}</strong><span>PM planifiées</span></div><div><strong>{completedPM.length}</strong><span>Réalisées</span></div><div><strong>{overduePM.length}</strong><span>En retard</span></div></div><div className="statsProgress"><div><span>Taux de réalisation</span><strong>{fmt(pmRate)}%</strong></div><span className="statsProgressTrack"><i className="pm" style={{width:Math.min(100,pmRate)+"%"}}/></span></div><div className="statsPmFoot"><span><span className="statsLegendDot closed"/> Réalisées</span><span><span className="statsLegendDot open"/> À suivre</span></div></article>
    </section>
    <section className="statsBottomGrid"><article className="statsPanel statsInsight"><span className="statsInsightIcon"><Gauge/></span><div><span className="eyebrow">FIABILITÉ & DISPONIBILITÉ</span><h3>Lecture des indicateurs</h3><p>{availability===null?"La disponibilité sera calculée dès que des heures planifiées et des heures de marche seront enregistrées dans Operating Time.":"La disponibilité calculée sur les relevés Operating Time est de "+fmt(availability)+" %. Elle repose sur les heures de marche et les heures planifiées renseignées."}</p><p>{mttr===null?"Le MTTR sera disponible après clôture des premiers ordres de travail avec une durée d’arrêt renseignée.":"Le MTTR moyen observé est de "+fmt(mttr)+" minutes sur "+closed.length+" panne(s) clôturée(s)."}</p></div></article><article className="statsPanel"><div className="statsPanelHead"><div><span className="eyebrow">PÉRIMÈTRE</span><h3>Ressources suivies</h3></div><span className="statsPanelIcon"><Users/></span></div><div className="statsResourceRows"><div><Wrench/><span>Machines actives</span><strong>{dataset.machines.filter(r=>dataset.units.includes(r.unite)&&Number(r.actif)===1&&(unit==="Toutes les localisations"||r.unite===unit)).length}</strong></div><div><CalendarClock/><span>Relevés Operating Time</span><strong>{operating.length}</strong></div></div></article></section>
    <div className="statsFooter"><span>SOPHAL GMAO · Tableau de bord statistique</span><span>Indicateurs calculés à partir des enregistrements disponibles</span></div>
  </div>;
}
function PageTitle({ title, subtitle }) {
  return <header className="pageTitle"><div><span className="eyebrow">SOPHAL GMAO</span><h2>{title}</h2><p>{subtitle}</p></div></header>;
}

function MachinePage({ user, preset }) {
  const [presetActive,setPresetActive]=useState(Boolean(preset?.actifOnly));
  const [qrMachine,setQrMachine]=useState(null);
  const [view,setView]=useState(preset?.pieces?"pieces":"parc"),[partsMachine,setPartsMachine]=useState(preset?.machine||"");
  const [rows,setRows]=useState(()=>cachedApi("/api/modules/machines")||[]),[query,setQuery]=useState(""),[site,setSite]=useState(""),[unit,setUnit]=useState(""),[area,setArea]=useState(""),[editing,setEditing]=useState(null),[loading,setLoading]=useState(()=>!cachedApi("/api/modules/machines")),[error,setError]=useState("");
  const [referenceOptions,setReferenceOptions]=useState({});
  const load=async()=>{if(!cachedApi("/api/modules/machines"))setLoading(true);setError("");try{const data=await api("/api/modules/machines");setRows(Array.isArray(data)?data:[]);}catch(e){setError(e.message||"Chargement impossible");}finally{setLoading(false);}};
  useEffect(()=>{load();api("/api/references/active").then(refs=>{const get=type=>refs.filter(r=>r.type_liste===type).map(r=>r.valeur);setReferenceOptions({unite:get("unite"),zone:get("zone"),service:get("service")});}).catch(()=>{});},[]);
  const unique=values=>[...new Set(values.map(v=>String(v||"").trim()).filter(Boolean))].sort((x,y)=>x.localeCompare(y,"fr"));
  const sites=unique(rows.map(r=>r.site||localisationSite(r.unite)));
  const units=localisationsForSite(unique(rows.map(r=>r.unite)),site);
  const areas=unique(rows.filter(r=>(!site||(r.site||localisationSite(r.unite))===site)&&(!unit||r.unite===unit)).map(r=>r.zone));
  const active=v=>v===true||v===1||v==="1"||String(v).toLowerCase()==="true";
  const filtered=rows.filter(r=>[r.tag,r.designation,r.unite,localisationLabel(r.unite),r.site,r.zone,r.marque,r.modele].join(" ").toLowerCase().includes(query.toLowerCase())&&(!site||(r.site||localisationSite(r.unite))===site)&&(!unit||r.unite===unit)&&(!area||r.zone===area)&&(!presetActive||active(r.actif)));
  const machineLimit=useRowLimit(filtered,12);
  const activeCount=rows.filter(r=>active(r.actif)).length,inactiveCount=rows.length-activeCount;
  const unitCount=unique(rows.map(r=>r.unite)).length,siteCount=sites.length,areaCount=unique(rows.map(r=>r.zone)).length;
  const byUnit=unique(rows.map(r=>r.unite)).map(code=>({name:localisationName(code,{withSite:true}),code,count:rows.filter(r=>r.unite===code).length})).sort((x,y)=>y.count-x.count);
  const maxUnit=Math.max(1,...byUnit.map(x=>x.count));
  const save=async values=>{await api(editing?.id?"/api/tables/machines/"+editing.id:"/api/tables/machines",{method:editing?.id?"PUT":"POST",body:JSON.stringify(values)});setEditing(null);load();};
  const remove=async id=>{if(!window.confirm("Supprimer cette machine ?"))return;try{await api("/api/tables/machines/"+id,{method:"DELETE"});load();}catch(e){setError(e.message);}};
  const reset=()=>{setSite("");setUnit("");setArea("");setQuery("");setPresetActive(false);};
  return <div className="machineMaster">
    <style>{`
      .machineMaster{color:var(--apx-text);padding-bottom:28px}.machineMaster .mm-hero{display:flex;justify-content:space-between;align-items:center;gap:20px;padding:27px 30px;margin:4px 0 19px;border-radius:20px;color:var(--apx-on-accent);background:linear-gradient(115deg,var(--apx-primary-soft),var(--apx-primary-solid) 62%,var(--apx-primary-solid));box-shadow:0 12px 30px color-mix(in srgb, var(--apx-primary) 12%, transparent)}.machineMaster .mm-eyebrow{font-size:10px;font-weight:800;letter-spacing:1.6px;color:var(--apx-primary)}.machineMaster .mm-hero h1{font-size:26px;margin:9px 0 6px;color:var(--apx-text)}.machineMaster .mm-hero p{margin:0;color:var(--apx-text);font-size:13px}.machineMaster .mm-heroIcon{width:62px;height:62px;display:grid;place-items:center;border:1px solid #ffffff38;border-radius:18px;background:#ffffff18}.machineMaster .mm-heroIcon svg{width:30px;height:30px}
      .machineMaster .mm-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:18px}.machineMaster .mm-kpi{padding:15px 17px;border:1px solid var(--apx-border);border-radius:15px;background:var(--apx-surface);box-shadow:0 5px 18px color-mix(in srgb, var(--apx-primary) 3%, transparent);min-width:0}.machineMaster .mm-kpiTop{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}.machineMaster .mm-kpiIcon{width:35px;height:35px;display:grid;place-items:center;border-radius:11px;background:var(--apx-primary-soft);color:var(--apx-primary)}.machineMaster .mm-kpiIcon svg{width:18px;height:18px}.machineMaster .mm-kpi:nth-child(2) .mm-kpiIcon{background:var(--apx-bg);color:var(--apx-success-text)}.machineMaster .mm-kpi:nth-child(3) .mm-kpiIcon{background:var(--apx-violet-soft);color:var(--apx-violet)}.machineMaster .mm-kpi:nth-child(4) .mm-kpiIcon{background:var(--apx-warning-soft);color:var(--apx-warning-text)}.machineMaster .mm-kpi strong{display:block;font-size:27px;color:var(--apx-primary);font-weight:850}.machineMaster .mm-kpi span:last-child{display:block;margin-top:5px;color:var(--apx-muted);font-size:11px;font-weight:650}
      .machineMaster .mm-toolbar{display:flex;align-items:end;justify-content:space-between;gap:12px;margin-bottom:13px}.machineMaster .mm-sectionTitle h2{margin:3px 0 0;font-size:17px;color:var(--apx-text)}.machineMaster .mm-filters{display:grid;grid-template-columns:minmax(190px,1.5fr) repeat(3,minmax(130px,1fr)) auto;gap:9px;padding:13px;margin-bottom:16px;border:1px solid var(--apx-border);border-radius:14px;background:var(--apx-surface)}.machineMaster .mm-field{display:flex;flex-direction:column;gap:6px;min-width:0}.machineMaster .mm-field label{font-size:10px;font-weight:800;color:var(--apx-muted)}.machineMaster .mm-field input,.machineMaster .mm-field select{box-sizing:border-box;width:100%;height:39px;min-width:0;border:1px solid var(--apx-border);border-radius:9px;background:var(--apx-field);color:var(--apx-text-2);padding:0 10px;font:inherit;font-size:11px;outline:none}.machineMaster .mm-reset{height:39px;display:flex;align-items:center;gap:6px;padding:0 11px;border:1px solid var(--apx-border);border-radius:9px;background:var(--apx-surface-2);color:var(--apx-muted);font-size:10px;font-weight:750;cursor:pointer;white-space:nowrap}.machineMaster .mm-reset svg{width:14px;height:14px}
      .machineMaster .mm-content{display:grid;grid-template-columns:minmax(0,1fr) 260px;gap:14px;align-items:start}.machineMaster .mm-listPanel,.machineMaster .mm-sidePanel{border:1px solid var(--apx-border);border-radius:15px;background:var(--apx-surface);box-shadow:0 5px 18px color-mix(in srgb, var(--apx-primary) 3%, transparent);min-width:0}.machineMaster .mm-listHead{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:15px 17px;border-bottom:1px solid var(--apx-border)}.machineMaster .mm-listHead h3{margin:0;font-size:13px;color:var(--apx-text-2)}.machineMaster .mm-listHead span{font-size:10px;color:var(--apx-muted)}.machineMaster .mm-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding:13px}.machineMaster .mm-machine{padding:13px;border:1px solid var(--apx-border);border-radius:12px;background:linear-gradient(145deg,var(--apx-surface),var(--apx-surface-2));min-width:0}.machineMaster .mm-machineTop{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}.machineMaster .mm-tag{display:inline-flex;padding:5px 8px;border-radius:7px;background:var(--apx-primary-soft);color:var(--apx-primary);font-size:10px;font-weight:850}.machineMaster .mm-status{display:inline-flex;align-items:center;gap:5px;font-size:9px;font-weight:750;color:var(--apx-success-text)}.machineMaster .mm-status.off{color:var(--apx-warning-text)}.machineMaster .mm-status i{width:6px;height:6px;border-radius:50%;background:currentColor}.machineMaster .mm-machine h4{margin:10px 0 4px;font-size:13px;color:var(--apx-text);line-height:1.35;overflow-wrap:anywhere}.machineMaster .mm-machineMeta{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}.machineMaster .mm-machineMeta span{display:inline-flex;align-items:center;gap:5px;padding:6px 7px;border-radius:7px;background:var(--apx-bg);color:var(--apx-muted);font-size:9px;font-weight:650}.machineMaster .mm-machineMeta svg{width:12px;height:12px}.machineMaster .mm-machineFoot{display:flex;justify-content:flex-end;gap:6px;margin-top:11px;padding-top:9px;border-top:1px solid var(--apx-border)}.machineMaster .mm-machineFoot button{padding:6px 8px;border:1px solid var(--apx-border);border-radius:7px;background:var(--apx-surface);color:var(--apx-text-2);font-size:9px;font-weight:750;cursor:pointer}.machineMaster .mm-machineFoot button.dangerText{color:var(--apx-danger-text)}
      .machineMaster .mm-sidePanel{padding:15px}.machineMaster .mm-sidePanel h3{margin:0 0 4px;font-size:12px;color:var(--apx-text-2)}.machineMaster .mm-sidePanel>p{margin:0 0 15px;font-size:9px;color:var(--apx-muted)}.machineMaster .mm-unitRow{margin:12px 0}.machineMaster .mm-unitLabel{display:flex;justify-content:space-between;gap:8px;margin-bottom:6px;font-size:10px;color:var(--apx-muted)}.machineMaster .mm-unitLabel strong{color:var(--apx-text-2)}.machineMaster .mm-track{height:6px;overflow:hidden;border-radius:9px;background:var(--apx-surface-3)}.machineMaster .mm-track i{display:block;height:100%;border-radius:9px;background:linear-gradient(90deg,var(--apx-primary-solid),var(--apx-primary-solid))}.machineMaster .mm-sideStats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:16px;padding-top:13px;border-top:1px solid var(--apx-border)}.machineMaster .mm-sideStats div{padding:9px;border-radius:9px;background:var(--apx-surface-2)}.machineMaster .mm-sideStats strong{display:block;font-size:18px;color:var(--apx-primary)}.machineMaster .mm-sideStats span{font-size:9px;color:var(--apx-muted)}.machineMaster .mm-empty{padding:35px 15px;text-align:center;color:var(--apx-muted);font-size:11px}.machineMaster .mm-empty svg{display:block;width:25px;height:25px;margin:0 auto 9px;color:var(--apx-muted)}.machineMaster .mm-notice{margin-bottom:12px;padding:10px 12px;border:1px solid var(--apx-border);border-radius:9px;background:var(--apx-surface-2);color:var(--apx-danger-text);font-size:11px}
      @media(max-width:1100px){.machineMaster .mm-content{grid-template-columns:1fr}.machineMaster .mm-sidePanel{display:none}}@media(max-width:850px){.machineMaster .mm-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.machineMaster .mm-filters{grid-template-columns:repeat(2,minmax(0,1fr))}.machineMaster .mm-search{grid-column:1/-1}}@media(max-width:600px){.machineMaster .mm-hero{padding:21px 17px}.machineMaster .mm-hero h1{font-size:21px}.machineMaster .mm-grid{grid-template-columns:1fr}.machineMaster .mm-filters{grid-template-columns:1fr}.machineMaster .mm-search{grid-column:auto}.machineMaster .mm-toolbar{align-items:stretch;flex-direction:column}}
    `}</style>
    <section className="mm-hero"><div><span className="mm-eyebrow">SOPHAL GMAO · ASSET MANAGEMENT</span><h1>Parc machines</h1><p>Explorez vos équipements par site, localisation et zone, et suivez votre parc en un coup d'œil.</p></div><div className="mm-heroIcon"><Wrench/></div></section>
    <div className="mm-viewTabs" role="tablist"><button type="button" className={view==="parc"?"active":""} onClick={()=>setView("parc")}>Parc machines</button><button type="button" className={view==="pieces"?"active":""} onClick={()=>setView("pieces")}>Pièces de rechange</button><button type="button" className={view==="qr"?"active":""} onClick={()=>setView("qr")}>Codes QR</button></div>
    {view==="qr"?<QrPrintPanel machines={rows}/>:view==="pieces"?<MachinePartsPanel api={api} user={user} machines={rows} machine={partsMachine} onMachine={setPartsMachine}/>:<>
    <section className="mm-kpis">
      <article className="mm-kpi"><div className="mm-kpiTop"><span className="mm-kpiIcon"><Wrench/></span><span className="eyebrow">PARC TOTAL</span></div><strong>{loading?"—":rows.length}</strong><span>Machines référencées</span></article>
      <article className="mm-kpi"><div className="mm-kpiTop"><span className="mm-kpiIcon"><Activity/></span><span className="eyebrow">EN SERVICE</span></div><strong>{loading?"—":activeCount}</strong><span>Machines actives</span></article>
      <article className="mm-kpi"><div className="mm-kpiTop"><span className="mm-kpiIcon"><Layers/></span><span className="eyebrow">ORGANISATION</span></div><strong>{loading?"—":unitCount}</strong><span>Localisations couvertes</span></article>
      <article className="mm-kpi"><div className="mm-kpiTop"><span className="mm-kpiIcon"><MapPin/></span><span className="eyebrow">LOCALISATION</span></div><strong>{loading?"—":areaCount}</strong><span>Areas / zones</span></article>
    </section>
    <div className="mm-toolbar"><div className="mm-sectionTitle"><span className="eyebrow">EXPLORATEUR DU PARC</span><h2>Équipements</h2></div>{permissionAllowed(user,"machines","create")&&<button className="primary" onClick={()=>setEditing({site:"Site 01",unite:"",departement:isAdmin(user)?"":(user.service||"")})}><Plus/> Ajouter une machine</button>}</div>
    <section className="mm-filters">
      <div className="mm-field mm-search"><label>RECHERCHE RAPIDE</label><input placeholder="Tag, désignation, marque…" value={query} onChange={e=>setQuery(e.target.value)}/></div>
      <div className="mm-field"><label>SITE</label><select value={site} onChange={e=>{setSite(e.target.value);setUnit("");setArea("");}}><option value="">Tous les sites</option>{SITES.map(v=><option key={v} value={v}>{v}</option>)}</select></div>
       <div className="mm-field"><label>LOCALISATION</label><select value={unit} onChange={e=>{setUnit(e.target.value);setArea("");}}><option value="">Toutes les localisations</option><LocalisationOptions codes={units}/></select></div>
      <div className="mm-field"><label>AREA / ZONE</label><select value={area} onChange={e=>setArea(e.target.value)}><option value="">Toutes les zones</option>{areas.map(v=><option key={v} value={v}>{v}</option>)}</select></div>
      <button className="mm-reset" onClick={reset}><RotateCcw/> Effacer</button>
    </section>
    <PresetBanner label={presetActive?"Machines en service":""} onClear={()=>setPresetActive(false)}/>
    {error&&<div className="mm-notice">{error}</div>}
    <section className="mm-content"><article className="mm-listPanel">
      <div className="mm-listHead"><h3>Liste des équipements</h3><span>{filtered.length} / {rows.length} machine(s)</span></div>
      {loading?<div className="mm-empty">Chargement du parc machines…</div>:filtered.length?<><RowLimitBar state={machineLimit} unit="machine(s)"/><div className="mm-grid">{machineLimit.visible.map(row=><article className="mm-machine" key={row.id||row.tag}>
        <div className="mm-machineTop"><span className="mm-tag">{row.tag||"SANS TAG"}</span><span className={active(row.actif)?"mm-status":"mm-status off"}><i/>{active(row.actif)?"En service":"Inactive"}</span></div>
        <h4>{row.designation||"Machine sans désignation"}</h4><div className="mm-machineMeta"><span><MapPin/>{row.site||localisationSite(row.unite)}</span><span><Layers/>{localisationLabel(row.unite)||"Localisation non définie"}</span><span><MapPin/>{row.zone||"Zone non définie"}</span><span><Users/>{row.departement||"Équipement partagé"}</span></div>
        {(row.marque||row.modele)&&<div className="mm-machineMeta"><span>{[row.marque,row.modele].filter(Boolean).join(" · ")}</span></div>}
        <div className="mm-machineFoot"><button onClick={()=>window.dispatchEvent(new CustomEvent("engineering:open-machine",{detail:row.tag}))}>Fiche intelligente</button><button onClick={()=>setQrMachine(row)}>QR code</button><button onClick={()=>{setPartsMachine(row.tag);setView("pieces");}}>Pièces de rechange</button>{permissionAllowed(user,"machines","edit")&&<button onClick={()=>setEditing(row)}>Modifier</button>}{isAdmin(user)&&<button className="dangerText" onClick={()=>remove(row.id)}>Supprimer</button>}</div>
      </article>)}</div></>:<div className="mm-empty"><Wrench/>Aucune machine ne correspond à ces filtres.</div>}
    </article><aside className="mm-sidePanel"><h3>Répartition par localisation</h3><p>Nombre d'équipements par localisation et site</p>
      {byUnit.length?byUnit.map(item=><div className="mm-unitRow" key={item.name}><div className="mm-unitLabel"><span>{item.name}</span><strong>{item.count}</strong></div><div className="mm-track"><i style={{width:(item.count/maxUnit*100)+"%"}}/></div></div>):<div className="mm-empty">Aucune donnée</div>}
      <div className="mm-sideStats"><div><strong>{siteCount}</strong><span>Sites</span></div><div><strong>{inactiveCount}</strong><span>Inactives</span></div></div>
    </aside></section></>}
    {qrMachine&&<MachineQrModal machine={qrMachine} onClose={()=>setQrMachine(null)}/>}
    {editing&&<MachineForm user={user} values={editing} locations={[...(referenceOptions.unite||[]),...rows.map(r=>r.unite)]} zones={[...(referenceOptions.zone||[]),...rows.map(r=>r.zone).filter(Boolean)]} departments={referenceOptions.service||[]} onClose={()=>setEditing(null)} onSave={save}/>}
  </div>;
}

const techKey=value=>String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+/g," ").trim();

const panneStatusChoices=(statuses,current)=>{const values=[...new Set([...(statuses?.length?statuses:["Open","Close"]),"Open","Close",current].filter(v=>v&&String(v).trim()).map(canonicalPanneStatus))];return values.map(value=>({value,label:value==="Open"||value==="Close"?panneStatusLabel(value,languageForUI()):value}));};

function PanneStatusSelect({ value, statuses, onChange, disabled, className="", ...rest }) {
  const current=canonicalPanneStatus(value);
  return <select className={"bl-statusSelect "+(isClosedPanne(current)?"closed":"open")+(className?" "+className:"")} value={current} disabled={disabled} onChange={e=>onChange(e.target.value)} {...rest}>{panneStatusChoices(statuses,current).map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>;
}

function DataPage({ module, user, preset, onNavigate }) {
  const defs = fieldsByModule[module];
  const [statusFilter,setStatusFilter]=useState(module==="liste"?(preset?.status||""):"");
  const [presetLabel,setPresetLabel]=useState(module==="liste"?(preset?.label||""):"");
  const [rows,setRows]=useState(()=>cachedApi("/api/modules/"+module)||[]), [query,setQuery]=useState(module==="liste"?(preset?.query||""):""), [editing,setEditing]=useState(null);
  const [context,setContext]=useState(()=>(module==="liste"&&cachedApi("/api/saisie/context"))||{units:[],services:[],zones:[],technicians:[]});
  const [unitFilter,setUnitFilter]=useState(""), [departmentFilter,setDepartmentFilter]=useState(""), [areaFilter,setAreaFilter]=useState(""), [technicianFilter,setTechnicianFilter]=useState(""), [machineFilter,setMachineFilter]=useState(""), [monthFilter,setMonthFilter]=useState(module==="liste"?(preset?.month||""):"");
  const load=()=>api("/api/modules/"+module).then(setRows);
  const [woStock,setWoStock]=useState(null);
  const [printAsk,setPrintAsk]=useState(null);
  const [activeTechs,setActiveTechs]=useState(null), [selected,setSelected]=useState(()=>new Set()), [deleteAsk,setDeleteAsk]=useState(null), [deleteBusy,setDeleteBusy]=useState(false), [listMessage,setListMessage]=useState(null);
  useEffect(()=>{load().catch(()=>setRows([]));if(module==="liste"){api("/api/saisie/context").then(setContext).catch(()=>setContext({units:[],services:[],zones:[],technicians:[]}));api("/api/pannes/techniciens-actifs").then(data=>setActiveTechs(new Set((data.actifs||[]).map(techKey)))).catch(()=>setActiveTechs(null));}},[module]);
  const canDeletePannes=module==="liste"&&isAdmin(user);
  const canSelectPannes=module==="liste";
  const toggleSelected=id=>setSelected(current=>{const next=new Set(current);next.has(id)?next.delete(id):next.add(id);return next;});
  const confirmDelete=async()=>{const ids=deleteAsk||[];setDeleteBusy(true);try{const result=await api("/api/pannes/supprimer",{method:"POST",body:JSON.stringify({ids})});setSelected(new Set());setDeleteAsk(null);setListMessage({ok:result?.supprimees??ids.length});await load();}catch(err){setDeleteAsk(null);setListMessage({err:err.message});}finally{setDeleteBusy(false);}};
  const filtered=rows.filter(row=>{if(!JSON.stringify(row).toLowerCase().includes(query.toLowerCase()))return false;if(module!=="liste")return true;const date=String(row.date_panne||"").slice(0,10);return(!unitFilter||row.unite===unitFilter)&&(!departmentFilter||row.service===departmentFilter)&&(!areaFilter||(row.area||row.zone)===areaFilter)&&(!technicianFilter||row.technicien===technicianFilter)&&(!machineFilter||String(row.machine||"").trim()===machineFilter)&&(!monthFilter||date.startsWith(monthFilter))&&(!statusFilter||(statusFilter==="open"?isOpenPanne(row.statut):isClosedPanne(row.statut)));});
  const rowLimit=useRowLimit(filtered);
  const save=async values=>{const table=tables[module];await api(editing?.id?"/api/tables/"+table+"/"+editing.id:"/api/tables/"+table,{method:editing?.id?"PUT":"POST",body:JSON.stringify(values)});setEditing(null);load();};
  const [statusBusy,setStatusBusy]=useState(null);
  const changeStatus=async(row,value)=>{if(canonicalPanneStatus(row.statut)===value)return;setStatusBusy(row.id);setListMessage(null);try{const updated=await api("/api/tables/pannes/"+row.id,{method:"PUT",body:JSON.stringify({statut:value})});setRows(current=>current.map(r=>r.id===row.id?{...r,...updated}:r));if(updated?.avertissement)setListMessage({err:updated.avertissement,kind:"status"});else setListMessage({info:"WO "+(row.wo??row.id)+" : statut « "+(value==="Open"||value==="Close"?panneStatusLabel(value,languageForUI()):value)+" » enregistré."});}catch(err){setListMessage({err:err.message,kind:"status"});}finally{setStatusBusy(null);}};
  const remove=async id=>{if(!window.confirm("Supprimer cet élément ?"))return;await api("/api/tables/"+tables[module]+"/"+id,{method:"DELETE"});load();};
  const title=modules.find(item=>item[0]===module)?.[1]||module;
  const unique=values=>[...new Set(values.filter(value=>value&&String(value).trim()).map(value=>String(value).trim()))].sort((a,b)=>a.localeCompare(b,"fr"));
  const units=unique([...(context.units||[]),...rows.map(r=>r.unite)]), departments=unique([...(context.services||[]),...rows.map(r=>r.service)]), areas=unique([...(context.zones||[]),...rows.map(r=>r.area||r.zone)]), technicians=unique([...(context.technicians||[]).map(t=>typeof t==="string"?t:t.name),...rows.map(r=>r.technicien)]);
  // Machines ayant au moins une panne, limitées à la localisation choisie.
  const machineChoices=unique(rows.filter(r=>!unitFilter||r.unite===unitFilter).map(r=>r.machine));
  const openCount=rows.filter(r=>isOpenPanne(r.statut)).length, closedCount=rows.length-openCount, currentMonth=new Date().toISOString().slice(0,7), monthCount=rows.filter(r=>String(r.date_panne||"").slice(0,7)===currentMonth).length;
  const reset=()=>{setQuery("");setUnitFilter("");setDepartmentFilter("");setAreaFilter("");setTechnicianFilter("");setMachineFilter("");setMonthFilter("");setStatusFilter("");setPresetLabel("");};
  return <div className={module==="liste"?"breakdownListMaster":""}>
    <PageTitle title={title} subtitle={filtered.length+" / "+rows.length+" enregistrement(s)"} />
    {module==="liste"&&<>
      <section className="bl-kpis">
        <article className="bl-kpi"><div className="bl-kpiTop"><span>TOTAL DES PANNES</span><span className="bl-kpiIcon bl-blue"><ClipboardList/></span></div><strong>{rows.length}</strong><small>Toutes les déclarations enregistrées</small></article>
        <article className="bl-kpi"><div className="bl-kpiTop"><span>OUVERTES</span><span className="bl-kpiIcon bl-orange"><CircleAlert/></span></div><strong>{openCount}</strong><small>Interventions à traiter / en cours</small></article>
        <article className="bl-kpi"><div className="bl-kpiTop"><span>CLÔTURÉES</span><span className="bl-kpiIcon bl-green"><CheckCircle2/></span></div><strong>{closedCount}</strong><small>Interventions terminées</small></article>
        <article className="bl-kpi"><div className="bl-kpiTop"><span>CE MOIS-CI</span><span className="bl-kpiIcon bl-violet"><CalendarDays/></span></div><strong>{monthCount}</strong><small>Pannes déclarées ce mois</small></article>
      </section>
      <section className="bl-filters">
        <div className="bl-search"><Search/><input placeholder="Rechercher WO, machine, problème..." value={query} onChange={e=>setQuery(e.target.value)}/></div>
        <div className="bl-filter"><label>Localisation</label><select value={unitFilter} onChange={e=>{setUnitFilter(e.target.value);setMachineFilter("");}}><option value="">Toutes les localisations</option><LocalisationOptions codes={units}/></select></div>
        <div className="bl-filter bl-machineFilter"><label>Machine</label><select value={machineFilter} onChange={e=>setMachineFilter(e.target.value)}><option value="">Toutes les machines ({machineChoices.length})</option>{machineFilter&&!machineChoices.includes(machineFilter)&&<option value={machineFilter}>{machineFilter}</option>}{machineChoices.map(v=><option key={v} value={v}>{v}</option>)}</select></div>
        <div className="bl-filter"><label>Département</label><select value={departmentFilter} onChange={e=>setDepartmentFilter(e.target.value)}><option value="">Tous les départements</option>{departments.map(v=><option key={v} value={v}>{v}</option>)}</select></div>
        <div className="bl-filter"><label>Area / Zone</label><select value={areaFilter} onChange={e=>setAreaFilter(e.target.value)}><option value="">Toutes les areas</option>{areas.map(v=><option key={v} value={v}>{v}</option>)}</select></div>
        <div className="bl-filter"><label>Technicien</label><select value={technicianFilter} className={technicianFilter&&activeTechs&&!activeTechs.has(techKey(technicianFilter))?"bl-inactiveSelected":""} onChange={e=>setTechnicianFilter(e.target.value)}><option value="">Tous les techniciens</option>{technicians.filter(v=>!activeTechs||activeTechs.has(techKey(v))).map(v=><option key={v} value={v}>{v}</option>)}{activeTechs&&technicians.some(v=>!activeTechs.has(techKey(v)))&&<optgroup label={String(languageForUI()).startsWith("en")?"Inactive technicians":"Techniciens inactifs"} className="bl-inactiveGroup">{technicians.filter(v=>!activeTechs.has(techKey(v))).map(v=><option key={v} value={v} className="bl-inactive" style={{color:"var(--apx-danger)"}}>{v}</option>)}</optgroup>}</select></div>
        <div className="bl-filter"><label>Mois</label><input type="month" value={monthFilter} onChange={e=>setMonthFilter(e.target.value)}/></div><button className="bl-reset" onClick={reset}>Réinitialiser</button>
      </section>
      <PresetBanner label={presetLabel} onClear={reset}/>
      <div className="bl-count"><span><strong>{filtered.length}</strong> panne(s) affichée(s) sur {rows.length}</span><span>Filtres cumulables · Données inchangées</span><button type="button" className="prn-listBtn" disabled={!filtered.length} onClick={()=>setPrintAsk({rows:filtered,label:"Liste filtrée : "+filtered.length+" work order(s) affiché(s)"})}><Printer/> Imprimer la liste</button></div>
      {listMessage&&<div className={"bl-message"+(listMessage.err?" err":"")} role="status">{listMessage.info?<span>{listMessage.info}</span>:listMessage.err?<><span>{listMessage.kind==="status"?"Statut :":"Suppression impossible :"}</span> {listMessage.err}</>:<><strong>{listMessage.ok}</strong> <span>panne(s) supprimée(s).</span></>}<button type="button" onClick={()=>setListMessage(null)} aria-label="Fermer"><X/></button></div>}
      {canSelectPannes&&selected.size>0&&<div className={"bl-selectionBar"+(canDeletePannes?"":" prn-bar")}><span><strong>{selected.size}</strong> panne(s) sélectionnée(s)</span><button type="button" onClick={()=>setSelected(new Set())}>Désélectionner</button><button type="button" className="prn-primary" onClick={()=>setPrintAsk({rows:rows.filter(r=>selected.has(r.id)),label:"Work orders sélectionnés"})}><Printer/> Imprimer la sélection</button>{canDeletePannes&&<button type="button" className="bl-deleteMany" onClick={()=>setDeleteAsk([...selected])}><Trash2/> Supprimer la sélection</button>}</div>}
    </>}
    {module!=="liste"&&<section className="toolbar"><div className="search"><Search/><input placeholder="Rechercher..." value={query} onChange={e=>setQuery(e.target.value)}/></div>{permissionAllowed(user,module,"create")&&<button className="primary" onClick={()=>setEditing({})}><Plus/> Ajouter</button>}</section>}
    <RowLimitBar state={rowLimit} unit={module==="liste"?"panne(s)":"ligne(s)"}/>
    <div className={"tableWrap"+(rowLimit.expanded?" rl-scroll":"")}><table><thead><tr>{canSelectPannes&&<th className="bl-check"><input type="checkbox" aria-label="Tout sélectionner" checked={rowLimit.visible.length>0&&rowLimit.visible.every(row=>selected.has(row.id))} onChange={e=>setSelected(e.target.checked?new Set(rowLimit.visible.map(row=>row.id)):new Set())}/></th>}{defs.map(([key,label])=><th key={key}>{label}</th>)}<th/></tr></thead><tbody>{rowLimit.visible.map(row=><tr key={row.id} className={selected.has(row.id)?"bl-selected":""}>{canSelectPannes&&<td className="bl-check"><input type="checkbox" aria-label="Sélectionner" checked={selected.has(row.id)} onChange={()=>toggleSelected(row.id)}/></td>}{defs.map(([key])=><td key={key} data-i18n-skip={["probleme","commentaire","pieces_consommees"].includes(key)?"":undefined} className={key==="technicien"?"bl-technician-cell":""}>{key==="actif"?(row[key]?"Oui":"Non"):key==="unite"?localisationName(row.unite,{withSite:true}):key==="technicien"?<span className="bl-tech"><i>{String(row[key]||"—").slice(0,1).toUpperCase()}</i>{row[key]||"—"}</span>:key==="wo"?<span className="bl-wo">{row[key]??"—"}</span>:key==="statut"&&module==="liste"?(permissionAllowed(user,module,"edit")&&row.peut_modifier===true?<PanneStatusSelect value={row.statut} statuses={context.statuses} disabled={statusBusy===row.id} aria-label={"Statut du WO "+(row.wo??"")} onChange={value=>changeStatus(row,value)}/>:<span className={"bl-statusTag "+(isClosedPanne(row.statut)?"closed":"open")}>{panneStatusLabel(row.statut,languageForUI())}</span>):row[key]??"—"}</td>)}<td className="actions">{module==="liste"&&<button type="button" className="prn-rowBtn" title={"Imprimer le WO "+(row.wo??"")} aria-label={"Imprimer le WO "+(row.wo??"")} onClick={()=>setPrintAsk({rows:[row]})}><Printer/></button>}{permissionAllowed(user,module,"edit")&&(module!=="liste"||row.peut_modifier===true)&&<button onClick={()=>setEditing(row)}>Modifier</button>}{module==="liste"&&permissionAllowed(user,"stock","view")&&<button title="Pièces du stock de ce WO : demandes, réservations, sorties" onClick={()=>setWoStock(row)}>Pièces</button>}{module!=="liste"&&isAdmin(user)&&<button className="dangerText" onClick={()=>remove(row.id)}>Supprimer</button>}{canDeletePannes&&<button className="dangerText" onClick={()=>setDeleteAsk([row.id])}>Supprimer</button>}</td></tr>)}</tbody></table>{!filtered.length&&<div className="empty">Aucun résultat</div>}</div>
    {deleteAsk&&<div className="modalBack" role="dialog" aria-modal="true"><div className="modal bl-confirm"><div className="bl-confirmIcon"><Trash2/></div><h3>{deleteAsk.length>1?"Supprimer les pannes sélectionnées ?":"Supprimer cette panne ?"}</h3><p><strong>{deleteAsk.length}</strong> panne(s) seront supprimées définitivement.</p><p>Les pièces de rechange saisies dans ces pannes seront aussi supprimées de l'historique. Le référentiel des machines est conservé.</p><div className="modalActions"><button type="button" disabled={deleteBusy} onClick={()=>setDeleteAsk(null)}>Annuler</button><button type="button" className="bl-deleteMany" disabled={deleteBusy} onClick={confirmDelete}><Trash2/> {deleteBusy?"Suppression...":"Supprimer définitivement"}</button></div></div></div>}
    {printAsk&&<PrintDialog type="wo" rows={printAsk.rows} scopeLabel={printAsk.label} onClose={()=>setPrintAsk(null)}/>}
    {woStock&&<React.Suspense fallback={null}><WoStockPanel api={api} panne={woStock} onClose={()=>setWoStock(null)}/></React.Suspense>}
    {editing&&<Editor fields={module==="liste"&&!isLead(user)?defs.filter(([key])=>["probleme","area","statut","commentaire","pieces_consommees"].includes(key)):defs} values={editing} options={{unite:units,...(module==="liste"?{statutPanne:context.statuses||[]}:{})}} onClose={()=>setEditing(null)} onSave={save}/>}
  </div>;
}
function FailureEntry({ user, preset }) {
  const empty = { wo: "", statut: "Close", service: "", technicien: "", unite: "", machine: "", area: "", probleme: "", commentaire: "", date_panne: "", date_debut: "", date_fin: "", downtime: "" };
  const [context, setContext] = useState({ units: [], machines: [], services: [], zones: [], technicians: [], technician: "", service: "" });
  const [pieceContext, setPieceContext] = useState({ catalog: [], machineParts: [], history: [] });
  const [pieces, setPieces] = useState([]);
  const [pieceDraft, setPieceDraft] = useState({ selected: "", nom_piece: "", reference_piece: "", quantite: 1 });
  const [pieceFormOpen, setPieceFormOpen] = useState(false);
  const [newPiece, setNewPiece] = useState({ reference: "", nom: "", description: "" });
  const [draft, setDraft] = useState(empty);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState("");
  const [stockReq, setStockReq] = useState({ mode: "demande", priorite: "Normale", lignes: [] });
  const [savedInfo, setSavedInfo] = useState("");
  useEffect(() => {
    api("/api/saisie/context").then(data => {
      setContext(data);
      const scanned = preset?.machine ? (data.machines || []).find(m => m.tag === preset.machine) : null;
      setDraft(current => ({ ...current, unite: scanned?.unite || sortLocalisations(data.units)[0] || "", machine: scanned?.tag || "", area: scanned?.zone || "", technicien: data.technician, service: data.service }));
      if (preset?.machine && !scanned) setError("Machine " + preset.machine + " non disponible pour la saisie dans votre périmètre.");
    }).catch(() => setError("Impossible de charger les localisations autorisées"));
  }, []);
  useEffect(() => {
    api(`/api/pieces/context${draft.machine ? `?machine=${encodeURIComponent(draft.machine)}` : ""}`)
      .then(setPieceContext).catch(() => setPieceContext({ catalog: [], machineParts: [], history: [] }));
  }, [draft.machine]);
  const machines = context.machines.filter(row => !draft.unite || row.unite === draft.unite);
  const calculatedDowntime = () => {
    if (!draft.date_debut || !draft.date_fin) return "";
    const start = new Date(draft.date_debut);
    const end = new Date(draft.date_fin);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return "";
    return Math.round((end - start) / 60000);
  };
  const downtime = calculatedDowntime();
  // Afficher d'abord les pièces de la machine dans le sélecteur principal.
  // Les autres références du catalogue restent accessibles sans doublons.
  const machineCatalog= draft.machine ? pieceContext.machineParts : [];
  const machineCatalogIds=new Set(machineCatalog.map(piece=>String(piece.id)));
  const otherCatalog=pieceContext.catalog.filter(piece=>!machineCatalogIds.has(String(piece.id)));
  const selectPiece = id => {
    const selected = machineCatalog.find(piece => String(piece.id) === String(id)) ||
      pieceContext.catalog.find(piece => String(piece.id) === String(id));
    setPieceDraft(current=>({ ...current, selected: id,
      nom_piece: selected?.nom || "", reference_piece: selected?.reference || "" }));
  };
  const addPiece = () => {
    if (!pieceDraft.nom_piece.trim()) return;
    setPieces(current => [...current, {
      piece_id: pieceDraft.selected ? Number(pieceDraft.selected) : null,
      nom_piece: pieceDraft.nom_piece.trim(),
      reference_piece: pieceDraft.reference_piece.trim(),
      quantite: Math.max(1, Number(pieceDraft.quantite || 1))
    }]);
    setPieceDraft({ selected: "", nom_piece: "", reference_piece: "", quantite: 1 });
  };
  const createPiece = async event => {
    event.preventDefault();
    if (!newPiece.nom.trim()) return;
    const piece = await api("/api/pieces", { method: "POST", body: JSON.stringify({ ...newPiece, machine: draft.machine }) });
    await api(`/api/pieces/context${draft.machine ? `?machine=${encodeURIComponent(draft.machine)}` : ""}`).then(setPieceContext);
    setPieceDraft({ selected: String(piece.id), nom_piece: piece.nom, reference_piece: piece.reference || "", quantite: 1 });
    setPieceFormOpen(false);
    setNewPiece({ reference: "", nom: "", description: "" });
  };
  const selectTechnician = name => {
    const selected = context.technicians.find(item => item.name === name);
    setDraft(current => ({ ...current, technicien: name, service: selected?.service || current.service }));
  };
  const submit = async event => {
    event.preventEvent?.();
    event.preventDefault();
    setError(""); setSaved(false);
    try {
      const splitDateTime = value => {
        if (!value) return { date: "", time: "" };
        const [date, timeWithSeconds = ""] = String(value).replace("T", " ").split(" ");
        return { date, time: timeWithSeconds.slice(0, 5) };
      };
      const formatDesktopDateTime = value => {
        if (!value) return "";
        const { date, time } = splitDateTime(value);
        return date && time ? `${date} ${time}` : date;
      };
      const panneDateTime = splitDateTime(draft.date_panne);
      const created = await api("/api/pannes", {
        method: "POST",
        body: JSON.stringify({
          ...draft,
          date_panne: panneDateTime.date,
          heure_panne: panneDateTime.time,
          date_debut: formatDesktopDateTime(draft.date_debut),
          date_fin: formatDesktopDateTime(draft.date_fin),
          wo: draft.wo.trim(),
          service: user.role === "admin" ? draft.service : context.service,
          technicien: user.role === "admin" ? draft.technicien : context.technician,
          downtime: downtime !== "" ? Number(downtime) : Number(draft.downtime || 0),
          pieces,
          ...(stockReq.lignes.length ? { stock_demande: { ...stockReq, lignes: stockReq.lignes.map(l => ({ piece_id: l.piece_id, quantite: Number(l.quantite) || 0 })) } } : {})
        })
      });
      const st = created?.stock;
      setSavedInfo(created?.avertissement || (st ? (st.mode === "sortie" ? `Pièces sorties du stock : ${st.sorti}.` : st.mode === "reserver" ? `Pièces réservées : ${st.reserve} sur ${st.demande_qte}.` : `Demande de pièces ${st.demande?.numero} envoyée : elle apparaît dans Stock › Demandes de pièces pour approbation puis sortie par le magasinier.`) : ""));
      setSaved(true);
      setPieces([]);
      setStockReq({ mode: stockReq.mode, priorite: "Normale", lignes: [] });
      setPieceDraft({ selected: "", nom_piece: "", reference_piece: "", quantite: 1 });
      setDraft({ ...empty, unite: context.units[0] || "", technicien: context.technician, service: context.service });
    } catch (err) { setError(err.message); }
  };
  const steps=[
    {n:"01",t:"Identification",d:"WO · Machine · Zone",done:Boolean(draft.wo&&draft.date_panne&&draft.unite&&draft.machine&&draft.area)},
    {n:"02",t:"Description",d:"Symptômes · Commentaire",done:Boolean(draft.probleme&&draft.commentaire)},
    {n:"03",t:"Intervention",d:"Équipe · Downtime",done:Boolean(draft.date_debut&&draft.date_fin&&(user.role==="admin"?draft.technicien&&draft.service:context.technician))},
    {n:"04",t:"Pièces & validation",d:"Stock · Historique",done:pieces.length>0||stockReq.lignes.length>0}
  ];
  const progress=Math.round(steps.slice(0,3).filter(x=>x.done).length/3*100);
  const selectedMachine=machines.find(item=>item.tag===draft.machine);
  return !permissionAllowed(user,"saisie","create")?<div className="formError">Vous pouvez consulter cette rubrique, mais la création de pannes est désactivée pour votre compte.</div>:<div className="panneForm">
    <header className="pf-hero">
      <div className="pf-heroIcon"><ClipboardPlus/></div>
      <div className="pf-heroText"><span className="pf-eyebrow">SOPHAL GMAO · WORK ORDER MANAGEMENT</span><h1>Déclaration d'une panne</h1><p>De la détection à la clôture, assurez une traçabilité complète de l'intervention.</p></div>
      <div className="pf-progress" aria-label="Progression"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.5" className="pf-ringBg"/><circle cx="18" cy="18" r="15.5" className="pf-ring" style={{strokeDasharray:(progress*0.974)+" 100"}}/></svg><b>{progress}%</b><small>Complété</small></div>
    </header>
    <nav className="pf-steps">{steps.map(x=><a key={x.n} href={"#pf-step-"+x.n} className={x.done?"pf-step done":"pf-step"}><b>{x.done?<CheckCircle2/>:x.n}</b><span><strong>{x.t}</strong><small>{x.d}</small></span></a>)}</nav>
    {saved&&<div className="pf-alert ok"><CheckCircle2/> Panne enregistrée avec succès.{savedInfo?" "+savedInfo:""}</div>}{error&&<div className="pf-alert err"><CircleAlert/> {error}</div>}
    <form className="pf-layout" onSubmit={submit}>
      <div className="pf-main">
      <section className="pf-card" id="pf-step-01"><div className="pf-head"><span className="pf-num">01</span><div><h3>Identification de la panne</h3><p>Informations essentielles sur l'équipement concerné.</p></div><span className="pf-icon pf-blue"><ClipboardList/></span></div>
        <div className="pf-grid">
          <label>N° WO <span className="pf-hint">Référence de l'ordre de travail</span><input required value={draft.wo||""} onChange={e=>setDraft({...draft,wo:e.target.value})} placeholder="Ex. WO-2026-001"/></label>
          <label>Date et heure de la panne<input type="datetime-local" required value={draft.date_panne||""} onChange={e=>setDraft({...draft,date_panne:e.target.value})}/></label>
          <label>Localisation<select required value={draft.unite} onChange={e=>setDraft({...draft,unite:e.target.value,machine:""})}><option value="">Sélectionner...</option><LocalisationOptions codes={context.units}/></select></label>
          <label>Machine <span className="pf-hint">Recherche par tag ou par nom</span><MachineCombo machines={context.machines||[]} unite={draft.unite} value={draft.machine} onSelect={found=>setDraft(current=>found?{...current,machine:found.tag,unite:found.unite||current.unite,area:found.zone||""}:{...current,machine:""})}/></label>
          <label className="pf-full">Zone<input required list="failure-zones" value={draft.area} onChange={e=>setDraft({...draft,area:e.target.value})} placeholder="Zone de la machine ou saisir une zone"/><datalist id="failure-zones">{context.zones.map(zone=><option key={zone} value={zone}/>)}</datalist></label>
        </div>
      </section>
      <section className="pf-card" id="pf-step-02"><div className="pf-head"><span className="pf-num">02</span><div><h3>Description de l'anomalie</h3><p>Décrivez le défaut constaté et les circonstances.</p></div><span className="pf-icon pf-orange"><CircleAlert/></span></div><div className="pf-grid">
        <label className="pf-full">Problème<textarea required value={draft.probleme} onChange={e=>setDraft({...draft,probleme:e.target.value})} placeholder="Décrivez le symptôme, l'anomalie ou le défaut observé..."/></label>
        <label className="pf-full">Commentaire<textarea required value={draft.commentaire} onChange={e=>setDraft({...draft,commentaire:e.target.value})} placeholder="Informations complémentaires utiles..."/></label>
      </div></section>
      <section className="pf-card" id="pf-step-03"><div className="pf-head"><span className="pf-num">03</span><div><h3>Suivi de l'intervention</h3><p>Affectation de l'équipe et suivi chronologique.</p></div><span className="pf-icon pf-violet"><Wrench/></span></div><div className="pf-grid">
        <label>Service de maintenance<select required value={user.role==="admin"?draft.service:context.service} disabled={user.role!=="admin"} onChange={e=>setDraft({...draft,service:e.target.value})}><option value="">Sélectionner...</option>{context.services.map(service=><option key={service} value={service}>{service}</option>)}</select></label>
        <label>Technicien{user.role==="admin"?<select required value={draft.technicien} onChange={e=>selectTechnician(e.target.value)}><option value="">Sélectionner...</option>{context.technicians.map(item=><option key={item.name} value={item.name}>{item.name}</option>)}</select>:<input value={context.technician} disabled/>}</label>
        <label>Début de l'intervention<input required type="datetime-local" value={draft.date_debut||""} onChange={e=>setDraft({...draft,date_debut:e.target.value})}/></label>
        <label>Fin de l'intervention<input required type="datetime-local" value={draft.date_fin||""} onChange={e=>{const value=e.target.value;setDraft(current=>({...current,date_fin:value,statut:value?"Close":(current.date_fin?"Open":current.statut)}));}}/></label>
        <label>Downtime <span className="pf-hint">Calcul automatique en minutes</span><input type="number" min="0" readOnly value={draft.downtime||downtime} placeholder="Calcul automatique"/></label>
        <label>Statut {draft.date_fin&&<span className="pf-hint">Clôturé automatiquement avec la date de fin</span>}<select value={canonicalPanneStatus(draft.statut)} onChange={e=>{const value=e.target.value;if(draft.date_fin&&!isClosedPanne(value))setConfirmOpen(value);else setDraft({...draft,statut:value});}}>{panneStatusChoices(context.statuses,draft.statut).map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
      </div></section>
      <section className="pf-card" id="pf-step-04"><div className="pf-head"><span className="pf-num">04</span><div><h3>Pièces de rechange</h3><p>Demandez des pièces du stock pour ce WO, ou déclarez une pièce hors stock.</p></div><span className="pf-icon pf-teal"><Wrench/></span></div>
        {permissionAllowed(user,"stock","view")&&<div className="pf-sub"><h4><Boxes size={16}/> Pièces du stock</h4><StockRequestPicker api={api} machine={draft.machine} value={stockReq} onChange={setStockReq}/></div>}
        <details className="pf-sub pf-outStock" open={pieces.length>0||!permissionAllowed(user,"stock","view")}><summary><h4>Pièces hors stock (historique et référentiel machine)</h4></summary>
          <p className="pf-note">Choisissez une pièce dans l’historique ou le référentiel de la machine, ou saisissez une nouvelle pièce : elle sera ajoutée automatiquement à l’historique et au référentiel après l’enregistrement de la panne.</p>
          <PartsPicker api={api} machine={draft.machine} value={pieces} onChange={setPieces}/></details>
      </section>
      <section className="pf-card"><div className="pf-head"><span className="pf-num pf-numGhost"><ClipboardCheck/></span><div><h3>Historique des pièces utilisées</h3><p>Traçabilité des consommations précédentes pour cette machine.</p></div></div>
        {draft.machine&&pieceContext.history.length>0&&<div className="pf-history"><table><thead><tr><th>Date</th><th>Origine</th><th>WO</th><th>Machine</th><th>Pièce</th><th>Référence</th><th>Quantité</th><th>Action</th></tr></thead><tbody>{pieceContext.history.slice(0,50).map(piece=><tr key={(piece.source||"")+piece.id}><td>{piece.date_utilisation||"—"}</td><td><span className={"pf-src pf-src-"+String(piece.source||"Panne").toLowerCase()}>{piece.source||"Panne"}</span></td><td>{piece.wo||"—"}</td><td>{piece.machine}</td><td>{piece.nom}</td><td>{piece.reference||"—"}</td><td>{piece.quantite}</td><td><button type="button" className="pf-reuse" onClick={()=>setPieces(current=>[...current,{piece_id:piece.piece_id||null,nom_piece:piece.nom,reference_piece:piece.reference||"",quantite:1}])}>Réutiliser</button></td></tr>)}</tbody></table></div>}
        {!draft.machine&&<div className="pf-empty">Sélectionnez une machine pour afficher son historique.</div>}{draft.machine&&!pieceContext.history.length&&<div className="pf-empty">Aucun historique de pièce pour cette machine.</div>}
      </section>
      </div>
      <aside className="pf-side"><div className="pf-summary">
        <span className="pf-eyebrow2">RÉSUMÉ</span>
        <div className="pf-machine"><b>{draft.machine||"—"}</b><small>{selectedMachine?.designation||"Machine non sélectionnée"}</small></div>
        <dl>
          <div><dt>Localisation</dt><dd>{draft.unite?localisationName(draft.unite,{withSite:true}):"En attente"}</dd></div>
          <div><dt>Zone</dt><dd>{draft.area||"—"}</dd></div>
          <div><dt>Durée calculée</dt><dd>{downtime!==""?downtime+" min":"À déterminer"}</dd></div>
          <div><dt>État</dt><dd><span className={"pf-status "+(isClosedPanne(draft.statut)?"closed":"open")}>{panneStatusLabel(draft.statut,languageForUI())}</span></dd></div>
          <div><dt>Pièces</dt><dd>{pieces.length}</dd></div>
        </dl>
        <div className="pf-bar"><i style={{width:progress+"%"}}/></div>
        <p>Vérifiez les informations avant de valider la déclaration.</p>
        <button className="pf-submit" type="submit"><Save/> Enregistrer la panne</button>
      </div></aside>
    </form>
    {confirmOpen&&<div className="modalBack" role="dialog" aria-modal="true"><div className="modal pf-confirm"><div className="pf-confirmIcon"><CircleAlert/></div><h3>Laisser ce work order ouvert ?</h3><p>La date de fin d'intervention est renseignée : le work order est normalement clôturé. Voulez-vous vraiment le laisser ouvert ?</p><div className="modalActions"><button type="button" onClick={()=>setConfirmOpen("")}>Non, le clôturer</button><button type="button" className="primary" onClick={()=>{const value=confirmOpen;setConfirmOpen("");setDraft(current=>({...current,statut:value}));}}>Oui, le laisser ouvert</button></div></div></div>}
    {pieceFormOpen&&<div className="modalBack"><form className="modal" onSubmit={createPiece}><div className="modalHead"><h3>Nouvelle pièce de rechange</h3><button className="iconButton" type="button" onClick={()=>setPieceFormOpen(false)}><X/></button></div><div className="formGrid"><label>Nom<input required value={newPiece.nom} onChange={e=>setNewPiece({...newPiece,nom:e.target.value})}/></label><label>Référence<input value={newPiece.reference} onChange={e=>setNewPiece({...newPiece,reference:e.target.value})}/></label><label>Description<input value={newPiece.description} onChange={e=>setNewPiece({...newPiece,description:e.target.value})}/></label></div><div className="modalActions"><button type="button" onClick={()=>setPieceFormOpen(false)}>Annuler</button><button className="primary" type="submit"><Save/> Ajouter la pièce</button></div></form></div>}
  </div>;
}

function Editor({ fields, values, onClose, onSave, options={} }) {
  const [draft, setDraft] = useState(values);
  const submit = event => { event.preventDefault(); onSave(draft); };
  return <div className="modalBack">
    <form className="modal" onSubmit={submit}>
      <div className="modalHead"><h3>{values.id ? "Modifier" : "Nouvel élément"}</h3><button type="button" className="iconButton" onClick={onClose}><X /></button></div>
      <div className="formGrid">{fields.map(([key, label, kind]) => <label key={key}>{label}
        {kind === true ? <select value={draft[key] ?? 1} onChange={e => setDraft({ ...draft, [key]: Number(e.target.value) })}><option value={1}>Oui</option><option value={0}>Non</option></select>
          : key==="statut"&&options.statutPanne ? <PanneStatusSelect value={draft[key]??"Open"} statuses={options.statutPanne} onChange={value=>setDraft({...draft,[key]:value})}/>
          : key==="unite"&&options.unite?.length ? <select value={draft[key]??""} onChange={e=>setDraft({...draft,[key]:e.target.value})}><option value="">Sélectionner…</option><LocalisationOptions codes={[...options.unite,draft[key]].filter(Boolean)}/></select>
          : options[key]?.length ? <select value={draft[key]??""} onChange={e=>setDraft({...draft,[key]:e.target.value})}>
            <option value="">Sélectionner…</option>
            {[...new Set([...(options[key]||[]),draft[key]].filter(Boolean))].map(value=><option key={value} value={value}>{value}</option>)}
            </select>
          : kind === "date" ? <input type="date" value={draft[key] || ""} onChange={e => setDraft({ ...draft, [key]: e.target.value })} />
          : kind === "number" ? <input type="number" step="0.1" value={draft[key] ?? ""} onChange={e => setDraft({ ...draft, [key]: Number(e.target.value) })} />
          : <input value={draft[key] ?? ""} onChange={e => setDraft({ ...draft, [key]: e.target.value })} />}
      </label>)}</div>
      <div className="modalActions"><button type="button" onClick={onClose}>Annuler</button><button className="primary" type="submit"><Save /> Enregistrer</button></div>
    </form>
  </div>;
}

function AccessSettings({ user }) {
  const [users, setUsers] = useState([]);
  const load = () => api("/api/modules/effectif").then(setUsers);
  useEffect(() => { load().catch(() => setUsers([])); }, []);
  const changeRole = async (id, role) => { await api(`/api/users/${id}/role`, { method: "PUT", body: JSON.stringify({ role }) }); load(); };
  const changePassword = async id => {
    const password = window.prompt("Nouveau mot de passe (4 caractères minimum)");
    if (!password) return;
    await api(`/api/users/${id}/password`, { method: "PUT", body: JSON.stringify({ password }) });
    alert("Mot de passe mis à jour.");
  };
  return <div>
    <PageTitle title="Paramètres & accès" subtitle="Gestion des rôles et comptes" />
    <div className="tableWrap"><table><thead><tr><th>Nom</th><th>Utilisateur</th><th>Fonction</th><th>Rôle</th><th /></tr></thead><tbody>
      {users.map(row => {
        const role = row.role || (row.is_admin ? "admin" : /superviseur|supervisor/i.test(row.fonction || "") ? "superviseur" : /magasinier|storekeeper/i.test(row.fonction || "") ? "magasinier" : "technicien");
        return <tr key={row.id}><td>{row.nom} {row.prenom || ""}</td><td>{row.username}</td><td>{row.fonction}</td>
          <td><select value={role} disabled={row.id === user.id} onChange={e => changeRole(row.id, e.target.value)}>
            <option value="technicien">Technicien</option><option value="magasinier">Magasinier</option><option value="superviseur">Superviseur</option><option value="admin">Administrateur</option>
          </select></td><td><button onClick={() => changePassword(row.id)}>Mot de passe</button></td></tr>;
      })}
    </tbody></table></div>
    <CompanySettings />
    <AccessPermissions api={api} />
    <DesktopSettings />
  </div>;
}

function EffectifAncien({ user }) {
  const [rows, setRows] = useState([]);
  const [context, setContext] = useState({ units: [], services: [], functions: [] });
  const [form, setForm] = useState(null), [query, setQuery] = useState(""), [error, setError] = useState("");
  const [unitFilter, setUnitFilter] = useState(""), [functionFilter, setFunctionFilter] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState(""), [statusFilter, setStatusFilter] = useState("all");
  const load = () => api("/api/modules/effectif").then(setRows);
  useEffect(() => {
    load().catch(() => setRows([]));
    api("/api/effectif/context").then(setContext).catch(() => setContext({ units: [], services: [], functions: [] }));
  }, []);
  const openNew = () => setForm({ matricule:"",nom:"",prenom:"",service:"",fonction:"",telephone:"",email:"",date_recrutement:"",date_depart:"",actif:true,is_admin:false,toutes_unites:false,units:[] });
  const openEdit = row => setForm({ ...row, actif:Boolean(row.actif), is_admin:Boolean(row.is_admin), toutes_unites:Boolean(row.toutes_unites), units:Array.isArray(row.units)?row.units:[] });
  const save = async event => {
    event.preventDefault(); setError("");
    if (!form.matricule || !form.nom || !form.service || !form.fonction) { setError("Matricule, nom, département et fonction sont obligatoires."); return; }
    try {
      await api(form.id ? "/api/effectif/" + form.id : "/api/effectif", { method:form.id?"PUT":"POST", body:JSON.stringify(form) });
      setForm(null); load();
    } catch(err) { setError(err.message); }
  };
  const toggleUnit = unite => setForm(current => ({ ...current, units:current.units.includes(unite)?current.units.filter(value=>value!==unite):[...current.units,unite] }));
  const active = value => value===true || value===1 || value==="1" || value==="true";
  const rowUnits = row => Array.isArray(row.units)?row.units:(row.unite?[row.unite]:[]);
  const unique = values => [...new Set(values.filter(value=>value&&String(value).trim()).map(value=>String(value).trim()))].sort((a,b)=>a.localeCompare(b,"fr"));
  const unitOptions = unique([...(context.units||[]),...rows.flatMap(rowUnits)]);
  const departmentOptions = unique([...(context.services||[]),...rows.map(row=>row.service)]);
  const functionOptions = unique([...(context.functions||[]),...rows.map(row=>row.fonction)]);
  const filtered = rows.filter(row =>
    JSON.stringify(row).toLowerCase().includes(query.trim().toLowerCase()) &&
    (!unitFilter || active(row.toutes_unites) || rowUnits(row).includes(unitFilter)) &&
    (!functionFilter || row.fonction===functionFilter) &&
    (!departmentFilter || row.service===departmentFilter) &&
    (statusFilter==="all" || (statusFilter==="active"?active(row.actif):!active(row.actif)))
  );
  const activeCount=rows.filter(row=>active(row.actif)).length, inactiveCount=rows.length-activeCount;
  const resetFilters=()=>{setQuery("");setUnitFilter("");setFunctionFilter("");setDepartmentFilter("");setStatusFilter("all");};
  return <div className="effectifMaster">
    <section className="ef-hero"><div><span className="ef-eyebrow">SOPHAL GMAO · HUMAN RESOURCES</span><h1>Gestion des effectifs</h1><p>Une vue claire des équipes, des affectations et des compétences par localisation.</p></div><div className="ef-heroIcon"><Users /></div></section>
    <section className="ef-kpis">
      <article className="ef-kpi"><div className="ef-kpiTop"><span className="ef-kpiIcon blue"><Users /></span><span className="ef-kpiTag">EFFECTIF</span></div><strong>{rows.length}</strong><small>Collaborateurs enregistrés</small></article>
      <article className="ef-kpi"><div className="ef-kpiTop"><span className="ef-kpiIcon green"><CheckCircle2 /></span><span className="ef-kpiTag">DISPONIBILITÉ</span></div><strong>{activeCount}</strong><small>Collaborateurs actifs</small></article>
      <article className="ef-kpi"><div className="ef-kpiTop"><span className="ef-kpiIcon violet"><Layers /></span><span className="ef-kpiTag">ORGANISATION</span></div><strong>{departmentOptions.length}</strong><small>Départements représentés</small></article>
      <article className="ef-kpi"><div className="ef-kpiTop"><span className="ef-kpiIcon orange"><MapPin /></span><span className="ef-kpiTag">COUVERTURE</span></div><strong>{unitOptions.length}</strong><small>Localisations référencées · {inactiveCount} inactif(s)</small></article>
    </section>
    <section className="ef-toolbar">
      <div className="ef-search"><Search /><input placeholder="Rechercher un nom, matricule, email..." value={query} onChange={e=>setQuery(e.target.value)} /></div>
      <div className="ef-filter"><label><MapPin /> Localisation</label><select value={unitFilter} onChange={e=>setUnitFilter(e.target.value)}><option value="">Toutes les localisations</option>{unitOptions.map(value=><option key={value} value={value}>{value}</option>)}</select></div>
      <div className="ef-filter"><label><Users /> Fonction</label><select value={functionFilter} onChange={e=>setFunctionFilter(e.target.value)}><option value="">Toutes les fonctions</option>{functionOptions.map(value=><option key={value} value={value}>{value}</option>)}</select></div>
      <div className="ef-filter"><label><Layers /> Département</label><select value={departmentFilter} onChange={e=>setDepartmentFilter(e.target.value)}><option value="">Tous les départements</option>{departmentOptions.map(value=><option key={value} value={value}>{value}</option>)}</select></div>
      <div className="ef-filter"><label><Filter /> Statut</label><select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="all">Tous les statuts</option><option value="active">Actifs</option><option value="inactive">Inactifs</option></select></div>
      <button className="ef-reset" onClick={resetFilters}><RotateCcw /> Réinitialiser</button>
      {user.role==="admin" && <button className="primary ef-add" onClick={openNew}><Plus /> Ajouter</button>}
    </section>
    <div className="ef-results"><span><strong>{filtered.length}</strong> résultat(s) affiché(s) sur {rows.length}</span><span>Filtres combinables · Mise à jour à la demande</span></div>
    {error && <div className="formError">{error}</div>}
    {filtered.length ? <section className="ef-grid">{filtered.map(row=>{
      const units=rowUnits(row), initials=((row.prenom||"").trim().slice(0,1)+(row.nom||"").trim().slice(0,1)).toUpperCase()||"—";
      return <article className="ef-person" key={row.id||row.matricule}>
        <div className="ef-personHead"><span className="ef-avatar">{initials}</span><div className="ef-personName"><strong>{[row.prenom,row.nom].filter(Boolean).join(" ")||"Nom non renseigné"}</strong><small>Matricule : {row.matricule||"—"}</small></div><span className={"ef-status "+(active(row.actif)?"on":"off")}>{active(row.actif)?"ACTIF":"INACTIF"}</span></div>
        <div className="ef-personRole"><Users /> {row.fonction||"Fonction non renseignée"}</div>
        <div className="ef-personMeta">
          <div className="ef-metaRow"><span>Département</span><strong>{row.service||"—"}</strong></div>
          <div className="ef-metaRow"><span>Localisations</span><div className="ef-unitTags">{active(row.toutes_unites)?<span>Toutes les localisations</span>:units.length?units.map(value=><span key={value}>{value}</span>):<span>Non affecté</span>}</div></div>
          <div className="ef-metaRow"><span>Téléphone</span><strong>{row.telephone||"—"}</strong></div>
          <div className="ef-metaRow"><span>Email</span><strong>{row.email||"—"}</strong></div>
        </div>
        {user.role==="admin" && <div className="ef-personFoot"><button onClick={()=>openEdit(row)}><Save /> Modifier</button></div>}
      </article>;
    })}</section>:<div className="ef-empty"><Users /><strong>Aucun collaborateur ne correspond aux filtres.</strong><span>Modifiez les critères ou réinitialisez les filtres.</span></div>}
    {form && <div className="modalBack"><form className="modal" onSubmit={save}>
      <div className="modalHead"><h3>{form.id?"Modifier l'effectif":"Ajouter un technicien"}</h3><button type="button" className="iconButton" onClick={()=>setForm(null)}><X /></button></div>
      <div className="formGrid">
        <label>Matricule *<input required value={form.matricule} onChange={e=>setForm({...form,matricule:e.target.value})}/></label>
        <label>Nom *<input required value={form.nom} onChange={e=>setForm({...form,nom:e.target.value})}/></label>
        <label>Prénom<input value={form.prenom||""} onChange={e=>setForm({...form,prenom:e.target.value})}/></label>
        <label>Département *<select required value={form.service||""} onChange={e=>setForm({...form,service:e.target.value})}><option value="">Sélectionner</option>{context.services.map(value=><option key={value} value={value}>{value}</option>)}</select></label>
        <label>Fonction *<select required value={form.fonction||""} onChange={e=>setForm({...form,fonction:e.target.value})}><option value="">Sélectionner</option>{context.functions.map(value=><option key={value} value={value}>{value}</option>)}</select></label>
        <label>Téléphone<input value={form.telephone||""} onChange={e=>setForm({...form,telephone:e.target.value})}/></label>
        <label>Email<input type="email" value={form.email||""} onChange={e=>setForm({...form,email:e.target.value})}/></label>
        <label>Date de recrutement<input type="date" value={form.date_recrutement||""} onChange={e=>setForm({...form,date_recrutement:e.target.value})}/></label>
        <label>Date de départ<input type="date" value={form.date_depart||""} onChange={e=>setForm({...form,date_depart:e.target.value})}/></label>
      </div>
      <fieldset className="unitPicker"><legend>Localisations</legend><label><input type="checkbox" checked={Boolean(form.toutes_unites)} onChange={e=>setForm({...form,toutes_unites:e.target.checked})}/> Toutes les localisations</label>
        {!form.toutes_unites && <div className="unitGrid">{context.units.map(unite=><label key={unite}><input type="checkbox" checked={form.units.includes(unite)} onChange={()=>toggleUnit(unite)}/> {unite}</label>)}</div>}
      </fieldset>
      <div className="formGrid"><label><input type="checkbox" checked={Boolean(form.actif)} onChange={e=>setForm({...form,actif:e.target.checked})}/> Actif</label><label><input type="checkbox" checked={Boolean(form.is_admin)} onChange={e=>setForm({...form,is_admin:e.target.checked})}/> Administrateur</label></div>
      {error && <div className="formError">{error}</div>}
      <div className="modalActions"><button type="button" onClick={()=>setForm(null)}>Annuler</button><button className="primary" type="submit"><Save /> Enregistrer</button></div>
    </form></div>}
  </div>;
}
const personKey=value=>String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const PM_DONE=new Set(["réalisée","realisee","réalisé","realise","done","completed"]);
function PmValidationStatus({ row }) {
  const isDone=PM_DONE.has(String(row.statut||"").trim().toLowerCase());
  if(!isDone)return <span className="pm-vstatus planned">{row.statut||"—"}</span>;
  if(row.date_validation)return <span className="pm-vstatus validated" title={String(row.date_validation).slice(0,16)}><CheckCircle2/> <span>Validée</span> <small>{row.valide_par}</small></span>;
  if(pmNeedsValidation(row))return <span className="pm-vstatus pending"><Clock3/> <span>À valider</span></span>;
  return <span className="pm-vstatus validated"><CheckCircle2/> <span>Validée</span> <small>{row.responsable||""}</small> <small>· avant déc. 2026</small></span>;
}

function PreventiveMaintenance({ user, preset }) {
  const [rows, setRows] = useState(() => {
    const data = cachedApi("/api/modules/pm"), realizations = cachedApi("/api/tables/pm_realisees");
    return Array.isArray(data) ? mergeRealizations(data, Array.isArray(realizations) ? realizations : []) : [];
  });
  const [presetLabel,setPresetLabel] = useState(preset?.label||"");
  const [dueBy,setDueBy] = useState(preset?.dueBy||"");
  const [context, setContext] = useState({ units: [], machines: [], technicians: [], technician: "", frequencies: [] });
  const [query, setQuery] = useState(preset?.query||"");
  const [filterUnit, setFilterUnit] = useState("");
  const [filterStatus, setFilterStatus] = useState(preset?.status||"");
  const [filterMonth, setFilterMonth] = useState(preset?.month||"");
  const [pmView,setPmView] = useState(preset?"liste":"planning");
  const [serviceDrafts, setServiceDrafts] = useState({});
  const [form, setForm] = useState(null);
  const [realization, setRealization] = useState(null);
  const [error, setError] = useState("");
  const [realizationDraft, setRealizationDraft] = useState({ date_debut: "", date_fin: "", commentaire: "", technicien: "" });

  const load = () => Promise.all([
    api("/api/modules/pm"),
    api("/api/tables/pm_realisees").catch(()=>[])
  ]).then(([data,realizations])=>{
    setRows(mergeRealizations(Array.isArray(data)?data:[],Array.isArray(realizations)?realizations:[]));
    setError("");
  }).catch(err=>{setError("Chargement des PM impossible : "+(err?.message||"Erreur serveur"));});
  useEffect(() => {
    load();
    api("/api/pm/context").then(data => {
      setContext(data);
      setRealizationDraft(current => ({ ...current, technicien: data.technician }));
    }).catch(() => setContext({ units: [], machines: [], technicians: [], technician: "", frequencies: [] }));
  }, []);

  const filteredMachines = context.machines.filter(machine => !form?.unite || machine.unite === form.unite);
  const units = [...new Set([...(context.units || []), ...rows.map(r => r.unite)].filter(Boolean))].sort((a,b) => a.localeCompare(b,"fr"));
  const done = r => ["réalisée","realisee","réalisé","realise","done","completed"].includes(String(r.statut || "").trim().toLowerCase());
  const filtered = rows.filter(r => JSON.stringify(r).toLowerCase().includes(query.toLowerCase()) && (!filterUnit || r.unite === filterUnit) && (!filterMonth || String(r.date_prevue || "").slice(0,7) === filterMonth) && (!dueBy || String(r.date_prevue || "").slice(0,10) <= dueBy) && (!filterStatus || (filterStatus === "done" ? done(r) : filterStatus === "to_validate" ? pmNeedsValidation(r) : filterStatus === "validated" ? (Boolean(r.date_validation) || pmValidatedBeforeRule(r)) : !done(r))));
  const pmLimit = useRowLimit(filtered);
  const realizedCount = filtered.filter(done).length;
  const plannedCount = filtered.length - realizedCount;
  const completion = filtered.length ? Math.round(realizedCount / filtered.length * 100) : 0;
  const resetFilters = () => {setQuery("");setFilterUnit("");setFilterStatus("");setFilterMonth("");setDueBy("");setPresetLabel("");};
  const canPlan = canPlanPM(user);
  const meKey = personKey([user.nom, user.prenom].filter(Boolean).join(" "));
  const awaitingValidation = r => pmNeedsValidation(r);
  const canValidate = r => awaitingValidation(r) && (isAdmin(user) || (personKey(r.responsable) && personKey(r.responsable) === meKey));
  const myValidations = rows.filter(canValidate);
  const [validating, setValidating] = useState(null);
  const [pmSelected, setPmSelected] = useState(() => new Set());
  const [pmDeleteAsk, setPmDeleteAsk] = useState(null);
  const [pmDeleteBusy, setPmDeleteBusy] = useState(false);
  const [pmMessage, setPmMessage] = useState(null);
  const [cardLimit, setCardLimit] = useState(30);
  const canDeletePM = isAdmin(user);
  const canSelectPM = true;
  const [pmPrintAsk, setPmPrintAsk] = useState(null);
  const isDoneRow = r => done(r) || String(r.statut || "").trim() === "Réalisée";
  // Modifier / supprimer : réservé aux administrateurs.
  const canEditPlan = () => isAdmin(user);
  const canEditReal = r => isAdmin(user) && isDoneRow(r);
  const canDeleteReal = r => isAdmin(user) && isDoneRow(r);
  const [realDeleteAsk, setRealDeleteAsk] = useState(null);
  const [realDeleteBusy, setRealDeleteBusy] = useState(false);
  const confirmRealDelete = async () => {
    const row = realDeleteAsk; if (!row) return; setRealDeleteBusy(true); setError("");
    try { await api("/api/pm/" + row.id + "/realisation/supprimer", { method: "POST", body: "{}" }); setRealDeleteAsk(null); setRealization(null); await load(); }
    catch (err) { setRealDeleteAsk(null); setError(err.message); }
    finally { setRealDeleteBusy(false); }
  };
  const togglePm = id => setPmSelected(current => { const next = new Set(current); next.has(id) ? next.delete(id) : next.add(id); return next; });
  const confirmPmDelete = async () => {
    const ids = pmDeleteAsk || []; setPmDeleteBusy(true);
    try { const result = await api("/api/pm/supprimer", { method: "POST", body: JSON.stringify({ ids }) }); setPmSelected(new Set()); setPmDeleteAsk(null); setPmMessage({ ok: result?.supprimees ?? ids.length }); await load(); }
    catch (err) { setPmDeleteAsk(null); setPmMessage({ err: err.message }); }
    finally { setPmDeleteBusy(false); }
  };
  const validatePM = async row => {
    setError(""); setValidating(row.id);
    try { await api(`/api/pm/${row.id}/valider`, { method: "POST", body: "{}" }); await load(); }
    catch (err) { setError(err.message); } finally { setValidating(null); }
  };
  const responsablesFor = service => (context.responsables || []).filter(r => !service || r.role === "admin" || !r.service || personKey(r.service) === personKey(service));
  const servicesPM = [...new Set([...(context.services||[]), "Électricité"].filter(Boolean))].sort((a,b)=>a.localeCompare(b,"fr"));
  const assignService = async row => {
    setError("");
    try {
      await api("/api/pm/"+row.id+"/service",{method:"PUT",body:JSON.stringify({service_intervenant:serviceDrafts[row.id] ?? row.service_intervenant ?? ""})});
      await load();
    } catch(err){setError(err.message);}
  };

  const openForm = () => setForm({
    unite: context.units[0] || "",
    machine_tag: "",
    frequence: context.frequencies[0] || "",
    tolerance_jours: 7,
    date_prevue: "",
    responsable: (context.responsables||[]).some(r=>personKey(r.name)===personKey([user.nom, user.prenom].filter(Boolean).join(" ")))?[user.nom, user.prenom].filter(Boolean).join(" ").trim():"",
    service_intervenant: user.role==="admin"?"":(user.service||""),
    commentaire: ""
  });

  const openEdit = row => {
    if (!canEditPlan(row)) return;
    setError("");
    setForm({
      id: row.id,
      unite: row.unite || "",
      machine_tag: row.machine_tag || "",
      frequence: row.frequence || "",
      tolerance_jours: Number(row.tolerance_jours ?? 7),
      date_prevue: String(row.date_prevue || "").slice(0,10),
      responsable: row.responsable || "",
      service_intervenant: row.service_intervenant || "",
      commentaire: row.commentaire || "",
      statut: row.statut || ""
    });
  };

  const save = async event => {
    event.preventEvent?.();
    event.preventDefault();
    setError("");
    try {
      if (form.id) await api("/api/pm/" + form.id, { method: "PUT", body: JSON.stringify(form) });
      else await api("/api/pm", { method: "POST", body: JSON.stringify(form) });
      setForm(null);
      load();
    } catch (err) { setError(err.message); }
  };

  const openRealization = row => {
    if(row.consultation_seule){setError("Service non attribué : contactez un administrateur.");return;}
    setRealization(row);
    setRealizationDraft({ date_debut: "", date_fin: "", commentaire: "", technicien: context.technician, pieces: [] });
  };

  const toLocalInput = value => String(value || "").replace(" ", "T").slice(0,16);
  const openRealizationEdit = row => {
    if (!canEditReal(row)) return;
    setError("");
    setRealization({ ...row, editing: true });
    setRealizationDraft({ date_debut: toLocalInput(row.realisation_debut), date_fin: toLocalInput(row.realisation_fin), commentaire: row.realisation_commentaire || "", technicien: row.realisation_technicien || "", pieces: [] });
  };


  const realize = async event => {
    event.preventEvent?.();
    event.preventDefault();
    setError("");
    if (realization.editing) {
      try {
        await api("/api/pm/" + realization.id + "/realisation", { method: "PUT", body: JSON.stringify({ date_debut: realizationDraft.date_debut, date_fin: realizationDraft.date_fin, commentaire: realizationDraft.commentaire, technicien: realizationDraft.technicien }) });
        setRealization(null);
        load();
      } catch (err) { setError(err.message); }
      return;
    }
    try {
      // Clé d'idempotence : un double envoi ne déduit jamais deux fois le stock.
      const stock_cle = realizationDraft.stock_cle || (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()));
      if (!realizationDraft.stock_cle) setRealizationDraft(current => ({ ...current, stock_cle }));
      const done = await api(`/api/pm/${realization.id}/realiser`, {
        method: "POST",
        body: JSON.stringify({ ...realizationDraft, stock_cle })
      });
      if (done?.avertissement) setError(done.avertissement);
      setRealization(null);
      load();
    } catch (err) { setError(err.message); }
  };

  return <div className="breakdownListMaster operationsMaster">
    <PageTitle title="Maintenance préventive" subtitle={rows.length + " PM accessibles · planning et liste synchronisés"} />
    {!isAdmin(user)&&<div className="pm-electricScope"><Wrench size={16}/> Département : <strong>{user.service||"Non affecté"}</strong> — les PM attribuées sont limitées à votre département. Les anciennes PM sans service attribué sont consultables en lecture seule par les techniciens et responsables autorisés. Un administrateur doit attribuer leur service avant réalisation.</div>}
    {error && <div className="formError">{error}</div>}
    {myValidations.length>0&&<div className="pm-validateBanner"><ShieldAlert size={18}/><span><strong>{myValidations.length}</strong> <span>PM réalisée(s) en attente de votre validation</span></span><button type="button" onClick={()=>{setPmView("liste");setFilterStatus("to_validate");}}>Voir les PM à valider</button></div>}
    <div className="pm-viewSwitch" role="tablist" aria-label="Mode affichage des maintenances préventives">
      <button type="button" role="tab" aria-selected={pmView==="planning"} className={pmView==="planning"?"active":""} onClick={()=>setPmView("planning")}><CalendarDays size={16}/> Planning mensuel</button>
      <button type="button" role="tab" aria-selected={pmView==="liste"} className={pmView==="liste"?"active":""} onClick={()=>setPmView("liste")}><ClipboardList size={16}/> Vue liste</button>
    </div>
    {pmView==="liste"&&<>
    <section className="bl-kpis">
      <article className="bl-kpi"><div className="bl-kpiTop"><span>TOTAL PM</span><span className="bl-kpiIcon bl-blue"><CalendarClock /></span></div><strong>{filtered.length}</strong><small>Maintenances filtrées</small></article>
      <article className="bl-kpi"><div className="bl-kpiTop"><span>PLANIFIÉES</span><span className="bl-kpiIcon bl-orange"><Clock3 /></span></div><strong>{plannedCount}</strong><small>PM restant à réaliser</small></article>
      <article className="bl-kpi"><div className="bl-kpiTop"><span>RÉALISÉES</span><span className="bl-kpiIcon bl-green"><CheckCircle2 /></span></div><strong>{realizedCount}</strong><small>PM terminées</small></article>
      <article className="bl-kpi"><div className="bl-kpiTop"><span>TAUX DE RÉALISATION</span><span className="bl-kpiIcon bl-violet"><TrendingUp /></span></div><strong>{completion} %</strong><small>{realizedCount} réalisées sur {filtered.length}</small></article>
    </section>
    <section className="bl-filters">
      <div className="bl-search"><Search /><input aria-label="Rechercher une PM" placeholder="Rechercher machine, responsable..." value={query} onChange={e => setQuery(e.target.value)} /></div>
      <div className="bl-filter"><label>Localisation</label><select value={filterUnit} onChange={e => setFilterUnit(e.target.value)}><option value="">Toutes les localisations</option><LocalisationOptions codes={units}/></select></div>
      <div className="bl-filter"><label>Statut</label><select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}><option value="">Tous les statuts</option><option value="planned">Planifiées</option><option value="done">Réalisées</option><option value="to_validate">À valider</option><option value="validated">Validées</option></select></div>
      <div className="bl-filter"><label>Mois prévu</label><input aria-label="Filtrer par mois prévu" type="month" value={filterMonth} onChange={e => setFilterMonth(e.target.value)} /></div>
      <button className="bl-reset" onClick={resetFilters}><RotateCcw /> Réinitialiser</button>
    </section>
    <PresetBanner label={presetLabel} onClear={resetFilters}/>
    <div className="bl-count"><span><strong>{filtered.length}</strong> PM sur {rows.length}</span><span>Cartes et liste synchronisées avec les filtres</span><button type="button" className="prn-listBtn" disabled={!filtered.length} onClick={()=>setPmPrintAsk({rows:filtered,label:"Liste filtrée : "+filtered.length+" PM affichée(s)"})}><Printer/> Imprimer la liste</button></div>
    {pmMessage&&<div className={"bl-message"+(pmMessage.err?" err":"")} role="status">{pmMessage.err?<><span>Suppression impossible :</span> {pmMessage.err}</>:<><strong>{pmMessage.ok}</strong> <span>PM supprimée(s).</span></>}<button type="button" onClick={()=>setPmMessage(null)} aria-label="Fermer"><X/></button></div>}
    {canSelectPM&&pmSelected.size>0&&<div className={"bl-selectionBar"+(canDeletePM?"":" prn-bar")}><span><strong>{pmSelected.size}</strong> <span>PM sélectionnée(s)</span></span><button type="button" onClick={()=>setPmSelected(new Set())}>Désélectionner</button><button type="button" className="prn-primary" onClick={()=>setPmPrintAsk({rows:rows.filter(r=>pmSelected.has(r.id)),label:"PM sélectionnées"})}><Printer/> Imprimer la sélection</button>{canDeletePM&&<button type="button" className="bl-deleteMany" onClick={()=>setPmDeleteAsk([...pmSelected])}><Trash2/> Supprimer la sélection</button>}</div>}
    <div className="operationsActions">{canPlan && <button className="primary" onClick={openForm}><Plus /> Ajouter une PM</button>}</div>
    </>}
    {pmView==="planning"&&<PMPlanning items={rows} user={user} canPlan={canPlan} onPlan={openForm} canRealize={permissionAllowed(user,"pm","edit")} onRealize={openRealization} canAssign={isAdmin(user)} onAssign={()=>setPmView("liste")} canValidate={canValidate} onValidate={validatePM} canEdit={canEditPlan} onEdit={openEdit} canEditRealization={canEditReal} onEditRealization={openRealizationEdit} canDelete={()=>canDeletePM} onDelete={row=>setPmDeleteAsk([row.id])} canDeleteRealization={canDeleteReal} onDeleteRealization={row=>setRealDeleteAsk(row)}/>}
    {pmView==="liste"&&<RowLimitBar state={pmLimit} unit="PM"/>}
    {pmView==="liste"&&<div className={"tableWrap pm-tableDesktop"+(pmLimit.expanded?" rl-scroll":"")}>
      <table>
        <thead><tr>{canSelectPM&&<th className="bl-check"><input type="checkbox" aria-label="Tout sélectionner" checked={pmLimit.visible.length>0&&pmLimit.visible.every(row=>pmSelected.has(row.id))} onChange={e=>setPmSelected(e.target.checked?new Set(pmLimit.visible.map(row=>row.id)):new Set())}/></th>}<th>Date prévue</th><th>Localisation</th><th>Machine</th><th>Fréquence</th><th>Responsable</th><th>Service intervenant</th><th>Statut</th><th /></tr></thead>
        <tbody>{pmLimit.visible.map(row => <tr key={row.id} className={pmSelected.has(row.id)?"bl-selected":""}>
          {canSelectPM&&<td className="bl-check"><input type="checkbox" aria-label="Sélectionner" checked={pmSelected.has(row.id)} onChange={()=>togglePm(row.id)}/></td>}
          <td>{row.date_prevue}</td><td>{localisationName(row.unite,{withSite:true})}</td>
          <td>{row.machine_tag} — {row.machine_designation || ""}</td><td>{row.frequence}</td>
          <td>{row.responsable || "—"}</td>
          <td>{user.role==="admin" ? <div className="pm-serviceAssign"><select aria-label={"Service de la PM "+row.id} value={serviceDrafts[row.id] ?? row.service_intervenant ?? ""} onChange={e=>setServiceDrafts(old=>({...old,[row.id]:e.target.value}))}><option value="">Non attribuée</option>{[...new Set([...servicesPM,row.service_intervenant].filter(Boolean))].map(s=><option key={s} value={s}>{s}</option>)}</select><button type="button" onClick={()=>assignService(row)} title="Enregistrer le service intervenant">Valider</button></div> : (row.attribution_requise?<span title="Affectation par un administrateur requise">Non attribuée · consultation seule</span>:(row.service_intervenant||"—"))}</td><td><PmValidationStatus row={row}/></td>
          <td className="actions"><button type="button" className="prn-rowBtn" title="Imprimer la PM" aria-label={"Imprimer la PM "+row.machine_tag} onClick={()=>setPmPrintAsk({rows:[row]})}><Printer/></button>{row.statut === "Planifiée" && !row.consultation_seule && permissionAllowed(user,"pm","edit") &&
            <button className="primary" onClick={() => openRealization(row)}>Réaliser</button>}{row.attribution_requise&&<small title="Un administrateur doit renseigner le service intervenant">Affectation requise</small>}{canValidate(row)&&<button className="pm-validateBtn" disabled={validating===row.id} onClick={()=>validatePM(row)}><CheckCircle2/> Valider la PM</button>}{canEditPlan(row)&&<button className="pm-editBtn" onClick={()=>openEdit(row)} title="Modifier la planification"><Pencil/> Modifier</button>}{canEditReal(row)&&<button className="pm-editBtn" onClick={()=>openRealizationEdit(row)} title="Modifier la réalisation"><Pencil/> Réalisation</button>}{canDeleteReal(row)&&<button className="dangerText" onClick={()=>setRealDeleteAsk(row)} title="Supprimer la réalisation (la PM redevient planifiée)">Suppr. réalisation</button>}{canDeletePM&&<button className="dangerText" onClick={()=>setPmDeleteAsk([row.id])}>Supprimer</button>}</td>
        </tr>)}</tbody>
      </table>
      {!filtered.length && <div className="empty">Aucune maintenance préventive</div>}
    </div>}
    {pmView==="liste"&&<div className="pm-cards">
      {canSelectPM&&filtered.length>0&&<label className="pm-cardsAll"><input type="checkbox" checked={pmLimit.visible.slice(0,cardLimit).every(row=>pmSelected.has(row.id))} onChange={e=>setPmSelected(e.target.checked?new Set(pmLimit.visible.slice(0,cardLimit).map(row=>row.id)):new Set())}/> <span>Tout sélectionner</span></label>}
      {pmLimit.visible.slice(0,cardLimit).map(row=><article key={row.id} className={"pm-card"+(pmSelected.has(row.id)?" selected":"")}>
        <header>{canSelectPM&&<input type="checkbox" aria-label="Sélectionner" checked={pmSelected.has(row.id)} onChange={()=>togglePm(row.id)}/>}<div><strong>{row.machine_tag}</strong><small>{row.machine_designation||""}</small></div><PmValidationStatus row={row}/></header>
        <dl>
          <div><dt>Date prévue</dt><dd>{row.date_prevue||"—"}</dd></div>
          <div><dt>Localisation</dt><dd>{localisationName(row.unite,{withSite:true})}</dd></div>
          <div><dt>Fréquence</dt><dd>{row.frequence||"—"}</dd></div>
          <div><dt>Responsable</dt><dd>{row.responsable||"—"}</dd></div>
          <div className="pm-cardWide"><dt>Service intervenant</dt><dd>{user.role==="admin"?<div className="pm-serviceAssign"><select aria-label={"Service de la PM "+row.id} value={serviceDrafts[row.id] ?? row.service_intervenant ?? ""} onChange={e=>setServiceDrafts(old=>({...old,[row.id]:e.target.value}))}><option value="">Non attribuée</option>{[...new Set([...servicesPM,row.service_intervenant].filter(Boolean))].map(sv=><option key={sv} value={sv}>{sv}</option>)}</select><button type="button" onClick={()=>assignService(row)}>Valider</button></div>:(row.attribution_requise?"Non attribuée · consultation seule":(row.service_intervenant||"—"))}</dd></div>
        </dl>
        <footer>
          <button type="button" className="pm-editBtn" onClick={()=>setPmPrintAsk({rows:[row]})}><Printer/> Imprimer</button>
          {row.statut === "Planifiée" && !row.consultation_seule && permissionAllowed(user,"pm","edit") && <button className="primary" onClick={() => openRealization(row)}>Réaliser</button>}
          {canValidate(row)&&<button className="pm-validateBtn" disabled={validating===row.id} onClick={()=>validatePM(row)}><CheckCircle2/> Valider la PM</button>}
          {canEditPlan(row)&&<button className="pm-editBtn" onClick={()=>openEdit(row)}><Pencil/> Modifier</button>}
          {canEditReal(row)&&<button className="pm-editBtn" onClick={()=>openRealizationEdit(row)}><Pencil/> Modifier la réalisation</button>}
          {canDeleteReal(row)&&<button className="pm-cardDelete" onClick={()=>setRealDeleteAsk(row)}><Trash2/> Supprimer la réalisation</button>}
          {canDeletePM&&<button className="pm-cardDelete" onClick={()=>setPmDeleteAsk([row.id])}><Trash2/> Supprimer</button>}
        </footer>
      </article>)}
      {pmLimit.visible.length>cardLimit&&<button type="button" className="pm-cardsMore" onClick={()=>setCardLimit(n=>n+30)}>Afficher plus <span>({pmLimit.visible.length-cardLimit})</span></button>}
      {!filtered.length && <div className="empty">Aucune maintenance préventive</div>}
    </div>}
    {pmPrintAsk&&<PrintDialog type="pm" rows={pmPrintAsk.rows} scopeLabel={pmPrintAsk.label} onClose={()=>setPmPrintAsk(null)}/>}
    {pmDeleteAsk&&<div className="modalBack" role="dialog" aria-modal="true"><div className="modal bl-confirm"><div className="bl-confirmIcon"><Trash2/></div><h3>{pmDeleteAsk.length>1?"Supprimer les PM sélectionnées ?":"Supprimer cette PM ?"}</h3><p><strong>{pmDeleteAsk.length}</strong> <span>PM seront supprimées définitivement, avec leur réalisation.</span></p><p>Les pièces de rechange saisies avec ces PM seront aussi supprimées de l'historique. Le référentiel des machines est conservé.</p><div className="modalActions"><button type="button" disabled={pmDeleteBusy} onClick={()=>setPmDeleteAsk(null)}>Annuler</button><button type="button" className="bl-deleteMany" disabled={pmDeleteBusy} onClick={confirmPmDelete}><Trash2/> {pmDeleteBusy?"Suppression...":"Supprimer définitivement"}</button></div></div></div>}
    {realDeleteAsk&&<div className="modalBack" role="dialog" aria-modal="true"><div className="modal bl-confirm"><div className="bl-confirmIcon"><Trash2/></div><h3>Supprimer la réalisation de cette PM ?</h3><p><strong>{realDeleteAsk.machine_tag}</strong> — {realDeleteAsk.date_prevue}. <span>La PM redevient « Planifiée » et sa validation est effacée.</span></p><p>Les pièces hors stock saisies avec la réalisation sont retirées de l'historique. Les sorties de stock déjà enregistrées ne sont pas annulées : faire un retour en stock si nécessaire.</p><div className="modalActions"><button type="button" disabled={realDeleteBusy} onClick={()=>setRealDeleteAsk(null)}>Annuler</button><button type="button" className="bl-deleteMany" disabled={realDeleteBusy} onClick={confirmRealDelete}><Trash2/> {realDeleteBusy?"Suppression...":"Supprimer la réalisation"}</button></div></div></div>}
    {form && <div className="modalBack"><form className="modal" onSubmit={save}>
      <div className="modalHead"><h3>{form.id?"Modifier la PM":"Programmer une PM"}</h3><button type="button" className="iconButton" onClick={() => setForm(null)}><X /></button></div>
      <div className="formGrid">
        <label>Localisation<select required value={form.unite} onChange={e => setForm({ ...form, unite: e.target.value, machine_tag: "" })}><option value="">Sélectionner...</option><LocalisationOptions codes={context.units}/></select></label>
        <label>Machine<select required value={form.machine_tag} onChange={e => {
          const machine = filteredMachines.find(item => item.tag === e.target.value);
          setForm(current => ({ ...current, machine_tag: e.target.value, unite: machine?.unite || current.unite }));
        }}><option value="">Sélectionner...</option>{filteredMachines.map(machine => <option key={machine.tag} value={machine.tag}>{machine.tag} — {machine.designation || ""}</option>)}</select></label>
        <label>Date prévue<input required type="date" value={form.date_prevue} onChange={e => setForm({ ...form, date_prevue: e.target.value })} /></label>
        <label>Fréquence<select required value={form.frequence} onChange={e => setForm({ ...form, frequence: e.target.value })}><option value="">Sélectionner...</option>{context.frequencies.map(frequency => <option key={frequency} value={frequency}>{frequency}</option>)}</select></label>
        <label>Tolérance (jours)<input required type="number" min="0" value={form.tolerance_jours} onChange={e => setForm({ ...form, tolerance_jours: Number(e.target.value) })} /></label>
        <label>Responsable (valide la PM après réalisation)<select required value={form.responsable||""} onChange={e=>setForm({...form,responsable:e.target.value})}><option value="">Sélectionner...</option>{responsablesFor(form.service_intervenant||user.service).map(r=><option key={r.name} value={r.name}>{r.name}{r.service?" · "+r.service:""}</option>)}</select></label>
        {user.role==="admin"?<label>Service intervenant<select required value={form.service_intervenant||""} onChange={e=>setForm({...form,service_intervenant:e.target.value})}><option value="">Sélectionner...</option>{servicesPM.map(s=><option key={s} value={s}>{s}</option>)}</select></label>:<label>Service intervenant<input value={user.service||"Non affecté"} disabled /></label>}
        <label className="fullField">Commentaire<textarea value={form.commentaire} onChange={e => setForm({ ...form, commentaire: e.target.value })} /></label>
      </div>
      <div className="modalActions">{form.id&&canDeletePM&&<button type="button" className="dangerText pm-formDelete" onClick={()=>{setPmDeleteAsk([form.id]);setForm(null);}}><Trash2/> Supprimer la PM</button>}<button type="button" onClick={() => setForm(null)}>Annuler</button><button className="primary" type="submit"><Save /> Enregistrer</button></div>
    </form></div>}
    {realization && <div className="modalBack"><form className="modal" onSubmit={realize}>
      <div className="modalHead"><h3>{realization.editing?"Modifier la réalisation":"Réaliser la PM"} — {realization.machine_tag}</h3><button type="button" className="iconButton" onClick={() => setRealization(null)}><X /></button></div>
      <div className="formGrid">
        <label>Localisation<input value={localisationName(realization.unite,{withSite:true})} disabled /></label>
        <label>Machine<input value={`${realization.machine_tag} — ${realization.machine_designation || ""}`} disabled /></label>
        <label>Technicien{user.role === "admin"
          ? <select required value={realizationDraft.technicien} onChange={e => setRealizationDraft({ ...realizationDraft, technicien: e.target.value })}><option value="">Sélectionner...</option>{realizationDraft.technicien&&!context.technicians.some(t=>t.name===realizationDraft.technicien)&&<option value={realizationDraft.technicien}>{realizationDraft.technicien}</option>}{context.technicians.map(technician => <option key={technician.id} value={technician.name}>{technician.name}</option>)}</select>
          : <input value={realization.editing ? realizationDraft.technicien : context.technician} disabled />}</label>
        <label>Date début<input required type="datetime-local" value={realizationDraft.date_debut} onChange={e => setRealizationDraft({ ...realizationDraft, date_debut: e.target.value })} /></label>
        <label>Date fin<input required type="datetime-local" value={realizationDraft.date_fin} onChange={e => setRealizationDraft({ ...realizationDraft, date_fin: e.target.value })} /></label>
        <label className="fullField">Commentaire<textarea value={realizationDraft.commentaire} onChange={e => setRealizationDraft({ ...realizationDraft, commentaire: e.target.value })} /></label>
        {!realization.editing&&permissionAllowed(user,"stock","view")&&<div className="fullField"><PmStockConsumption api={api} pmId={realization.id} machine={realization.machine_tag} value={realizationDraft.stock_conso || []} onChange={stock_conso => setRealizationDraft(current => ({ ...current, stock_conso }))} /></div>}
        {!realization.editing&&<details className="fullField pmPartsField pf-outStock" open={(realizationDraft.pieces||[]).length>0||!permissionAllowed(user,"stock","view")}><summary><span className="pmPartsTitle">Pièces hors stock (historique et référentiel machine)</span></summary>
          <PartsPicker api={api} machine={realization.machine_tag} compact value={realizationDraft.pieces || []} onChange={pieces => setRealizationDraft(current => ({ ...current, pieces }))} /></details>}
      </div>
      <div className="modalActions">{realization.editing&&canDeleteReal(realization)&&<button type="button" className="dangerText pm-formDelete" onClick={()=>setRealDeleteAsk(realization)}><Trash2/> Supprimer la réalisation</button>}<button type="button" onClick={() => setRealization(null)}>Annuler</button><button className="primary" type="submit"><Save /> {realization.editing?"Enregistrer les modifications":"Valider la réalisation"}</button></div>
    </form></div>}
  </div>;
}

function CriticalMachinesAdmin({ onClose, onSaved }) {
  const [data, setData] = useState(null);
  const [unit, setUnit] = useState("");
  const [selected, setSelected] = useState(new Set());
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    api("/api/operating/critiques").then(result => {
      setData(result);
      const withMachines = [...new Set(result.machines.map(m => m.unite).filter(Boolean))];
      const first = result.units.find(u => withMachines.includes(u)) || withMachines[0] || "";
      setUnit(first);
    }).catch(err => setError(err.message));
  }, []);
  useEffect(() => {
    if (!data) return;
    setSelected(new Set(data.machines.filter(m => m.unite === unit && m.critique).map(m => m.tag)));
    setNotice(""); setQuery("");
  }, [unit, data]);
  const units = data ? [...new Set(data.machines.map(m => m.unite).filter(Boolean))].sort((a,b)=>localisationName(a,{withSite:true}).localeCompare(localisationName(b,{withSite:true}),"fr")) : [];
  const countFor = u => data ? data.machines.filter(m => m.unite === u && m.critique).length : 0;
  const unitMachines = data ? data.machines.filter(m => m.unite === unit) : [];
  const shown = unitMachines.filter(m => (m.tag + " " + m.designation + " " + m.departement).toLowerCase().includes(query.toLowerCase()));
  const toggle = tag => setSelected(current => { const next = new Set(current); next.has(tag) ? next.delete(tag) : next.add(tag); return next; });
  const save = async () => {
    setSaving(true); setError(""); setNotice("");
    try {
      await api("/api/operating/critiques", { method: "PUT", body: JSON.stringify({ unite: unit, tags: [...selected] }) });
      setData(current => ({ ...current, machines: current.machines.map(m => m.unite === unit ? { ...m, critique: selected.has(m.tag) } : m) }));
      setNotice(selected.size ? selected.size + " machine(s) critique(s) enregistrée(s) pour " + localisationName(unit,{withSite:true}) + "." : "Aucune machine critique : toutes les machines de " + localisationName(unit,{withSite:true}) + " restent proposées à la saisie.");
      onSaved?.();
    } catch (err) { setError(err.message); }
    setSaving(false);
  };
  return <div className="modalBack"><div className="modal criticalMachinesModal">
    <div className="modalHead"><h3><ShieldAlert /> Machines critiques — Operating Time</h3><button type="button" className="iconButton" onClick={onClose}><X /></button></div>
    <p className="criticalHint">Cochez les machines critiques de chaque localisation. Lors d'un ajout Operating Time, seules ces machines seront proposées. Si aucune machine n'est cochée dans une localisation, toutes ses machines restent proposées.</p>
    {error && <div className="formError">{error}</div>}
    {notice && <div className="criticalNotice">{notice}</div>}
    {!data && !error && <div className="empty">Chargement...</div>}
    {data && <>
      <div className="formGrid">
        <label>Localisation<select value={unit} onChange={e => setUnit(e.target.value)}>{units.map(u => <option key={u} value={u}>{localisationName(u,{withSite:true})} ({countFor(u)} critique(s))</option>)}</select></label>
        <label>Rechercher<input value={query} placeholder="Tag, désignation..." onChange={e => setQuery(e.target.value)} /></label>
      </div>
      <div className="criticalToolbar"><span><strong>{selected.size}</strong> / {unitMachines.length} machine(s) cochée(s)</span><span><button type="button" onClick={() => setSelected(new Set(unitMachines.map(m => m.tag)))}>Tout cocher</button><button type="button" onClick={() => setSelected(new Set())}>Tout décocher</button></span></div>
      <div className="criticalList">{shown.map(m => <label key={m.tag} className={"criticalItem" + (selected.has(m.tag) ? " isCritical" : "")}><input type="checkbox" checked={selected.has(m.tag)} onChange={() => toggle(m.tag)} /><strong>{m.tag}</strong><span>{m.designation || "—"}</span><small>{m.departement}</small></label>)}{!shown.length && <div className="empty">Aucune machine</div>}</div>
    </>}
    <div className="modalActions"><button type="button" onClick={onClose}>Fermer</button><button className="primary" type="button" disabled={!data || !unit || saving} onClick={save}><Save /> {saving ? "Enregistrement..." : "Enregistrer"}</button></div>
  </div></div>;
}

function OperatingTime({ user }) {
  const [rows, setRows] = useState(() => cachedApi("/api/modules/operating") || []);
  const [context, setContext] = useState({ units: [], machines: [], operator: "" });
  const [query, setQuery] = useState("");
  const [filterUnit, setFilterUnit] = useState("");
  const [filterMachine, setFilterMachine] = useState("");
  const [filterMonth, setFilterMonth] = useState("");
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState({ unite: "", machine: "", date_jour: "", hours: 0, minutes: 0, commentaire: "" });
  const [error, setError] = useState("");

  const [criticalOpen, setCriticalOpen] = useState(false);
  const load = () => api("/api/modules/operating").then(setRows).catch(() => setRows([]));
  const loadContext = (initial = false) => api("/api/operating/context").then(data => {
    setContext(data);
    if (initial) setDraft(current => ({ ...current, unite: data.units[0] || "" }));
  }).catch(() => setContext({ units: [], machines: [], operator: "" }));
  useEffect(() => {
    load();
    loadContext(true);
  }, []);

  const machineUnits = new Map(context.machines.map(m => [m.tag, m.unite]));
  const units = [...new Set([...context.units, ...context.machines.map(m=>m.unite)].filter(Boolean))].sort((a,b)=>a.localeCompare(b,"fr"));
  // Filtre Machine : machines critiques seulement (entryMachines les contient seules pour les localisations configurées).
  const criticalUnits = new Set(context.criticalUnits || []);
  const machines = (context.entryMachines || []).filter(m => criticalUnits.has(m.unite) && (!filterUnit || m.unite===filterUnit)).map(m => m.tag).sort((a,b)=>a.localeCompare(b,"fr"));
  const filtered = rows.filter(r => JSON.stringify(r).toLowerCase().includes(query.toLowerCase()) && (!filterUnit || machineUnits.get(r.machine)===filterUnit) && (!filterMachine || r.machine===filterMachine) && (!filterMonth || String(r.date_jour || "").slice(0,7)===filterMonth));
  const machineNames = new Map(context.machines.map(m => [m.tag, m.designation]));
  const machineLabel = tag => machineNames.get(tag) ? `${tag} — ${machineNames.get(tag)}` : tag;
  // Mois proposés : uniquement ceux qui contiennent des saisies, du plus récent au plus ancien.
  const months = [...new Set([filterMonth, ...rows.map(r => String(r.date_jour || "").slice(0,7))].filter(m => /^\d{4}-(0[1-9]|1[0-2])$/.test(m)))].sort().reverse();
  const monthLabel = month => {
    const text = new Date(Number(month.slice(0,4)), Number(month.slice(5,7)) - 1, 1).toLocaleDateString(languageForUI(), { month: "long", year: "numeric" });
    return text.charAt(0).toUpperCase() + text.slice(1);
  };
  const opLimit = useRowLimit(filtered);
  const running = filtered.reduce((sum,r)=>sum+(Number(r.heures_marche)||0),0);
  const stopped = filtered.reduce((sum,r)=>sum+(Number(r.heures_arret)||0),0);
  // Choix de Merouane (23 déc. 2026) : marche ÷ (marche + arrêt) ; le temps non planifié ne compte pas comme un arrêt.
  const availability = running + stopped > 0 ? (Math.round(running / (running + stopped) * 1000) / 10).toLocaleString(languageForUI()) + " %" : "—";
  const hours = n => n.toLocaleString(languageForUI(),{maximumFractionDigits:1})+" h";
  const resetFilters = () => {setQuery("");setFilterUnit("");setFilterMachine("");setFilterMonth("");};
  const entryMachines = editing?.id ? context.machines : (context.entryMachines || context.machines);
  const unitMachines = entryMachines.filter(machine => !draft.unite || machine.unite === draft.unite);
  const save = async event => {
    event.preventEvent?.();
    event.preventDefault();
    setError("");
    try {
      const hours = Number(draft.hours || 0);
      const minutes = Number(draft.minutes || 0);
      await api(editing?.id?"/api/operating/"+editing.id:"/api/operating", {
        method: editing?.id?"PUT":"POST",
        body: JSON.stringify({
          unite: draft.unite,
          machine: draft.machine,
          date_jour: draft.date_jour,
          heures_marche: hours + minutes / 60,
          commentaire: draft.commentaire,
          saisi_par: context.operator
        })
      });
      setEditing(null);
      setDraft({ unite: context.units[0] || "", machine: "", date_jour: "", hours: 0, minutes: 0, commentaire: "" });
      load();
    } catch (err) { setError(err.message); }
  };

  const openEditor = () => {
    setError("");
    setDraft({ unite: context.units[0] || "", machine: "", date_jour: "", hours: 0, minutes: 0, commentaire: "" });
    setEditing(true);
  };
  const editEntry=row=>{
    const total=Math.max(0,Number(row.heures_marche||0));
    const hours=Math.floor(total),minutes=Math.round((total-hours)*60);
    setError("");setDraft({unite:machineUnits.get(row.machine)||"",machine:row.machine,
      date_jour:row.date_jour,hours:hours+(minutes===60?1:0),minutes:minutes===60?0:minutes,
      commentaire:row.commentaire||""});setEditing(row);
  };

  return <div className="breakdownListMaster operationsMaster">
    <PageTitle title="Operating Time" subtitle={filtered.length + " / " + rows.length + " saisie(s)"} />
    {error && <div className="formError">{error}</div>}
    <section className="bl-kpis">
      <article className="bl-kpi"><div className="bl-kpiTop"><span>SAISIES</span><span className="bl-kpiIcon bl-blue"><ClipboardList /></span></div><strong>{filtered.length}</strong><small>Enregistrements sélectionnés</small></article>
      <article className="bl-kpi"><div className="bl-kpiTop"><span>HEURES DE MARCHE</span><span className="bl-kpiIcon bl-green"><Gauge /></span></div><strong>{hours(running)}</strong><small>Temps de fonctionnement</small></article>
      <article className="bl-kpi"><div className="bl-kpiTop"><span>HEURES D'ARRÊT</span><span className="bl-kpiIcon bl-orange"><Clock3 /></span></div><strong>{hours(stopped)}</strong><small>Arrêts enregistrés</small></article>
      <article className="bl-kpi"><div className="bl-kpiTop"><span>DISPONIBILITÉ</span><span className="bl-kpiIcon bl-violet"><TrendingUp /></span></div><strong>{availability}</strong><small>Marche / (marche + arrêt)</small></article>
    </section>
    <section className="bl-filters">
      <div className="bl-search"><Search /><input aria-label="Rechercher une saisie" placeholder="Rechercher machine, commentaire..." value={query} onChange={e => setQuery(e.target.value)} /></div>
      <div className="bl-filter"><label>Localisation</label><select value={filterUnit} onChange={e => {setFilterUnit(e.target.value);setFilterMachine("");}}><option value="">Toutes les localisations</option><LocalisationOptions codes={units}/></select></div>
      <div className="bl-filter bl-filterWide"><label>Machine</label><select aria-label="Filtrer par machine" title={filterMachine ? machineLabel(filterMachine) : undefined} value={filterMachine} onChange={e => setFilterMachine(e.target.value)}><option value="">Toutes les machines</option>{machines.map(m=><option key={m} value={m}>{machineLabel(m)}</option>)}</select></div>
      <div className="bl-filter"><label>Mois</label><select aria-label="Filtrer par mois" value={filterMonth} onChange={e => setFilterMonth(e.target.value)}><option value="">Tous les mois</option>{months.map(m=><option key={m} value={m}>{monthLabel(m)}</option>)}</select></div>
      <button className="bl-reset" onClick={resetFilters}><RotateCcw /> Réinitialiser</button>
    </section>
    <div className="bl-count"><span><strong>{filtered.length}</strong> saisie(s) sur {rows.length}</span><span>Indicateurs calculés sur la sélection</span></div>
    <div className="operationsActions">{isAdmin(user)&&<button type="button" onClick={()=>setCriticalOpen(true)}><ShieldAlert /> Machines critiques</button>}{permissionAllowed(user,"operating","create")&&<button className="primary" onClick={openEditor}><Plus /> Ajouter Operating Time</button>}</div>
    <RowLimitBar state={opLimit} unit="saisie(s)"/>
    <div className={"tableWrap"+(opLimit.expanded?" rl-scroll":"")}>
      <table><thead><tr><th>Date</th><th>Machine</th><th>Marche</th><th>Arrêt</th><th>Commentaire</th><th>Saisi par</th><th /></tr></thead>
        <tbody>{opLimit.visible.map(row => <tr key={row.id}><td>{row.date_jour}</td><td>{row.machine}</td><td>{Number(row.heures_marche || 0).toFixed(2)} h</td><td>{Number(row.heures_arret || 0).toFixed(2)} h</td><td data-i18n-skip="">{row.commentaire || "—"}</td><td>{row.saisi_par || "—"}</td><td>{permissionAllowed(user,"operating","edit")&&<button type="button" onClick={()=>editEntry(row)}>Modifier</button>}</td></tr>)}</tbody>
      </table>
      {!filtered.length && <div className="empty">Aucune saisie Operating Time</div>}
    </div>
    {criticalOpen && <CriticalMachinesAdmin onClose={()=>setCriticalOpen(false)} onSaved={()=>loadContext()} />}
    {editing && <div className="modalBack"><form className="modal" onSubmit={save}>
      <div className="modalHead"><h3>{editing?.id?"Modifier Operating Time":"Ajouter Operating Time"}</h3><button type="button" className="iconButton" onClick={() => setEditing(null)}><X /></button></div>
      <div className="formGrid">
        <label>Localisation<select required disabled={Boolean(editing?.id)} value={draft.unite} onChange={e => setDraft({ ...draft, unite: e.target.value, machine: "" })}><option value="">Sélectionner...</option><LocalisationOptions codes={context.units}/></select></label>
        <label>Machine<select required disabled={Boolean(editing?.id)} value={draft.machine} onChange={e => setDraft({ ...draft, machine: e.target.value })}><option value="">Sélectionner...</option>{unitMachines.map(machine => <option key={machine.tag} value={machine.tag}>{machine.tag} — {machine.designation || ""}</option>)}</select>{!editing?.id&&draft.unite&&(context.criticalUnits||[]).includes(draft.unite)&&<small className="criticalFieldHint">Machines critiques uniquement</small>}</label>
        <label>Date<input required type="date" disabled={Boolean(editing?.id)} value={draft.date_jour} onChange={e => setDraft({ ...draft, date_jour: e.target.value })} /></label>
        <label>Heures<input required type="number" min="0" max="24" value={draft.hours} onChange={e => setDraft({ ...draft, hours: e.target.value })} /></label>
        <label>Minutes<input required type="number" min="0" max="59" value={draft.minutes} onChange={e => setDraft({ ...draft, minutes: e.target.value })} /></label>
        <label>Nom / Saisi par<input value={context.operator} disabled /></label>
        <label className="fullField">Commentaire<textarea value={draft.commentaire} onChange={e => setDraft({ ...draft, commentaire: e.target.value })} /></label>
      </div>
      <div className="modalActions"><button type="button" onClick={() => setEditing(null)}>Annuler</button><button className="primary" type="submit"><Save /> Enregistrer</button></div>
    </form></div>}
  </div>;
}

function ControlCenter({user}) {
  const [data,setData]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState("");
  const [updatedAt,setUpdatedAt]=useState(null);
  const load=async()=>{setLoading(true);setError("");try{const result=await api("/api/admin/control-center");setData(result);setUpdatedAt(new Date());}catch(e){setError(e.message||"Chargement impossible.");}finally{setLoading(false);}};
  useEffect(()=>{load();const timer=setInterval(load,60000);return()=>clearInterval(timer);},[]);
  const stamp=value=>value?new Date(value).toLocaleString(languageForUI(),{dateStyle:"short",timeStyle:"medium"}):"—";
  const [busy,setBusy]=useState(false);
  const removeEvents=async id=>{
    const count=data?.errors?.recent_count||0;
    if(!window.confirm(id?"Supprimer cet événement du journal ?":"Vider tout le journal des événements & erreurs ("+count+" affichés, toutes les lignes seront supprimées) ? Cette action est définitive."))return;
    setBusy(true);setError("");
    try{await api("/api/admin/control-center/events"+(id?"/"+id:""),{method:"DELETE"});await load();}catch(e){setError(e.message||"Suppression impossible.");}finally{setBusy(false);}
  };
  const bytes=value=>{const n=Number(value)||0;if(n<1024)return n+" o";const u=["Ko","Mo","Go","To"];let v=n,i=-1;do{v/=1024;i++;}while(v>=1024&&i<u.length-1);return v.toLocaleString(languageForUI(),{maximumFractionDigits:v<10?2:1})+" "+u[i];};
  const pct=(used,limit)=>limit?Math.min(100,Math.round((Number(used)||0)/limit*1000)/10):0;
  const cap=data?.capacity,plan=cap?.plan||{};
  const gauges=cap?[
    {label:"Base de données",used:cap.database_bytes,limit:plan.database_bytes,text:bytes(cap.database_bytes)+" / "+bytes(plan.database_bytes)},
    {label:"Stockage fichiers",used:cap.storage_bytes,limit:plan.storage_bytes,text:bytes(cap.storage_bytes)+" / "+bytes(plan.storage_bytes)+" · "+cap.storage_objects+" fichiers"},
    {label:"Connexions Postgres",used:cap.connections?.total,limit:cap.max_connections,text:(cap.connections?.total??0)+" / "+cap.max_connections+" · "+(cap.connections?.active??0)+" actives"},
    {label:"Comptes Auth Supabase",used:cap.auth_users,limit:plan.auth_mau,text:cap.auth_users+" / "+Number(plan.auth_mau||0).toLocaleString(languageForUI())+" (MAU max)"}
  ]:[];
  const duration=value=>{const seconds=Math.max(0,Math.floor((Date.now()-Date.parse(value||""))/1000));return seconds<60?"Il y a "+seconds+" s":seconds<3600?"Il y a "+Math.floor(seconds/60)+" min":"Il y a "+Math.floor(seconds/3600)+" h";};
  return <div className="controlCenter">
    <div className="cc-hero"><div><span className="eyebrow">ADMINISTRATION · SUPERVISION SYSTÈME</span><h1>Centre de contrôle</h1><p>Visibilité sur les comptes, la base de données et la santé technique d’Engineering.</p></div><button className="cc-refresh" onClick={load} disabled={loading}><RefreshCw size={16} className={loading?"cc-spin":""}/> Actualiser</button></div>
    {error&&<div className="cc-errorBanner"><AlertTriangle size={18}/><span>{error}</span></div>}
    <div className="cc-kpis">
      <article><span className="cc-kpiIcon blue"><UsersRound/></span><small>Comptes actifs</small><strong>{data?.users?.enabled??"—"}</strong><em>{data?data.users.total+" comptes au total":"Effectif"}</em></article>
      <article><span className="cc-kpiIcon green"><Activity/></span><small>En ligne maintenant</small><strong>{data?.users?.online??"—"}</strong><em>Présence · fenêtre 90 s</em></article>
      <article><span className={"cc-kpiIcon "+(data?.database?.healthy?"green":"red")}><Database/></span><small>Supabase</small><strong>{data?(data.database.healthy?"Opérationnel":"Dégradé"):"—"}</strong><em>{data?data.database.tables_ok+"/"+data.database.tables_total+" contrôles OK":"Connexion base"}</em></article>
      <article><span className={"cc-kpiIcon "+(data?.errors?.unresolved_count?"red":"green")}><Bug/></span><small>Erreurs récentes</small><strong>{data?.errors?.unresolved_count??"—"}</strong><em>{data?.errors?.recent_count??"—"} événements</em></article>
    </div>
    <section className="cc-panel"><div className="cc-panelHead"><div><h2><Server size={18}/> État des services & tables</h2><p>Contrôle direct de l’accès Data API Supabase.</p></div><span className={"cc-statusPill "+(data?.database?.healthy?"ok":"bad")}>{data?.database?.healthy?"Tous les contrôles sont OK":data?"Anomalie détectée":"En attente"}</span></div>
      <div className="cc-tableGrid">{(data?.database?.tables||[]).map(table=><div className="cc-tableState" key={table.name}><span className={table.ok?"cc-check":"cc-fail"}>{table.ok?<CircleCheck size={17}/>:<CircleX size={17}/>}</span><span><strong>{table.name}</strong><small>{table.ok?"Réponse OK":"Accès ou requête en échec"}</small></span><em>{table.latency_ms} ms</em></div>)}</div>
    </section>
    <section className="cc-panel"><div className="cc-panelHead"><div><h2><Gauge size={18}/> Capacité réelle Supabase</h2><p>Consommation mesurée dans la base, comparée aux quotas du forfait {plan.name||"—"}.</p></div><span className={"cc-statusPill "+(cap?(gauges.some(g=>pct(g.used,g.limit)>=80)?"bad":"ok"):"bad")}>{cap?(gauges.some(g=>pct(g.used,g.limit)>=80)?"Quota proche de la limite":"Capacité confortable"):data?"Mesure indisponible":"En attente"}</span></div>
      {!cap?<div className="cc-empty"><AlertTriangle size={17}/> {data?"Les indicateurs de capacité ne sont pas disponibles.":"Chargement…"}</div>:<>
      <div className="cc-gauges">{gauges.map(g=>{const p=pct(g.used,g.limit);return <div className="cc-gauge" key={g.label}><div><strong>{g.label}</strong><em className={p>=80?"bad":p>=60?"warn":"ok"}>{p} %</em></div><span className="cc-bar"><i className={p>=80?"bad":p>=60?"warn":"ok"} style={{width:Math.max(p,1)+"%"}}/></span><small>{g.text}</small></div>;})}</div>
      <div className="cc-capStats">
        <span><small>PostgreSQL</small><strong>{cap.postgres_version}</strong></span>
        <span><small>Tables (public)</small><strong>{cap.tables_count}</strong></span>
        <span><small>Lignes au total</small><strong>{Number(cap.rows_total||0).toLocaleString(languageForUI())}</strong></span>
        <span><small>Cache hit ratio</small><strong>{cap.cache_hit_ratio??"—"} %</strong></span>
        <span><small>Base démarrée</small><strong>{stamp(cap.started_at)}</strong></span>
        <span><small>Espace restant</small><strong>{bytes(Math.max(0,(plan.database_bytes||0)-(cap.database_bytes||0)))}</strong></span>
      </div>
      <div className="cc-userTable"><div className="cc-userRow cc-capRow cc-userHeader"><span>Plus grosses tables</span><span>Lignes</span><span>Taille</span><span>Part de la base</span></div>
      {(cap.tables||[]).map(t=><div className="cc-userRow cc-capRow" key={t.name}><span><strong>{t.name}</strong></span><span>{Number(t.rows||0).toLocaleString(languageForUI())}</span><span>{bytes(t.bytes)}</span><span>{pct(t.bytes,cap.database_bytes)} %</span></div>)}</div>
      {plan.pause_after_days&&<p className="cc-note">Forfait Free : le projet Supabase est mis en pause après {plan.pause_after_days} jours sans activité. Le trafic sortant (quota {bytes(plan.egress_bytes)}/mois) n’est visible que dans le tableau de bord Supabase.</p>}
      </>}
    </section>
    <section className="cc-panel"><div className="cc-panelHead"><div><h2><UsersRound size={18}/> Activité des utilisateurs</h2><p>Un compte est en ligne si l’application envoie un signal récent.</p></div><span className="cc-count">{data?.users?.online??0} en ligne</span></div>
      <div className="cc-userTable"><div className="cc-userRow cc-userHeader"><span>Utilisateur</span><span>Rôle / service</span><span>Dernière activité</span><span>État</span></div>
      {(data?.users?.recent_presence||[]).length===0?<div className="cc-empty">Aucune présence enregistrée pour le moment.</div>:(data.users.recent_presence).map(person=><div className="cc-userRow" key={person.effectif_id}><span className="cc-userName"><i>{(person.prenom||person.nom||"?").slice(0,1)}</i><strong>{person.prenom} {person.nom}</strong></span><span>{person.role} · {person.service||person.site||"—"}</span><span>{duration(person.last_seen_at)}</span><span><b className={person.online?"cc-online":"cc-offline"}/>{person.online?"En ligne":"Hors ligne"}</span></div>)}</div>
    </section>
    <section className="cc-panel"><div className="cc-panelHead"><div><h2><Bug size={18}/> Journal des événements & erreurs</h2><p>Erreurs et alertes techniques remontées par le backend.</p></div><div className="cc-headActions"><span className="cc-count">{data?.errors?.recent_count??0} événements</span>{isAdmin(user)&&(data?.errors?.recent||[]).length>0&&<button type="button" className="cc-danger" onClick={()=>removeEvents()} disabled={busy}><Trash2 size={14}/> Vider le journal</button>}</div></div>
      {(data?.errors?.recent||[]).length===0?<div className="cc-empty"><CircleCheck size={19}/> Aucun événement enregistré.</div>:<div className="cc-eventList">{data.errors.recent.map(event=><article key={event.id} className={"cc-event "+event.severity}><span className="cc-eventMark">{event.severity==="critical"||event.severity==="error"?<AlertTriangle size={17}/>:<Activity size={17}/>}</span><div><strong>{event.message}</strong><small>{event.source} · {stamp(event.created_at)}</small>{event.details?.error&&<code>{event.details.error}</code>}</div><em>{event.severity}</em>{isAdmin(user)&&<button type="button" className="cc-eventDelete" title="Supprimer cet événement" aria-label="Supprimer cet événement" onClick={()=>removeEvents(event.id)} disabled={busy}><Trash2 size={14}/></button>}</article>)}</div>}
    </section>
    <div className="cc-foot"><span><RefreshCw size={13}/> Actualisation automatique · 60 s</span><span>Dernière mise à jour : {updatedAt?stamp(updatedAt):"—"}</span></div>
  </div>;
}

function App() {
  const { language, setLanguage } = useLanguage();
  const [theme, setTheme] = useState(() => localStorage.getItem("engineering_theme") === "light" ? "light" : "dark");
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem("engineering_theme", theme); }, [theme]);
  // Afficher immédiatement l'écran de connexion ou l'application.
  const saved = localStorage.getItem("engineering_user");
  const [user, setUser] = useState(saved ? JSON.parse(saved) : null);
  const [module, setModule] = useState("accueil");
  const [stockTodo, setStockTodo] = useState(0);
  // Filtre transmis par une carte de l'Accueil au module ouvert (null = aucun).
  const [preset, setPreset] = useState(null);
  const navigate = (id, next = null) => { setPreset(next ? { ...next, ts: Date.now() } : null); setModule(id); };
  const [menuOpen, setMenuOpen] = useState(false);
  const [excelRefreshKey,setExcelRefreshKey] = useState(0);
  // QR code d'une machine : l'adresse /?m=TAG ouvre sa fiche (après connexion si nécessaire).
  const [scanTag, setScanTag] = useState(() => scannedTag());
  const closeScan = () => { clearScanFromUrl(); setScanTag(""); };
  const [scannerOpen, setScannerOpen] = useState(false);
  // QR d'une pièce de rechange : /?p=REF ouvre sa fiche stock.
  const [scanPart, setScanPart] = useState(() => scannedPart());
  const closePart = () => { clearPartFromUrl(); setScanPart(""); };
  // « Fiche intelligente » depuis le module Machines : même fiche que le scan du QR code.
  useEffect(()=>{const open=e=>{if(e.detail){closePart();setScanTag(String(e.detail));window.scrollTo(0,0);}};window.addEventListener("engineering:open-machine",open);return()=>window.removeEventListener("engineering:open-machine",open);},[]);
  useEffect(()=>{
    if(!user?.id||user.must_change_password)return;
    const heartbeat=()=>{if(document.visibilityState==="visible")api("/api/control-center/presence",{method:"POST"}).catch(()=>{});};
    heartbeat();const timer=setInterval(heartbeat,30000);document.addEventListener("visibilitychange",heartbeat);
    return()=>{clearInterval(timer);document.removeEventListener("visibilitychange",heartbeat);};
  },[user?.id,user?.must_change_password]);
  useEffect(()=>{
    if(!user?.id)return;
    api("/api/me").then(fresh=>{
      if(!fresh?.id||!fresh?.role)return;
      const next={...user,...fresh};
      if(JSON.stringify(next)!==JSON.stringify(user)){
        localStorage.setItem("engineering_user",JSON.stringify(next));
        setUser(next);
      }
    }).catch(()=>{});
  },[user?.id]);
  // Pastille du menu Stock : demandes de pièces non traitées (à approuver ou à servir), rafraîchie chaque minute.
  useEffect(()=>{
    if(!user||!permittedModule(user,"stock"))return;
    let alive=true;const tick=()=>api("/api/stock/compteurs").then(r=>{if(alive)setStockTodo(Number(r?.a_traiter)||0);}).catch(()=>{});
    tick();const t=setInterval(tick,60000);window.addEventListener("focus",tick);
    return ()=>{alive=false;clearInterval(t);window.removeEventListener("focus",tick);};
  },[user?.id,module]);
  // AI Maintenance Intelligence : le serveur dit si ce compte y a accès (Admin / Admin2 : tout le module ;
  // comptes avec le droit « AI Copilot » donné dans Paramètres : Copilot technicien seulement).
  const [aiAccess,setAiAccess]=useState({allowed:false,copilot:false});
  const aiAllowed=aiAccess.allowed||aiAccess.copilot;
  const [aiOpen,setAiOpen]=useState(null);
  const [profileOpen,setProfileOpen]=useState(false);
  useEffect(()=>{
    if(!user?.id){setAiAccess({allowed:false,copilot:false});return;}
    let alive=true;api("/api/ai/access").then(r=>{if(alive)setAiAccess({allowed:Boolean(r?.allowed),copilot:Boolean(r?.copilot)});}).catch(()=>{if(alive)setAiAccess({allowed:false,copilot:false});});
    return ()=>{alive=false;};
  },[user?.id,user?.role]);
  useEffect(()=>{
    if(!aiAllowed)return;
    const onKey=e=>{
      if(!e.ctrlKey||!e.shiftKey||e.altKey||e.metaKey||e.isComposing)return;
      if(e.code!=="KeyM"&&String(e.key||"").toLowerCase()!=="m")return;
      const el=e.target;const tag=String(el?.tagName||"").toLowerCase();
      if(tag==="input"||tag==="textarea"||tag==="select"||el?.isContentEditable||el?.closest?.("[contenteditable='true'],.ProseMirror,.cm-editor,.monaco-editor"))return;
      e.preventDefault();setProfileOpen(false);setAiOpen("raccourci");
    };
    window.addEventListener("keydown",onKey);return ()=>window.removeEventListener("keydown",onKey);
  },[aiAllowed]);
  const login = value => { localStorage.setItem("engineering_user", JSON.stringify(value)); setUser(value); };
  const logout = async () => { try { await api("/api/auth/logout", { method: "POST" }); } catch {} localStorage.removeItem("engineering_token"); localStorage.removeItem("engineering_user"); setUser(null); };
  if (!user) return <Login onLogin={login} language={language} setLanguage={setLanguage} />;
  if(user.must_change_password)return <FirstPasswordChange onComplete={login} onLogout={logout}/>;
  const allowed = item => item==="control-center" ? isAdmin(user) : permittedModule(user,item);
  const visibleModule=allowed(module)?module:modules.find(([id])=>allowed(id))?.[0]||"";
  const bellNavigate = (id, next) => { if (!id) return; if (scanTag) closeScan(); setMenuOpen(false); navigate(id, next); };
  const content = scanPart ? <React.Suspense fallback={null}><PartScan key={scanPart} api={api} reference={scanPart} onClose={closePart} onNavigate={(id, next) => { closePart(); navigate(id, next); }} /></React.Suspense> : scanTag ? <React.Suspense fallback={null}><MachineScan key={scanTag} tag={scanTag} user={user} api={api} onClose={closeScan} onNavigate={(id, next) => { closeScan(); navigate(id, next); }} /></React.Suspense> : !visibleModule?<div className="formError">Aucun module autorisé pour ce compte. Contactez un administrateur.</div>:visibleModule === "accueil" ? <HomeDashboard user={user} onNavigate={navigate} api={api} /> : visibleModule === "stats" ? <React.Suspense fallback={<div className="statsMaster" aria-busy="true"><div className="sm-skel" style={{height:180}}/><div className="sm-skel" style={{height:320}}/></div>}><StatsMaster theme={theme} onThemeChange={setTheme} language={language} /></React.Suspense> : visibleModule === "machines" ? <MachinePage key={"machines"+(preset?.ts||"")} user={user} preset={preset} /> : visibleModule === "saisie" ? <FailureEntry key={"saisie"+(preset?.ts||"")} user={user} preset={preset} /> : visibleModule === "pm" ? <PreventiveMaintenance key={"pm"+(preset?.ts||"")} user={user} preset={preset} /> : visibleModule === "operating" ? <OperatingTime user={user} /> : visibleModule === "effectif" ? <Effectif user={user} api={api} /> :
    visibleModule === "parametres" ? <AccessSettings user={user} /> : visibleModule === "control-center" && isAdmin(user) ? <ControlCenter user={user} /> : visibleModule === "projets" ? <React.Suspense fallback={<div className="prj"><div className="prj-skel"/></div>}><ProjectsModule key={"projets"+(preset?.ts||"")} api={api} user={user} preset={preset}/></React.Suspense> : visibleModule === "skills" ? <React.Suspense fallback={<div className="skm"><div className="skm-skel"/></div>}><SkillMatrix api={api} user={user}/></React.Suspense> : visibleModule === "stock" ? <React.Suspense fallback={<div className="stk"><div className="stk-skel"/></div>}><StockModule key={"stock"+(preset?.ts||"")} api={api} user={user} preset={preset} onNavigate={navigate} tools={<NotificationBell api={api} onNavigate={bellNavigate} />}/></React.Suspense> : <DataPage key={visibleModule+(preset?.ts||"")} module={visibleModule} user={user} preset={preset} onNavigate={navigate} />;
  return <div className="appShell">
    <aside id="engineering-sidebar" className={menuOpen ? "sidebar open" : "sidebar"}>
      <div className="brand"><img src="/engineering-logo.svg" alt="" /><span><strong>SOPHAL GMAO</strong><small>Engineering Management System</small></span></div>
      <nav>{modules.filter(([id]) => allowed(id)).map(([id, label, Icon]) => <button key={id} className={`moduleNav module-${id} ${module === id ? "active" : ""}`} onClick={() => { if (scanTag) closeScan(); if (scanPart) closePart(); navigate(id); setMenuOpen(false); }}><span className="moduleNavIcon"><Icon /></span><span>{label}</span>{id === "stock" && stockTodo > 0 && <em className="moduleNavBadge" title={stockTodo + " demande(s) de pièces à traiter"}>{stockTodo > 99 ? "99+" : stockTodo}</em>}</button>)}</nav>
      <div className="themePicker" role="group" aria-label="Thème de l’application"><span className="themePickerLabel">APPARENCE</span><div className="themePickerOptions"><button type="button" className={theme === "dark" ? "selected" : ""} aria-pressed={theme === "dark"} onClick={() => setTheme("dark")}><Moon /> Sombre</button><button type="button" className={theme === "light" ? "selected" : ""} aria-pressed={theme === "light"} onClick={() => setTheme("light")}><Sun /> Clair</button></div></div>
      {aiAllowed ? <div className="userBlock userBlockMenu"><button type="button" className="userBlockProfile" aria-haspopup="menu" aria-expanded={profileOpen} onClick={() => setProfileOpen(v => !v)}><span className="avatar">{user.nom?.[0]}{user.prenom?.[0]}</span><span className="userBlockText"><strong>{user.nom} {user.prenom || ""}</strong><small>{user.role}</small></span></button><button title="Déconnexion" onClick={logout}><LogOut /></button>{profileOpen && <div className="profileMenu" role="menu"><button type="button" role="menuitem" onClick={() => { setProfileOpen(false); setMenuOpen(false); setAiOpen("menu_profil"); }}><Sparkles /><span>{aiAccess.allowed ? "AI Intelligence" : "AI Copilot"}</span><kbd>Ctrl+Shift+M</kbd></button></div>}</div> : <div className="userBlock"><div className="avatar">{user.nom?.[0]}{user.prenom?.[0]}</div><div><strong>{user.nom} {user.prenom || ""}</strong><small>{user.role}</small></div><button title="Déconnexion" onClick={logout}><LogOut /></button></div>}
    </aside>
    {menuOpen && <button className="backdrop" aria-label="Fermer" onClick={() => setMenuOpen(false)} />}
    <main className="main"><CompanyPrintBand/><header className={"mobileTopbar"+(visibleModule === "stock" ? " stockHead" : "")}><button type="button" className="mobileMenu" aria-label="Ouvrir le menu" aria-expanded={menuOpen} aria-controls="engineering-sidebar" onClick={() => setMenuOpen(true)}><Menu /></button><div className="mobileTopbarBrand"><img src="/engineering-logo.svg" alt="" /><span><strong>SOPHAL GMAO</strong><small>{modules.find(item => item[0] === visibleModule)?.[1] || "GMAO"}</small></span></div>{visibleModule !== "stock" && <NotificationBell api={api} onNavigate={bellNavigate} />}<button type="button" className="topScan" title="Scanner un QR code (machine ou pièce)" aria-label="Scanner un QR code (machine ou pièce)" onClick={() => setScannerOpen(true)}><ScanLine /><span>Scanner</span></button><LanguageSwitch language={language} setLanguage={setLanguage} className="appLanguage" /></header>{scannerOpen && <React.Suspense fallback={null}><QrScanner onClose={() => setScannerOpen(false)} onResult={tag => { setScannerOpen(false); setMenuOpen(false); if (String(tag).startsWith("p:")) { closeScan(); setScanPart(String(tag).slice(2)); } else { closePart(); setScanTag(tag); } }} /></React.Suspense>}<div className="mainContent">{user.role === "admin" && !["stats","stock","skills","projets"].includes(module) && !scanTag && !scanPart && <AdminExcelBar module={module} onSuccess={()=>setExcelRefreshKey(x=>x+1)} />}<div key={excelRefreshKey}>{content}</div></div></main>
    {aiOpen && aiAllowed && <React.Suspense fallback={null}><AIIntelligence api={api} language={language} via={aiOpen} access={aiAccess} onClose={() => setAiOpen(null)} /></React.Suspense>}
  </div>;
}

installSaveConfirmation();
createRoot(document.getElementById("root")).render(<App />);
// L'écran de démarrage (index.html) disparaissait toujours après 1,7 s, même quand l'application
// était déjà prête (fréquent sur téléphone avec le cache hors ligne) : on le retire dès le premier
// affichage, après 0,4 s minimum pour éviter un flash. Le délai CSS reste en secours.
requestAnimationFrame(() => {
  const boot = document.getElementById("app-boot-logo");
  if (!boot) return;
  window.setTimeout(() => {
    boot.style.animation = "bootHide .2s ease both";
    window.setTimeout(() => boot.remove(), 400);
  }, Math.max(0, 400 - performance.now()));
});

// Enregistrement du Service Worker PWA
registerSW();
