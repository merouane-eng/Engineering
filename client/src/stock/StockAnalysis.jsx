// Analyse & réapprovisionnement : couverture, date de rupture estimée, classes ABC, seuils suggérés.
import React,{useEffect,useState} from "react";
import {Search,Wand2,RotateCcw,FileSpreadsheet} from "lucide-react";
import {fmt,dateOnly,matches,Notice} from "./stockShared.jsx";
import {SANTE} from "./StockDashboard.jsx";
import {useRowLimit,RowLimitBar} from "../table/RowLimit.jsx";

export function StockAnalysis({api,ctx,openPiece,reloadPieces}){
  const [x,setX]=useState(null),[err,setErr]=useState(""),[msg,setMsg]=useState(null),[q,setQ]=useState(""),[sante,setSante]=useState(""),[classe,setClasse]=useState(""),[only,setOnly]=useState("");
  const load=()=>api("/api/stock/analyse").then(setX).catch(e=>setErr(e.message));
  useEffect(()=>{load();},[]);
  const list=(x?.pieces||[]).filter(r=>matches(q,r.reference,r.designation,r.categorie)&&(!sante||r.sante===sante)&&(!classe||r.classe===classe)
    &&(only!=="reappro"||r.a_reapprovisionner>0)&&(only!=="seuils"||(r.min_suggere!=null&&r.min_suggere!==r.stock_min)));
  const lim=useRowLimit(list);
  if(err)return <Notice message={{err}}/>;
  if(!x)return <div className="stk-skel tall"/>;
  const apply=async r=>{try{await api("/api/stock/pieces/"+r.piece_id+"/seuils",{method:"POST",body:JSON.stringify({stock_min:r.min_suggere})});
    setMsg({ok:"Stock minimum de "+r.reference+" mis à jour : "+r.min_suggere+"."});load();reloadPieces?.();}catch(e){setMsg({err:e.message});}};
  const exportCsv=()=>{
    const head=["Référence","Désignation","Catégorie","Classe","Santé","Physique","Réservé","Disponible","Besoins PM","Conso 90 j","Conso/jour","Couverture (j)","Rupture estimée","Stock minimum","Min suggéré","À réapprovisionner"];
    const rows=list.map(r=>[r.reference,r.designation,r.categorie,r.classe,SANTE[r.sante][0],r.physique,r.reservee,r.disponible,r.besoins_pm,r.conso_90j,r.conso_jour,r.couverture_jours??"",r.date_rupture||"",r.stock_min,r.min_suggere??"",r.a_reapprovisionner]);
    const csv="﻿"+[head,...rows].map(l=>l.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(";")).join("\n");
    const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));a.download="Analyse_stock_"+new Date().toISOString().slice(0,10)+".csv";a.click();};
  return <section className="stk-panel">
    <div className="stk-toolbar wrap">
      <div className="stk-search"><Search/><input placeholder="Référence, désignation, catégorie…" value={q} onChange={e=>setQ(e.target.value)}/></div>
      <select value={sante} onChange={e=>setSante(e.target.value)}><option value="">Toutes les santés</option>{Object.entries(SANTE).map(([k,[l]])=><option key={k} value={k}>{l} ({x.synthese.sante[k]})</option>)}</select>
      <select value={classe} onChange={e=>setClasse(e.target.value)}><option value="">Classe de consommation</option>{["A","B","C","—"].map(c=><option key={c} value={c}>{c==="—"?"Sans consommation":"Classe "+c}</option>)}</select>
      <select value={only} onChange={e=>setOnly(e.target.value)}><option value="">Toutes les pièces</option><option value="reappro">À réapprovisionner</option><option value="seuils">Minimum à revoir</option></select>
      <button type="button" className="stk-ghost" onClick={()=>{setQ("");setSante("");setClasse("");setOnly("");}}><RotateCcw/> Effacer</button>
      <button type="button" className="stk-ghost" onClick={exportCsv}><FileSpreadsheet/> Export</button>
    </div>
    <Notice message={msg} onClose={()=>setMsg(null)}/>
    {!list.length?<div className="stk-empty">Aucune pièce pour ces filtres.</div>:
    <><RowLimitBar state={lim} unit="pièce(s)"/><div className={"tableWrap stk-table"+(lim.expanded?" rl-scroll":"")}><table><thead><tr><th>Pièce</th><th>Santé</th><th title="Classe ABC de consommation sur 12 mois (A = 80 % des sorties). À ne pas confondre avec la criticité.">Classe conso.</th><th className="num">Disponible</th><th className="num">Besoins PM</th><th className="num">Conso 90 j</th><th className="num">Couverture</th><th>Rupture estimée</th><th className="num">Minimum</th><th className="num">Min suggéré</th><th className="num">À réappro.</th><th/></tr></thead>
      <tbody>{lim.visible.map(r=><tr key={r.piece_id} className={r.sante==="rupture"||r.sante==="critique"?"stk-rowOut":r.sante==="attention"?"stk-rowLow":""}>
        <td><button type="button" className="stk-link" onClick={()=>openPiece(r.piece_id)}>{r.reference}</button><small>{r.designation}</small></td>
        <td><span className={"stk-badge "+SANTE[r.sante][1]}>{SANTE[r.sante][0]}</span></td><td><span className={"stk-abcTag c"+r.classe}>{r.classe}</span></td>
        <td className="num strong">{fmt(r.disponible)}<small>{r.unite}</small></td><td className="num">{r.besoins_pm?fmt(r.besoins_pm):"—"}</td><td className="num">{fmt(r.conso_90j)}</td>
        <td className="num">{r.couverture_jours==null?"—":<span className={"stk-cov "+(r.couverture_jours<15?"bad":r.couverture_jours<45?"warn":"ok")}>{r.couverture_jours} j</span>}</td>
        <td>{r.date_rupture?dateOnly(r.date_rupture):"—"}</td><td className="num">{fmt(r.stock_min)}</td>
        <td className="num">{r.min_suggere==null?<small>historique insuffisant</small>:fmt(r.min_suggere)}</td>
        <td className="num strong">{r.a_reapprovisionner?"+"+fmt(r.a_reapprovisionner):"—"}</td>
        <td>{ctx.droits.stock.edit&&r.min_suggere!=null&&r.min_suggere!==r.stock_min&&<button type="button" className="stk-mini" title="Appliquer le minimum suggéré" onClick={()=>apply(r)}><Wand2/> Appliquer</button>}</td>
      </tr>)}</tbody></table></div></>}
    <p className="stk-meta">Minimum suggéré : 30 jours de consommation (au moins 1 pour une pièce critique). Ils sont proposés à partir de 2 consommations sur 12 mois. La quantité à réapprovisionner ramène la pièce au niveau cible en tenant compte des besoins PM.</p>
  </section>;
}
