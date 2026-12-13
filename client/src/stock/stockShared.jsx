// Outils partagés du module Stock (formatage, modale, badges, téléchargement).
import React from "react";
import {X,Save} from "lucide-react";

export const fmt=v=>{const n=Number(v||0);return Number.isInteger(n)?n.toLocaleString("fr-FR"):n.toLocaleString("fr-FR",{maximumFractionDigits:2});};
export const dateTime=v=>v?new Date(v).toLocaleString(localStorage.getItem("engineering_language")==="en"?"en-GB":"fr-FR",{dateStyle:"short",timeStyle:"short"}):"—";
export const dateOnly=v=>v?new Date(v).toLocaleDateString(localStorage.getItem("engineering_language")==="en"?"en-GB":"fr-FR"):"—";
export const norm=v=>String(v??"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();
export const matches=(query,...values)=>!query||norm(values.join(" ")).includes(norm(query));

export function Modal({title,onClose,onSubmit,children,submitLabel="Enregistrer",busy=false,wide=false,footer=null}){
  const body=<>
    <div className="modalHead"><h3>{title}</h3><button type="button" className="iconButton" aria-label="Fermer" onClick={onClose}><X/></button></div>
    <div className="stk-modalBody">{children}</div>
    {footer!==false&&<div className="modalActions">{footer||<><button type="button" onClick={onClose}>Annuler</button>{onSubmit&&<button className="primary" type="submit" disabled={busy}><Save/> {busy?"Enregistrement…":submitLabel}</button>}</>}</div>}
  </>;
  return <div className="modalBack" role="dialog" aria-modal="true" aria-label={title}>
    {onSubmit?<form className={"modal stk-modal"+(wide?" wide":"")} onSubmit={e=>{e.preventDefault();onSubmit();}}>{body}</form>
      :<div className={"modal stk-modal"+(wide?" wide":"")}>{body}</div>}
  </div>;
}

const TONES={"En attente":"warn","Validée":"ok","Rejetée":"bad","Clôturée":"muted","Annulée":"muted","Brouillon":"muted","En attente de validation":"warn",
  "Approuvé":"info","En transit":"info","Partiellement reçu":"warn","Reçu":"ok","Annulé":"muted","En cours":"info","Validé":"ok","Clôturé":"muted",
  Actif:"ok",Inactif:"muted",Haute:"bad",Moyenne:"warn",Basse:"info"};
export const Badge=({value,tone})=><span className={"stk-badge "+(tone||TONES[value]||"muted")}>{value}</span>;

export function Notice({message,onClose}){
  if(!message)return null;
  const ok=message.ok!=null;
  return <div className={"stk-notice "+(ok?"ok":"err")} role={ok?"status":"alert"}><span>{message.ok||message.err}</span>{onClose&&<button type="button" aria-label="Fermer" onClick={onClose}><X/></button>}</div>;
}

export async function download(path,filename){
  const token=localStorage.getItem("engineering_token");
  const response=await fetch(path,{headers:token?{Authorization:"Bearer "+token}:{}});
  if(!response.ok){const b=await response.json().catch(()=>({}));throw new Error(b.error||"Téléchargement impossible");}
  const blob=await response.blob(),url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
}

export const Field=({label,children,full,hint})=><label className={"stk-field"+(full?" full":"")}><span>{label}</span>{children}{hint&&<small>{hint}</small>}</label>;

export function PieceSelect({pieces,value,onChange,placeholder="Choisir une pièce…",required}){
  return <select value={value||""} onChange={e=>onChange(e.target.value)} required={required}>
    <option value="">{placeholder}</option>
    {pieces.filter(p=>p.actif!==false||String(p.id)===String(value)).map(p=><option key={p.id} value={p.id}>{p.reference} — {p.designation}</option>)}
  </select>;
}
export function MagasinSelect({magasins,value,onChange,only,placeholder="Choisir un magasin…",required}){
  const list=magasins.filter(m=>(m.statut==="Actif"||String(m.id)===String(value))&&(!only||only.includes(m.id)));
  return <select value={value||""} onChange={e=>onChange(e.target.value)} required={required}>
    <option value="">{placeholder}</option>{list.map(m=><option key={m.id} value={m.id}>{m.code} — {m.nom}</option>)}
  </select>;
}
