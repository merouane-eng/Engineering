// Sélection de plusieurs unités : boutons à cocher regroupés par famille (Stérile, OSD, Électricité…).
import React,{useState} from "react";
import {Check,X,Search} from "lucide-react";
import {groupLocalisations,localisationLabel,localisationSite} from "../locationModel.js";

export function UnitPicker({units,value,onChange,emptyLabel="Aucune unité"}){
  const [q,setQ]=useState("");
  const all=[...new Set([...(units||[]),...(value||[])])];
  // Le site n'est ajouté que si deux unités portent le même nom (ex. Électricité S01 / S02).
  const dup=new Set(all.map(localisationLabel).filter((l,i,a)=>a.indexOf(l)!==i));
  const name=u=>localisationLabel(u)+(dup.has(localisationLabel(u))?" · "+localisationSite(u).replace("Site 0","S"):"");
  const has=u=>value.includes(u);
  const toggle=u=>onChange(has(u)?value.filter(x=>x!==u):[...value,u]);
  const groups=groupLocalisations(all).map(g=>({...g,items:g.items.filter(u=>!q||name(u).toLowerCase().includes(q.toLowerCase()))})).filter(g=>g.items.length);
  return <div className="stk-units">
    <div className="stk-unitsHead">
      <strong className="stk-unitsCount">{value.length?value.length+(value.length>1?" unités choisies":" unité choisie"):emptyLabel}</strong>
      {all.length>8&&<div className="stk-search stk-unitsSearch"><Search/><input placeholder="Chercher une unité…" value={q} onChange={e=>setQ(e.target.value)} aria-label="Chercher une unité"/></div>}
      {value.length>0&&<button type="button" className="stk-mini" onClick={()=>onChange([])}><X/> Tout effacer</button>}
    </div>
    <div className="stk-unitRows">{groups.map(g=>{const n=g.items.filter(has).length,allOn=n===g.items.length;
      return <div key={g.id} className="stk-unitRow" role="group" aria-label={g.label}>
        <div className="stk-unitFam"><span>{g.label}</span>
          <button type="button" className={"stk-unitAll"+(allOn?" on":"")} onClick={()=>onChange(allOn?value.filter(u=>!g.items.includes(u)):[...new Set([...value,...g.items])])}>{allOn?"Décocher":"Tout cocher"}</button></div>
        <div className="stk-unitBtns">{g.items.map(u=><button type="button" key={u} role="checkbox" aria-checked={has(u)} className={"stk-unitBtn"+(has(u)?" on":"")} onClick={()=>toggle(u)} title={name(u)}>
          <span className="stk-unitBox">{has(u)&&<Check/>}</span><span className="stk-unitName">{name(u)}</span></button>)}</div>
      </div>;})}</div>
  </div>;
}

// Sélection de plusieurs personnes (responsables, magasiniers) : puces + recherche.
export const personName=p=>[p?.nom,p?.prenom].filter(Boolean).join(" ");
export function PeoplePicker({people,value,onChange,label,emptyLabel="Personne",placeholder="Chercher un nom ou une fonction…"}){
  const [q,setQ]=useState(""),[open,setOpen]=useState(false);
  const chosen=new Set(value.map(v=>v.id));
  const norm=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const hits=people.filter(p=>!chosen.has(p.id)&&(!q||norm(personName(p)+" "+(p.fonction||"")+" "+(p.service||"")).includes(norm(q)))).slice(0,8);
  const add=p=>{onChange([...value,{id:p.id,nom:personName(p)}]);setQ("");};
  return <div className="stk-people" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(false);}}>
    <div className="stk-peopleChips" aria-label={label}>
      {value.length?value.map(v=><span key={v.id} className="stk-personChip">{v.nom||people.find(p=>p.id===v.id)&&personName(people.find(p=>p.id===v.id))||"—"}
        <button type="button" onClick={()=>onChange(value.filter(x=>x.id!==v.id))} aria-label={"Retirer "+(v.nom||"")}><X/></button></span>)
        :<span className="stk-peopleEmpty">{emptyLabel}</span>}
    </div>
    <div className="stk-search stk-peopleSearch"><Search/><input value={q} placeholder={placeholder} aria-label={label} onFocus={()=>setOpen(true)}
      onChange={e=>{setQ(e.target.value);setOpen(true);}} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();if(hits[0])add(hits[0]);}if(e.key==="Escape")setOpen(false);}}/></div>
    {open&&<div className="stk-peopleList" role="listbox">{hits.length?hits.map(p=><button type="button" role="option" aria-selected="false" key={p.id} className="stk-peopleOpt" onClick={()=>add(p)}>
        <span className="stk-unitBox"/><span><strong>{personName(p)}</strong>{(p.fonction||p.service)&&<small>{[p.fonction,p.service].filter(Boolean).join(" · ")}</small>}</span></button>)
      :<div className="stk-peopleNone">{people.length?"Aucune personne trouvée":"Liste des personnes indisponible"}</div>}</div>}
  </div>;
}
