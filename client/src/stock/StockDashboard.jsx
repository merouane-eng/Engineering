// Tableau de bord du module Stock : centre d'actions, santé du stock, besoins PM à venir, risques de rupture.
import React,{useEffect,useRef,useState} from "react";
import {ClipboardList,PackageMinus,Truck,PackageCheck,ClipboardCheck,CalendarClock,PackageX,ShoppingCart,ShieldCheck,Gauge,Moon,CheckCircle2,AlertTriangle,ArrowUpRight,Hourglass,Layers,Coins,CalendarRange,TrendingUp,Package} from "lucide-react";
import {fmt,money,dateOnly,Notice,CRITICITE_LABELS} from "./stockShared.jsx";
import {SERIES,P,grads,MonthBars,Flow,Ranked,Donut} from "./stockCharts.jsx";

// Couleurs de la santé du catalogue (anneau et légende).
const SANTE_C={rupture:"var(--apx-danger)",critique:"var(--apx-warning-solid)",attention:"var(--apx-warning)",surstock:"var(--apx-primary)",dormant:"var(--apx-secondary)",ok:"var(--apx-success)"};

export const SANTE={rupture:["Rupture","bad"],critique:["Besoin PM non couvert","bad"],attention:["À surveiller","warn"],surstock:["Surstock","info"],dormant:["Dormante","muted"],ok:["Saine","ok"]};

