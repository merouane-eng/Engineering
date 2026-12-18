// Alertes intelligentes, rapports (Excel / PDF via impression) et paramètres du stock (catégories, unités, journal).
import React,{useEffect,useState} from "react";
import {BellRing,FileSpreadsheet,Printer,Plus,Tags,Ruler,ScrollText,AlertTriangle,Gauge} from "lucide-react";
import {fmt,dateTime,Badge,Notice,Field,download} from "./stockShared.jsx";
import {useRowLimit,RowLimitBar} from "../table/RowLimit.jsx";

export function Alerts({api,openPiece}){
  const [rows,setRows]=useState(null),[err,setErr]=useState(""),[code,setCode]=useState("");
  useEffect(()=>{api("/api/stock/alertes").then(setRows).catch(e=>setErr(e.message));},[]);
  if(err)return <Notice message={{err}}/>;
  if(!rows)return <div className="stk-skel tall"/>;
  const codes=[["rupture","Ruptures"],["minimum","Sous minimum"],["consommation","Consommation inhabituelle"],["besoin_pm","Besoins PM non couverts"],["rupture_prevue","Rupture prévue < 15 j"],["surstock","Surstock"],["dormant","Dormantes"]];
  const list=rows.filter(a=>!code||a.code===code);
  return <section className="stk-panel">
    <div className="stk-alertSummary">{codes.map(([k,l])=>{const n=rows.filter(a=>a.code===k).length;return <button type="button" key={k} className={"a-"+k+(code===k?" active":"")} onClick={()=>setCode(code===k?"":k)}><strong>{n}</strong><span>{l}</span></button>;})}</div>
    <p className="stk-meta">Les alertes sont calculées sur le stock disponible (physique − réservé), la consommation réelle WO/PM (30 derniers jours comparés à la moyenne des 6 mois précédents) et les kits des PM planifiées.</p>
    {!list.length?<div className="stk-empty"><BellRing/>Aucune alerte.</div>:
    <div className="stk-alertList">{list.map((a,i)=><button type="button" key={i} className={"stk-alert lvl"+a.niveau} onClick={()=>openPiece(a.piece_id)}>
      <AlertTriangle/><div><strong>{a.reference} — {a.designation}</strong><span>{a.label}</span></div>
      <div className="stk-alertNums"><span>Dispo <b>{fmt(a.disponible)}</b></span>{a.stock_min>0&&<span>Min {fmt(a.stock_min)}</span>}</div>
      {a.critique&&<span className="stk-badge bad">Critique</span>}</button>)}</div>}
  </section>;
}

const REPORTS=[["magasin","Stock par magasin"],["categorie","Stock par catégorie"],["equipement","Stock par équipement"],["unite","Stock par unité"],["consommation","Consommation de pièces"],
  ["wo","Consommation WO"],["pm","Consommation PM"],["mouvements","Mouvements de stock"],["critiques","Pièces critiques"],["stock_bas","Stock bas"],["ecarts","Écarts d'inventaire"]];
