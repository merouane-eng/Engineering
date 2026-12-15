// Catégories et sous-catégories des pièces : création, renommage, rangement, activation.
import React,{useState} from "react";
import {Plus,Pencil,Check,X,FolderTree,FolderPlus,Power,Search} from "lucide-react";
import {fmt,Notice,matches,ExcelTools} from "./stockShared.jsx";

export function StockCategories({api,ctx,pieces,reloadCtx,reloadPieces}){
  const [msg,setMsg]=useState(null),[nom,setNom]=useState(""),[parent,setParent]=useState(""),[editing,setEditing]=useState(null),[q,setQ]=useState(""),[showOff,setShowOff]=useState(false);
  const canEdit=ctx.droits.stock.edit;
  const cats=ctx.categories;
  const tops=cats.filter(c=>!c.parent_id).sort((a,b)=>a.nom.localeCompare(b.nom));
  const children=id=>cats.filter(c=>Number(c.parent_id)===id).sort((a,b)=>a.nom.localeCompare(b.nom));
  const countTop=c=>pieces.filter(p=>p.categorie_id===c.id).length;
  const countSub=(s,parentId)=>pieces.filter(p=>p.categorie_id===parentId&&p.sous_categorie===s.nom).length;
  const run=async(fn,ok)=>{try{await fn();setMsg({ok});reloadCtx();reloadPieces?.();}catch(e){setMsg({err:e.message});}};
  const create=e=>{e.preventDefault();const n=nom.trim();if(!n)return;
    run(()=>api("/api/stock/categories",{method:"POST",body:JSON.stringify({nom:n,parent_id:parent||null})}),(parent?"Sous-catégorie":"Catégorie")+" « "+n+" » créée.").then(()=>setNom(""));};
  const save=c=>run(()=>api("/api/stock/categories/"+c.id,{method:"PUT",body:JSON.stringify({nom:editing.nom,parent_id:editing.parent_id||null})}),"Catégorie modifiée.").then(()=>setEditing(null));
  const toggle=c=>run(()=>api("/api/stock/categories/"+c.id,{method:"PUT",body:JSON.stringify({actif:c.actif===false})}),c.actif===false?"« "+c.nom+" » réactivée.":"« "+c.nom+" » désactivée : elle n'est plus proposée dans le formulaire.");
  const visible=c=>(showOff||c.actif!==false)&&(!q||matches(q,c.nom,...children(c.id).map(s=>s.nom)));
  const row=(c,isSub,parentId)=>{
    const n=isSub?countSub(c,parentId):countTop(c),e=editing?.id===c.id;
    return <li key={c.id} className={"stk-catRow"+(isSub?" sub":"")+(c.actif===false?" off":"")}>
      {e?<form className="stk-catEdit" onSubmit={ev=>{ev.preventDefault();save(c);}}>
          <input value={editing.nom} onChange={ev=>setEditing({...editing,nom:ev.target.value})} aria-label="Nom" autoFocus maxLength={80}/>
          <select value={editing.parent_id||""} onChange={ev=>setEditing({...editing,parent_id:ev.target.value})} aria-label="Rangée sous">
            <option value="">Catégorie principale</option>{tops.filter(t=>t.id!==c.id).map(t=><option key={t.id} value={t.id}>Sous « {t.nom} »</option>)}</select>
          <button type="submit" className="stk-icon" aria-label="Enregistrer"><Check/></button><button type="button" className="stk-icon" aria-label="Annuler" onClick={()=>setEditing(null)}><X/></button></form>
        :<><span className="stk-catName">{c.nom}</span><span className="stk-catCount">{fmt(n)} pièce(s)</span>{c.actif===false&&<span className="stk-badge muted">Inactive</span>}
          {canEdit&&<span className="stk-catActions">
            {!isSub&&<button type="button" className="stk-icon" aria-label={"Ajouter une sous-catégorie à "+c.nom} title="Ajouter une sous-catégorie" onClick={()=>{setParent(String(c.id));document.getElementById("stk-cat-new")?.focus();}}><FolderPlus/></button>}
            <button type="button" className="stk-icon" aria-label={"Renommer "+c.nom} onClick={()=>setEditing({id:c.id,nom:c.nom,parent_id:c.parent_id||""})}><Pencil/></button>
            <button type="button" className="stk-icon" aria-label={(c.actif===false?"Réactiver ":"Désactiver ")+c.nom} title={c.actif===false?"Réactiver":"Désactiver"} onClick={()=>toggle(c)}><Power/></button></span>}</>}
    </li>;};
  return <section className="stk-panel">
    {canEdit&&<form className="stk-catNew" onSubmit={create}>
      <input id="stk-cat-new" placeholder={parent?"Nom de la sous-catégorie":"Nom de la nouvelle catégorie"} value={nom} onChange={e=>setNom(e.target.value)} maxLength={80} aria-label="Nom"/>
      <select value={parent} onChange={e=>setParent(e.target.value)} aria-label="Ranger sous"><option value="">Catégorie principale</option>{tops.filter(t=>t.actif!==false).map(t=><option key={t.id} value={t.id}>Sous-catégorie de « {t.nom} »</option>)}</select>
      <button type="submit" className="primary" disabled={!nom.trim()}><Plus/> Créer</button></form>}
    <Notice message={msg} onClose={()=>setMsg(null)}/>
    <div className="stk-toolbar"><div className="stk-search"><Search/><input placeholder="Chercher une catégorie…" value={q} onChange={e=>setQ(e.target.value)}/></div>
      <label className="stk-check"><input type="checkbox" checked={showOff} onChange={e=>setShowOff(e.target.checked)}/> Afficher les inactives</label>
      <ExcelTools api={api} sheet="categories" canImport={ctx.droits.stock.edit} onImported={()=>{reloadCtx?.();reloadPieces?.();}}/></div>
    {!tops.length?<div className="stk-empty"><FolderTree/>Aucune catégorie.</div>:
    <div className="stk-catGrid">{tops.filter(visible).map(c=><article key={c.id} className="stk-catCard">
      <ul>{row(c,false)}{children(c.id).filter(s=>showOff||s.actif!==false).map(s=>row(s,true,c.id))}</ul>
      {!children(c.id).length&&<p className="stk-muted small">Pas de sous-catégorie.</p>}
    </article>)}</div>}
  </section>;
}
