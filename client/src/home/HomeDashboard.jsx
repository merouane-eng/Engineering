// Accueil — tableau de bord coloré ; chaque carte ouvre le module concerné, déjà filtré.
import React,{useEffect,useState} from "react";
import {
 Activity,ArrowRight,ArrowUpRight,CalendarClock,CalendarDays,CheckCircle2,CircleAlert,ClipboardCheck,
 ClipboardList,Clock3,Gauge,PlusCircle,RefreshCw,Users,Wrench,AlarmClock,BarChart3,Sparkles,Boxes
,GraduationCap,FolderKanban,Factory} from "lucide-react";
// Indicateurs Stock intégrés à l'Accueil (chargés à la demande avec Recharts).
const StockHomeSection=React.lazy(()=>import("../stock/StockHome.jsx"));
const PartLookup=React.lazy(()=>import("../stock/PartLookup.jsx"));
import "./home.css";
import {isClosedPanne} from "../panneStatus.js";
import {localisationName} from "../locationModel.js";
import {isPMOverdue} from "../pmCalendarModel.js";
import {isAdmin,permittedModule,userStockDemandeSeule} from "../accessPolicy.js";

const locale=()=>{try{return localStorage.getItem("engineering_language")==="en"?"en-GB":"fr-FR";}catch{return "fr-FR";}};
const pad=n=>String(n).padStart(2,"0");
function monthInfo(now=new Date()){
 const month=now.getFullYear()+"-"+pad(now.getMonth()+1);
 const last=new Date(now.getFullYear(),now.getMonth()+1,0);
 return {month,monthEnd:month+"-"+pad(last.getDate())};
}
const localDay=(d=new Date())=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const shortDate=v=>{if(!v)return "—";const d=new Date(String(v).slice(0,10)+"T12:00:00");return Number.isNaN(d.getTime())?v:new Intl.DateTimeFormat(locale(),{day:"2-digit",month:"short"}).format(d);};

/** Carte KPI colorée et cliquable. */
function HomeCard({label,value,note,icon:Icon,tone,onOpen,loading}){
 const content=<>
  <div className="hm-cardTop"><span className="hm-cardIcon"><Icon/></span>{onOpen&&<span className="hm-cardGo"><ArrowUpRight/></span>}</div>
  <strong className="hm-cardValue">{loading?<span className="hm-skel"/>:value??0}</strong>
  <span className="hm-cardLabel">{label}</span>
  <small className="hm-cardNote">{note}</small>
  {onOpen&&<span className="hm-cardCta">Voir le détail <ArrowRight/></span>}
 </>;
 return onOpen
  ?<button type="button" className={"hm-card hm-"+tone} onClick={onOpen} aria-label={label+" : "+(value??0)+". Voir le détail"}>{content}</button>
  :<article className={"hm-card hm-"+tone}>{content}</article>;
}

/** Barres des pannes déclarées sur 14 jours. */
function Trend({points,onOpen}){
 const max=Math.max(1,...points.map(p=>p.count));
 const total=points.reduce((a,p)=>a+p.count,0);
 return <div className="hm-trend">
  <div className="hm-trendBars" role="img" aria-label={"Pannes des 14 derniers jours : "+total}>
   {points.map(p=>{const d=new Date(p.date+"T12:00:00");
    return <button type="button" key={p.date} className="hm-trendCol" onClick={()=>onOpen(p)} title={shortDate(p.date)+" : "+p.count+" panne(s)"}>
     <span className="hm-trendVal">{p.count||""}</span>
     <span className="hm-trendTrack"><i style={{height:Math.max(p.count?8:2,p.count/max*100)+"%"}}/></span>
     <span className="hm-trendDay">{new Intl.DateTimeFormat(locale(),{weekday:"narrow"}).format(d)}<b>{d.getDate()}</b></span>
    </button>;})}
  </div>
  <div className="hm-trendFoot"><span><strong>{total}</strong> panne(s) sur 14 jours</span><span>Cliquez sur un jour pour voir les pannes</span></div>
 </div>;
}