export function Reports({api}){
  const [type,setType]=useState("magasin"),[du,setDu]=useState(""),[au,setAu]=useState(""),[data,setData]=useState(null),[err,setErr]=useState(""),[loading,setLoading]=useState(false);
  const qs=()=>new URLSearchParams(Object.entries({du,au}).filter(([,v])=>v)).toString();
  useEffect(()=>{setLoading(true);setErr("");api("/api/stock/rapports/"+type+"?"+qs()).then(setData).catch(e=>setErr(e.message)).finally(()=>setLoading(false));},[type,du,au]);
  const periodic=["consommation","wo","pm","mouvements","equipement"].includes(type);
  return <section className="stk-panel stk-report">
    <div className="stk-toolbar wrap noPrint">
      <select value={type} onChange={e=>setType(e.target.value)}>{REPORTS.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select>
      {periodic&&<><input type="date" value={du} onChange={e=>setDu(e.target.value)} aria-label="Du"/><input type="date" value={au} onChange={e=>setAu(e.target.value)} aria-label="Au"/></>}
      <button type="button" className="stk-ghost" onClick={()=>download("/api/stock/rapports/"+type+"?format=xlsx&"+qs(),"Stock_"+type+".xlsx").catch(e=>setErr(e.message))}><FileSpreadsheet/> Excel</button>
      <button type="button" className="stk-ghost" onClick={()=>window.print()}><Printer/> PDF / Imprimer</button>
    </div>
    {err&&<Notice message={{err}}/>}
    {loading||!data?<div className="stk-skel tall"/>:<>
      <h3 className="stk-reportTitle">{data.titre}<small>SOPHAL APEX · {new Date().toLocaleString("fr-FR")} · {data.lignes.length} ligne(s)</small></h3>
      {!data.lignes.length?<div className="stk-empty">Aucune donnée pour ce rapport.</div>:
      <div className="tableWrap stk-table"><table><thead><tr>{data.colonnes.map(c=><th key={c}>{c}</th>)}</tr></thead>
        <tbody>{data.lignes.slice(0,1500).map((r,i)=><tr key={i}>{r.map((c,j)=><td key={j} className={typeof c==="number"?"num":""}>{typeof c==="number"?fmt(c):c}</td>)}</tr>)}</tbody></table></div>}
    </>}
  </section>;
}

export function StockSettings({api,ctx,reloadCtx}){
  const [cat,setCat]=useState(""),[unit,setUnit]=useState({code:"",libelle:""}),[msg,setMsg]=useState(null),[audit,setAudit]=useState(null);
  useEffect(()=>{if(ctx.droits.stock_magasins.edit)api("/api/stock/audit").then(setAudit).catch(()=>{});},[]);
  const auditLimit=useRowLimit(audit);
  const post=async(path,body,ok,method="POST")=>{try{await api(path,{method,body:JSON.stringify(body)});setMsg({ok});reloadCtx();}catch(e){setMsg({err:e.message});}};
  return <section className="stk-panel">
    <Notice message={msg} onClose={()=>setMsg(null)}/>
    <div className="stk-settings">
      {ctx.droits.stock.edit&&<article className="stk-box"><h3><Tags/> Catégories</h3>
        <div className="stk-chips">{ctx.categories.map(c=><span key={c.id} className={"stk-chip"+(c.actif===false?" off":"")}>{c.nom}
          <button type="button" title={c.actif===false?"Réactiver":"Désactiver"} onClick={()=>post("/api/stock/categories/"+c.id,{actif:c.actif===false},c.actif===false?"Catégorie réactivée.":"Catégorie désactivée.","PUT")}>{c.actif===false?"↺":"×"}</button></span>)}</div>
        <form className="stk-inline" onSubmit={e=>{e.preventDefault();if(cat.trim())post("/api/stock/categories",{nom:cat},"Catégorie ajoutée.").then(()=>setCat(""));}}>
          <input value={cat} onChange={e=>setCat(e.target.value)} placeholder="Nouvelle catégorie"/><button type="submit" className="primary"><Plus/> Ajouter</button></form></article>}
      {ctx.droits.stock.edit&&<article className="stk-box"><h3><Ruler/> Unités de mesure</h3>
        <div className="stk-chips">{ctx.unites_mesure.map(u=><span key={u.code} className="stk-chip">{u.libelle}</span>)}</div>
        <form className="stk-inline" onSubmit={e=>{e.preventDefault();if(unit.code.trim())post("/api/stock/unites-mesure",unit,"Unité ajoutée.").then(()=>setUnit({code:"",libelle:""}));}}>
          <input value={unit.code} onChange={e=>setUnit({...unit,code:e.target.value})} placeholder="Code (ex. Rouleau)"/><input value={unit.libelle} onChange={e=>setUnit({...unit,libelle:e.target.value})} placeholder="Libellé"/><button type="submit" className="primary"><Plus/> Ajouter</button></form></article>}
      {ctx.droits.stock_magasins.edit&&<AnalysisSettings api={api} onSaved={t=>setMsg({ok:t})} onError={e=>setMsg({err:e})}/>}
      <article className="stk-box"><h3>Droits du module Stock</h3><p className="stk-meta">Les droits se règlent dans Paramètres › Autorisations, lignes « Stock — … » (par rôle, poste ou personne). Les opérations sur un magasin demandent en plus qu'il soit affecté à une de vos unités (ou que vous en soyez responsable).</p></article>
    </div>
    {audit&&<><h3 className="stk-formTitle"><ScrollText/> Journal des opérations sensibles</h3>
      {!audit.length?<div className="stk-empty">Aucune opération.</div>:<><RowLimitBar state={auditLimit} unit="opération(s)"/><div className={"tableWrap stk-table compact"+(auditLimit.expanded?" rl-scroll":"")}><table><thead><tr><th>Date</th><th>Action</th><th>Objet</th><th>Utilisateur</th></tr></thead>
        <tbody>{auditLimit.visible.map(a=><tr key={a.id}><td className="nowrap">{dateTime(a.cree_le)}</td><td>{a.action.replace(/_/g," ")}</td><td>{a.entite} #{a.entite_id}</td><td>{a.utilisateur_nom}</td></tr>)}</tbody></table></div></>}</>}
  </section>;
}

function AnalysisSettings({api,onSaved,onError}){
  const [d,setD]=useState(null);
  useEffect(()=>{api("/api/stock/analyse").then(x=>setD(x.parametres)).catch(()=>{});},[]);
  if(!d)return null;
  const F=[["horizon_pm_jours","Horizon des besoins PM (jours)"],["reservation_pm_jours","Réserver les kits PM (jours avant)"],["couverture_cible_jours","Couverture cible (jours)"],["jours_dormant","Pièce dormante après (jours sans sortie)"]];
  return <article className="stk-box"><h3><Gauge/> Analyse intelligente</h3>
    <form className="stk-paramGrid" onSubmit={async e=>{e.preventDefault();try{setD(await api("/api/stock/parametres/analyse",{method:"PUT",body:JSON.stringify(d)}));onSaved("Paramètres d'analyse enregistrés.");}catch(x){onError(x.message);}}}>
      {F.map(([k,l])=><label key={k}><span>{l}</span><input type="number" min="0" value={d[k]} onChange={e=>setD({...d,[k]:e.target.value})}/></label>)}
      <button type="submit" className="primary">Enregistrer</button></form></article>;
}
