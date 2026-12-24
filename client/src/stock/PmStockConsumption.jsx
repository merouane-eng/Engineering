// Consommation réelle de pièces du stock lors de la réalisation d'une PM.
// Si un kit est défini (ou réservé) pour la PM, il peut être repris en un clic ; seule la quantité réellement utilisée est déduite,
// et la réservation éventuelle est libérée dans la même opération.
import {champQuantite} from "./uniteMesure.js";
import React,{useEffect,useRef,useState} from "react";
import {Plus,Trash2,Boxes,Lock,Wand2} from "lucide-react";
import {fmt} from "./stockShared.jsx";

export default function PmStockConsumption({api,pmId,machine,value,onChange}){
  const auto=useRef(false);
  const [open,setOpen]=useState(true),[ctx,setCtx]=useState(null),[pieces,setPieces]=useState([]),[compat,setCompat]=useState([]),[stock,setStock]=useState({}),[err,setErr]=useState(""),[pmInfo,setPmInfo]=useState(null);
  useEffect(()=>{if(pmId)api("/api/stock/pm/"+pmId).then(x=>{setPmInfo(x);if(x.reservation||x.kit.length)setOpen(true);}).catch(()=>{});},[pmId]);
  useEffect(()=>{if(!open||ctx)return;
    Promise.all([api("/api/stock/context"),api("/api/stock/pieces"),machine?api("/api/stock/machine/"+encodeURIComponent(machine)).catch(()=>[]):[]])
      .then(([c,p,m])=>{setCtx(c);setPieces(p.filter(x=>x.actif!==false));setCompat(m);}).catch(e=>setErr(e.message));},[open]);
  const loadStock=id=>{if(!id||stock[id])return;api("/api/stock/pieces/"+id).then(p=>setStock(s=>({...s,[id]:p.stock}))).catch(()=>{});};
  useEffect(()=>{value.forEach(l=>loadStock(l.piece_id));},[value]);
  const set=(i,patch)=>onChange(value.map((l,j)=>j===i?{...l,...patch}:l));
  const res=pmInfo?.reservation,kit=pmInfo?.kit||[];
  // Reprise du kit : magasin de la réservation, sinon le magasin de ses unités le mieux fourni.
  const takeKit=async()=>{
    const lines=res?res.lignes.map(l=>({piece_id:String(l.piece_id),magasin_id:l.magasin_id?String(l.magasin_id):"",quantite:l.qte_demandee})):
      await Promise.all(kit.map(async k=>{const p=await api("/api/stock/pieces/"+k.piece_id).catch(()=>({stock:[]}));setStock(s=>({...s,[k.piece_id]:p.stock}));
        const best=(p.stock||[]).filter(s=>ctx?.mes_magasins.includes(s.magasin_id)&&s.disponible>0).sort((a,b)=>b.disponible-a.disponible)[0];
        return {piece_id:String(k.piece_id),magasin_id:best?String(best.magasin_id):"",quantite:k.quantite};}));
    onChange(lines);
  };
  // Le kit (réservé ou prévu) est repris automatiquement à l'ouverture de la réalisation.
  useEffect(()=>{if(auto.current||!ctx||!pmInfo||value.length)return;if(pmInfo.reservation||(pmInfo.kit.length&&ctx.droits?.stock_mouvements?.create)){auto.current=true;takeKit();}},[ctx,pmInfo]);
  if(!open)return <button type="button" className="stk-ghost" onClick={()=>setOpen(true)}><Boxes/> Déduire des pièces du stock</button>;
  const compatIds=new Set(compat.map(p=>p.id));
  const reservedFor=(pid,mid)=>res?.lignes.filter(l=>String(l.piece_id)===String(pid)&&String(l.magasin_id)===String(mid)).reduce((a,l)=>a+Number(l.qte_reservee||0),0)||0;
  const free=ctx?.droits?.stock_mouvements?.create;
  const reservedIds=new Set((res?.lignes||[]).map(l=>l.piece_id));
  const sorted=[...pieces].filter(p=>free||reservedIds.has(p.id)).sort((a,b)=>Number(compatIds.has(b.id))-Number(compatIds.has(a.id))||a.reference.localeCompare(b.reference));
  return <div className="stk-pmConso">
    <span className="pmPartsTitle"><Boxes/> Pièces du stock utilisées</span>
    {(res||kit.length>0)&&<div className="stk-kitBanner">{res?<Lock/>:<Boxes/>}<span>{res?<>Kit réservé ({res.numero}) : {res.lignes.length} pièce(s). Les quantités non utilisées retournent au disponible.</>
      :<>Kit prévu pour cette PM : {kit.map(k=>k.reference+" × "+fmt(k.quantite)).join(", ")}</>}</span>
      {ctx&&<button type="button" className="stk-mini" onClick={takeKit}><Wand2/> Reprendre le kit</button>}</div>}
    <small className="stk-meta">Seules les quantités réellement utilisées sont déduites du magasin choisi, et ajoutées à l'historique des pièces de la machine.</small>
    {err&&<div className="formError">{err}</div>}
    {!ctx?<div className="stk-meta">Chargement du stock…</div>:<>
      {value.map((l,i)=>{const rows=(stock[l.piece_id]||[]).filter(s=>ctx.mes_magasins.includes(s.magasin_id));return <div className="stk-line" key={i}>
        <select value={l.piece_id||""} onChange={e=>{set(i,{piece_id:e.target.value,magasin_id:""});loadStock(e.target.value);}} required>
          <option value="">Choisir une pièce…</option>{sorted.map(p=><option key={p.id} value={p.id}>{compatIds.has(p.id)?"★ ":""}{p.reference} — {p.designation}</option>)}</select>
        <select value={l.magasin_id||""} onChange={e=>set(i,{magasin_id:e.target.value})} required><option value="">Magasin…</option>
          {rows.map(s=>{const d=s.disponible+reservedFor(l.piece_id,s.magasin_id);return <option key={s.magasin_id} value={s.magasin_id} disabled={d<=0}>{s.code} · dispo {fmt(d)}</option>;})}</select>
        <input type="number" {...champQuantite(pieces.find(p=>String(p.id)===String(l.piece_id))?.unite)} value={l.quantite||""} onChange={e=>set(i,{quantite:e.target.value})} aria-label="Quantité consommée" required/>
        <button type="button" className="stk-icon" aria-label="Retirer" onClick={()=>onChange(value.filter((_,j)=>j!==i))}><Trash2/></button></div>;})}
      {compat.length>0&&<small className="stk-meta">★ pièce compatible avec {machine}</small>}
      {!free&&!res&&<p className="stk-meta">Seul un responsable peut déduire des pièces du stock ici. Faites plutôt une demande de pièces.</p>}
      {(free||res)&&<button type="button" className="stk-ghost" onClick={()=>onChange([...value,{piece_id:"",magasin_id:"",quantite:1}])}><Plus/> Ajouter une pièce du stock</button>}
    </>}
  </div>;
}
