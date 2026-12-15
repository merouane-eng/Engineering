// Pièces du stock d'un work order, ouvert depuis la Liste des pannes : demandes, réservations, sorties et mouvements.
import React,{useEffect,useState} from "react";
import {X,Boxes,Lock,PackageMinus,Undo2} from "lucide-react";
import "./stock.css";
import {fmt,dateTime,Notice} from "./stockShared.jsx";
import {Requests} from "./StockOps.jsx";

export default function WoStockPanel({api,panne,onClose}){
  const [ctx,setCtx]=useState(null),[pieces,setPieces]=useState([]),[wo,setWo]=useState(null),[err,setErr]=useState(""),[key,setKey]=useState(0);
  useEffect(()=>{Promise.all([api("/api/stock/context"),api("/api/stock/pieces")]).then(([c,p])=>{setCtx(c);setPieces(p);}).catch(e=>setErr(e.message));},[]);
  useEffect(()=>{api("/api/stock/wo/"+panne.id).then(setWo).catch(e=>setErr(e.message));},[key]);
  const pm=new Map(pieces.map(p=>[p.id,p]));
  const moves=(wo?.mouvements||[]).filter(m=>m.type!=="RESERVATION"&&m.type!=="LIBERATION"||Number(m.variation_reservee));
  const sorti=(wo?.mouvements||[]).filter(m=>m.type==="CONSO_WO").reduce((a,m)=>a+Math.abs(Number(m.quantite||0)),0);
  const reserve=(wo?.demandes||[]).flatMap(d=>d.lignes).reduce((a,l)=>a+Number(l.qte_reservee||0),0);
  return <div className="stk stk-portal"><div className="modalBack" role="dialog" aria-modal="true" aria-label={"Pièces du stock — WO "+(panne.wo||panne.id)}>
    <div className="modal stk-modal wide">
      <div className="modalHead"><h3><Boxes/> Pièces du stock — WO {panne.wo||panne.id}</h3><button type="button" className="iconButton" aria-label="Fermer" onClick={onClose}><X/></button></div>
      <div className="stk-modalBody">
        {err&&<Notice message={{err}}/>}
        <div className="stk-woHead"><div><strong>{panne.machine}</strong><small>{String(panne.probleme||"").slice(0,140)}</small></div>
          <div className="stk-woStats"><span><Lock/> Réservé <b>{fmt(reserve)}</b></span><span><PackageMinus/> Sorti <b>{fmt(sorti)}</b></span><span>Demandes <b>{wo?.demandes.length??"—"}</b></span></div></div>
        {wo?.panne?.cloture&&<p className="stk-meta">WO clôturé : les quantités réservées non sorties ont été libérées automatiquement.</p>}
        {wo?.bons?.length>0&&<><h4 className="stk-formTitle">Demandes de pièces (bons de sortie)</h4>
          <div className="tableWrap stk-table compact"><table><thead><tr><th>Bon</th><th>Statut</th><th>Pièces</th><th>Demandeur</th><th>Magasin</th></tr></thead>
            <tbody>{wo.bons.map(b=><tr key={b.id}><td className="nowrap"><strong>{b.numero}</strong><small>{dateTime(b.cree_le)}</small></td><td><span className={"stk-badge "+({"En attente":"warn","Approuvée":"info","Servie":"ok","Refusée":"bad"}[b.statut]||"muted")}>{b.statut}</span></td>
              <td>{b.lignes.map(l=><span key={l.id} className="stk-chip">{l.reference} × {fmt(l.qte_servie||l.qte_approuvee||l.qte_demandee)}</span>)}</td><td>{b.demandeur_nom}</td><td>{b.magasin_code}</td></tr>)}</tbody></table></div>
          <p className="stk-meta">L'approbation et la sortie se font dans Stock › Demandes de pièces.</p></>}
        {!ctx?<div className="stk-skel"/>:<Requests api={api} ctx={ctx} pieces={pieces} panneId={panne.id} locked={wo?.panne?.cloture} openPiece={()=>{}} onChange={()=>setKey(k=>k+1)}/>}
        {moves.length>0&&<><h4 className="stk-formTitle">Mouvements de stock du WO</h4>
          <div className="tableWrap stk-table compact"><table><thead><tr><th>Date</th><th>Type</th><th>Pièce</th><th className="num">Quantité</th><th>Utilisateur</th></tr></thead>
            <tbody>{moves.map(m=>{const r=m.type==="RESERVATION"||m.type==="LIBERATION";const q=r?Number(m.variation_reservee):Number(m.quantite);return <tr key={m.id}><td className="nowrap">{dateTime(m.cree_le)}</td>
              <td><span className={"stk-type t-"+m.type}>{ctx?.types?.[m.type]||m.type}</span></td><td>{pm.get(m.piece_id)?.reference||m.piece_id}<small>{pm.get(m.piece_id)?.designation}</small></td>
              <td className={"num strong "+(q>0?"pos":q<0?"neg":"")}>{q>0?"+":""}{fmt(q)}{r&&<small>réservé</small>}</td><td>{m.utilisateur_nom}</td></tr>;})}</tbody></table></div></>}
        <p className="stk-meta"><Undo2/> Le WO n'est jamais clôturé par le stock. À sa clôture, ce qui reste réservé retourne au disponible. Les pièces sorties s'ajoutent à l'historique de la machine.</p>
      </div>
    </div>
  </div></div>;
}
