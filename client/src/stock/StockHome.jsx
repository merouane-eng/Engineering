// Section Stock de l'Accueil : KPI et graphiques calculés uniquement sur les données réelles du stock.
import React,{useEffect,useState} from "react";
import {Boxes,Package,Warehouse,Layers,CheckCircle2,Lock,ShieldAlert,TrendingDown,PackageX,ArrowUpRight,Coins,CalendarRange,TrendingUp,Tag} from "lucide-react";
import "./stock.css";
import {fmt,money,dateTime} from "./stockShared.jsx";
import {P,SERIES,grads,MonthBars,Flow,Ranked} from "./stockCharts.jsx";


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
  return <section className="stk-home">{grads()}
    <div className="hm-sectionHead"><div><span className="hm-eyebrow2">STOCK PIÈCES DE RECHANGE</span><h2>Indicateurs Stock</h2><p>Données réelles du stock : soldes, réservations WO et consommations WO/PM.</p></div>
      <button type="button" className="hm-refresh" onClick={go({tab:"stock"})}><Boxes/> Ouvrir le stock</button></div>
    <div className="stk-homeTiles">{tiles.map(([l,v,Icon,tone,p])=><button type="button" key={l} className={"stk-tile t-"+tone} onClick={go(p)}>
      <span className="stk-tileIcon"><Icon/></span><span className="stk-tileLabel">{l}</span><strong>{o?fmt(v):"—"}</strong></button>)}</div>
    {o&&!empty&&<CostSection c={o.couts} go={go}/>}
    {empty?<div className="hm-panel stk-homeEmpty"><Boxes/><div><strong>Le stock n'est pas encore alimenté.</strong><span>Créez vos magasins, votre catalogue de pièces puis le stock initial dans le module Stock.</span></div></div>:o&&<>
    <div className="stk-homeGrid wide">
      <Panel title="Consommation de pièces" sub="Quantités sorties, 6 derniers mois" legend={SERIES}>
        <MonthBars data={o.consommation} unit="pièce(s)"/></Panel>
      <Panel title="Consommation par équipement" sub="Top 8, 6 derniers mois">
        <Ranked rows={o.par_machine} k="machine" v="quantite" tone="amber" fmtV={v=>fmt(v)+" pc"} empty="Aucune consommation rattachée à une machine."/></Panel>
    </div>
    <div className="stk-homeGrid wide">
      <Panel title="Entrées et sorties" sub="30 derniers jours, quantités par jour" legend={[["Entrées",P.in],["Sorties",P.out]]}>
        <Flow data={o.historique}/></Panel>
      <Panel title="Mouvements récents" action={<button type="button" onClick={go({tab:"mouvements"})}>Historique <ArrowUpRight/></button>}>
        {o.recents.length?<div className="stk-homeList compact">{o.recents.slice(0,6).map(m=>{const q=m.type==="RESERVATION"||m.type==="LIBERATION"?Number(m.variation_reservee||0):Number(m.quantite);return <div key={m.id} className="row"><span className={"stk-dot "+(q>0?"pos":q<0?"neg":"")}/><span><strong>{m.libelle}</strong> {m.reference_piece} · {m.magasin}<small>{dateTime(m.cree_le)} · {m.utilisateur_nom||""}{m.machine_tag?" · "+m.machine_tag:""}</small></span><b className={q>0?"pos":q<0?"neg":""}>{q>0?"+":""}{fmt(q)}</b></div>;})}</div>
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
    <div className="stk-homeGrid wide">
      <Panel title="Coût de maintenance (pièces)" sub="6 derniers mois, en DA" legend={SERIES}>
        {hasData?<MonthBars data={c.par_mois} money/>:<p className="stk-meta">Aucun coût sur la période. Renseignez le prix unitaire des pièces pour chiffrer les sorties.</p>}</Panel>
      <Panel title="Coût par équipement" sub="Top 8, 6 derniers mois">
        <Ranked rows={c.par_machine} k="machine" v="cout" tone="violet" fmtV={v=>money(v,true)} empty="Aucun coût rattaché à une machine."/></Panel>
    </div>
  </div>;
}
const Panel=({title,sub,action,legend,children})=><article className="hm-panel stk-homePanel"><div className="hm-panelHead"><div><h3>{title}</h3>{sub&&<span className="stk-meta">{sub}</span>}</div>
  {legend?<div className="stk-legend">{legend.map(([l,c])=><span key={l}><i style={{background:c}}/>{l}</span>)}</div>:action}</div>{children}</article>;

