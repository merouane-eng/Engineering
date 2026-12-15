// Section Stock de l'Accueil : KPI et graphiques calculés uniquement sur les données réelles du stock.
import React,{useEffect,useState} from "react";
import {ResponsiveContainer,BarChart,Bar,XAxis,YAxis,Tooltip,CartesianGrid,ReferenceLine} from "recharts";
import {Boxes,Package,Warehouse,Layers,CheckCircle2,Lock,ShieldAlert,TrendingDown,PackageX,ArrowUpRight,Coins,CalendarRange,TrendingUp,Tag} from "lucide-react";
import "./stock.css";
import {fmt,money,dateTime} from "./stockShared.jsx";

// Palette unique des graphiques Stock : WO, PM, autres sorties, entrées, sorties.
const P={wo:"#4f6bed",pm:"#14a38b",autre:"#f2a93b",in:"#22a06b",out:"#e5484d"};
const KEYC={WO:P.wo,PM:P.pm,Autre:P.autre,entrees:P.in,sorties:P.out};
const SERIES=[["WO",P.wo],["PM",P.pm],["Autres sorties",P.autre]];
const axis={fontSize:11,fill:"var(--skin-muted,#64748b)"};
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

// Infobulle commune : titre, une ligne par série et le total.
function Tip({active,payload,label,money:m,unit}){
  if(!active||!payload?.length)return null;
  const f=v=>m?money(v):fmt(v)+(unit?" "+unit:"");
  const total=payload.reduce((a,p)=>a+Math.abs(Number(p.value)||0),0);
  return <div className="stk-tip"><strong>{label}</strong>{payload.map(p=><div key={p.dataKey}><i style={{background:KEYC[p.dataKey]||p.color}}/>{p.name}<b>{f(Math.abs(p.value))}</b></div>)}
    {payload.length>1&&<div className="tot">Total<b>{f(total)}</b></div>}</div>;
}
const grads=()=>(<svg className="stk-defs" width="0" height="0" aria-hidden="true"><defs>{Object.entries({wo:P.wo,pm:P.pm,au:P.autre,in:P.in,out:P.out}).map(([id,c])=><linearGradient key={id} id={"stkg-"+id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={c} stopOpacity={1}/><stop offset="100%" stopColor={c} stopOpacity={.72}/></linearGradient>)}</defs></svg>);
// Barres empilées par mois (WO / PM / autres sorties), en quantités ou en DA.
function MonthBars({data,money:m,unit}){
  const rows=data.map(r=>({...r,mois:month(r.mois)}));
  return <ResponsiveContainer width="100%" height={240}><BarChart data={rows} margin={{top:8,right:4,left:0,bottom:0}}>
    <CartesianGrid stroke="var(--skin-line,#e2e8f0)" strokeOpacity={.7} vertical={false}/>
    <XAxis dataKey="mois" tick={axis} tickLine={false} axisLine={false} tickMargin={8}/>
    <YAxis tick={axis} tickLine={false} axisLine={false} width={m?52:30} allowDecimals={false} tickFormatter={v=>m?money(v,true).replace(" DA",""):v}/>
    <Tooltip cursor={{fill:"var(--skin-line,#e2e8f0)",fillOpacity:.35}} content={<Tip money={m} unit={unit}/>}/>
    <Bar dataKey="WO" name="WO" stackId="c" fill="url(#stkg-wo)" maxBarSize={44} isAnimationActive={false}/>
    <Bar dataKey="PM" name="PM" stackId="c" fill="url(#stkg-pm)" maxBarSize={44} isAnimationActive={false}/>
    <Bar dataKey="Autre" name="Autres sorties" stackId="c" fill="url(#stkg-au)" radius={[6,6,0,0]} maxBarSize={44} isAnimationActive={false}/>
  </BarChart></ResponsiveContainer>;
}
// Entrées au-dessus de l'axe, sorties en dessous : lecture directe des flux de la journée.
function Flow({data}){
  const rows=data.map(r=>({jour:r.jour.slice(8,10)+"/"+r.jour.slice(5,7),entrees:Number(r.entrees)||0,sorties:-(Number(r.sorties)||0)}));
  return <ResponsiveContainer width="100%" height={240}><BarChart data={rows} margin={{top:8,right:4,left:0,bottom:0}}>
    <CartesianGrid stroke="var(--skin-line,#e2e8f0)" strokeOpacity={.7} vertical={false}/>
    <XAxis dataKey="jour" tick={axis} tickLine={false} axisLine={false} interval={4} dy={6}/>
    <YAxis tick={axis} tickLine={false} axisLine={false} width={30} allowDecimals={false} tickFormatter={v=>Math.abs(v)}/>
    <ReferenceLine y={0} stroke="var(--skin-muted,#94a3b8)" strokeOpacity={.6}/>
    <Tooltip cursor={{fill:"var(--skin-line,#e2e8f0)",fillOpacity:.35}} content={<Tip unit="pièce(s)"/>}/>
    <Bar dataKey="entrees" name="Entrées" fill="url(#stkg-in)" radius={[3,3,0,0]} maxBarSize={14} isAnimationActive={false}/>
    <Bar dataKey="sorties" name="Sorties" fill="url(#stkg-out)" radius={[3,3,0,0]} maxBarSize={14} isAnimationActive={false}/>
  </BarChart></ResponsiveContainer>;
}
// Classement horizontal en HTML : libellé, barre proportionnelle et valeur lisible.
function Ranked({rows,k,v,tone,fmtV,empty}){
  const list=(rows||[]).slice(0,8);
  if(!list.length)return <p className="stk-meta">{empty}</p>;
  const max=Math.max(...list.map(r=>Number(r[v])||0),1);
  return <ol className={"stk-rank t-"+tone}>{list.map((r,i)=><li key={r[k]}><span className="n">{i+1}</span><span className="l" title={r[k]}>{r[k]}</span>
    <span className="bar"><i style={{width:Math.max(3,(Number(r[v])||0)/max*100)+"%"}}/></span><b>{fmtV(Number(r[v])||0)}</b></li>)}
    <li className="sum"><span/><span className="l">Total</span><span/><b>{fmtV(list.reduce((a,r)=>a+(Number(r[v])||0),0))}</b></li></ol>;
}
