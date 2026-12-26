// Configuration d'un groupe : l'administrateur décide quoi suivre (machines du référentiel ou compétences libres).
import { Paged } from "../table/Pager.jsx";
import React,{useMemo,useState} from "react";
import {Cog,Sparkles,Plus,ArrowUp,ArrowDown,Pencil,Eye,EyeOff,Search,X,Check,Trash2} from "lucide-react";
import {ELEMENT_TYPES,COMPETENCE_CATEGORIES,DEFAULT_REQUIRED,LEVELS,normKey} from "./skillModel.js";
import {localisationName} from "../locationModel.js";

const unitLabel=u=>u?localisationName(u,{withSite:/__S0/.test(u)}):"Tout le groupe";

export default function SkillConfig({api,groupe,group,data,reload,onToast,canDelete}){
  const [mode,setMode]=useState(null),[editing,setEditing]=useState(null),[removing,setRemoving]=useState(null),[unit,setUnit]=useState(""),[type,setType]=useState(""),[q,setQ]=useState("");
  const [busy,setBusy]=useState(false),[err,setErr]=useState("");
  const elements=data.elements;
  const list=elements.filter(e=>(!unit||e.unite===unit||(unit==="__all"&&!e.unite))&&(!type||e.type===type)&&(!q||normKey(e.code+" "+e.libelle+" "+(e.categorie||"")).includes(normKey(q))));
  const run=async(fn,msg)=>{setBusy(true);setErr("");try{await fn();onToast(msg);reload();return true;}catch(e){setErr(e.message);return false;}finally{setBusy(false);}};
  const move=(e,dir)=>{
    const ids=elements.map(x=>x.id),i=ids.indexOf(e.id),j=i+dir;
    if(j<0||j>=ids.length)return;
    [ids[i],ids[j]]=[ids[j],ids[i]];
    run(()=>api("/api/skills/elements/ordre",{method:"POST",body:JSON.stringify({groupe,ids})}),"Ordre des colonnes mis à jour.");
  };
  const toggle=e=>run(()=>api("/api/skills/elements/"+e.id,{method:"PATCH",body:JSON.stringify({actif:e.actif===false})}),
    e.actif===false?e.code+" réactivé.":e.code+" masqué de la matrice (les niveaux sont conservés).");

  return <section className="skm-config">
    <div className="skm-configIntro">
      <div><h3>Ce qui est suivi dans le groupe {group?.label}</h3>
        <p>Une <b>machine</b> vient du référentiel Machines (TAG) et appartient à une unité : seules les personnes de cette unité sont évaluées dessus.
          Une <b>compétence</b> est un savoir-faire libre (LOTO, automatisme, BPF…), pour tout le groupe ou pour une seule unité.</p></div>
      <div className="skm-configActions">
        <button type="button" className="skm-btn go" onClick={()=>setMode("machine")}><Cog/> Ajouter des machines</button>
        <button type="button" className="skm-btn go alt" onClick={()=>setMode("competence")}><Sparkles/> Ajouter une compétence</button>
      </div>
    </div>
    {err&&<div className="skm-alert">{err}<button type="button" onClick={()=>setErr("")} aria-label="Fermer"><X/></button></div>}
    <div className="skm-toolbar">
      <label className="skm-search"><Search/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Code, libellé, catégorie…"/></label>
      <select value={unit} onChange={e=>setUnit(e.target.value)} aria-label="Unité"><option value="">Toutes les unités</option><option value="__all">Tout le groupe (sans unité)</option>{data.units.map(u=><option key={u} value={u}>{unitLabel(u)}</option>)}</select>
      <select value={type} onChange={e=>setType(e.target.value)} aria-label="Type"><option value="">Machines et compétences</option><option value="machine">Machines</option><option value="competence">Compétences</option></select>
    </div>
    {!elements.length?<div className="skm-empty"><Cog/>Aucun élément. Commencez par ajouter les machines critiques de chaque unité, puis les compétences transverses.</div>:
    <Paged rows={list} resetKey={[q,unit,type].join("|")} unit="élément(s)">{pageRows=><div className="skm-tableWrap"><table className="skm-table config">
      <thead><tr><th>Ordre</th><th>Code</th><th>Libellé</th><th>Type</th><th>Unité</th><th>Catégorie</th><th>Requis</th><th>État</th><th></th></tr></thead>
      <tbody>{pageRows.map(e=><tr key={e.id} className={e.actif===false?"off":""}>
        <td className="nowrap"><button type="button" className="skm-icon" disabled={busy} onClick={()=>move(e,-1)} aria-label="Monter"><ArrowUp/></button><button type="button" className="skm-icon" disabled={busy} onClick={()=>move(e,1)} aria-label="Descendre"><ArrowDown/></button></td>
        <td><span className="skm-codeTag">{e.code}</span></td>
        <td><strong>{e.libelle}</strong>{e.machine_tag&&e.machine_tag!==e.code&&<small>TAG {e.machine_tag}</small>}</td>
        <td><span className={"skm-type "+e.type}>{e.type==="machine"?<Cog/>:<Sparkles/>}{ELEMENT_TYPES[e.type]}</span></td>
        <td>{unitLabel(e.unite)}</td><td>{e.categorie||"—"}</td>
        <td><span className="skm-reqBadge">≥ {e.niveau_requis}</span></td>
        <td>{e.actif===false?<span className="skm-pill">Masqué</span>:<span className="skm-pill ok">Actif</span>}</td>
        <td className="nowrap"><button type="button" className="skm-icon" onClick={()=>setEditing(e)} aria-label="Modifier"><Pencil/></button>
          <button type="button" className="skm-icon" disabled={busy} onClick={()=>toggle(e)} aria-label={e.actif===false?"Réactiver":"Masquer"} title={e.actif===false?"Réactiver":"Masquer de la matrice (rien n'est supprimé)"}>{e.actif===false?<Eye/>:<EyeOff/>}</button>
          {canDelete&&<button type="button" className="skm-icon del" disabled={busy} onClick={()=>setRemoving(e)} aria-label="Supprimer" title="Retirer de la matrice"><Trash2/></button>}</td>
      </tr>)}</tbody></table></div>}</Paged>}
    {removing&&<Dialog title={"Supprimer « "+removing.code+" » ?"} onClose={()=>setRemoving(null)} footer={<><span className="skm-spacer"/>
      <button type="button" className="skm-btn" onClick={()=>setRemoving(null)}>Annuler</button>
      <button type="button" className="skm-btn del" disabled={busy} onClick={()=>run(()=>api("/api/skills/elements/"+removing.id,{method:"DELETE"}),removing.code+" supprimé.").then(()=>setRemoving(null))}><Trash2/> Supprimer</button></>}>
      <p className="skm-meta">« {removing.libelle} » sera retiré de la matrice avec tous ses niveaux. L'historique garde une trace. Pour seulement le cacher, utilisez plutôt le bouton « Masquer ».</p>
    </Dialog>}
    {mode==="machine"&&<MachinePicker data={data} busy={busy} onClose={()=>setMode(null)}
      onSubmit={items=>run(()=>api("/api/skills/elements",{method:"POST",body:JSON.stringify({groupe,items})}),items.length+" machine(s) ajoutée(s).").then(ok=>ok&&setMode(null))}/>}
    {(mode==="competence"||editing)&&<ElementForm data={data} element={editing} busy={busy} onClose={()=>{setMode(null);setEditing(null);}}
      onSubmit={body=>run(()=>editing?api("/api/skills/elements/"+editing.id,{method:"PATCH",body:JSON.stringify(body)}):
        api("/api/skills/elements",{method:"POST",body:JSON.stringify({groupe,items:[{...body,type:"competence"}]})}),editing?"Élément modifié.":"Compétence ajoutée.")
        .then(ok=>{if(ok){setMode(null);setEditing(null);}})}/>}
  </section>;
}

