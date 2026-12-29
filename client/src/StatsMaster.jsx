// Module Statistiques — tableau de bord de pilotage maintenance (refonte déc. 2026).
// Calculs : stats/statsModel.js · Graphiques : stats/charts.jsx · Tableaux : stats/DataTable.jsx
import ModuleHead from "./layout/ModuleHead.jsx";
import React,{useEffect,useMemo,useState} from "react";
import {
 Activity,AlertCircle,BarChart3,CalendarClock,CalendarDays,Check,CheckCircle2,ChevronDown,ChartNoAxesCombined,
 ClipboardList,Clock3,Download,FileSpreadsheet,Filter,Gauge,Moon,Palette,RefreshCw,RotateCcw,ShieldCheck,SlidersHorizontal,
 Sun,Target,Timer,TrendingUp,Users,Wrench,Waves,Info,Star,PieChart as PieIcon,MapPin,ChevronLeft,ChevronRight,Cpu
} from "lucide-react";
import "./statsMaster.css";
import "./stats/statsDashboard.css";
import {localisationSite,localisationName,localisationLabel,localisationGroup,groupLocalisations,sortLocalisations,SITES} from "./locationModel.js";
import {isClosedPanne} from "./panneStatus.js";
import {
 PERIODS,resolveRanges,granularityFor,bucketsFor,scopeData,periodMetrics,timeSeries,withPrevious,
 variation,machineTable,technicianTable,overduePM,localToday,iso,punctuality,paretoMachines,panneHeatmap,median
} from "./stats/statsModel.js";
import {KpiCard,Panel,GroupedBars,RankBars,Donut,ParetoChart,MtbfMttrScatter,Heatmap,COLORS,fmt} from "./stats/charts.jsx";
import DataTable,{downloadCSV} from "./stats/DataTable.jsx";
import {statsSheets} from "./stats/statsExcel.js";
import {downloadXlsx} from "./excel/workbook.js";
import {excelText} from "./excel/excelI18n.js";

