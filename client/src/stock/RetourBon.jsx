// Retour de pièces : choix du bon de sortie, puis quantité rendue pour chaque pièce du bon.
import {champQuantite,arrondi} from "./uniteMesure.js";
import React,{useEffect,useState} from "react";
import {Search,FileText,Minus,Plus,ChevronRight,ArrowLeftRight,Undo2,Check} from "lucide-react";
import {fmt,dateOnly,matches,Notice} from "./stockShared.jsx";

const reste=l=>arrondi(Number(l.qte_servie)-Number(l.qte_retournee));
const PAR_PAGE=6;
const MOTIFS=["Pièce non utilisée","Quantité en trop","Mauvaise référence"];

function LigneRetour({l,value,onChange}){
  const max=reste(l),q=Number(value)||0,champ=champQuantite(l.unite_mesure,true),tout=q===max;
  const pas=n=>onChange(String(Math.min(max,Math.max(0,arrondi(q+n)))));
  return <li className={"stk-rl"+(q>0?" on":"")}>
    <div className="stk-rlPiece"><strong data-i18n-skip="">{l.reference}</strong><small data-i18n-skip="">{l.designation}</small>
      <span className="stk-rlStock"><span>Stock du magasin</span> <b>{fmt(l.disponible)}{q>0&&<> → {fmt(arrondi(Number(l.disponible)+q))}</>}</b></span></div>
    <dl className="stk-rlQtes"><div><dt>Servie</dt><dd>{fmt(l.qte_servie)}</dd></div><div><dt>Rendue</dt><dd>{fmt(l.qte_retournee)}</dd></div>
      <div className="reste"><dt>Reste</dt><dd>{fmt(max)} <small>{l.unite_mesure}</small></dd></div></dl>
    <div className="stk-rlSaisie">
      <div className="stk-stepper"><button type="button" aria-label="Diminuer" disabled={q<=0} onClick={()=>pas(-1)}><Minus/></button>
        <input type="number" {...champ} max={max} value={value??""} placeholder="0" onFocus={e=>e.target.select()} onChange={e=>onChange(e.target.value)} aria-label={"Quantité "+l.reference}/>
        <button type="button" aria-label="Augmenter" disabled={q>=max} onClick={()=>pas(1)}><Plus/></button></div>
      <button type="button" className={"stk-rlTout"+(tout?" on":"")} aria-pressed={tout} onClick={()=>onChange(tout?"":String(max))}>{tout&&<Check/>}<span>Tout</span></button>
    </div></li>;
}

export function RetourBon({api,pieceId,bon,qtes,onBon,onQtes}){
  const [bons,setBons]=useState(null),[q,setQ]=useState(""),[err,setErr]=useState(""),[nb,setNb]=useState(PAR_PAGE);
  useEffect(()=>{api("/api/stock/bons-retour").then(setBons).catch(e=>{setErr(e.message);setBons([]);});},[]);
  if(bon){
    const lignes=bon.lignes.filter(l=>reste(l)>0),plein=lignes.every(l=>Number(qtes[l.id])===reste(l));
    return <section className="stk-retour">
      <div className="stk-retourTete"><span className="stk-retourIcone"><FileText/></span><div><strong data-i18n-skip="">{bon.numero}</strong><span data-i18n-skip="">{bon.objet}</span>
        <small data-i18n-skip="">{[bon.machine_tag,bon.magasin_code,dateOnly(bon.date_sortie)].filter(Boolean).join(" · ")}</small></div>
        <button type="button" onClick={()=>onBon(null)}><ArrowLeftRight/><span>Changer de bon</span></button></div>
      <div className="stk-retourBarre"><strong>Pièces à retourner</strong>
        {lignes.length>1&&<button type="button" onClick={()=>onQtes(plein?{}:Object.fromEntries(lignes.map(l=>[l.id,String(reste(l))])))}><Undo2/><span>{plein?"Tout effacer":"Tout retourner"}</span></button>}</div>
      <ul className="stk-rlListe">{lignes.map(l=><LigneRetour key={l.id} l={l} value={qtes[l.id]} onChange={v=>onQtes({...qtes,[l.id]:v})}/>)}</ul>
    </section>;
  }
  const list=(bons||[]).filter(b=>matches(q,b.numero,b.objet,b.machine_tag,b.wo,b.demandeur_nom,b.lignes.map(l=>l.reference+" "+l.designation).join(" ")))
    .sort((a,b)=>Number(b.lignes.some(l=>l.piece_id===Number(pieceId)))-Number(a.lignes.some(l=>l.piece_id===Number(pieceId))));
  return <section className="stk-retour">
    <div className="stk-retourBarre"><strong>Choisir le bon de sortie</strong>{bons&&<span className="stk-retourNb">{list.length}</span>}</div>
    {err&&<Notice message={{err}}/>}
    <div className="stk-search"><Search/><input value={q} onChange={e=>{setQ(e.target.value);setNb(PAR_PAGE);}} placeholder="N° de bon, pièce, machine…" aria-label="Chercher un bon de sortie"/></div>
    {!bons?<div className="stk-skel"/>:!list.length?<div className="stk-empty small">{bons.length?"Aucun bon ne correspond.":"Aucun bon de sortie avec des pièces à retourner."}</div>:<>
    <div className="stk-retourBons">{list.slice(0,nb).map(b=><button type="button" key={b.id} onClick={()=>onBon(b)}>
      <span className="stk-rbTete"><strong data-i18n-skip="">{b.numero}</strong><small>{dateOnly(b.date_sortie)}</small><ChevronRight/></span>
      <span className="stk-rbObjet" data-i18n-skip="">{[b.objet,b.machine_tag].filter(Boolean).join(" · ")}</span>
      <span className="stk-rbPieces">{b.lignes.filter(l=>reste(l)>0).map(l=><span key={l.id} className="stk-rbPiece"><span data-i18n-skip=""><b>{l.reference}</b> {l.designation}</span><em>{fmt(reste(l))} <small>{l.unite_mesure}</small></em></span>)}</span></button>)}</div>
    {list.length>nb&&<button type="button" className="stk-retourPlus" onClick={()=>setNb(nb+PAR_PAGE)}>Afficher plus de bons</button>}</>}
  </section>;
}
// Motifs courants en un appui : le texte affiché (français ou anglais) est repris dans le champ Motif, qui reste modifiable.
export function MotifsRetour({onPick}){
  return <div className="stk-motifs" role="group" aria-label="Motifs courants">{MOTIFS.map(m=><button type="button" key={m} onClick={e=>onPick(e.currentTarget.textContent)}>{m}</button>)}</div>;
}
export function OrigineRetour({libre,onChange}){
  return <div className="stk-origine" role="radiogroup" aria-label="Origine du retour">{[[false,"Avec un bon de sortie"],[true,"Sans bon de sortie"]].map(([v,t])=>
    <button type="button" role="radio" key={t} aria-checked={libre===v} className={libre===v?"on":""} onClick={()=>onChange(v)}>{t}</button>)}</div>;
}
