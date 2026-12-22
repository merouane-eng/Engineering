// Commandes d'achat (CA) : section facultative du formulaire pièce et liste sur la fiche pièce.
import React,{useEffect,useState} from "react";
import {ShoppingCart} from "lucide-react";
import {fmt,money,dateOnly} from "./stockShared.jsx";

export const CA_STATUTS=["Brouillon","Envoyée","Reçue partiellement","Reçue","Annulée"];
const TONE={"Brouillon":"muted","Envoyée":"info","Reçue partiellement":"warn","Reçue":"ok","Annulée":"bad"};
const today=()=>new Date().toISOString().slice(0,10);
export const caVide=()=>({on:false,numero:"",quantite:"",date_commande:today(),date_livraison_prevue:"",statut:"Brouillon",prix_unitaire:"",devise:"DZD",notes:""});

// Section du formulaire : case « Créer une commande d'achat » puis les champs de la CA.
export function CaSection({api,ctx,value:v,onChange,piece}){
  const [suivant,setSuivant]=useState("");
  const set=(k,x)=>onChange({...v,[k]:x});
  const canPrice=Boolean(ctx.droits.stock_couts?.edit);
  useEffect(()=>{if(v.on&&!suivant)api("/api/stock/commandes-achat/numero-suivant").then(r=>setSuivant(r.numero)).catch(()=>setSuivant(""));},[v.on]);
  // Délai du fournisseur ou de la pièce : livraison prévue proposée automatiquement.
  const delai=Number(piece.delai_appro_jours);
  const prevue=v.date_commande&&delai>0?new Date(new Date(v.date_commande).getTime()+delai*864e5).toISOString().slice(0,10):"";
  const fourn=piece.fournisseur||(ctx.fournisseurs||[]).find(f=>f.id===Number(piece.fournisseur_id))?.nom||"";
  return <div className={"stk-caBox"+(v.on?" on":"")}>
    <label className="stk-caToggle"><input type="checkbox" checked={v.on} onChange={e=>onChange({...v,on:e.target.checked,devise:e.target.checked&&piece.devise&&piece.devise!=="DZD"?piece.devise:v.devise})}/>
      <ShoppingCart/><span><strong>Créer une commande d'achat (CA)</strong><small>Facultatif : la CA est enregistrée avec la pièce et visible sur sa fiche.</small></span></label>
    {v.on&&<div className="stk-form">
      <label className="stk-field"><span>N° de CA</span><input value={v.numero} onChange={e=>set("numero",e.target.value.toUpperCase())} maxLength={40} placeholder={suivant||"Automatique"}/>
        <small className="stk-hint">Laisser vide pour le numéro automatique{suivant?" ("+suivant+")":""}.</small></label>
      <label className="stk-field"><span>Quantité commandée *</span><input type="number" min="0" step="any" inputMode="decimal" value={v.quantite} onChange={e=>set("quantite",e.target.value)} required/>
        <small className="stk-hint">En {piece.unite||"Pièce"}.</small></label>
      <label className="stk-field"><span>Fournisseur</span><input value={fourn||"—"} disabled/>
        <small className="stk-hint">{fourn?"Celui choisi plus haut pour la pièce.":"Choisissez un fournisseur plus haut (facultatif)."}</small></label>
      <label className="stk-field"><span>Statut</span><select value={v.statut} onChange={e=>set("statut",e.target.value)}>{CA_STATUTS.filter(s=>s!=="Reçue partiellement"&&s!=="Annulée").map(s=><option key={s}>{s}</option>)}</select></label>
      <label className="stk-field"><span>Date de commande</span><input type="date" value={v.date_commande} onChange={e=>set("date_commande",e.target.value)}/></label>
      <label className="stk-field"><span>Livraison prévue</span><input type="date" value={v.date_livraison_prevue} min={v.date_commande||undefined} onChange={e=>set("date_livraison_prevue",e.target.value)}/>
        {prevue&&!v.date_livraison_prevue&&<button type="button" className="stk-linkBtn" onClick={()=>set("date_livraison_prevue",prevue)}>Proposer le {dateOnly(prevue)} (délai {delai} j)</button>}</label>
      {canPrice&&<label className="stk-field"><span>Prix unitaire ({v.devise})</span><div className="stk-inline">
        <input type="number" min="0" step="any" inputMode="decimal" value={v.prix_unitaire} onChange={e=>set("prix_unitaire",e.target.value)}/>
        <select value={v.devise} onChange={e=>set("devise",e.target.value)} aria-label="Devise">{["DZD","USD","EUR"].map(x=><option key={x}>{x}</option>)}</select></div></label>}
      <label className="stk-field full"><span>Notes</span><textarea rows={2} value={v.notes} onChange={e=>set("notes",e.target.value)} maxLength={1000} placeholder="Conditions, référence du devis, contact…"/></label>
    </div>}
  </div>;
}
export const caPayload=(v,piece)=>({numero:v.numero||undefined,piece_id:piece.id,fournisseur_id:piece.fournisseur_id||null,fournisseur:piece.fournisseur||null,
  magasin_id:piece.magasin_id||null,quantite:v.quantite,date_commande:v.date_commande,date_livraison_prevue:v.date_livraison_prevue||null,statut:v.statut,
  prix_unitaire:v.prix_unitaire===""?null:v.prix_unitaire,devise:v.devise,notes:v.notes});

// Fiche pièce : commandes d'achat de la pièce, statut modifiable par ceux qui peuvent modifier le stock.
export function CaList({api,ctx,pieceId}){
  const [rows,setRows]=useState(null),[err,setErr]=useState("");
  const canEdit=Boolean(ctx.droits.stock?.edit);
  const load=()=>api("/api/stock/commandes-achat?piece_id="+pieceId).then(setRows).catch(e=>{setRows([]);setErr(e.message);});
  useEffect(()=>{load();},[pieceId]);
  const change=async(r,statut)=>{try{const out=await api("/api/stock/commandes-achat/"+r.id+"/statut",{method:"PUT",body:JSON.stringify({statut})});setRows(x=>x.map(y=>y.id===r.id?out:y));}catch(e){setErr(e.message);}};
  if(!rows)return <p className="stk-meta">Chargement des commandes d'achat…</p>;
  return <div className="stk-caList">
    {err&&<p className="stk-meta">{err}</p>}
    {!rows.length?<p className="stk-meta">Aucune commande d'achat pour cette pièce.</p>:
    <ul>{rows.map(r=><li key={r.id}>
      <div className="m"><strong>{r.numero}</strong><small>{[r.fournisseur,"commandée le "+dateOnly(r.date_commande),r.date_livraison_prevue&&"livraison prévue "+dateOnly(r.date_livraison_prevue)].filter(Boolean).join(" · ")}</small>{r.notes&&<small>{r.notes}</small>}</div>
      <div className="q"><b>{fmt(r.quantite)}</b>{r.prix_unitaire!=null&&r.prix_unitaire!==undefined&&<small>{r.devise==="DZD"?money(r.prix_unitaire):fmt(r.prix_unitaire)+" "+r.devise} / u</small>}</div>
      {canEdit?<select className={"stk-caStatus "+TONE[r.statut]} value={r.statut} onChange={e=>change(r,e.target.value)} aria-label={"Statut de "+r.numero}>{CA_STATUTS.map(s=><option key={s}>{s}</option>)}</select>
        :<span className={"stk-badge "+TONE[r.statut]}>{r.statut}</span>}
    </li>)}</ul>}
  </div>;
}
