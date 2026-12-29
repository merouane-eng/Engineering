// Manuels techniques : un bouton d'import par machine, un même PDF pour plusieurs machines, ouverture à la demande.
import React, {useMemo, useRef, useState} from "react";
import {BookOpen, Upload, FileText, Search, X, Plus, Loader2, CheckCircle2, AlertTriangle, Archive, Link2, HardDrive, Cog} from "lucide-react";
import {useT, useAi, useFetch, Card, Kpi, Loading, ErrorBox, Empty, SourceModal} from "../aiShared.jsx";
import {importManual, fmtSize, tagsFromName, titleFromName} from "../manualImport.js";

function MachinePicker({machines,value,onChange,disabled}){
  const t=useT();const [q,setQ]=useState("");
  const found=useMemo(()=>{const n=q.trim().toLowerCase();return n?machines.filter(m=>!value.includes(m.tag)&&(m.tag+" "+m.designation+" "+m.unite).toLowerCase().includes(n)).slice(0,8):[];},[q,machines,value]);
  return <div className="man-picker">
    <div className="man-tags">{value.map(tag=><span key={tag} className="aimi-chip ai">{tag}{!disabled&&<button type="button" aria-label={t("Retirer ","Remove ")+tag} onClick={()=>onChange(value.filter(x=>x!==tag))}><X/></button>}</span>)}
      {!value.length&&<small className="man-warn">{t("Choisissez au moins une machine","Choose at least one machine")}</small>}</div>
    {!disabled&&<div className="man-search"><Search/><input value={q} onChange={e=>setQ(e.target.value)} placeholder={t("Ajouter une machine : TAG ou nom","Add a machine: TAG or name")} aria-label={t("Ajouter une machine","Add a machine")}/></div>}
    {found.length>0&&<ul className="man-found">{found.map(m=><li key={m.tag}><button type="button" onClick={()=>{onChange([...value,m.tag]);setQ("");}}><Plus/><b>{m.tag}</b><span>{m.designation} · {m.unite}</span></button></li>)}</ul>}
  </div>;
}

function ImportDialog({machine,machines,max,onClose,onDone}){
  const t=useT();const {api}=useAi();const input=useRef(null);
  const [rows,setRows]=useState([]);const [busy,setBusy]=useState(false);
  const set=(id,patch)=>setRows(rs=>rs.map(r=>r.id===id?{...r,...patch}:r));
  const add=files=>setRows(rs=>[...rs,...[...files].map((file,i)=>{const found=tagsFromName(file.name,machines);
    return {id:Date.now()+"-"+i,file,titre:titleFromName(file.name,found),machines:[...new Set([...(machine?[machine]:[]),...found])],etat:"attente"};})]);
  const STEP={lecture:t("Lecture du fichier","Reading file"),texte:t("Lecture du texte","Reading text"),envoi:t("Envoi","Uploading"),fin:t("Enregistrement","Saving")};
  async function run(){
    setBusy(true);let n=0;
    for(const r of rows.filter(r=>r.etat!=="ok")){
      try{const out=await importManual({api,file:r.file,titre:r.titre.trim()||r.file.name,machines:r.machines,max,onStep:(etape,p)=>set(r.id,{etat:"cours",etape,p,erreur:""})});
        n++;set(r.id,{etat:"ok",existant:out.existant,sansTexte:!out.existant&&!out.pages_texte});}
      catch(e){set(r.id,{etat:"erreur",erreur:e.message});}
    }
    setBusy(false);if(n)onDone();
  }
  const todo=rows.filter(r=>r.etat!=="ok");
  return <div className="aimi-modal" role="dialog" aria-modal="true" aria-label={t("Importer des manuels","Import manuals")}>
    <div className="aimi-modal-box man-dialog">
      <header><Upload/><h3>{machine?t("Importer un manuel","Import a manual")+" — "+machine:t("Importer des manuels","Import manuals")}</h3><button type="button" className="aimi-icon" disabled={busy} onClick={onClose} aria-label={t("Fermer","Close")}><X/></button></header>
      <input ref={input} type="file" accept="application/pdf,.pdf" multiple hidden onChange={e=>{add(e.target.files);e.target.value="";}}/>
      <button type="button" className="man-drop" disabled={busy} onClick={()=>input.current?.click()} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!busy)add(e.dataTransfer.files);}}>
        <FileText/><b>{t("Choisir un ou plusieurs PDF","Choose one or more PDFs")}</b><small>{t("50 Mo maximum par fichier. Si le nom du fichier contient le TAG, la machine est reconnue.","50 MB maximum per file. If the file name contains the TAG, the machine is recognised.")}</small></button>
      <div className="man-rows">{rows.map(r=><div key={r.id} className={"man-row "+r.etat}>
        <div className="man-row-head"><input value={r.titre} disabled={busy||r.etat==="ok"} aria-label={t("Titre du manuel","Manual title")} onChange={e=>set(r.id,{titre:e.target.value})}/><small>{fmtSize(r.file.size)}</small>
          {!busy&&r.etat!=="ok"&&<button type="button" className="aimi-icon" aria-label={t("Retirer le fichier","Remove file")} onClick={()=>setRows(rs=>rs.filter(x=>x.id!==r.id))}><X/></button>}</div>
        <MachinePicker machines={machines} value={r.machines} disabled={busy||r.etat==="ok"} onChange={v=>set(r.id,{machines:v})}/>
        {r.etat==="cours"&&<div className="man-progress" role="status"><i style={{width:Math.round((r.p||0)*100)+"%"}}/><span><Loader2 className="spin"/>{STEP[r.etape]} {Math.round((r.p||0)*100)} %</span></div>}
        {r.etat==="ok"&&<p className="man-ok"><CheckCircle2/>{r.existant?t("Ce fichier était déjà enregistré : il est maintenant relié à ces machines.","This file was already stored: it is now linked to these machines."):r.sansTexte?t("Enregistré, mais c'est un PDF scanné sans texte : vous pouvez l'ouvrir, l'IA ne peut pas le lire.","Saved, but this is a scanned PDF without text: you can open it, the AI cannot read it."):t("Enregistré et lisible par l'IA.","Saved and readable by the AI.")}</p>}
        {r.etat==="erreur"&&<p className="man-err"><AlertTriangle/>{r.erreur}</p>}
      </div>)}</div>
      <div className="aimi-actions-row man-foot">
        {todo.length>0?<button type="button" className="aimi-btn primary" disabled={busy||todo.some(r=>!r.machines.length)} onClick={run}>{busy?<Loader2 className="spin"/>:<Upload/>}{busy?t("Import en cours…","Importing…"):t("Importer","Import")+" ("+todo.length+")"}</button>
          :rows.length>0&&<button type="button" className="aimi-btn primary" onClick={onClose}>{t("Terminer","Done")}</button>}
      </div>
    </div></div>;
}

