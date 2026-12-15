// Outils partagés du module Stock (formatage, modale, badges, téléchargement).
import React from "react";
import {X,Save,Download,Upload,FileSpreadsheet} from "lucide-react";

export const money=(v,compact=false)=>{const n=Number(v||0);
  if(compact&&Math.abs(n)>=1e6)return (n/1e6).toLocaleString("fr-FR",{maximumFractionDigits:2})+" M DA";
  if(compact&&Math.abs(n)>=1e4)return Math.round(n/1e3).toLocaleString("fr-FR")+" k DA";
  return n.toLocaleString("fr-FR",{minimumFractionDigits:Number.isInteger(n)?0:2,maximumFractionDigits:2})+" DA";};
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

// Import / export / modèle Excel d'un écran du stock.
const EXCEL_NAMES={pieces:"Catalogue_pieces",stock:"Stock_par_magasin",magasins:"Magasins",emplacements:"Emplacements",categories:"Categories",kits:"Kits_PM",
  mouvements:"Mouvements",bons:"Demandes_pieces",transferts:"Transferts",inventaires:"Inventaires"};
export function ExcelTools({api,sheet,canImport=false,exportOnly=false,onImported,compact=false}){
  const [busy,setBusy]=React.useState(""),[result,setResult]=React.useState(null);
  const picker=React.useRef(null);
  const day=new Date().toISOString().slice(0,10),name=EXCEL_NAMES[sheet]||sheet;
  const get=async template=>{setBusy(template?"t":"e");try{await download("/api/stock/excel/"+sheet+(template?"?template=1":""),name+(template?"_modele":"_"+day)+".xlsx");}
    catch(e){setResult({err:e.message});}finally{setBusy("");}};
  const pick=async ev=>{const f=ev.target.files?.[0];ev.target.value="";if(!f)return;
    if(!/\.xlsx$/i.test(f.name)||f.size>3*1024*1024)return setResult({err:"Choisissez un fichier .xlsx de 3 Mo maximum."});
    setBusy("i");try{
      const b64=await new Promise((ok,ko)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(",")[1]);r.onerror=ko;r.readAsDataURL(f);});
      const out=await api("/api/stock/excel/"+sheet+"/import",{method:"POST",body:JSON.stringify({file:b64})});
      setResult({ok:out.message,errors:out.errors||[]});onImported?.();
    }catch(e){setResult({err:e.message});}finally{setBusy("");}};
  return <>
    <div className={"stk-excel"+(compact?" compact":"")} role="group" aria-label="Excel">
      {!exportOnly&&canImport&&<button type="button" className="stk-ghost" disabled={!!busy} onClick={()=>get(true)} title="Télécharger le modèle à remplir"><FileSpreadsheet/> Modèle</button>}
      <button type="button" className="stk-ghost" disabled={!!busy} onClick={()=>get(false)} title="Exporter en Excel"><Download/> {busy==="e"?"Export…":"Exporter"}</button>
      {!exportOnly&&canImport&&<button type="button" className="stk-ghost" disabled={!!busy} onClick={()=>picker.current?.click()} title="Importer un fichier Excel rempli"><Upload/> {busy==="i"?"Import…":"Importer"}</button>}
      <input ref={picker} type="file" accept=".xlsx" hidden onChange={pick}/>
    </div>
    {result&&<div className="modalBack" role="dialog" aria-modal="true" aria-label="Résultat de l'import"><div className="modal stk-modal">
      <div className="modalHead"><h3>{result.err?"Import impossible":"Import terminé"}</h3><button type="button" className="iconButton" aria-label="Fermer" onClick={()=>setResult(null)}><X/></button></div>
      <div className="stk-modalBody"><Notice message={result.err?{err:result.err}:{ok:result.ok}}/>
        {result.errors?.length>0&&<div className="tableWrap stk-table"><table><thead><tr><th>Ligne Excel</th><th>Problème</th></tr></thead>
          <tbody>{result.errors.map((e,i)=><tr key={i}><td>{e.ligne}</td><td>{e.erreur}</td></tr>)}</tbody></table></div>}</div>
      <div className="modalActions"><button type="button" className="primary" onClick={()=>setResult(null)}>Fermer</button></div></div></div>}
  </>;
}
