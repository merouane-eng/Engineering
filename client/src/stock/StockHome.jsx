// Section Stock de l'Accueil : KPI et graphiques calculés uniquement sur les données réelles du stock.
import React,{useEffect,useState} from "react";
import {ResponsiveContainer,BarChart,Bar,XAxis,YAxis,Tooltip,CartesianGrid,AreaChart,Area,Legend} from "recharts";
import {Boxes,Package,Warehouse,Layers,CheckCircle2,Lock,ShieldAlert,TrendingDown,PackageX,History,ArrowUpRight,AlertTriangle,Coins,CalendarRange,TrendingUp,Tag} from "lucide-react";
import "./stock.css";
import {fmt,money,dateTime} from "./stockShared.jsx";

const C={blue:"#3b82f6",teal:"#14b8a6",violet:"#8b5cf6",amber:"#f59e0b",red:"#ef4444",green:"#22c55e",slate:"#94a3b8"};
const axis={fontSize:11,fill:"var(--skin-muted,#64748b)"};
const tip={contentStyle:{background:"var(--skin-surface,#fff)",border:"1px solid var(--skin-line,#e2e8f0)",borderRadius:10,fontSize:12,color:"var(--skin-text,#0f172a)"}};
const month=m=>{const [y,mo]=m.split("-");return new Date(Number(y),Number(mo)-1,1).toLocaleDateString(localStorage.getItem("engineering_language")==="en"?"en-GB":"fr-FR",{month:"short"});};