function LinkDialog({manual,machines,onClose,onDone}){
  const t=useT();const {api}=useAi();const [tags,setTags]=useState(manual.machines);const [error,setError]=useState("");const [busy,setBusy]=useState(false);const [sure,setSure]=useState(false);
  const act=async fn=>{setBusy(true);setError("");try{await fn();onDone();onClose();}catch(e){setError(e.message);setBusy(false);}};
  return <div className="aimi-modal" role="dialog" aria-modal="true" aria-label={manual.titre} onClick={e=>e.target===e.currentTarget&&onClose()}><div className="aimi-modal-box man-dialog">
    <header><Link2/><h3>{manual.titre}</h3><button type="button" className="aimi-icon" onClick={onClose} aria-label={t("Fermer","Close")}><X/></button></header>
    <p className="aimi-note">{t("Machines qui utilisent ce manuel","Machines using this manual")} :</p>
    <MachinePicker machines={machines} value={tags} onChange={setTags}/>
    <ErrorBox error={error}/>
    <div className="aimi-actions-row man-foot">
      <button type="button" className="aimi-btn primary" disabled={busy||!tags.length} onClick={()=>act(()=>api("/api/ai/copilot/manuels/"+manual.id+"/machines",{method:"PUT",body:JSON.stringify({machines:tags})}))}><CheckCircle2/>{t("Enregistrer","Save")}</button>
      {manual.peut_modifier&&<button type="button" className="aimi-btn crit" disabled={busy} onClick={()=>sure?act(()=>api("/api/ai/copilot/manuels/"+manual.id+"/archiver",{method:"POST"})):setSure(true)}><Archive/>{sure?t("Confirmer le retrait","Confirm removal"):t("Retirer ce manuel","Remove this manual")}</button>}
    </div></div></div>;
}