export default function StockDashboard({api,ctx,go,openPiece}){
  const [a,setA]=useState(null),[x,setX]=useState(null),[o,setO]=useState(null),[err,setErr]=useState("");
  useEffect(()=>{Promise.all([api("/api/stock/actions"),api("/api/stock/analyse")]).then(([act,ana])=>{setA(act);setX(ana);}).catch(e=>setErr(e.message));
    api("/api/stock/overview").then(setO).catch(()=>setO(null));},[]);
  // Les coûts ne sont renvoyés par le serveur qu'aux personnes ayant le droit « Prix et coûts ».
  const c=ctx?.droits?.stock_couts?.view?o?.couts||null:null;
  if(err)return <Notice message={{err}}/>;
  if(!a||!x)return <div className="stk-dash"><div className="stk-skel"/><div className="stk-skel tall"/></div>;
  const s=x.synthese;
  const actions=[
    [a.bons_a_approuver,"Demandes à approuver","Demandes de pièces de vos unités",ClipboardList,"bons","warn"],
    [a.bons_a_servir,"Bons à servir","Demandes approuvées à sortir du magasin",PackageMinus,"bons","info"],
    [a.transferts_a_approuver+a.transferts_a_expedier,"Transferts à traiter","À approuver ou à expédier",Truck,"transferts","info"],
    [a.transferts_a_recevoir,"Réceptions","Transferts en transit vers vos magasins",PackageCheck,"transferts","info"],
    [a.inventaires_a_valider+a.inventaires_en_cours,"Inventaires","En cours ou à valider",ClipboardCheck,"inventaires","info"]
  ].filter(r=>r[0]>0);
  const health=[["Pièces actives",s.pieces,"Catalogue de vos magasins",Package,"blue"],["Taux de service critiques",s.taux_service_critiques==null?"—":s.taux_service_critiques+" %","Pièces critiques disponibles",ShieldCheck,s.taux_service_critiques==null||s.taux_service_critiques>=95?"green":s.taux_service_critiques>=80?"amber":"red"],
    ["Couverture médiane",s.couverture_mediane==null?"—":s.couverture_mediane+" j","Selon la consommation réelle",Hourglass,"blue"],
    ["Ruptures",s.sante.rupture,"Disponible nul sur pièce suivie",PackageX,s.sante.rupture?"red":"green"],
    ["À réapprovisionner",s.a_reapprovisionner,"Sous le seuil ou besoin PM",ShoppingCart,s.a_reapprovisionner?"amber":"green"],
    ["Pièces dormantes",s.dormantes,"Sans sortie depuis "+x.parametres.jours_dormant+" j",Moon,"slate"]];
  const risks=x.pieces.filter(p=>["rupture","critique","attention"].includes(p.sante)).slice(0,8);
  const reappro=x.pieces.filter(p=>p.a_reapprovisionner>0).sort((p,q)=>(p.couverture_jours??-1)-(q.couverture_jours??-1)).slice(0,8);
  const total=Object.values(s.sante).reduce((t,v)=>t+v,0)||1;
  // Criticité saisie sur la fiche pièce (A = Haute, B = Moyenne, C = Basse), comme dans le catalogue et l'Excel.
  const crit=Object.entries(CRITICITE_LABELS).map(([v,l])=>[l,x.pieces.filter(p=>(p.criticite||"Moyenne")===v).length]);
  return <div className="stk-dash stk-anim">
    <section className="stk-health stk-kpis">{health.map(([l,v,sub,Icon,tone],i)=><article key={l} className={"stk-hCard t-"+tone} style={{"--i":i}}><span className="stk-hIcon"><Icon/></span><div><span>{l}</span><strong><CountUp value={v}/></strong><small>{sub}</small></div></article>)}</section>
    <section className="stk-actionCenter">
      <header><h2>À faire maintenant</h2><span>{actions.length?actions.reduce((t,r)=>t+r[0],0)+" action(s) en attente":"Rien en attente"}</span></header>
      {actions.length?<div className="stk-actions">{actions.map(([n,l,sub,Icon,tab,tone])=><button key={l} type="button" className={"stk-action "+tone} onClick={()=>go(tab)}>
        <span className="stk-actionIcon"><Icon/></span><span className="stk-actionText"><strong>{l}</strong><small>{sub}</small></span><b>{n}</b></button>)}</div>
        :<div className="stk-allGood"><CheckCircle2/> Aucune action en attente sur vos magasins.</div>}
    </section>
    {c&&<section className="stk-costStrip" aria-label="Coût de maintenance en pièces">{[["Coût de maintenance du mois",money(c.mois),c.pieces_sans_prix?c.pieces_sans_prix+" pièce(s) sortie(s) sans prix":"Pièces sorties pour WO, PM et bons",Coins,""],
      ["Mois précédent",money(c.precedent),c.evolution==null?"Pas de comparaison":(c.evolution>0?"+":"")+c.evolution+" % ce mois-ci",TrendingUp,c.evolution==null?"":c.evolution>0?"up":"down"],
      ["Depuis janvier",money(c.annee),"Prix renseignés : "+c.prix_renseignes+" / "+c.pieces_actives+" pièces",CalendarRange,""]].map(([l,v,sub,Icon,trend])=>
      <div key={l} className="stk-costSeg"><span className="ic"><Icon/></span><div><span>{l}</span><strong>{v}</strong><small className={trend}>{sub}</small></div></div>)}</section>}
    {grads()}
    <section className="stk-dashGrid wide">
      <article className="stk-card2 chart">
        <header><div><h3>Consommation de pièces</h3><span>Quantités sorties, 6 derniers mois</span></div><Legend items={SERIES}/></header>
        {o?<MonthBars data={o.consommation} unit="pièce(s)"/>:<div className="stk-skel"/>}
      </article>
      <article className="stk-card2">
        <header><div><h3>Santé du catalogue</h3><span>{s.pieces} pièce(s) actives</span></div><button type="button" onClick={()=>go("analyse")}>Analyse <ArrowUpRight/></button></header>
        <div className="stk-santeWrap"><div className="stk-santeBox"><Donut data={Object.entries(s.sante).map(([k,n])=>({name:SANTE[k][0],value:n,color:SANTE_C[k]}))} center={fmt(s.pieces)} sub="pièces" height={176}/>
          <ul className="stk-santeList">{Object.entries(s.sante).map(([k,n])=><li key={k}><i style={{background:SANTE_C[k]}}/><span>{SANTE[k][0]}</span><b>{n}</b><small>{Math.round(n/total*100)} %</small></li>)}</ul></div></div>
        <h4 className="stk-critTitle">Criticité des pièces</h4>
        <div className="stk-abc">{crit.map(([c,n])=><div key={c} className={"abc-"+c}><strong>{c}</strong><span>{fmt(n)} pièce(s)</span><small>{c==="A"?"La plus critique":c==="B"?"Criticité moyenne":"Faible criticité"}</small></div>)}</div>
      </article>
    </section>
    {c&&<section className="stk-dashGrid wide">
      <article className="stk-card2 chart">
        <header><div><h3>Coût de maintenance (pièces)</h3><span>6 derniers mois, en DA</span></div><Legend items={SERIES}/></header>
        <MonthBars data={c.par_mois} money/>
      </article>
      <article className="stk-card2">
        <header><div><h3>Coût par équipement</h3><span>Top 8, 6 derniers mois</span></div></header>
        <Ranked rows={c.par_machine} k="machine" v="cout" tone="violet" fmtV={v=>money(v,true)} empty="Aucun coût rattaché à une machine."/>
      </article>
    </section>}
    <section className="stk-dashGrid solo">
      <article className="stk-card2 chart">
        <header><div><h3>Entrées et sorties</h3><span>30 derniers jours, quantités par jour</span></div><Legend items={[["Entrées",P.in],["Sorties",P.out]]}/></header>
        {o?<Flow data={o.historique}/>:<div className="stk-skel"/>}
      </article>
    </section>
    <section className="stk-dashGrid">
      <article className="stk-card2">
        <header><div><h3>Risques de rupture</h3><span>Classés par urgence</span></div><button type="button" onClick={()=>go("alertes")}>Alertes <ArrowUpRight/></button></header>
        {risks.length?<ul className="stk-riskList">{risks.map(r=><li key={r.piece_id}><button type="button" onClick={()=>openPiece(r.piece_id)}><AlertTriangle className={SANTE[r.sante][1]}/>
          <div><strong>{r.reference}</strong><small>{r.designation}</small></div>
          <div className="r"><b>{fmt(r.disponible)}</b><small>{r.date_rupture?"rupture ~ "+dateOnly(r.date_rupture):r.besoins_pm?"besoin PM "+fmt(r.besoins_pm):SANTE[r.sante][0]}</small></div></button></li>)}</ul>
          :<p className="stk-meta">Aucun risque détecté.</p>}
      </article>
      <article className="stk-card2">
        <header><div><h3>Suggestions de réapprovisionnement</h3><span>Quantité pour revenir au niveau cible</span></div><button type="button" onClick={()=>go("analyse")}>Tout voir <ArrowUpRight/></button></header>
        {reappro.length?<ul className="stk-riskList">{reappro.map(r=><li key={r.piece_id}><button type="button" onClick={()=>openPiece(r.piece_id)}><Layers className="info"/>
          <div><strong>{r.reference}</strong><small>{r.designation}</small></div><div className="r"><b>+{fmt(r.a_reapprovisionner)}</b><small>{r.unite||""} · dispo {fmt(r.disponible)}</small></div></button></li>)}</ul>
          :<p className="stk-meta">Aucun réapprovisionnement nécessaire.</p>}
      </article>
    </section>
    <p className="stk-meta stk-method"><Gauge/> Méthode : disponible = physique − réservé. Consommation journalière = sorties WO, PM et manuelles des 90 derniers jours (ou 12 mois). Couverture = (disponible − besoins PM) ÷ consommation journalière. Aucun prix ni fournisseur.</p>
  </div>;
}
const Legend=({items})=><div className="stk-legend">{items.map(([l,c])=><span key={l}><i style={{background:c}}/>{l}</span>)}</div>;
export const pmTone=s=>s.startsWith("Réservée")?"info":s==="Couverte"?"ok":s==="Partielle"?"warn":"bad";

// Chiffre qui monte jusqu'à sa valeur à l'ouverture (désactivé si l'utilisateur réduit les animations).
function CountUp({value}){
  const m=String(value??"").match(/^(\d+)(.*)$/),target=m?Number(m[1]):null,[n,setN]=useState(target==null?0:0),done=useRef(false);
  useEffect(()=>{if(target==null)return;
    if(done.current||window.matchMedia?.("(prefers-reduced-motion: reduce)").matches||target<2){setN(target);done.current=true;return;}
    let raf,t0;const step=t=>{t0??=t;const k=Math.min(1,(t-t0)/700);setN(Math.round(target*(1-Math.pow(1-k,3))));if(k<1)raf=requestAnimationFrame(step);else done.current=true;};
    raf=requestAnimationFrame(step);return ()=>cancelAnimationFrame(raf);},[target]);
  return target==null?value:<>{fmt(n)}{m[2]}</>;
}