export default function StockHome({api,onNavigate,refreshKey}){
  const [o,setO]=useState(null),[err,setErr]=useState("");
  useEffect(()=>{api("/api/stock/overview").then(setO).catch(e=>setErr(e.message));},[refreshKey]);
  const go=preset=>()=>onNavigate("stock",preset);
  if(err)return <section className="hm-panel stk-home"><p className="stk-meta">Indicateurs Stock indisponibles : {err}</p></section>;
  const k=o?.kpis||{};
  const tiles=[["Pièces de rechange",k.pieces,Package,"blue",{tab:"pieces"}],["Magasins",k.magasins,Warehouse,"violet",{tab:"magasins"}],["Quantité en stock",k.quantite,Layers,"teal",{tab:"stock"}],
    ["Disponible",k.disponible,CheckCircle2,"green",{tab:"stock"}],["Réservé (WO / PM)",k.reservee,Lock,"amber",{tab:"stock"}],["Pièces critiques",k.critiques,ShieldAlert,"red",{tab:"pieces"}],
    ["Stock bas",k.stock_bas,TrendingDown,"amber",{tab:"alertes"}],["Ruptures",k.ruptures,PackageX,"red",{tab:"alertes"}]];
  const empty=o&&!o.kpis.pieces;
  return <section className="stk-home">
    <div className="hm-sectionHead"><div><span className="hm-eyebrow2">STOCK PIÈCES DE RECHANGE</span><h2>Indicateurs Stock</h2><p>Données réelles du stock : soldes, réservations WO et consommations WO/PM.</p></div>
      <button type="button" className="hm-refresh" onClick={go({tab:"stock"})}><Boxes/> Ouvrir le stock</button></div>
    <div className="stk-homeTiles">{tiles.map(([l,v,Icon,tone,p])=><button type="button" key={l} className={"stk-tile t-"+tone} onClick={go(p)}>
      <span className="stk-tileIcon"><Icon/></span><span className="stk-tileLabel">{l}</span><strong>{o?fmt(v):"—"}</strong></button>)}</div>
    {o&&!empty&&<CostSection c={o.couts} go={go}/>}
    {empty?<div className="hm-panel stk-homeEmpty"><Boxes/><div><strong>Le stock n'est pas encore alimenté.</strong><span>Créez vos magasins, votre catalogue de pièces puis le stock initial dans le module Stock.</span></div></div>:o&&<>
    <div className="stk-homeGrid">
      <Panel title="Consommation de pièces" sub="6 derniers mois, WO / PM / autres sorties">
        <ResponsiveContainer width="100%" height={220}><BarChart data={o.consommation.map(r=>({...r,mois:month(r.mois)}))}><CartesianGrid strokeDasharray="3 3" stroke="var(--skin-line,#e2e8f0)" vertical={false}/>
          <XAxis dataKey="mois" tick={axis} tickLine={false} axisLine={false}/><YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} width={34}/><Tooltip {...tip}/><Legend wrapperStyle={{fontSize:11}}/>
          <Bar dataKey="WO" stackId="c" fill={C.blue} radius={[0,0,0,0]}/><Bar dataKey="PM" stackId="c" fill={C.teal}/><Bar dataKey="Autre" stackId="c" fill={C.slate} radius={[4,4,0,0]}/></BarChart></ResponsiveContainer></Panel>
      <Panel title="Mouvements de stock" sub="30 derniers jours : entrées et sorties">
        <ResponsiveContainer width="100%" height={220}><AreaChart data={o.historique.map(r=>({...r,jour:r.jour.slice(8,10)+"/"+r.jour.slice(5,7)}))}><CartesianGrid strokeDasharray="3 3" stroke="var(--skin-line,#e2e8f0)" vertical={false}/>
          <XAxis dataKey="jour" tick={axis} tickLine={false} axisLine={false} interval={4}/><YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} width={34}/><Tooltip {...tip}/><Legend wrapperStyle={{fontSize:11}}/>
          <Area type="monotone" dataKey="entrees" name="Entrées" stroke={C.green} fill={C.green} fillOpacity={.15}/><Area type="monotone" dataKey="sorties" name="Sorties" stroke={C.red} fill={C.red} fillOpacity={.12}/></AreaChart></ResponsiveContainer></Panel>
      <Panel title="Stock par catégorie" sub="Quantité physique">
        <HBar data={o.par_categorie} k="categorie" color={C.violet}/></Panel>
      <Panel title="Stock par magasin" sub="Quantité physique">
        <HBar data={o.par_magasin} k="magasin" color={C.blue}/></Panel>
      <Panel title="Consommation par équipement" sub="Top 10 sur les 7 derniers mois">
        {o.par_machine.length?<HBar data={o.par_machine} k="machine" color={C.amber}/>:<p className="stk-meta">Aucune consommation rattachée à une machine.</p>}</Panel>
      <Panel title="Pièces par criticité" sub="Disponible / stock bas / rupture">
        <ResponsiveContainer width="100%" height={220}><BarChart data={o.criticite} layout="vertical" margin={{left:8}}><CartesianGrid strokeDasharray="3 3" stroke="var(--skin-line,#e2e8f0)" horizontal={false}/>
          <XAxis type="number" tick={axis} allowDecimals={false} tickLine={false} axisLine={false}/><YAxis type="category" dataKey="criticite" tick={axis} width={70} tickLine={false} axisLine={false}/><Tooltip {...tip}/><Legend wrapperStyle={{fontSize:11}}/>
          <Bar dataKey="ok" name="OK" stackId="s" fill={C.green}/><Bar dataKey="bas" name="Stock bas" stackId="s" fill={C.amber}/><Bar dataKey="rupture" name="Rupture" stackId="s" fill={C.red} radius={[0,4,4,0]}/></BarChart></ResponsiveContainer></Panel>
    </div>
    <div className="stk-homeGrid two">
      <Panel title="Alertes prioritaires" sub={o.kpis.alertes+" alerte(s) au total"} action={<button type="button" onClick={go({tab:"alertes"})}>Toutes <ArrowUpRight/></button>}>
        {o.alertes.length?<div className="stk-homeList">{o.alertes.map((a,i)=><button type="button" key={i} className={"lvl"+a.niveau} onClick={go({tab:"alertes"})}><AlertTriangle/><span><strong>{a.reference}</strong> {a.designation}<small>{a.label}</small></span><b>{fmt(a.disponible)}</b></button>)}</div>
          :<p className="stk-meta">Aucune alerte de stock.</p>}</Panel>
      <Panel title="Mouvements récents" action={<button type="button" onClick={go({tab:"mouvements"})}>Historique <ArrowUpRight/></button>}>
        {o.recents.length?<div className="stk-homeList">{o.recents.map(m=>{const q=m.type==="RESERVATION"||m.type==="LIBERATION"?Number(m.variation_reservee||0):Number(m.quantite);return <div key={m.id} className="row"><History/><span><strong>{m.libelle}</strong> {m.reference_piece} · {m.magasin}<small>{dateTime(m.cree_le)} · {m.utilisateur_nom||""}{m.machine_tag?" · "+m.machine_tag:""}</small></span><b className={q>0?"pos":q<0?"neg":""}>{q>0?"+":""}{fmt(q)}</b></div>;})}</div>
          :<p className="stk-meta">Aucun mouvement récent.</p>}</Panel>
    </div></>}
  </section>;
}
// Coût de maintenance (pièces sorties pour WO, PM et bons) : quantité × prix unitaire au moment de la sortie.
function CostSection({c,go}){
  if(!c)return null;
  const ev=c.evolution,evTone=ev==null?"":ev>0?" up":" down";
  const cur=new Date().toLocaleDateString("fr-FR",{month:"long",year:"numeric"});
  const tiles=[["Coût du mois",money(c.mois),cur,Coins,"teal"],
    ["Mois précédent",money(c.precedent),ev==null?"Pas de comparaison":(ev>0?"+":"")+ev+" % ce mois-ci",TrendingUp,ev>0?"amber":"green"],
    ["Depuis janvier",money(c.annee),"Coût cumulé "+new Date().getFullYear(),CalendarRange,"blue"],
    ["Prix renseignés",c.prix_renseignes+" / "+c.pieces_actives,c.pieces_sans_prix?c.pieces_sans_prix+" pièce(s) sortie(s) sans prix":"Toutes les sorties sont chiffrées",Tag,c.pieces_sans_prix?"amber":"green"]];
  const hasData=c.par_mois.some(r=>r.WO||r.PM||r.Autre);
  return <div className="stk-cost">
    <div className="stk-costTiles">{tiles.map(([l,v,sub,Icon,tone],i)=><button type="button" key={l} className={"stk-costTile t-"+tone+(i===1?evTone:"")} onClick={go(i===3?{tab:"pieces"}:{tab:"rapports"})}>
      <span className="stk-tileIcon"><Icon/></span><span className="stk-costText"><span>{l}</span><strong>{v}</strong><small>{sub}</small></span></button>)}</div>
    <div className="stk-homeGrid two">
      <Panel title="Coût de maintenance (pièces)" sub="6 derniers mois, en DA : WO / PM / autres sorties">
        {hasData?<ResponsiveContainer width="100%" height={230}><BarChart data={c.par_mois.map(r=>({...r,mois:month(r.mois)}))}><CartesianGrid strokeDasharray="3 3" stroke="var(--skin-line,#e2e8f0)" vertical={false}/>
          <XAxis dataKey="mois" tick={axis} tickLine={false} axisLine={false}/><YAxis tick={axis} tickLine={false} axisLine={false} width={58} tickFormatter={v=>money(v,true).replace(" DA","")}/>
          <Tooltip {...tip} formatter={v=>money(v)}/><Legend wrapperStyle={{fontSize:11}}/>
          <Bar dataKey="WO" stackId="c" fill={C.blue}/><Bar dataKey="PM" stackId="c" fill={C.teal}/><Bar dataKey="Autre" name="Autres sorties" stackId="c" fill={C.slate} radius={[4,4,0,0]}/></BarChart></ResponsiveContainer>
          :<p className="stk-meta">Aucun coût sur la période. Renseignez le prix unitaire des pièces pour chiffrer les sorties.</p>}</Panel>
      <Panel title="Coût par équipement" sub="Top 10 sur 6 mois, en DA">
        {c.par_machine.length?<ResponsiveContainer width="100%" height={Math.max(180,c.par_machine.length*28+30)}><BarChart data={c.par_machine} layout="vertical" margin={{left:8,right:12}}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--skin-line,#e2e8f0)" horizontal={false}/><XAxis type="number" tick={axis} tickLine={false} axisLine={false} tickFormatter={v=>money(v,true).replace(" DA","")}/>
          <YAxis type="category" dataKey="machine" tick={axis} width={110} tickLine={false} axisLine={false}/><Tooltip {...tip} formatter={v=>money(v)}/><Bar dataKey="cout" name="Coût" fill={C.violet} radius={[0,4,4,0]}/></BarChart></ResponsiveContainer>
          :<p className="stk-meta">Aucun coût rattaché à une machine.</p>}</Panel>
    </div>
  </div>;
}
const Panel=({title,sub,action,children})=><article className="hm-panel stk-homePanel"><div className="hm-panelHead"><div><h3>{title}</h3>{sub&&<span className="stk-meta">{sub}</span>}</div>{action}</div>{children}</article>;
function HBar({data,k,color}){
  if(!data.length)return <p className="stk-meta">Aucune donnée.</p>;
  const rows=data.slice(0,10);
  return <ResponsiveContainer width="100%" height={Math.max(160,rows.length*28+30)}><BarChart data={rows} layout="vertical" margin={{left:8,right:12}}>
    <CartesianGrid strokeDasharray="3 3" stroke="var(--skin-line,#e2e8f0)" horizontal={false}/><XAxis type="number" tick={axis} allowDecimals={false} tickLine={false} axisLine={false}/>
    <YAxis type="category" dataKey={k} tick={axis} width={110} tickLine={false} axisLine={false}/><Tooltip {...tip}/><Bar dataKey="quantite" name="Quantité" fill={color} radius={[0,4,4,0]}/></BarChart></ResponsiveContainer>;
}