const empty={pannes:[],pm:[],operating:[],machines:[],realisations:[],units:[],scope:{}};
const unique=xs=>[...new Set(xs.filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b),"fr"));
function safeLocal(key,def){try{return localStorage.getItem(key)||def;}catch{return def;}}
function persist(key,value){try{localStorage.setItem(key,value);}catch{}}
const dateLabel=(d,lang)=>/^\d{4}-\d{2}-\d{2}$/.test(iso(d))?new Intl.DateTimeFormat(lang==="en"?"en-GB":"fr-FR",{day:"2-digit",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(iso(d)+"T12:00:00Z")):"—";
const heureLabel=v=>{const m=/^\s*(\d{1,2})[:hH.]?(\d{2})?/.exec(String(v||""));return m?m[1].padStart(2,"0")+":"+(m[2]||"00"):"";};
const GRAN_LABEL={day:"par jour",week:"par semaine",month:"par mois"};
const PUNCT_LABEL={ontime:"À l'heure",early:"En avance",late:"En retard"};

function ThemeControls({theme,onThemeChange,palette,setPalette,compact,setCompact}){
 const [open,setOpen]=useState(false);
 return <div className="sm-themeSettings"><button type="button" className="sm-themeToggle" aria-expanded={open} onClick={()=>setOpen(!open)}>
  <Palette size={17}/> Personnaliser <ChevronDown size={14}/></button>
  {open&&<div className="sm-themePopover" role="group" aria-label="Personnalisation du tableau de bord">
   <strong>APPARENCE DU DASHBOARD</strong><small>Mode d'affichage</small>
   <div className="sm-themeOptions"><button className={theme==="dark"?"active":""} aria-pressed={theme==="dark"} onClick={()=>onThemeChange("dark")}><Moon size={17}/> Sombre</button>
   <button className={theme==="light"?"active":""} aria-pressed={theme==="light"} onClick={()=>onThemeChange("light")}><Sun size={17}/> Clair</button></div>
   <small>Palette de couleurs</small><div className="sm-paletteOptions">
   {[["ocean","Océan","var(--apx-primary)"],["emerald","Émeraude","#47d3a4"],["royal","Royal","#9c8cf5"]].map(([key,label,color])=>
     <button key={key} type="button" aria-label={label} title={label} aria-pressed={palette===key} className={palette===key?"selected":""} onClick={()=>setPalette(key)}>
      <span style={{background:color}}/>{palette===key&&<Check size={13}/>}</button>)}</div>
   <small>Disposition</small><div className="sm-themeOptions"><button className={!compact?"active":""} onClick={()=>setCompact(false)}>Confort</button><button className={compact?"active":""} onClick={()=>setCompact(true)}>Compact</button></div>
   <p>Ces préférences sont enregistrées sur cet appareil.</p>
  </div>}
 </div>;
}

const Section=({eyebrow,title,aside})=><div className="sm-sectionTitle"><div><span className="sm-eyebrow">{eyebrow}</span><h2>{title}</h2></div>{aside&&<span className="sm-sectionCount">{aside}</span>}</div>;
const CritBadge="Critiques";

// Dernières données chargées : réutilisées 5 min au retour dans le module (« Actualiser » les relit).
let kept={at:0,token:"",json:null};
if(typeof window!=="undefined")window.addEventListener("gmao:write",()=>{kept={at:0,token:"",json:null};});
export default function StatsMaster({theme="dark",onThemeChange=()=>{},language="fr"}){
 const [data,setData]=useState(empty),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const [period,setPeriod]=useState(()=>safeLocal("engineering_stats_period","365"));
 const [custom,setCustom]=useState({start:"",end:""});
 const [month,setMonth]=useState(()=>safeLocal("engineering_stats_month",""));
 const [site,setSite]=useState(""),[unitChoice,setUnitChoice]=useState(()=>safeLocal("engineering_stats_units",safeLocal("engineering_stats_unit",""))),[machine,setMachine]=useState("");
 const [tab,setTab]=useState("overview");
 const [palette,setPalette]=useState(()=>safeLocal("engineering_stats_palette","ocean"));
 const [compact,setCompact]=useState(()=>safeLocal("engineering_stats_compact","false")==="true");
 const today=useMemo(()=>localToday(),[]);

 const load=async(fresh=false)=>{
  setLoading(true);setError("");
  try{
   const token=localStorage.getItem("engineering_token");
   let json=!fresh&&kept.token===token&&Date.now()-kept.at<5*60000?kept.json:null;
   if(!json){
    const response=await fetch("/api/stats/overview",{headers:{Authorization:"Bearer "+token}});
    if(!response.ok){const body=await response.json().catch(()=>({}));throw new Error(body.error||"Statistiques indisponibles");}
    json=await response.json();kept={at:Date.now(),token,json};
   }
   setData({pannes:json.pannes||[],pm:json.pm||[],operating:json.operating||[],machines:json.machines||[],
    realisations:json.realisations||[],units:json.units||[],scope:json.scope||{}});
  }catch(e){setError(String(e.message||"Chargement impossible"));}finally{setLoading(false);}
 };
 useEffect(()=>{load();},[]);
 useEffect(()=>persist("engineering_stats_palette",palette),[palette]);
 useEffect(()=>persist("engineering_stats_compact",String(compact)),[compact]);
 useEffect(()=>persist("engineering_stats_period",period),[period]);
 useEffect(()=>persist("engineering_stats_month",month),[month]);
 const canTeam=Boolean(data.scope?.equipe);
 useEffect(()=>{if(tab==="team"&&!loading&&!canTeam)setTab("overview");},[tab,canTeam,loading]);

 const units=useMemo(()=>sortLocalisations(data.units.filter(u=>!site||localisationSite(u)===site)),[data.units,site]);
 // Une seule localisation à la fois : additionner plusieurs localisations fausse Disponibilité, MTBF et MTTR.
 // Par défaut : dernier choix, sinon U4, sinon la localisation qui a le plus de pannes.
 const defaultUnit=useMemo(()=>{
  if(!units.length)return "";
  if(units.includes("U4"))return "U4";
  const count=new Map();for(const p of data.pannes)count.set(p.unite,(count.get(p.unite)||0)+1);
  return [...units].sort((a,b)=>(count.get(b)||0)-(count.get(a)||0))[0];
 },[units,data.pannes]);
 // Plusieurs localisations possibles, mais uniquement dans un même groupe (ex. Stérile : U1 + U4).
 const selectedUnits=useMemo(()=>{
  const wanted=String(unitChoice||"").split(",").filter(u=>units.includes(u));
  if(!wanted.length)return defaultUnit?[defaultUnit]:[];
  const g=localisationGroup(wanted[0]).id;
  return wanted.filter(u=>localisationGroup(u).id===g);
 },[unitChoice,units,defaultUnit]);
 const unit=selectedUnits[0]||"";
 const setUnits=list=>{const value=list.join(",");setUnitChoice(value);persist("engineering_stats_units",value);};
 const setUnit=value=>setUnits(value?[value]:[]);
 const toggleUnit=u=>{
  if(!selectedUnits.length||localisationGroup(u).id!==localisationGroup(selectedUnits[0]).id)return setUnits([u]);
  if(selectedUnits.includes(u))return selectedUnits.length>1?setUnits(selectedUnits.filter(x=>x!==u)):null;
  setUnits(sortLocalisations([...selectedUnits,u]));
 };
 const groupUnits=useMemo(()=>unit?units.filter(u=>localisationGroup(u).id===localisationGroup(unit).id):[],[units,unit]);
 const machineOptions=useMemo(()=>data.machines.filter(m=>(!site||localisationSite(m.unite)===site)&&(!selectedUnits.length||selectedUnits.includes(m.unite)))
  .sort((a,b)=>String(a.tag).localeCompare(String(b.tag),"fr")),[data.machines,site,selectedUnits]);

 // Tous les calculs dérivent des mêmes filtres globaux.
 const S=useMemo(()=>{
  const ranges=resolveRanges(period,{...custom,month:month||today.slice(0,7)},today);
  const gran=granularityFor(ranges.days);
  const scoped=scopeData(data,{site,units:selectedUnits,machine});
  const cur=periodMetrics(scoped,ranges.current),prev=periodMetrics(scoped,ranges.previous);
  const sCur=timeSeries(scoped,bucketsFor(ranges.current,gran,language));
  const sPrev=timeSeries(scoped,bucketsFor(ranges.previous,gran,language));
  const series=withPrevious(sCur,sPrev,["pannes","interventionH","availability","mtbf","mttr"]);
  const monthly=timeSeries(scoped,bucketsFor(ranges.current,"month",language));
  const machinesT=machineTable(scoped,cur);
  const siteCur=periodMetrics(scopeData(data,{units:groupUnits}),ranges.current);
  return {ranges,gran,scoped,cur,prev,series,monthly,machinesT,techs:technicianTable(cur),overdue:overduePM(scoped,today),sitePannes:siteCur.pannes};
 },[data,period,custom,month,today,site,selectedUnits,groupUnits,machine,language]);
 const {ranges,gran,scoped,cur,prev,series,monthly,machinesT,techs,overdue,sitePannes}=S;
 const critCount=scoped.critical.size;
 const critHint=critCount?critCount+" machine(s) critique(s) dans le périmètre":"Aucune machine critique dans ce périmètre (à définir dans Operating Time)";

 const reset=()=>{setPeriod("365");setCustom({start:"",end:""});setMonth("");setSite("");setMachine("");};
 const currentMonth=month||today.slice(0,7);
 const monthOptions=useMemo(()=>{const out=[];let y=+today.slice(0,4),m=+today.slice(5,7);
  const fmtM=new Intl.DateTimeFormat(language==="en"?"en-GB":"fr-FR",{month:"long",year:"numeric",timeZone:"UTC"});
  for(let i=0;i<36;i++){const key=y+"-"+String(m).padStart(2,"0");const label=fmtM.format(new Date(Date.UTC(y,m-1,15)));out.push([key,label.charAt(0).toUpperCase()+label.slice(1)]);m--;if(!m){m=12;y--;}}
  return out;},[today,language]);
 const shiftMonth=step=>{const i=monthOptions.findIndex(([k])=>k===currentMonth);const next=monthOptions[i-step];if(next)setMonth(next[0]);};
 const unitsByGroup=groupLocalisations(units).map(g=>[g.label,g.items]);
 const chipLabel=u=>{const l=localisationLabel(u);if(/^U\d/i.test(u))return l;return l+" "+localisationSite(u);};
 const exportReport=()=>{
  const rows=[...machinesT].sort((a,b)=>b.pannes-a.pannes).map(x=>[x.tag,x.designation,localisationName(x.unite,{withSite:true}),x.critique?"Oui":"Non",x.pannes,fmt(x.minutes/60),
   x.critique&&x.availability!==null?fmt(x.availability):"",x.critique&&x.mtbf!==null?fmt(x.mtbf):"",x.critique&&x.mttr!==null?fmt(x.mttr):""]);
  downloadCSV("SOPHAL_GMAO_Statistiques_"+ranges.current.start+"_"+ranges.current.end+".csv",
   ["Machine","Désignation","Localisation","Critique","Pannes","Temps d'intervention (h)","Disponibilité (%)","MTBF (h)","MTTR (min)"],rows);
 };

 const periodText=ranges.current.start+" → "+ranges.current.end+" · comparé à "+ranges.previous.start+" → "+ranges.previous.end;
const scopeText=[selectedUnits.length?selectedUnits.map(u=>localisationName(u,{withSite:true})).join(" + "):"Aucune localisation",machine||"Toutes les machines"].join(" / ");
 const views=[["overview","Vue générale",BarChart3],["reliability","Fiabilité",Gauge],["pannes","Pannes",Wrench],["pm","Maintenance préventive",CalendarClock],...(canTeam?[["team","Techniciens",Users]]:[])];
 const spark=k=>series.map(r=>r[k]);
 const punctParts=[{label:PUNCT_LABEL.ontime,value:cur.punct.ontime,color:COLORS.green},{label:PUNCT_LABEL.early,value:cur.punct.early,color:COLORS.blue},{label:PUNCT_LABEL.late,value:cur.punct.late,color:COLORS.orange}];
 const statusParts=[{label:"Clôturées",value:cur.closed.length,color:COLORS.secondary},{label:"Ouvertes",value:cur.open,color:COLORS.orange}];
 const critRows=machinesT.filter(x=>x.critique);
 const L=loading;

 // KPI de fiabilité (machines critiques)
 const kAvail=<KpiCard key="a" label="Disponibilité" value={cur.rel.availability} unit="%" delta={variation(cur.rel.availability,prev.rel.availability)} spark={spark("availability")} icon={Gauge} tone="green" badge={CritBadge} hint="MTBF / (MTBF + MTTR)" loading={L}/>;
 const kMtbf=<KpiCard key="b" label="MTBF" value={cur.rel.mtbf} unit="h" delta={variation(cur.rel.mtbf,prev.rel.mtbf)} spark={spark("mtbf")} icon={Target} tone="violet" badge={CritBadge} hint="Heures de marche / pannes des mois avec relevés" loading={L}/>;
 const kMttr=<KpiCard key="c" label="MTTR" value={cur.rel.mttr} unit="min" delta={variation(cur.rel.mttr,prev.rel.mttr)} goodWhenUp={false} spark={spark("mttr")} icon={Timer} tone="blue" badge={CritBadge} hint="Durée moyenne d'intervention" loading={L}/>;

 const pannesColumns=[
  {key:"wo",label:"WO"},{key:"dateHeure",label:"Date et heure",render:r=>dateLabel(r.date_panne,language)+(r.heure?" · "+r.heure:""),csv:r=>r.dateHeure},
  {key:"machine",label:"Machine"},{key:"loc",label:"Localisation"},{key:"technicien",label:"Technicien"},
  {key:"downtime",label:"Durée (min)",type:"number",digits:0},{key:"etat",label:"Statut"},{key:"probleme",label:"Problème",render:r=><span className="sm-clip" title={r.probleme||""}>{r.probleme||"—"}</span>}
 ];
 const pannesRows=useMemo(()=>cur.pannes.map(p=>({...p,heure:heureLabel(p.heure_panne),dateHeure:(iso(p.date_panne)+" "+heureLabel(p.heure_panne)).trim(),loc:localisationName(p.unite,{withSite:true}),etat:isClosedPanne(p.statut)?"Clôturée":"Ouverte",downtime:Number(p.downtime)||0})),[cur.pannes]);
 const realByPm=useMemo(()=>new Map(scoped.realisations.filter(r=>r.id_pm_prog!=null).map(r=>[String(r.id_pm_prog),r])),[scoped.realisations]);
 // Rapport complet : toutes les vues, avec les filtres affichés.
 const exportExcel=()=>{
  try{
   setError("");
   const t=excelText(language);
   const scope=[selectedUnits.length?selectedUnits.map(u=>t(localisationName(u,{withSite:true}))).join(" + "):t("Aucune localisation"),machine||t("Toutes les machines")].join(" / ");
   downloadXlsx("SOPHAL_GMAO_Statistiques_"+ranges.current.start+"_"+ranges.current.end+".xlsx",
    statsSheets({ranges,cur,prev,monthly,machines:machinesT,techs:canTeam?techs:null,overdue,realByPm,scopeText:scope,exportedAt:new Date().toLocaleString(language==="en"?"en-GB":"fr-FR"),t}));
  }catch(e){console.error("[stats] export Excel :",e);setError("L’export Excel a échoué. Réessayez.");}
 };
 const pmColumns=[
  {key:"machine_tag",label:"Machine"},{key:"loc",label:"Localisation"},{key:"date_prevue",label:"Date prévue",render:r=>dateLabel(r.date_prevue,language),csv:r=>iso(r.date_prevue)},
  {key:"frequence",label:"Fréquence"},{key:"service_intervenant",label:"Service"},{key:"statut",label:"Statut"},{key:"ponct",label:"Ponctualité"}
 ];
 const pmRows=useMemo(()=>cur.pm.map(p=>{const r=realByPm.get(String(p.id));const k=r?punctuality(r.ponctualite):"";
  return {...p,loc:localisationName(p.unite,{withSite:true}),ponct:k?PUNCT_LABEL[k]:""};}),[cur.pm,realByPm]);
 const machineColumns=[
  {key:"tag",label:"Machine"},{key:"designation",label:"Désignation"},{key:"loc",label:"Localisation"},
  {key:"availability",label:"Disponibilité (%)",type:"number"},{key:"mtbf",label:"MTBF (h)",type:"number"},{key:"mttr",label:"MTTR (min)",type:"number"},
  {key:"pannes",label:"Pannes",type:"number",digits:0},{key:"run",label:"Heures de marche",type:"number"}
 ];
 const techColumns=[
  {key:"name",label:"Technicien"},{key:"wo",label:"WO",type:"number",digits:0},{key:"hours",label:"Intervention (h)",type:"number"},
  {key:"avg",label:"Durée moy. (min)",type:"number",digits:0},{key:"pm",label:"PM réalisées",type:"number",digits:0},{key:"punctRate",label:"Ponctualité PM (%)",type:"number"}
 ];
 const pareto=useMemo(()=>paretoMachines(machinesT),[machinesT]);
 const heat=useMemo(()=>panneHeatmap(cur.pannes),[cur.pannes]);
 const scatterRows=critRows.filter(x=>x.mtbf!==null&&x.mttr!==null);
 const mtbfRef=median(scatterRows.map(x=>x.mtbf)),mttrRef=median(scatterRows.map(x=>x.mttr));
 const priority=scatterRows.filter(x=>x.mtbf<mtbfRef&&x.mttr>mttrRef).length;
 const top=(rows,key,dir=-1,n=8)=>rows.filter(x=>x[key]!==null&&x[key]!==undefined).sort((a,b)=>(a[key]-b[key])*dir).slice(0,n).map(x=>({name:x.tag||x.name,value:+Number(x[key]).toFixed(1)}));
 const byLoc=useMemo(()=>{const m=new Map();for(const p of sitePannes){const k=localisationName(p.unite,{withSite:true});m.set(k,(m.get(k)||0)+1);}
  return [...m.entries()].map(([name,value])=>({name,value})).sort((a,b)=>b.value-a.value).slice(0,10);},[sitePannes]);

 return <div className={"statsMaster "+(compact?"sm-compact":"")} data-stats-palette={palette}>
  <ModuleHead module="stats" title="Statistiques" subtitle="Fiabilité des machines critiques, pannes, préventif et équipes : comparez chaque période à la précédente.">
   <span className="modHead-tag"><ShieldCheck/> {data.scope.electricite?"Périmètre Électricité":"Périmètre autorisé"}</span></ModuleHead>

  <div className="sm-commandBar">
   <div className="sm-commandTitle"><span className="sm-commandIcon"><SlidersHorizontal size={19}/></span><div><strong>Configuration du rapport</strong><small>Filtres synchronisés pour tous les indicateurs</small></div></div>
   <ThemeControls theme={theme} onThemeChange={onThemeChange} palette={palette} setPalette={setPalette} compact={compact} setCompact={setCompact}/>
  </div>
  <div className="sf-panel">
   <div className="sf-locRow">
    <div className="sf-label"><MapPin size={14}/> LOCALISATION</div>
    <div className="sf-sites">{unitsByGroup.length?unitsByGroup.map(([siteName,list])=><div className="sf-site" key={siteName}>
     <span className="sf-siteName">{siteName}</span>
     <div className="sf-chips" role="group" aria-label={"Localisations "+siteName}>{list.length>1&&(()=>{const all=list.every(u=>selectedUnits.includes(u));return <button type="button" aria-pressed={all} className={all?"sf-chip sf-all active":"sf-chip sf-all"} onClick={()=>{setUnits(list);setMachine("");}}>Tout {siteName}</button>;})()}{list.map(u=>
      <button type="button" aria-pressed={selectedUnits.includes(u)} key={u} title={localisationName(u,{withSite:true})} className={selectedUnits.includes(u)?"sf-chip active":"sf-chip"} onClick={()=>{toggleUnit(u);setMachine("");}}>{chipLabel(u)}</button>)}</div>
    </div>):<span className="sf-none">Aucune localisation autorisée</span>}</div>
   </div>
   <div className="sf-mainRow">
    <div className="sf-block sf-period"><div className="sf-label"><CalendarDays size={14}/> PÉRIODE</div>
     <div className="sf-segments" role="group" aria-label="Période">{PERIODS.map(([key,label])=>
      <button type="button" key={key} className={period===key?"active":""} aria-pressed={period===key} onClick={()=>{setPeriod(key);
       if(key==="custom"&&!custom.start)setCustom({start:ranges.current.start,end:ranges.current.end});}}>{label}</button>)}</div>
    </div>
    {period==="month"&&<div className="sf-block sf-month"><div className="sf-label">MOIS</div>
     <div className="sf-monthPicker"><button type="button" aria-label="Mois précédent" onClick={()=>shiftMonth(-1)} disabled={currentMonth===monthOptions[monthOptions.length-1][0]}><ChevronLeft size={16}/></button>
      <select value={currentMonth} onChange={e=>setMonth(e.target.value)}>{monthOptions.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select>
      <button type="button" aria-label="Mois suivant" onClick={()=>shiftMonth(1)} disabled={currentMonth===monthOptions[0][0]}><ChevronRight size={16}/></button></div></div>}
    {period==="custom"&&<div className="sf-block sf-range"><div className="sf-label">DATES</div><div className="sf-rangeInputs">
     <input type="date" aria-label="Du" value={custom.start} max={custom.end||today} onChange={e=>setCustom(c=>({...c,start:e.target.value}))}/>
     <span>→</span>
     <input type="date" aria-label="Au" value={custom.end} min={custom.start} max={today} onChange={e=>setCustom(c=>({...c,end:e.target.value}))}/></div></div>}
    <div className="sf-block sf-machine"><div className="sf-label"><Cpu size={14}/> MACHINE</div>
     <select value={machine} onChange={e=>setMachine(e.target.value)}><option value="">Toutes les machines</option>{machineOptions.map(m=><option value={m.tag} key={m.tag}>{m.tag}{m.critique?" ★":""} · {m.designation||""}</option>)}</select></div>
    <div className="sf-actions"><button type="button" className="sf-ghost" title="Réinitialiser les filtres" onClick={reset}><RotateCcw size={15}/> Effacer</button>
     <button type="button" className="sf-primary" onClick={()=>load(true)} disabled={loading}><RefreshCw size={15} className={loading?"sm-spinning":""}/> {loading?"Chargement":"Actualiser"}</button></div>
   </div>
  </div>
  {error&&<div className="sm-alert" role="alert"><AlertCircle size={19}/><span>{error}</span><button type="button" onClick={()=>load(true)}>Réessayer</button></div>}
  <div className="sm-statusLine"><span className="sm-scopeBadge"><Filter size={13}/>{scopeText}</span>
   <span>{periodText} · {GRAN_LABEL[gran]}</span><span className="sm-statusSpacer"/>
   <button type="button" className="sm-export" onClick={exportReport} disabled={!machinesT.length}><Download size={14}/> Export synthèse machines</button>
   <button type="button" className="sm-export" onClick={exportExcel} disabled={loading||!scoped.assets.length}><FileSpreadsheet size={14}/> Exporter Excel</button></div>

  <div className="sm-viewTabs" role="tablist" aria-label="Vues statistiques">{views.map(([key,label,Icon])=>
   <button type="button" role="tab" id={"sm-tab-"+key} aria-controls="sm-tabpanel" aria-selected={tab===key} key={key} onClick={()=>setTab(key)} className={tab===key?"active":""}><Icon size={17}/>{label}</button>)}</div>

  <div id="sm-tabpanel" role="tabpanel" aria-labelledby={"sm-tab-"+tab} className="sm-tabBody">
  {tab==="overview"&&<>
   <Section eyebrow="EXECUTIVE SUMMARY" title="Vue d’ensemble" aside={critHint}/>
   <div className="sm-kpiGrid sm-kpiGrid6">
    {kAvail}{kMtbf}{kMttr}
    <KpiCard label="Pannes" value={cur.pannes.length} delta={variation(cur.pannes.length,prev.pannes.length)} goodWhenUp={false} spark={spark("pannes")} icon={ClipboardList} tone="cyan" badge="WO"
     hint={cur.closed.length+" clôturée(s) · "+cur.open+" ouverte(s)"} loading={L}/>
    <KpiCard label="Temps d'intervention cumulé" value={cur.intervention/60} unit="h" delta={variation(cur.intervention,prev.intervention)} goodWhenUp={false} spark={spark("interventionH")} icon={Clock3} tone="orange" hint="Somme des durées des pannes" loading={L}/>
    <KpiCard label="Taux de réalisation PM" value={cur.pmRate} unit="%" delta={variation(cur.pmRate,prev.pmRate)} spark={monthly.map(r=>r.pmRate)} icon={CheckCircle2} tone="green"
     hint={cur.done.length+" réalisée(s) / "+cur.pm.length+" planifiée(s)"} loading={L}/>
   </div>
   <div className="sm-dashGrid">
    <Panel eyebrow="PARETO · TEMPS D'ARRÊT" title="Machines qui coûtent le plus d'arrêt" subtitle="Heures d'intervention par machine et cumul (%). Les machines avant la ligne 80 % concentrent l'essentiel de l'arrêt." icon={TrendingUp} className="sm-span2">
     <ParetoChart items={pareto} loading={L} empty="Aucune durée de panne sur la période."/></Panel>
    <Panel eyebrow="PONCTUALITÉ" title="Respect du planning PM" subtitle="Réalisations de la période" icon={PieIcon}>
     <Donut parts={punctParts} loading={L} center={cur.punctRate===null?"—":fmt(cur.punctRate,0)+"%"} centerLabel="À L'HEURE OU AVANCE" empty="Aucune réalisation PM sur la période."/></Panel>
    <Panel eyebrow="PRÉVENTIF · PAR MOIS" title="PM planifiées vs réalisées" icon={CalendarClock} className="sm-span2">
     <GroupedBars data={monthly} loading={L} bars={[{key:"pmPlanned",name:"Planifiées",color:COLORS.primary},{key:"pmDone",name:"Réalisées",color:COLORS.secondary}]}
      line={{key:"pmRate",name:"Taux de réalisation",color:COLORS.orange,unit:"%"}} empty="Aucune PM planifiée sur la période."/></Panel>
    <Panel eyebrow="PARETO" title="Top 10 machines en panne" subtitle="Nombre de WO sur la période" icon={Wrench}>
     <RankBars loading={L} items={top(machinesT,"pannes",-1,10)} unit="WO" valueName="Pannes" empty="Aucune panne sur la période."/></Panel>
   </div>
  </>}

  {tab==="reliability"&&<>
   <Section eyebrow="RELIABILITY SOPHAL GMAO · MACHINES CRITIQUES" title="Fiabilité & disponibilité" aside={critHint}/>
   <div className="sm-kpiGrid">{kAvail}{kMtbf}{kMttr}
    <KpiCard label="Heures de marche" value={cur.rel.run} unit="h" delta={variation(cur.rel.run,prev.rel.run)} icon={Activity} tone="cyan" badge={CritBadge} hint={"Sur "+fmt(cur.rel.planned)+" h planifiées"} loading={L}/></div>
   <div className="sm-dashGrid">
    <Panel eyebrow="CARTE MTBF × MTTR · MACHINES CRITIQUES" title="Pannes fréquentes ou réparations longues ?" icon={Gauge} className="sm-span3"
     subtitle={scatterRows.length?"Lignes pointillées : médianes ("+fmt(mtbfRef)+" h · "+fmt(mttrRef,0)+" min). Taille du point = nombre de pannes. "+priority+" machine(s) en zone prioritaire (rouge).":"Machines critiques avec relevés Operating Time et pannes clôturées"}>
     <MtbfMttrScatter items={scatterRows} mtbfRef={mtbfRef} mttrRef={mttrRef} loading={L} empty="Il faut des heures de marche (Operating Time) et au moins une panne clôturée sur des machines critiques pour cette période."/></Panel>
    <Panel eyebrow="À SURVEILLER" title="Disponibilité la plus faible" icon={Gauge}>
     <RankBars loading={L} items={top(critRows,"availability",1)} unit="%" color={COLORS.green} valueName="Disponibilité" empty="Aucun relevé sur la période."/></Panel>
    <Panel eyebrow="À SURVEILLER" title="MTBF le plus court" icon={Target}>
     <RankBars loading={L} items={top(critRows,"mtbf",1)} unit="h" color={COLORS.violet} valueName="MTBF" empty="Aucune panne sur les machines critiques."/></Panel>
    <Panel eyebrow="À SURVEILLER" title="MTTR le plus long" icon={Timer}>
     <RankBars loading={L} items={top(critRows,"mttr",-1)} unit="min" color={COLORS.blue} valueName="MTTR" empty="Aucune panne sur les machines critiques."/></Panel>
    <Panel eyebrow="DÉTAIL" title="Machines critiques" subtitle="Indicateurs sur la période sélectionnée" icon={Star} className="sm-span3">
     <DataTable loading={L} caption="Machines critiques" fileName={"SOPHAL_GMAO_Machines_critiques_"+ranges.current.start+"_"+ranges.current.end+".csv"}
      columns={machineColumns} rows={critRows.map(r=>({...r,loc:localisationName(r.unite,{withSite:true})}))} initialSort={{key:"availability",dir:"asc"}}/></Panel>
   </div>
  </>}

  {tab==="pannes"&&<>
   <Section eyebrow="CORRECTIF" title="Analyse des pannes" aside={cur.pannes.length+" WO sur la période"}/>
   <div className="sm-dashGrid">
    <Panel eyebrow="QUAND SURVIENNENT LES PANNES" title="Jour de la semaine × heure de la panne" subtitle={"Nombre de pannes par créneau d'une heure"+(heat.skipped?" · "+heat.skipped+" panne(s) sans heure lisible non comptée(s)":"")} icon={Clock3} className="sm-span2">
     <Heatmap data={heat} loading={L} empty="Aucune panne avec une heure sur la période."/></Panel>
    <Panel eyebrow="STATUT DES WO" title="Clôturées vs ouvertes" icon={PieIcon}>
     <Donut parts={statusParts} loading={L} center={fmt(cur.pannes.length,0)} centerLabel="PANNES" empty="Aucune panne sur la période."/></Panel>
    <Panel eyebrow="RÉPARTITION" title="Pannes par localisation (comparaison du groupe)" icon={BarChart3} className="sm-span3">
     <RankBars loading={L} items={byLoc} unit="WO" valueName="Pannes" empty="Aucune panne sur la période."/></Panel>
    <Panel eyebrow="DÉTAIL" title="Toutes les pannes de la période" subtitle="Triez, recherchez et exportez" icon={ClipboardList} className="sm-span3">
     <DataTable loading={L} caption="Pannes" fileName={"SOPHAL_GMAO_Pannes_"+ranges.current.start+"_"+ranges.current.end+".csv"}
      columns={pannesColumns} rows={pannesRows} initialSort={{key:"dateHeure",dir:"desc"}}/></Panel>
   </div>
  </>}

  {tab==="pm"&&<>
   <Section eyebrow="PREVENTIVE MAINTENANCE" title="Performance du préventif" aside={overdue.length+" PM en retard actuellement"}/>
   <div className="sm-kpiGrid">
    <KpiCard label="PM planifiées" value={cur.pm.length} delta={variation(cur.pm.length,prev.pm.length)} icon={CalendarClock} tone="cyan" loading={L}/>
    <KpiCard label="PM réalisées" value={cur.done.length} delta={variation(cur.done.length,prev.done.length)} icon={CheckCircle2} tone="green" loading={L}/>
    <KpiCard label="Taux de réalisation" value={cur.pmRate} unit="%" delta={variation(cur.pmRate,prev.pmRate)} spark={monthly.map(r=>r.pmRate)} icon={Gauge} tone="violet" loading={L}/>
    <KpiCard label="Ponctualité" value={cur.punctRate} unit="%" delta={variation(cur.punctRate,prev.punctRate)} icon={Clock3} tone="orange" hint="À l'heure ou en avance" loading={L}/>
   </div>
   <div className="sm-dashGrid">
    <Panel eyebrow="PAR MOIS" title="Planifiées vs réalisées" subtitle="Avec le taux de réalisation (axe de droite)" icon={TrendingUp} className="sm-span2">
     <GroupedBars data={monthly} loading={L} bars={[{key:"pmPlanned",name:"Planifiées",color:COLORS.primary},{key:"pmDone",name:"Réalisées",color:COLORS.secondary}]}
      line={{key:"pmRate",name:"Taux de réalisation",color:COLORS.orange,unit:"%"}} empty="Aucune PM planifiée sur la période."/></Panel>
    <Panel eyebrow="PONCTUALITÉ" title="Répartition" icon={PieIcon}>
     <Donut parts={punctParts} loading={L} center={cur.punctRate===null?"—":fmt(cur.punctRate,0)+"%"} centerLabel="PONCTUELLES" empty="Aucune réalisation PM sur la période."/></Panel>
    <Panel eyebrow="PAR MOIS" title="Ponctualité des réalisations" icon={CalendarDays} className="sm-span2">
     <GroupedBars stacked data={monthly} loading={L} bars={[{key:"ontime",name:PUNCT_LABEL.ontime,color:COLORS.green},{key:"early",name:PUNCT_LABEL.early,color:COLORS.blue},{key:"late",name:PUNCT_LABEL.late,color:COLORS.orange}]} empty="Aucune réalisation PM sur la période."/></Panel>
    <Panel eyebrow="À SURVEILLER" title="PM en retard" subtitle="Tolérance dépassée, non réalisées" icon={AlertCircle}>
     <div className="sm-overdueList">{L?<div className="sm-skel" style={{height:200}}/>:overdue.length?overdue.slice(0,12).map(p=><div key={p.id}>
      <span className="sm-overdueTag">RETARD</span><strong>{p.machine_tag||"Machine non renseignée"}</strong><span>{localisationName(p.unite,{withSite:true})}</span><time>{dateLabel(p.date_prevue,language)}</time></div>):
      <div className="sm-noData"><CheckCircle2 size={20}/>Aucune PM en retard dans ce périmètre.</div>}</div></Panel>
    <Panel eyebrow="DÉTAIL" title="PM de la période" subtitle="Triez, recherchez et exportez" icon={ClipboardList} className="sm-span3">
     <DataTable loading={L} caption="Maintenance préventive" fileName={"SOPHAL_GMAO_PM_"+ranges.current.start+"_"+ranges.current.end+".csv"}
      columns={pmColumns} rows={pmRows} initialSort={{key:"date_prevue",dir:"desc"}}/></Panel>
   </div>
  </>}

  {tab==="team"&&canTeam&&<>
   <Section eyebrow="ACTIVITÉ DES ÉQUIPES · ADMINISTRATEURS ET SUPERVISEURS" title="Activité des techniciens" aside={techs.length+" technicien(s)"}/>
   <div className="sm-dashGrid">
    <Panel eyebrow="CHARGE CORRECTIVE" title="WO par technicien" icon={Users}>
     <RankBars loading={L} items={top(techs,"wo",-1,10)} unit="WO" valueName="WO" empty="Aucun technicien renseigné sur les WO."/></Panel>
    <Panel eyebrow="TEMPS PASSÉ" title="Heures d'intervention" icon={Clock3}>
     <RankBars loading={L} items={top(techs.map(t=>({...t,hours:t.minutes/60})),"hours",-1,10)} unit="h" color={COLORS.orange} valueName="Heures" empty="Aucune durée renseignée."/></Panel>
    <Panel eyebrow="PRÉVENTIF" title="PM réalisées" icon={CheckCircle2}>
     <RankBars loading={L} items={top(techs,"pm",-1,10).filter(x=>x.value>0)} unit="PM" color={COLORS.green} valueName="PM" empty="Aucune réalisation PM sur la période."/></Panel>
    <Panel eyebrow="DÉTAIL" title="Synthèse par technicien" icon={ClipboardList} className="sm-span3">
     <DataTable loading={L} caption="Techniciens" fileName={"SOPHAL_GMAO_Techniciens_"+ranges.current.start+"_"+ranges.current.end+".csv"}
      columns={techColumns} rows={techs.map(t=>({...t,hours:t.minutes/60}))} initialSort={{key:"wo",dir:"desc"}}/></Panel>
   </div>
   <div className="sm-infoLine"><Info size={17}/> Ces indicateurs reflètent les interventions où le technicien est renseigné ; ce n'est pas une évaluation RH.</div>
  </>}
  </div>
  <div className="sm-footnote"><span><Waves size={14}/> SOPHAL GMAO · INDUSTRIAL INTELLIGENCE</span><span>Disponibilité, MTBF et MTTR : machines critiques d'Operating Time. Durée d'une panne = temps d'intervention. Aucun chiffre inventé.</span></div>
 </div>;
}