function Dialog({title,onClose,children,footer}){
  return <div className="skm-drawerBack center" onMouseDown={e=>e.target===e.currentTarget&&onClose()}>
    <div className="skm-editor wide" role="dialog" aria-modal="true" aria-label={title}>
      <header><div><h3>{title}</h3></div><button type="button" className="skm-x" onClick={onClose} aria-label="Fermer"><X/></button></header>
      {children}<footer>{footer}</footer></div></div>;
}

function RequiredPicker({value,onChange}){
  return <div className="skm-reqPicker" role="radiogroup" aria-label="Niveau requis">{LEVELS.map(l=>
    <button type="button" key={l.value} role="radio" aria-checked={value===l.value} className={value===l.value?"active":""} onClick={()=>onChange(l.value)} title={l.desc}><b>{l.value}</b>{l.label}</button>)}</div>;
}

function MachinePicker({data,busy,onClose,onSubmit}){
  const used=new Set(data.elements.filter(e=>e.machine_tag).map(e=>e.machine_tag));
  const [unit,setUnit]=useState(data.units[0]||""),[q,setQ]=useState(""),[picked,setPicked]=useState(new Set()),[req,setReq]=useState(DEFAULT_REQUIRED);
  const machines=useMemo(()=>data.machines.filter(m=>(!unit||m.unite===unit)&&(!q||normKey(m.tag+" "+m.designation).includes(normKey(q)))),[data,unit,q]);
  const free=machines.filter(m=>!used.has(m.tag));
  const flip=tag=>setPicked(s=>{const n=new Set(s);n.has(tag)?n.delete(tag):n.add(tag);return n;});
  const submit=()=>onSubmit([...picked].map(tag=>{const m=data.machines.find(x=>x.tag===tag);return {type:"machine",machine_tag:m.tag,code:m.tag,libelle:m.designation||m.tag,unite:m.unite,niveau_requis:req};}));
  return <Dialog title="Ajouter des machines à la matrice" onClose={onClose} footer={<><span className="skm-meta">{picked.size} sélectionnée(s)</span><span className="skm-spacer"/>
    <button type="button" className="skm-btn" onClick={onClose}>Annuler</button><button type="button" className="skm-btn go" disabled={busy||!picked.size} onClick={submit}><Plus/> Ajouter {picked.size||""}</button></>}>
    <p className="skm-meta">Le code de colonne est le TAG de la machine. Chaque machine est rattachée à son unité.</p>
    <div className="skm-toolbar">
      <select value={unit} onChange={e=>setUnit(e.target.value)} aria-label="Unité"><option value="">Toutes les unités du groupe</option>{data.units.map(u=><option key={u} value={u}>{unitLabel(u)}</option>)}</select>
      <label className="skm-search"><Search/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="TAG ou désignation…"/></label>
      <button type="button" className="skm-btn" onClick={()=>setPicked(s=>new Set([...s,...free.map(m=>m.tag)]))} disabled={!free.length}>Tout cocher ({free.length})</button>
    </div>
    <div className="skm-pickList">{!machines.length?<div className="skm-empty">Aucune machine active dans cette unité.</div>:machines.map(m=>{const isUsed=used.has(m.tag);return <label key={m.tag} className={"skm-pick"+(isUsed?" used":"")+(picked.has(m.tag)?" on":"")}>
      <input type="checkbox" disabled={isUsed} checked={picked.has(m.tag)} onChange={()=>flip(m.tag)}/><span className="skm-codeTag">{m.tag}</span><span>{m.designation||"—"}</span><small>{isUsed?"déjà dans la matrice":unitLabel(m.unite)}</small></label>;})}</div>
    <div className="skm-field"><span>Niveau requis pour ces machines</span><RequiredPicker value={req} onChange={setReq}/></div>
  </Dialog>;
}

