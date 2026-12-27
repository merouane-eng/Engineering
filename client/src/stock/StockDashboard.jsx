// Tableau de bord du module Stock : centre d'actions, santé du stock, besoins PM à venir, risques de rupture.
import React,{useEffect,useMemo,useRef,useState} from "react";
import {SlidersHorizontal,RotateCcw,Warehouse,Tags,Boxes,ShieldAlert,Activity,Signal,ClipboardList,PackageMinus,Truck,PackageCheck,ClipboardCheck,CalendarClock,PackageX,ShoppingCart,ShieldCheck,Gauge,Moon,CheckCircle2,AlertTriangle,ArrowUpRight,Hourglass,Layers,Coins,CalendarRange,TrendingUp,Package} from "lucide-react";
import {fmt,money,dateOnly,Notice,CRITICITE_LABELS,CRITICITE_DEFS} from "./stockShared.jsx";
import {SERIES,P,month} from "./stockCharts.jsx";
import {TrendArea,FlowArea,HBars,Ring} from "./dashCharts.jsx";
import {localisationName} from "../locationModel.js";
// Nom de la machine à la place du TAG ; le TAG n'est ajouté que si deux machines affichées portent le même nom.
const withMachineNames=(rows,machines)=>{
  const names=new Map((machines||[]).map(m=>[m.tag,String(m.designation||"").trim()]));
  const list=(rows||[]).map(r=>({...r,nom:names.get(r.machine)||r.machine}));
  return list.map(r=>r.nom!==r.machine&&list.some(o=>o!==r&&o.nom===r.nom)?{...r,nom:r.nom+" ("+r.machine+")"}:r);
};
const unitLabel=u=>u==="Non affectée"?u:(localisationName(u)||u);

// Couleurs de la santé du catalogue (anneau et légende).
const SANTE_C={rupture:"var(--apx-danger)",critique:"var(--apx-warning-solid)",attention:"var(--apx-warning)",surstock:"var(--apx-primary)",dormant:"var(--apx-secondary)",ok:"var(--apx-success)"};

export const SANTE={rupture:["Rupture","bad"],critique:["Besoin PM non couvert","bad"],attention:["À surveiller","warn"],surstock:["Surstock","info"],dormant:["Dormante","muted"],ok:["Saine","ok"]};

// Filtres mémorisés sur l'appareil : magasin, catégorie, criticité et période des graphiques.
const FKEY="stk_dash_filtres",F0={magasin:"",categorie:"",criticite:"",mois:"6"};
const readF=()=>{try{return {...F0,...JSON.parse(localStorage.getItem(FKEY)||"{}")};}catch{return F0;}};
const qs=f=>{const p=new URLSearchParams();for(const k of ["magasin","categorie","criticite","mois"])if(f[k])p.set(k,f[k]);const t=p.toString();return t?"?"+t:"";};

