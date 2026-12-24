// Outils partagés du module Stock (formatage, modale, badges, téléchargement).
import React,{useEffect,useRef} from "react";
import {uiLocale} from "../projects/projectI18n.js";
import {X,Save,Download,Upload,FileSpreadsheet} from "lucide-react";

export const money=(v,compact=false)=>{const n=Number(v||0);
  if(compact&&Math.abs(n)>=1e6)return (n/1e6).toLocaleString(uiLocale(),{maximumFractionDigits:2})+" M DA";
  if(compact&&Math.abs(n)>=1e4)return Math.round(n/1e3).toLocaleString(uiLocale())+" k DA";
  return n.toLocaleString(uiLocale(),{minimumFractionDigits:Number.isInteger(n)?0:2,maximumFractionDigits:2})+" DA";};
export const fmt=v=>{const n=Number(v||0);return Number.isInteger(n)?n.toLocaleString(uiLocale()):n.toLocaleString(uiLocale(),{maximumFractionDigits:2});};
export const dateTime=v=>v?new Date(v).toLocaleString(uiLocale(),{dateStyle:"short",timeStyle:"short"}):"—";
export const dateOnly=v=>v?new Date(v).toLocaleDateString(uiLocale()):"—";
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
export const Badge=({value,tone,label})=><span className={"stk-badge "+(tone||TONES[value]||"muted")}>{label??value}</span>;
// Criticité affichée A / B / C (valeurs enregistrées inchangées : Haute / Moyenne / Basse).
export const CRITICITE_LABELS={Haute:"A",Moyenne:"B",Basse:"C"};
export const critLabel=v=>CRITICITE_LABELS[v||"Moyenne"]||v||"B";
// Définition courte de chaque classe de criticité (affichée dans le formulaire de pièce).
export const CRITICITE_DEFS={
  Haute:["A","La plus critique","Sa panne arrête une machine critique ou une ligne, ou touche la qualité ou la sécurité. Difficile à remplacer : toujours en stock."],
  Moyenne:["B","Criticité moyenne","Sa panne ralentit ou dégrade la production, mais un contournement existe. Stock selon la consommation."],
  Basse:["C","Faible criticité","Sans effet direct sur la production, facile à trouver chez un fournisseur. Achat à la demande."]
};
export function CritPicker({value,onChange}){
  const v=value||"Moyenne";
  return <div className="stk-critPick" role="radiogroup" aria-label="Criticité">{Object.entries(CRITICITE_DEFS).map(([k,[l,t,def]])=>
    <button type="button" key={k} role="radio" aria-checked={v===k} className={"stk-critOpt crit-"+l.toLowerCase()+(v===k?" on":"")} onClick={()=>onChange(k)}>
      <span className="stk-critLetter">{l}</span><span className="stk-critText"><strong>{t}</strong><small>{def}</small></span></button>)}</div>;
}
export const CritOptions=()=><>{Object.entries(CRITICITE_LABELS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</>;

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

// Import Excel avec progression : le serveur renvoie une ligne JSON par étape (progress), puis le résultat (done).
export async function importWithProgress(path,b64,onProgress){
  const token=localStorage.getItem("engineering_token");
  const response=await fetch(path+"?stream=1",{method:"POST",body:JSON.stringify({file:b64}),
    headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})}});
  const type=response.headers.get("Content-Type")||"";
  if(!type.includes("ndjson")||!response.body){const b=await response.json().catch(()=>({}));if(!response.ok)throw new Error(b.error||"Import impossible");return b;}
  const reader=response.body.getReader(),dec=new TextDecoder();let buf="",final=null;
  const handle=line=>{if(!line.trim())return;const m=JSON.parse(line);
    if(m.progress)onProgress(m.progress.done,m.progress.total);else if(m.done)final=m.done;else if(m.error)throw new Error(m.error);};
  for(;;){const {value,done}=await reader.read();if(done)break;buf+=dec.decode(value,{stream:true});
    const lines=buf.split("\n");buf=lines.pop();lines.forEach(handle);}
  handle(buf);
  if(!final)throw new Error("Import interrompu : la connexion a été coupée avant la fin. Relancez l'import (les lignes déjà importées seront mises à jour, pas dupliquées).");
  return final;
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
  const [busy,setBusy]=React.useState(""),[result,setResult]=React.useState(null),[prog,setProg]=React.useState(null);
  const picker=React.useRef(null);
  const day=new Date().toISOString().slice(0,10),name=EXCEL_NAMES[sheet]||sheet;
  const get=async template=>{setBusy(template?"t":"e");try{await download("/api/stock/excel/"+sheet+(template?"?template=1":""),name+(template?"_modele":"_"+day)+".xlsx");}
    catch(e){setResult({err:e.message});}finally{setBusy("");}};
  const pick=async ev=>{const f=ev.target.files?.[0];ev.target.value="";if(!f)return;
    if(!/\.xlsx$/i.test(f.name)||f.size>3*1024*1024)return setResult({err:"Choisissez un fichier .xlsx de 3 Mo maximum."});
    setBusy("i");setProg({pct:0,label:"Lecture du fichier…",name:f.name});try{
      const b64=await new Promise((ok,ko)=>{const r=new FileReader();r.onprogress=e=>e.lengthComputable&&setProg(p=>({...p,pct:Math.round(e.loaded/e.total*3)}));
        r.onload=()=>ok(String(r.result).split(",")[1]);r.onerror=ko;r.readAsDataURL(f);});
      setProg(p=>({...p,pct:4,label:"Envoi du fichier…"}));
      const out=await importWithProgress("/api/stock/excel/"+sheet+"/import",b64,(done,total)=>setProg(p=>({...p,pct:5+Math.floor(done/Math.max(1,total)*94),label:"Ligne "+done+" sur "+total+" traitée(s)"})));
      setProg(p=>({...p,pct:100,label:"Terminé"}));
      setResult({ok:out.message,errors:out.errors||[]});onImported?.();
    }catch(e){setResult({err:e.message});}finally{setBusy("");setProg(null);}};
  return <>
    <div className={"stk-excel"+(compact?" compact":"")} role="group" aria-label="Excel">
      {!exportOnly&&canImport&&<button type="button" className="stk-ghost" disabled={!!busy} onClick={()=>get(true)} title="Télécharger le modèle à remplir"><FileSpreadsheet/> Modèle</button>}
      <button type="button" className="stk-ghost" disabled={!!busy} onClick={()=>get(false)} title="Exporter en Excel"><Download/> {busy==="e"?"Export…":"Exporter"}</button>
      {!exportOnly&&canImport&&<button type="button" className="stk-ghost" disabled={!!busy} onClick={()=>picker.current?.click()} title="Importer un fichier Excel rempli"><Upload/> {busy==="i"?"Import…":"Importer"}</button>}
      <input ref={picker} type="file" accept=".xlsx" hidden onChange={pick}/>
    </div>
    {prog&&<div className="modalBack" role="dialog" aria-modal="true" aria-label="Import en cours"><div className="modal stk-modal">
      <div className="modalHead"><h3>Import en cours</h3></div>
      <div className="stk-modalBody"><div className="stk-progress">
        <div className="stk-progressText"><span>{prog.name}</span><b>{prog.pct} %</b></div>
        <div className="stk-progressBar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={prog.pct}><i style={{width:prog.pct+"%"}}/></div>
        <div className="stk-progressText"><span>{prog.label}</span></div></div></div></div></div>}
    {result&&<div className="modalBack" role="dialog" aria-modal="true" aria-label="Résultat de l'import"><div className="modal stk-modal">
      <div className="modalHead"><h3>{result.err?"Import impossible":"Import terminé"}</h3><button type="button" className="iconButton" aria-label="Fermer" onClick={()=>setResult(null)}><X/></button></div>
      <div className="stk-modalBody"><Notice message={result.err?{err:result.err}:{ok:result.ok}}/>
        {result.errors?.length>0&&<div className="tableWrap stk-table"><table><thead><tr><th>Ligne Excel</th><th>Problème</th></tr></thead>
          <tbody>{result.errors.map((e,i)=><tr key={i}><td>{e.ligne}</td><td>{e.erreur}</td></tr>)}</tbody></table></div>}</div>
      <div className="modalActions"><button type="button" className="primary" onClick={()=>setResult(null)}>Fermer</button></div></div></div>}
  </>;
}

// Après un mouvement de stock, les écrans déjà ouverts relisent leurs quantités (sinon ils gardent l'ancien chiffre).
const STOCK_CHANGE="stk:mouvement";
export const annoncerMouvement=()=>window.dispatchEvent(new Event(STOCK_CHANGE));
export function useMouvement(recharger){
  const ref=useRef(recharger);ref.current=recharger;
  useEffect(()=>{const f=()=>ref.current();window.addEventListener(STOCK_CHANGE,f);return ()=>window.removeEventListener(STOCK_CHANGE,f);},[]);
}