function ElementForm({data,element,busy,onClose,onSubmit}){
  const isMachine=element?.type==="machine";
  const nextCode=()=>{const n=Math.max(0,...data.elements.map(e=>Number(String(e.code).match(/^C-(\d+)$/i)?.[1]||0)))+1;return "C-"+String(n).padStart(2,"0");};
  const [form,setForm]=useState({code:element?.code||nextCode(),libelle:element?.libelle||"",categorie:element?.categorie||"",unite:element?.unite||"",niveau_requis:element?.niveau_requis??DEFAULT_REQUIRED});
  const set=(k,v)=>setForm(f=>({...f,[k]:v}));
  const body={...form,unite:form.unite||null};
  if(isMachine)delete body.unite;
  return <Dialog title={element?"Modifier « "+element.code+" »":"Nouvelle compétence"} onClose={onClose} footer={<><span className="skm-spacer"/>
    <button type="button" className="skm-btn" onClick={onClose}>Annuler</button><button type="button" className="skm-btn go" disabled={busy||!form.libelle.trim()||!form.code.trim()} onClick={()=>onSubmit(body)}><Check/> Enregistrer</button></>}>
    <div className="skm-form">
      <label className="skm-field"><span>Code de colonne (clé de l'import Excel)</span><input value={form.code} maxLength={40} onChange={e=>set("code",e.target.value.toUpperCase())}/></label>
      <label className="skm-field"><span>Libellé</span><input value={form.libelle} maxLength={160} onChange={e=>set("libelle",e.target.value)} placeholder="Ex. Consignation LOTO, Réglage format blistéreuse…"/></label>
      <label className="skm-field"><span>Catégorie</span><input list="skm-cats" value={form.categorie} maxLength={60} onChange={e=>set("categorie",e.target.value)}/><datalist id="skm-cats">{COMPETENCE_CATEGORIES.map(c=><option key={c} value={c}/>)}</datalist></label>
      {!isMachine&&<label className="skm-field"><span>Unité concernée</span><select value={form.unite} onChange={e=>set("unite",e.target.value)}><option value="">Tout le groupe</option>{data.units.map(u=><option key={u} value={u}>{unitLabel(u)}</option>)}</select></label>}
      {isMachine&&<p className="skm-meta">Machine {element.machine_tag} · {unitLabel(element.unite)} (l'unité suit la machine).</p>}
      <div className="skm-field full"><span>Niveau requis</span><RequiredPicker value={Number(form.niveau_requis)} onChange={v=>set("niveau_requis",v)}/></div>
    </div>
  </Dialog>;
}
