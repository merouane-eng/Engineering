// Demande de pièces du stock intégrée à un formulaire (Saisie panne) : recherche, pièces compatibles en premier,
// disponibilité en direct, et selon les droits : demande au responsable, réservation immédiate ou sortie directe.
import React,{useEffect,useMemo,useState} from "react";
import {Search,Plus,Trash2,Boxes,Send,Lock,PackageMinus,Star} from "lucide-react";
import "./stock.css";
import {fmt,matches} from "./stockShared.jsx";

const MODES=[["demande","Demander",Send,"Bon de sortie : approbation du superviseur, shift leader ou manager, puis sortie par le magasinier."],
  ["reserver","Réserver",Lock,"Les pièces disponibles sont réservées pour ce WO dès l'enregistrement."],
  ["sortie","Sortir du stock",PackageMinus,"Les pièces disponibles sont déduites du stock dès l'enregistrement."]];

export default function StockRequestPicker({api,machine,value,onChange}){
  const [ctx,setCtx]=useState(null),[pieces,setPieces]=useState([]),[compat,setCompat]=useState([]),[q,setQ]=useState(""),[err,setErr]=useState(""),[open,setOpen]=useState(false);
  useEffect(()=>{Promise.all([api("/api/stock/context"),api("/api/stock/pieces")]).then(([c,p])=>{setCtx(c);setPieces(p.filter(x=>x.actif!==false));}).catch(e=>setErr(e.message));},[]);
  useEffect(()=>{if(machine)api("/api/stock/machine/"+encodeURIComponent(machine)).then(setCompat).catch(()=>setCompat([]));else setCompat([]);},[machine]);
  const compatIds=useMemo(()=>new Set(compat.map(p=>p.id)),[compat]);
  const v=value||{mode:"demande",priorite:"Normale",lignes:[]};
  const set=patch=>onChange({...v,...patch});
  if(err)return <p className="stk-meta">Stock indisponible : {err}</p>;
  if(!ctx)return <div className="stk-skel" style={{height:70}}/>;
  if(!ctx.droits.stock.create)return <p className="stk-meta">Votre compte ne permet pas de demander des pièces du stock.</p>;
  const modes=MODES.filter(([m])=>m==="demande"||(m==="reserver"&&ctx.droits.stock_mouvements.edit)||(m==="sortie"&&ctx.droits.stock_mouvements.edit&&ctx.droits.stock_mouvements.create));
  const chosen=new Set(v.lignes.map(l=>String(l.piece_id)));
  const results=pieces.filter(p=>!chosen.has(String(p.id))&&(q.trim()?matches(q,p.reference,p.designation,p.fabricant,p.ref_fabricant,p.categorie):compatIds.has(p.id)))
    .sort((a,b)=>Number(compatIds.has(b.id))-Number(compatIds.has(a.id))||Number(b.disponible>0)-Number(a.disponible>0)||a.reference.localeCompare(b.reference)).slice(0,8);
  const add=p=>{set({lignes:[...v.lignes,{piece_id:p.id,quantite:1}]});setQ("");};
  const pm=new Map(pieces.map(p=>[p.id,p]));
  const mode=MODES.find(m=>m[0]===v.mode)||MODES[0];
  return <div className="stk stk-reqPicker">
    {!pieces.length?<p className="stk-meta">Le catalogue du stock est vide : ajoutez des pièces dans le module Stock.</p>:<>
    <div className="stk-finder"><Search/><input value={q} onFocus={()=>setOpen(true)} onBlur={()=>setTimeout(()=>setOpen(false),150)} onChange={e=>setQ(e.target.value)}
      placeholder={machine?"Rechercher une pièce (compatibles avec "+machine+" en premier)…":"Rechercher une pièce du stock…"} aria-label="Rechercher une pièce du stock"/>
      {open&&results.length>0&&<div className="stk-finderList" role="listbox">{results.map(p=><button key={p.id} type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>add(p)}>
        <span>{compatIds.has(p.id)&&<Star className="stk-star"/>}<strong>{p.reference}</strong> {p.designation}<small>{p.categorie}{compatIds.has(p.id)?" · compatible "+machine:""}</small></span>
        <b className={p.disponible>0?"pos":"neg"}>{p.disponible>0?"dispo "+fmt(p.disponible):"rupture"}</b></button>)}</div>}</div>
    {!q&&compat.length>0&&v.lignes.length===0&&<div className="stk-suggest"><span>Compatibles avec {machine} :</span>{compat.slice(0,8).map(p=><button key={p.id} type="button" className={"stk-chip"+(p.disponible>0?"":" off")} onClick={()=>add(p)}><Plus/>{p.reference} · {fmt(p.disponible)}</button>)}</div>}
    {v.lignes.length>0&&<div className="stk-reqLines">{v.lignes.map((l,i)=>{const p=pm.get(Number(l.piece_id))||{};const short=Number(l.quantite)>Number(p.disponible||0);
      return <div className="stk-reqLine" key={l.piece_id}>
        <div><strong>{p.reference}</strong><small>{p.designation}</small></div>
        <span className={"stk-badge "+(Number(p.disponible)<=0?"bad":short?"warn":"ok")}>{Number(p.disponible)<=0?"Rupture":"Dispo "+fmt(p.disponible)}</span>
        <input type="number" min="0.01" step="any" value={l.quantite} onChange={e=>set({lignes:v.lignes.map((x,j)=>j===i?{...x,quantite:e.target.value}:x)})} aria-label={"Quantité "+p.reference}/>
        <span className="stk-meta">{p.unite}</span>
        <button type="button" className="stk-icon" aria-label={"Retirer "+p.reference} onClick={()=>set({lignes:v.lignes.filter((_,j)=>j!==i)})}><Trash2/></button></div>;})}</div>}
    {v.lignes.length>0&&<div className="stk-reqOptions">
      {modes.length>1&&<div className="stk-seg" role="radiogroup" aria-label="Traitement de la demande">{modes.map(([m,l,Icon])=><button key={m} type="button" role="radio" aria-checked={v.mode===m} className={v.mode===m?"active":""} onClick={()=>set({mode:m})}><Icon/>{l}</button>)}</div>}
      <label className="stk-inlineField">Priorité<select value={v.priorite} onChange={e=>set({priorite:e.target.value})}><option>Urgente</option><option>Normale</option><option>Basse</option></select></label>
      <p className="stk-meta">{mode[3]} Si le stock est insuffisant, seule la partie disponible est réservée ou sortie. Les pièces sorties s'ajoutent à l'historique de la machine.</p>
    </div>}
    </>}
    <span className="stk-meta stk-reqFoot"><Boxes/> La demande est créée avec le WO et arrive dans Stock › Demandes de pièces.</span>
  </div>;
}