export default function HomeDashboard({user,onNavigate,api}){
 // Affiche tout de suite le dernier tableau de bord connu (cache mémoire de l'API), puis l'actualise.
 const [data,setData]=useState(()=>api.cached?.("/api/dashboard")||null),[cloud,setCloud]=useState(()=>api.cached?.("/api/supabase/status")||null),[loading,setLoading]=useState(()=>!api.cached?.("/api/dashboard")),[error,setError]=useState("");
 const load=async(fresh=false)=>{if(!api.cached?.("/api/dashboard"))setLoading(true);setError("");
  try{const r=await Promise.all([api("/api/dashboard",{fresh}),api("/api/supabase/status").catch(()=>({linked:false}))]);setData(r[0]);setCloud(r[1]);}
  catch(e){setError(e.message||"Chargement impossible");}finally{setLoading(false);}};
 useEffect(()=>{load();},[]);
 const can=m=>m==="production"?Boolean(user.production):permittedModule(user,m);
 const go=(m,preset)=>can(m)?()=>onNavigate(m,preset):undefined;
 const {month,monthEnd}=monthInfo();
 const dateLabel=new Intl.DateTimeFormat(locale(),{weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(new Date());
 const L=loading&&!data;
 const cards=[
  {label:"Machines en service",value:data?.machines,note:"Parc actif autorisé",icon:Wrench,tone:"blue",open:go("machines",{actifOnly:true})},
  ...(can("effectif")?[{label:"Personnel actif",value:data?.techniciens,note:"Effectif de votre périmètre",icon:Users,tone:"violet",open:go("effectif")}]:[]),
  {label:"Pannes ouvertes",value:data?.pannesOuvertes,note:"À traiter",icon:CircleAlert,tone:"orange",open:go("liste",{status:"open",label:"Pannes ouvertes"})},
  {label:"Pannes clôturées",value:data?.pannesFermees,note:"Ce mois-ci",icon:CheckCircle2,tone:"green",open:go("liste",{status:"closed",month,label:"Pannes clôturées ce mois"})},
  {label:"PM à réaliser",value:data?.pmProgrammee,note:(data?.pmRetard?data.pmRetard+" en retard · ":"")+"jusqu’à fin du mois",icon:CalendarClock,tone:"amber",open:go("pm",{status:"planned",dueBy:monthEnd,label:"PM à réaliser (en retard ou ce mois)"})},
  {label:"PM réalisées",value:data?.pmRealisees,note:"Ce mois-ci",icon:ClipboardCheck,tone:"teal",open:go("pm",{status:"done",month,label:"PM réalisées ce mois"})}
 ];
 const quick=[
  ["saisie","Déclarer une panne","Créer un nouvel ordre de travail",PlusCircle,"orange"],
  ["machines","Consulter les machines","Voir le parc et ses équipements",Wrench,"blue"],
  ["pm","Planifier une PM","Organiser la maintenance préventive",CalendarClock,"green"],
  ["operating","Saisir l’Operating Time","Heures de marche des machines critiques",Gauge,"teal"],
  ["production","Suivre la production","TRS, cadences et pertes de temps des machines",Factory,"green"],
  ["stats","Voir les statistiques","Analyser les indicateurs maintenance",BarChart3,"violet"],
  ["stock","Gérer le stock","Pièces, magasins, demandes WO et inventaires",Boxes,"blue"],
  ["skills","Skill matrix","Niveaux de l’équipe par machine et compétence",GraduationCap,"violet"],
  ["projets","Gestion de projets","Portefeuille, planning, Gantt et budget des projets",FolderKanban,"orange"]
 ].filter(([m])=>can(m));
 return <div className="dashboard hm-home">
  <section className="hm-hero">
   <div className="hm-heroText"><span className="hm-eyebrow"><Sparkles/> CENTRE DE PILOTAGE · SOPHAL GMAO</span>
    <h1>Bonjour {user?.prenom||user?.nom||"Utilisateur"} <span aria-hidden="true">👋</span></h1>
    <p>Voici la situation de votre maintenance aujourd'hui.</p>
    {!isAdmin(user)&&<p className="hm-scope">Département : <strong>{data?.scope?.department||user.service||"Non affecté"}</strong> · Localisations : <strong>{data?.scope?.locations?.map(loc=>localisationName(loc,{withSite:true})).join(", ")||"Aucune localisation affectée"}</strong></p>}
    <div className="hm-heroMeta"><span><CalendarDays/>{dateLabel}</span><span className={cloud?.linked?"hm-cloud on":"hm-cloud"}><i/>{cloud?.linked?"Base de données connectée":"Connexion à vérifier"}</span></div>
   </div>
   <div className="hm-heroArt" aria-hidden="true"><div className="hm-blob b1"/><div className="hm-blob b2"/><div className="hm-blob b3"/><div className="hm-heroIcon"><Activity/></div></div>
  </section>

  <div className="hm-sectionHead"><div><span className="hm-eyebrow2">VUE GÉNÉRALE</span><h2>Indicateurs clés</h2><p>Cliquez sur une carte pour ouvrir le détail, déjà filtré.</p></div>
   <button type="button" className="hm-refresh" onClick={()=>load(true)} disabled={loading}><RefreshCw className={loading?"hm-spin":""}/> Actualiser</button></div>
  {error&&<div className="dashboardError">{error}<button onClick={()=>load(true)}>Réessayer</button></div>}
  <section className="hm-cards">{cards.map(c=><HomeCard key={c.label} {...c} onOpen={c.open} loading={L}/>)}</section>

  <section className="hm-grid">
   <article className="hm-panel hm-panelTrend"><div className="hm-panelHead"><div><span className="hm-eyebrow2">TENDANCE</span><h3>Pannes des 14 derniers jours</h3></div>
    {can("stats")&&<button type="button" onClick={()=>onNavigate("stats")}>Statistiques <ArrowUpRight/></button>}</div>
    {L?<div className="hm-skel hm-skelBlock"/>:<Trend points={data?.tendance||[]} onOpen={p=>can("liste")&&onNavigate("liste",{day:p.date,label:"Pannes du "+shortDate(p.date)})}/>}
   </article>
   <article className="hm-panel"><div className="hm-panelHead"><div><span className="hm-eyebrow2">SUIVI OPÉRATIONNEL</span><h3>Dernières pannes</h3></div>
    {can("liste")&&<button type="button" onClick={()=>onNavigate("liste")}>Tout voir <ArrowUpRight/></button>}</div>
    {data?.recentPannes?.length?<div className="hm-rows">{data.recentPannes.map((row,i)=>{const closed=isClosedPanne(row.statut);
     return <button type="button" className="hm-row" key={row.id||row.wo||i} onClick={()=>can("liste")&&onNavigate("liste",{query:row.wo||row.machine||"",label:row.wo?"WO "+row.wo:(row.machine||"Panne")})}>
      <span className={"hm-rowIcon "+(closed?"ok":"warn")}>{closed?<CheckCircle2/>:<CircleAlert/>}</span>
      <span className="hm-rowMain"><strong>{row.machine||"Machine non précisée"}</strong><span>{row.wo?"WO "+row.wo+" · ":""}{row.probleme?<span data-i18n-skip="">{row.probleme}</span>:"Intervention de maintenance"}</span></span>
      <span className="hm-rowMeta"><span>{shortDate(row.date_panne)}</span><small>{localisationName(row.unite,{withSite:true})}</small></span></button>;})}</div>
     :<div className="dashboardEmpty"><ClipboardList/><strong>Aucune panne récente à afficher</strong><span>Les nouvelles déclarations apparaîtront ici.</span></div>}
   </article>
   <article className="hm-panel"><div className="hm-panelHead"><div><span className="hm-eyebrow2">ANTICIPER LES ARRÊTS</span><h3>Maintenance préventive</h3></div>
    {can("pm")&&<button type="button" onClick={()=>onNavigate("pm")}>Planning <ArrowUpRight/></button>}</div>
    {data?.upcomingPM?.length?<div className="hm-rows">{data.upcomingPM.map((row,i)=>{const d=new Date(String(row.date_prevue).slice(0,10)+"T12:00:00");const late=isPMOverdue(row,localDay());
     return <button type="button" className="hm-row" key={row.id||row.machine_tag||i} onClick={()=>can("pm")&&onNavigate("pm",{query:row.machine_tag||"",status:"planned",label:"PM "+(row.machine_tag||"")})}>
      <span className={"hm-pmDate"+(late?" late":"")}><strong>{Number.isNaN(d.getTime())?"—":d.getDate()}</strong><small>{Number.isNaN(d.getTime())?"":new Intl.DateTimeFormat(locale(),{month:"short"}).format(d)}</small></span>
      <span className="hm-rowMain"><strong>{row.machine_tag||"Machine"}</strong><span>{row.frequence||"Maintenance préventive"} · {localisationName(row.unite,{withSite:true})}</span></span>
      <span className={"hm-badge"+(late?" late":"")}>{late?<><AlarmClock/> En retard</>:(row.statut||"Planifiée")}</span></button>;})}</div>
     :<div className="dashboardEmpty"><CalendarClock/><strong>Aucune PM à venir</strong><span>Le planning préventif est à jour.</span></div>}
   </article>
  </section>

  <React.Suspense fallback={null}><PartLookup api={api}/></React.Suspense>

  {can("stock")&&!userStockDemandeSeule(user)&&<React.Suspense fallback={<div className="hm-panel" style={{minHeight:220}}/>}><StockHomeSection api={api} onNavigate={onNavigate} refreshKey={data}/></React.Suspense>}

  {quick.length>0&&<section className="hm-quick"><div className="hm-panelHead"><div><span className="hm-eyebrow2">ACCÈS RAPIDE</span><h3>Que souhaitez-vous faire ?</h3></div></div>
   <div className="hm-quickGrid">{quick.map(([m,t,d,Icon,tone])=><button type="button" key={m} className={"hm-quickBtn hm-"+tone} onClick={()=>onNavigate(m)}>
    <span className="hm-quickIcon"><Icon/></span><span><strong>{t}</strong><small>{d}</small></span><ArrowUpRight/></button>)}</div></section>}
  <div className="dashboardFooter"><span>SOPHAL GMAO · Gestion de maintenance industrielle</span><span><Clock3/> Données actualisées à la demande</span></div>
 </div>;
}
