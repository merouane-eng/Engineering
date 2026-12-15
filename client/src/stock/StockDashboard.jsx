// Tableau de bord du module Stock : centre d'actions, santé du stock, besoins PM à venir, risques de rupture.
import React,{useEffect,useState} from "react";
import {ClipboardList,PackageMinus,Truck,PackageCheck,ClipboardCheck,CalendarClock,PackageX,ShoppingCart,ShieldCheck,Gauge,Moon,CheckCircle2,AlertTriangle,ArrowUpRight,Hourglass,Layers,Coins,CalendarRange,TrendingUp} from "lucide-react";
import {fmt,money,dateOnly,Notice} from "./stockShared.jsx";

export const SANTE={rupture:["Rupture","bad"],critique:["Besoin PM non couvert","bad"],attention:["À surveiller","warn"],surstock:["Surstock","info"],dormant:["Dormante","muted"],ok:["Saine","ok"]};

export default function StockDashboard({api,ctx,go,openPiece}){
  const [a,setA]=useState(null),[x,setX]=useState(null),[c,setC]=useState(null),[err,setErr]=useState("");
  useEffect(()=>{Promise.all([api("/api/stock/actions"),api("/api/stock/analyse")]).then(([act,ana])=>{setA(act);setX(ana);}).catch(e=>setErr(e.message));
    if(ctx?.droits?.stock_couts?.view)api("/api/stock/couts").then(setC).catch(()=>setC(null));},[]);
  if(err)return <Notice message={{err}}/>;
  if(!a||!x)return <div className="stk-dash"><div className="stk-skel"/><div className="stk-skel tall"/></div>;
  const s=x.synthese;
  const actions=[
    [a.bons_a_approuver,"Demandes à approuver","Demandes de pièces de vos unités",ClipboardList,"bons","warn"],
    [a.bons_a_servir,"Bons à servir","Demandes approuvées à sortir du magasin",PackageMinus,"bons","info"],
    [a.pm_a_reserver,"Kits PM à réserver","PM des "+x.parametres.reservation_pm_jours+" prochains jours",CalendarClock,"pm","warn"],
    [a.transferts_a_approuver+a.transferts_a_expedier,"Transferts à traiter","À approuver ou à expédier",Truck,"transferts","info"],
    [a.transferts_a_recevoir,"Réceptions","Transferts en transit vers vos magasins",PackageCheck,"transferts","info"],
    [a.inventaires_a_valider+a.inventaires_en_cours,"Inventaires","En cours ou à valider",ClipboardCheck,"inventaires","info"]
  ].filter(r=>r[0]>0);
  const health=[["Taux de service critiques",s.taux_service_critiques==null?"—":s.taux_service_critiques+" %","Pièces critiques disponibles",ShieldCheck,s.taux_service_critiques==null||s.taux_service_critiques>=95?"green":s.taux_service_critiques>=80?"amber":"red"],
    ["Couverture médiane",s.couverture_mediane==null?"—":s.couverture_mediane+" j","Selon la consommation réelle",Hourglass,"blue"],
    ["Ruptures",s.sante.rupture,"Disponible nul sur pièce suivie",PackageX,s.sante.rupture?"red":"green"],
    ["À réapprovisionner",s.a_reapprovisionner,"Sous le seuil ou besoin PM",ShoppingCart,s.a_reapprovisionner?"amber":"green"],
    ["PM non couvertes",s.pm_non_couvertes+" / "+s.pm_a_venir,"Sur "+x.parametres.horizon_pm_jours+" jours (avec kit)",CalendarClock,s.pm_non_couvertes?"red":"green"],
    ["Pièces dormantes",s.dormantes,"Sans sortie depuis "+x.parametres.jours_dormant+" j",Moon,"slate"]];
  const risks=x.pieces.filter(p=>["rupture","critique","attention"].includes(p.sante)).slice(0,8);
  const reappro=x.pieces.filter(p=>p.a_reapprovisionner>0).sort((p,q)=>(p.couverture_jours??-1)-(q.couverture_jours??-1)).slice(0,8);
  const pms=x.besoins_pm.slice(0,8);
  const total=Object.values(s.sante).reduce((t,v)=>t+v,0)||1;
  return <div className="stk-dash">
    <section className="stk-actionCenter">
      <header><h2>À faire maintenant</h2><span>{actions.length?actions.reduce((t,r)=>t+r[0],0)+" action(s) en attente":"Rien en attente"}</span></header>
      {actions.length?<div className="stk-actions">{actions.map(([n,l,sub,Icon,tab,tone])=><button key={l} type="button" className={"stk-action "+tone} onClick={()=>go(tab)}>
        <span className="stk-actionIcon"><Icon/></span><span className="stk-actionText"><strong>{l}</strong><small>{sub}</small></span><b>{n}</b></button>)}</div>
        :<div className="stk-allGood"><CheckCircle2/> Aucune action en attente sur vos magasins.</div>}
    </section>
    {c&&<section className="stk-health cost">{[["Coût de maintenance du mois",money(c.mois),c.pieces_sans_prix?c.pieces_sans_prix+" pièce(s) sortie(s) sans prix":"Pièces sorties pour WO, PM et bons",Coins,"teal"],
      ["Mois précédent",money(c.precedent),c.evolution==null?"Pas de comparaison":(c.evolution>0?"+":"")+c.evolution+" % ce mois-ci",TrendingUp,c.evolution>0?"amber":"green"],
      ["Depuis janvier",money(c.annee),"Prix renseignés : "+c.prix_renseignes+" / "+c.pieces_actives+" pièces",CalendarRange,"blue"]].map(([l,v,sub,Icon,tone])=>
      <article key={l} className={"stk-hCard t-"+tone}><span className="stk-hIcon"><Icon/></span><div><span>{l}</span><strong>{v}</strong><small>{sub}</small></div></article>)}</section>}
    <section className="stk-health">{health.map(([l,v,sub,Icon,tone])=><article key={l} className={"stk-hCard t-"+tone}><span className="stk-hIcon"><Icon/></span><div><span>{l}</span><strong>{v}</strong><small>{sub}</small></div></article>)}</section>
    <section className="stk-dashGrid">
      <article className="stk-card2">
        <header><div><h3>Santé du catalogue</h3><span>{s.pieces} pièce(s) actives · classes ABC sur 12 mois</span></div><button type="button" onClick={()=>go("analyse")}>Analyse <ArrowUpRight/></button></header>
        <div className="stk-healthBar">{Object.entries(s.sante).filter(([,n])=>n>0).map(([k,n])=><span key={k} className={"h-"+k} style={{flexGrow:n}} title={SANTE[k][0]+" : "+n}/>)}</div>
        <div className="stk-legend">{Object.entries(s.sante).map(([k,n])=><span key={k}><i className={"h-"+k}/>{SANTE[k][0]} <b>{n}</b> <small>{Math.round(n/total*100)} %</small></span>)}</div>
        <div className="stk-abc">{["A","B","C"].map(c=><div key={c}><strong>{c}</strong><span>{s.abc[c]} pièce(s)</span><small>{c==="A"?"80 % des consommations":c==="B"?"15 % suivants":"5 % restants"}</small></div>)}</div>
      </article>
      <article className="stk-card2">
        <header><div><h3>PM à venir avec kit</h3><span>{x.parametres.horizon_pm_jours} prochains jours, PM en retard comprises</span></div><button type="button" onClick={()=>go("pm")}>Besoins PM <ArrowUpRight/></button></header>
        {pms.length?<ul className="stk-pmMini">{pms.map(n=><li key={n.pm_id}><span className={"stk-dot "+pmTone(n.statut)}/><div><strong>{n.machine_tag}</strong><small>{n.frequence} · {n.en_retard?"en retard ("+dateOnly(n.date_prevue)+")":n.jours===0?"aujourd'hui":"dans "+n.jours+" j"}</small></div><span className={"stk-badge "+pmTone(n.statut)}>{n.statut}</span></li>)}</ul>
          :<p className="stk-meta">Aucune PM planifiée avec un kit de pièces. Définissez les kits par machine dans « Besoins PM ».</p>}
      </article>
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
export const pmTone=s=>s.startsWith("Réservée")?"info":s==="Couverte"?"ok":s==="Partielle"?"warn":"bad";