export default function Manuals({focus}){
  const t=useT();const list=useFetch("/api/ai/copilot/manuels");const mach=useFetch("/api/ai/copilot/machines");
  const [q,setQ]=useState(focus?.machine||"");const [mode,setMode]=useState("toutes");const [max,setMax]=useState(40);
  const [imp,setImp]=useState(null);const [edit,setEdit]=useState(null);const [src,setSrc]=useState(null);
  const machines=mach.data||[],items=list.data?.items||[],can=list.data?.peut_importer;
  const by=useMemo(()=>{const m=new Map();for(const i of items)for(const tag of i.machines)m.set(tag,[...(m.get(tag)||[]),i]);return m;},[items]);
  const rows=useMemo(()=>{const n=q.trim().toLowerCase();return machines.filter(m=>(mode==="toutes"||(mode==="avec")===by.has(m.tag))&&(!n||(m.tag+" "+m.designation+" "+m.unite+" "+(by.get(m.tag)||[]).map(x=>x.titre).join(" ")).toLowerCase().includes(n)));},[machines,by,q,mode]);
  if((list.loading&&!list.data)||(mach.loading&&!mach.data))return <Loading label={t("Chargement des manuels…","Loading manuals…")}/>;
  const st=list.data?.stockage;
  return <div className="aimi-section man">
    <div className="aimi-head cop-head-row"><div><h2>{t("Manuels techniques","Technical manuals")}</h2><p>{t("Les analyses de pannes croisent les work orders avec les pages de ces manuels.","Failure analyses combine work orders with the pages of these manuals.")}</p></div>
      {can&&<button type="button" className="aimi-btn primary" onClick={()=>setImp({})}><Upload/>{t("Importer des manuels","Import manuals")}</button>}</div>
    <ErrorBox error={list.error||mach.error} onRetry={()=>{list.reload();mach.reload();}}/>
    <div className="aimi-kpis small">
      <Kpi icon={BookOpen} label={t("Manuels","Manuals")} value={items.length}/>
      <Kpi icon={Cog} label={t("Machines couvertes","Machines covered")} value={by.size+" / "+machines.length}/>
      {st&&<Kpi icon={HardDrive} label={t("Espace utilisé","Space used")} value={fmtSize(st.octets)} sub={t("sur ","of ")+fmtSize(st.limite)}/>}
    </div>
    <div className="man-bar"><div className="man-search"><Search/><input value={q} onChange={e=>{setQ(e.target.value);setMax(40);}} placeholder={t("TAG, machine, unité ou manuel","TAG, machine, unit or manual")} aria-label={t("Rechercher","Search")}/></div>
      <div className="man-modes">{[["toutes",t("Toutes","All")],["avec",t("Avec manuel","With manual")],["sans",t("Sans manuel","Without manual")]].map(([k,l])=><button type="button" key={k} aria-pressed={mode===k} className={mode===k?"active":""} onClick={()=>{setMode(k);setMax(40);}}>{l}</button>)}</div></div>
    {!rows.length?<Empty>{t("Aucune machine ne correspond.","No matching machine.")}</Empty>:<Card className="man-card"><ul className="man-list">{rows.slice(0,max).map(m=><li key={m.tag}>
      <div className="man-m"><b>{m.tag}</b><span>{m.designation}</span><small>{m.unite}</small></div>
      <div className="man-docs">{(by.get(m.tag)||[]).map(d=><span key={d.id} className="man-doc"><button type="button" onClick={()=>setSrc({manuel:{manuel_id:d.id,titre:d.titre}})}><BookOpen/><span>{d.titre}</span><small>{d.pages} p. · {fmtSize(d.taille)}{!d.pages_texte?" · "+t("scanné","scanned"):""}</small></button>
        {can&&<button type="button" className="aimi-icon" aria-label={t("Machines de ce manuel : ","Machines of this manual: ")+d.titre} onClick={()=>setEdit(d)}><Link2/></button>}</span>)}
        {!by.has(m.tag)&&<small className="man-none">{t("Aucun manuel","No manual")}</small>}</div>
      {can&&<button type="button" className="aimi-btn man-add" onClick={()=>setImp({machine:m.tag})} aria-label={t("Importer un manuel pour ","Import a manual for ")+m.tag}><Upload/>{t("Importer","Import")}</button>}
    </li>)}</ul>{rows.length>max&&<button type="button" className="aimi-btn man-more" onClick={()=>setMax(x=>x+60)}>{t("Afficher plus","Show more")} ({rows.length-max})</button>}</Card>}
    {imp&&<ImportDialog machine={imp.machine} machines={machines} max={list.data?.taille_max||52428800} onClose={()=>setImp(null)} onDone={list.reload}/>}
    {edit&&<LinkDialog manual={edit} machines={machines} onClose={()=>setEdit(null)} onDone={list.reload}/>}
    {src&&<SourceModal source={src} onClose={()=>setSrc(null)}/>}
  </div>;
}
