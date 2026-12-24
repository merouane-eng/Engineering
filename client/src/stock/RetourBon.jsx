// Retour de pièces : choix du bon de sortie, puis quantité rendue pour chaque pièce du bon.
import {champQuantite,arrondi} from "./uniteMesure.js";
import React,{useEffect,useState} from "react";
import {Search,FileText} from "lucide-react";
import {fmt,dateOnly,matches,Notice} from "./stockShared.jsx";

const reste=l=>arrondi(Number(l.qte_servie)-Number(l.qte_retournee));

export function RetourBon({api,pieceId,bon,qtes,onBon,onQtes}){
  const [bons,setBons]=useState(null),[q,setQ]=useState(""),[err,setErr]=useState("");
  useEffect(()=>{api("/api/stock/bons-retour").then(setBons).catch(e=>{setErr(e.message);setBons([]);});},[]);
  if(bon){
    const lignes=bon.lignes.filter(l=>reste(l)>0);
    return <div className="stk-retour">
      <div className="stk-retourTete"><FileText/><div><strong data-i18n-skip="">{bon.numero}</strong><small data-i18n-skip="">{[bon.objet,bon.machine_tag,bon.magasin_code,dateOnly(bon.date_sortie)].filter(Boolean).join(" · ")}</small></div>
        <button type="button" className="stk-ghost" onClick={()=>onBon(null)}>Changer de bon</button></div>
      <ul className="stk-retourLignes">{lignes.map(l=><li key={l.id}>
        <div><strong data-i18n-skip="">{l.reference}</strong><small data-i18n-skip="">{l.designation}</small>
          <span className="stk-retourQte"><span>Servie</span> <b>{fmt(l.qte_servie)}</b> · <span>Déjà retournée</span> <b>{fmt(l.qte_retournee)}</b></span></div>
        <label><span>À retourner</span><input type="number" {...champQuantite(l.unite_mesure,true)} max={reste(l)} value={qtes[l.id]??""} placeholder="0" onChange={e=>onQtes({...qtes,[l.id]:e.target.value})}/></label></li>)}</ul>
    </div>;
  }
  const list=(bons||[]).filter(b=>matches(q,b.numero,b.objet,b.machine_tag,b.wo,b.demandeur_nom,b.lignes.map(l=>l.reference+" "+l.designation).join(" ")))
    .sort((a,b)=>Number(b.lignes.some(l=>l.piece_id===Number(pieceId)))-Number(a.lignes.some(l=>l.piece_id===Number(pieceId))));
  return <div className="stk-retour">
    <strong className="stk-retourTitre">Choisir le bon de sortie</strong>
    {err&&<Notice message={{err}}/>}
    <div className="stk-search"><Search/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="N° de bon, pièce, machine…" aria-label="Chercher un bon de sortie"/></div>
    {!bons?<div className="stk-skel"/>:!list.length?<div className="stk-empty small">{bons.length?"Aucun bon ne correspond.":"Aucun bon de sortie avec des pièces à retourner."}</div>:
    <div className="stk-retourBons">{list.map(b=><button type="button" key={b.id} onClick={()=>onBon(b)}>
      <span className="stk-retourNum"><strong data-i18n-skip="">{b.numero}</strong><small>{dateOnly(b.date_sortie)}</small></span>
      <small data-i18n-skip="">{[b.objet,b.machine_tag].filter(Boolean).join(" · ")}</small>
      <span className="stk-retourPieces">{b.lignes.filter(l=>reste(l)>0).map(l=><span key={l.id} className="stk-chip" data-i18n-skip="">{l.reference} · {l.designation} × {fmt(reste(l))}</span>)}</span></button>)}</div>}
  </div>;
}