export default function StockDashboard({api,ctx,go,openPiece}){
  const [a,setA]=useState(null),[x,setX]=useState(null),[o,setO]=useState(null),[err,setErr]=useState("");
  const [f,setF]=useState(readF),[busy,setBusy]=useState(false),[metric,setMetric]=useState("qte"),[rep,setRep]=useState("categorie");
  const seq=useRef(0);
  useEffect(()=>{api("/api/stock/actions").then(setA).catch(e=>setErr(e.message));},[]);
  useEffect(()=>{localStorage.setItem(FKEY,JSON.stringify(f));const n=++seq.current,q=qs(f);setBusy(true);
    Promise.all([api("/api/stock/analyse"+q),api("/api/stock/overview"+q).catch(()=>null)]).then(([ana,ov])=>{if(n!==seq.current)return;setX(ana);setO(ov);setErr("");})
      .catch(e=>{if(n===seq.current)setErr(e.message);}).finally(()=>{if(n===seq.current)setBusy(false);});},[f.magasin,f.categorie,f.criticite,f.mois]);
  const mags=useMemo(()=>(ctx?.magasins||[]).filter(m=>m.statut==="Actif"&&(ctx.admin||(ctx.mes_magasins||[]).includes(m.id))),[ctx]);
  const cats=useMemo(()=>(ctx?.categories||[]).filter(c=>!c.parent_id),[ctx]);
  const set=(k,v)=>setF(p=>({...p,[k]:v}));
  const actifs=["magasin","categorie","criticite"].filter(k=>f[k]).length;
  // Les coûts ne sont renvoyés par le serveur qu'aux personnes ayant le droit « Prix et coûts ».
  const c=ctx?.droits?.stock_couts?.view?o?.couts||null:null;
  if(err&&!x)return <Notice message={{err}}/>;
  if(!a||!x)return <div className="stk-dash"><div className="stk-skel"/><div className="stk-skel tall"/></div>;
  const mois=Number(o?.periode_mois||f.mois),per=mois+" derniers mois";
  const mag=mags.find(m=>String(m.id)===f.magasin),cat=cats.find(k=>String(k.id)===f.categorie);
  const filtres=<section className="stk-dashFilters" aria-label="Filtres du tableau de bord">
    <div className="fHead"><span className="ttl"><SlidersHorizontal/> Filtres{actifs>0&&<b>{actifs}</b>}</span>
      <span className="fSum">{[mag?mag.code:"Tous mes magasins",cat?cat.nom:"Toutes catégories",f.criticite?"Classe "+CRITICITE_LABELS[f.criticite]:"Classes A, B, C",f.mois+" mois"].map((t,i)=><span key={i}>{t}</span>)}</span>
      {busy&&<span className="stk-dashBusy" role="status">Mise à jour…</span>}
      {(actifs>0||f.mois!=="6")&&<button type="button" className="reset" onClick={()=>setF(F0)}><RotateCcw/> Réinitialiser</button>}</div>
    <div className="fGrid">
      <label className="fField"><span><Warehouse/> Magasin</span><select value={f.magasin} onChange={e=>set("magasin",e.target.value)}><option value="">Tous mes magasins</option>{mags.map(m=><option key={m.id} value={m.id}>{m.code}{m.nom&&m.nom!==m.code?" — "+m.nom:""}</option>)}</select></label>
      <label className="fField"><span><Tags/> Catégorie</span><select value={f.categorie} onChange={e=>set("categorie",e.target.value)}><option value="">Toutes</option>{cats.map(k=><option key={k.id} value={k.id}>{k.nom}</option>)}</select></label>
      <div className="fField"><span><ShieldAlert/> Criticité</span><div className="stk-seg" role="group" aria-label="Criticité">{[["","Toutes"],...Object.entries(CRITICITE_LABELS)].map(([v,l])=><button key={l} type="button" aria-pressed={f.criticite===v} className={(f.criticite===v?"on ":"")+(v?"crit-"+l.toLowerCase():"")} onClick={()=>set("criticite",v)}>{l}</button>)}</div></div>
      <div className="fField"><span><CalendarRange/> Période</span><div className="stk-seg" role="group" aria-label="Période des graphiques">{["3","6","12"].map(v=><button key={v} type="button" aria-pressed={f.mois===v} className={f.mois===v?"on":""} onClick={()=>set("mois",v)}>{v} mois</button>)}</div></div>
    </div>
  </section>;
  const s=x.synthese;
  const actions=[
    [a.bons_a_approuver,"Demandes à approuver","Demandes de pièces de vos unités",ClipboardList,"bons","warn"],
    [a.bons_a_servir,"Bons à servir","Demandes approuvées à sortir du magasin",PackageMinus,"bons","info"],
    [a.transferts_a_approuver+a.transferts_a_expedier,"Transferts à traiter","À approuver ou à expédier",Truck,"transferts","info"],
    [a.transferts_a_recevoir,"Réceptions","Transferts en transit vers vos magasins",PackageCheck,"transferts","info"],
    [a.inventaires_a_valider+a.inventaires_en_cours,"Inventaires","En cours ou à valider",ClipboardCheck,"inventaires","info"]
  ].filter(r=>r[0]>0);
  const health=[["Pièces actives",s.pieces,"Catalogue de vos magasins",Package,"blue"],["Taux de service critiques",s.taux_service_critiques==null?"—":s.taux_service_critiques+" %","Pièces critiques disponibles",ShieldCheck,s.taux_service_critiques==null||s.taux_service_critiques>=95?"green":s.taux_service_critiques>=80?"amber":"red"],
    // Prix total du stock (disponible × prix unitaire en DA) : réservé au droit « coûts ».
    ...(ctx?.droits?.stock_couts?.view?[["Prix total du stock",c&&o.origines?money(o.origines.reduce((t,r)=>t+Number(r.valeur||0),0)):"—",
      c&&c.pieces_actives>c.prix_renseignes?(c.pieces_actives-c.prix_renseignes)+" pièce(s) sans prix":"Quantité × prix unitaire",Coins,"blue"]]:[]),
    ["Ruptures",s.sante.rupture,"Disponible nul sur pièce suivie",PackageX,s.sante.rupture?"red":"green"]];
  // Réapprovisionnement : 3 cartes (« En commande » retirée à la demande de Merouane, 23 déc 2026).
  const R4=[["maintenant","Commander maintenant","Sous le seuil ou en rupture",ShoppingCart,"red"],["bientot","Commander bientôt","Proche du seuil",Hourglass,"amber"],
    ["ok","OK","Stock suffisant",CheckCircle2,"green"]];
  const risks=x.pieces.filter(p=>["rupture","critique","attention"].includes(p.sante)).slice(0,8);
  const aCommander=k=>x.pieces.filter(p=>p.etat_reappro===k);
  const reappro=aCommander("maintenant").sort((p,q)=>(p.couverture_jours??-1)-(q.couverture_jours??-1)).slice(0,8);
  // Bientôt : du plus proche du seuil au plus éloigné.
  const bientot=aCommander("bientot").sort((p,q)=>p.disponible/(p.seuil||1)-q.disponible/(q.seuil||1)).slice(0,8);
  const total=Object.values(s.sante).reduce((t,v)=>t+v,0)||1;
  // Criticité saisie sur la fiche pièce (A = Haute, B = Moyenne, C = Basse), comme dans le catalogue et l'Excel.
  const crit=Object.entries(CRITICITE_LABELS).map(([v,l])=>[v,l,x.pieces.filter(p=>(p.criticite||"Moyenne")===v).length]),critTot=crit.reduce((t,r)=>t+r[2],0)||1;
  const serie=metric==="cout"&&c?c.par_mois:o?.consommation,rowSum=r=>Number(r.WO||0)+Number(r.PM||0)+Number(r.Autre||0);
  const tot=(serie||[]).reduce((t,r)=>t+rowSum(r),0),peak=(serie||[]).reduce((b,r)=>!b||rowSum(r)>rowSum(b)?r:b,null);
  const fv=v=>metric==="cout"?money(v,true):fmt(Math.round(v*10)/10);
  const flowIn=(o?.historique||[]).reduce((t,r)=>t+Number(r.entrees||0),0),flowOut=(o?.historique||[]).reduce((t,r)=>t+Number(r.sorties||0),0);
  const fk=qs(f);
  return <div className={"stk-dash stk-anim"+(busy?" isBusy":"")}>
    {filtres}
    {err&&<Notice message={{err}}/>}
    <section className="stk-health stk-kpis" key={"k"+fk}>{health.map(([l,v,sub,Icon,tone],i)=><article key={l} className={"stk-hCard t-"+tone} style={{"--i":i}}><span className="stk-hIcon"><Icon/></span><div><span>{l}</span><strong><CountUp value={v}/></strong><small>{sub}</small></div></article>)}</section>
    <section className="stk-actionCenter">
      <header><h2>Demandes en attente</h2><span>{(actions.length?actions.reduce((t,r)=>t+r[0],0)+" action(s) en attente":"Rien en attente")+" · tous vos magasins"}</span></header>
      {actions.length?<div className="stk-actions">{actions.map(([n,l,sub,Icon,tab,tone])=><button key={l} type="button" className={"stk-action "+tone} onClick={()=>go(tab)}>
        <span className="stk-actionIcon"><Icon/></span><span className="stk-actionText"><strong>{l}</strong><small>{sub}</small></span><b>{n}</b></button>)}</div>
        :<div className="stk-allGood"><CheckCircle2/> Aucune action en attente sur vos magasins.</div>}
    </section>
    <section className="stk-reappro4" aria-label="Réapprovisionnement" key={"r"+fk}>{R4.map(([k,l,sub,Icon,tone],i)=><button type="button" key={k} className={"stk-r4 t-"+tone} style={{"--i":i}} onClick={()=>go("analyse")}>
      <span className="ic"><Icon/></span><span className="tx"><span>{l}</span><strong><CountUp value={s.reappro?.[k]??0}/></strong><small>{sub}</small></span></button>)}</section>
    {c&&<section className="stk-costStrip" aria-label="Coût de maintenance en pièces">{[["Coût des pièces du mois",money(c.mois),c.pieces_sans_prix?c.pieces_sans_prix+" pièce(s) sortie(s) sans prix":"Pièces sorties pour WO, PM et bons",Coins,""],
      ["Mois précédent",money(c.precedent),c.evolution==null?"Pas de comparaison":(c.evolution>0?"+":"")+c.evolution+" % ce mois-ci",TrendingUp,c.evolution==null?"":c.evolution>0?"up":"down"],
      ["Depuis janvier",money(c.annee),"Prix renseignés : "+c.prix_renseignes+" / "+c.pieces_actives+" pièces",CalendarRange,""]].map(([l,v,sub,Icon,trend])=>
      <div key={l} className="stk-costSeg"><span className="ic"><Icon/></span><div><span>{l}</span><strong>{v}</strong><small className={trend}>{sub}</small></div></div>)}</section>}
    <section className="stk-dGrid dMain" key={"g"+fk+metric}>
      <article className="stk-card2 stk-dCard">
        <header><div><h3>{metric==="cout"?"Coût de maintenance (pièces)":"Consommation de pièces"}</h3><span>{per+(metric==="cout"?", en DA":", quantités sorties")}</span></div>
          {c&&<div className="stk-seg sm" role="group" aria-label="Mesure"><button type="button" aria-pressed={metric==="qte"} className={metric==="qte"?"on":""} onClick={()=>setMetric("qte")}>Quantités</button><button type="button" aria-pressed={metric==="cout"} className={metric==="cout"?"on":""} onClick={()=>setMetric("cout")}>Coût DA</button></div>}</header>
        {serie?<>
          <div className="stk-dStats">{[["Total",fv(tot)],["Moyenne / mois",fv(tot/Math.max(1,serie.length))],["Mois le plus haut",peak&&tot?month(peak.mois)+" · "+fv(rowSum(peak)):"—"]].map(([l,v])=><div key={l}><span>{l}</span><strong>{v}</strong></div>)}
            <div className="stk-dLegend">{SERIES.map(([l,col],i)=><span key={l}><i style={{background:col}}/>{l}<b>{fv(serie.reduce((t,r)=>t+Number(r[["WO","PM","Autre"][i]]||0),0))}</b></span>)}</div></div>
          <TrendArea data={serie} money={metric==="cout"} series={[["WO","WO",P.wo],["PM","PM",P.pm],["Autre","Autres sorties",P.autre]]}/></>:<div className="stk-skel"/>}
      </article>
      <article className="stk-card2 stk-dCard">
        <header><div><h3>Locales / Importées</h3><span>{s.pieces} pièce(s) actives{c?", valeur du stock en DA":""}</span></div><button type="button" onClick={()=>go("pieces")}>Catalogue <ArrowUpRight/></button></header>
        {o?.origines?(()=>{const OC={"Locale":"var(--apx-chart-1)","Importée":"var(--apx-chart-3)"},origines=o.origines.filter(r=>OC[r.origine]),tt=origines.reduce((t,r)=>t+r.pieces,0)||1;
          return <div className="stk-dHealth"><Ring data={origines.map(r=>({name:r.origine,value:r.pieces,color:OC[r.origine]}))} center={fmt(origines.reduce((t,r)=>t+r.pieces,0))} sub="pièces" size={176}/>
          <ul className="stk-dHealthList">{origines.map(r=><li key={r.origine}><i style={{background:OC[r.origine]}}/><span>{r.origine}</span><b>{fmt(r.pieces)}</b>
            <em><u style={{width:Math.round(r.pieces/tt*100)+"%",background:OC[r.origine]}}/></em><small>{r.valeur!=null?money(r.valeur,true):Math.round(r.pieces/tt*100)+" %"}</small></li>)}</ul></div>;})():<div className="stk-skel"/>}
      </article>
    </section>
    <section className="stk-dGrid trio" key={"t"+fk}>
      <article className="stk-card2 stk-dCard">
        <header><div><h3>Classification A / B / C</h3><span>Criticité saisie sur la fiche pièce</span></div></header>
        <div className="stk-abcCards">{crit.map(([v,l,n])=>{const pct=Math.round(n/critTot*100);return <button type="button" key={v} className={"stk-abcCard crit-"+l.toLowerCase()+(f.criticite===v?" on":"")} onClick={()=>set("criticite",f.criticite===v?"":v)} aria-pressed={f.criticite===v} title={CRITICITE_DEFS[v][2]}>
          <span className="lt">{l}</span><span className="tx"><strong>{fmt(n)} <small>pièce(s)</small></strong><small>{CRITICITE_DEFS[v][1]}</small></span>
          <span className="pc"><b>{pct} %</b><em><u style={{width:pct+"%"}}/></em></span></button>;})}</div>
      </article>
      <article className="stk-card2 stk-dCard">
        <header><div><h3>Répartition du stock</h3><span>Quantité disponible, top 8</span></div>
          <div className="stk-seg sm" role="group" aria-label="Répartition par">
            <button type="button" aria-pressed={rep==="categorie"} className={rep==="categorie"?"on":""} onClick={()=>setRep("categorie")}>Catégorie</button>
            <button type="button" aria-pressed={rep==="magasin"} className={rep==="magasin"?"on":""} onClick={()=>setRep("magasin")}>Magasin</button></div></header>
        {o?<HBars key={rep} rows={rep==="categorie"?o.par_categorie:o.par_magasin} k={rep} v="quantite" color="var(--apx-chart-1)" empty="Aucun stock pour ces filtres."/>:<div className="stk-skel"/>}
      </article>
      {c?<article className="stk-card2 stk-dCard">
        <header><div><h3>Coût par équipement</h3><span>Top 8, {per}</span></div></header>
        <HBars rows={withMachineNames(c.par_machine,ctx.machines)} k="nom" longLabels v="cout" color="var(--apx-chart-5)" fmtV={v=>money(v,true)} empty="Aucun coût rattaché à une machine sur la période."/>
      </article>:<article className="stk-card2 stk-dCard">
        <header><div><h3>Consommation par équipement</h3><span>Top 8, {per}</span></div></header>
        {o?<HBars rows={o.par_machine} k="machine" v="quantite" color="var(--apx-chart-5)" empty="Aucune sortie rattachée à une machine sur la période."/>:<div className="stk-skel"/>}
      </article>}
    </section>
    {c&&<section className="stk-dGrid solo" key={"u"+fk}>
      <article className="stk-card2 stk-dCard">
        <header><div><h3>Coût de maintenance par unité</h3><span>Pièces sorties, {per}, en DA</span></div></header>
        <HBars rows={(c.par_unite||[]).map(r=>({...r,unite:unitLabel(r.unite)}))} k="unite" v="cout" color="var(--apx-chart-2)" fmtV={v=>money(v,true)} empty="Aucun coût de pièces sur la période."/>
      </article>
    </section>}
    <section className="stk-dGrid solo" key={"f"+fk}>
      <article className="stk-card2 stk-dCard">
        <header><div><h3>Entrées et sorties</h3><span>30 derniers jours, quantités par jour</span></div>
          {o&&<div className="stk-dLegend inline">{[["Entrées","var(--apx-success)",flowIn,"+"],["Sorties","var(--apx-danger)",flowOut,"−"],["Solde","var(--apx-muted)",flowIn-flowOut,flowIn-flowOut>=0?"+":"−"]].map(([l,col,v,sg])=><span key={l}><i style={{background:col}}/>{l}<b>{sg}{fmt(Math.abs(v))}</b></span>)}</div>}</header>
        {o?<FlowArea data={o.historique}/>:<div className="stk-skel"/>}
      </article>
    </section>
    <section className="stk-dashGrid trio">
      <article className="stk-card2">
        <header><div><h3>Rupture de stock</h3><span>Classés par urgence</span></div><button type="button" onClick={()=>go("alertes")}>Alertes <ArrowUpRight/></button></header>
        {risks.length?<ul className="stk-riskList">{risks.map(r=><li key={r.piece_id}><button type="button" onClick={()=>openPiece(r.piece_id)}><AlertTriangle className={SANTE[r.sante][1]}/>
          <div><strong>{r.reference}</strong><small>{r.designation}</small></div>
          <div className="r"><b>{fmt(r.disponible)}</b><small>{r.date_rupture?"rupture ~ "+dateOnly(r.date_rupture):r.besoins_pm?"besoin PM "+fmt(r.besoins_pm):SANTE[r.sante][0]}</small></div></button></li>)}</ul>
          :<p className="stk-meta">Aucun risque détecté.</p>}
      </article>
      <OrderCard title="Commander maintenant" sub="Quantité pour revenir au niveau cible" rows={reappro} empty="Rien à commander maintenant." go={go} openPiece={openPiece}/>
      <OrderCard title="Commander bientôt" sub="Proche du seuil" rows={bientot} empty="Rien à commander bientôt." go={go} openPiece={openPiece}/>
    </section>
    <p className="stk-meta stk-method"><Gauge/> Méthode : disponible = quantité en magasin. Consommation journalière = sorties WO, PM et manuelles des 90 derniers jours (ou 12 mois). Couverture = (disponible − besoins PM) ÷ consommation journalière. Les filtres s'appliquent aux indicateurs, aux graphiques et aux listes ; « Demandes en attente » reste sur tous vos magasins.</p>
  </div>;
}
// Liste de pièces à commander. Une pièce encore au-dessus du seuil n'a pas de quantité calculée : on montre son disponible et son seuil.
function OrderCard({title,sub,rows,empty,go,openPiece}){
  return <article className="stk-card2">
    <header><div><h3>{title}</h3><span>{sub}</span></div><button type="button" onClick={()=>go("analyse")}>Tout voir <ArrowUpRight/></button></header>
    {rows.length?<ul className="stk-riskList">{rows.map(r=><li key={r.piece_id}><button type="button" onClick={()=>openPiece(r.piece_id)}><Layers className="info"/>
      <div><strong>{r.reference}</strong><small>{r.designation}</small></div>
      {r.a_reapprovisionner>0?<div className="r"><b>+{fmt(r.a_reapprovisionner)}</b><small>{r.unite||""} · dispo {fmt(r.disponible)}</small></div>
        :<div className="r"><b>{fmt(r.disponible)}</b><small>{r.unite||""} · seuil {fmt(r.seuil)}</small></div>}</button></li>)}</ul>
      :<p className="stk-meta">{empty}</p>}
  </article>;
}
const sumConso=rows=>(rows||[]).reduce((t,r)=>t+Number(r.WO||0)+Number(r.PM||0)+Number(r.Autre||0),0);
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
