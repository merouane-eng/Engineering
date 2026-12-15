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
      <div className="stk-unitsSel" aria-live="polite">{value.length?value.map(u=><span key={u} className="stk-unitTag">{name(u)}
        <button type="button" aria-label={"Retirer "+name(u)} onClick={()=>toggle(u)}><X/></button></span>):<span className="stk-unitNone">{emptyLabel}</span>}</div>
      {value.length>0&&<button type="button" className="stk-mini" onClick={()=>onChange([])}>Tout effacer</button>}
    </div>
    {all.length>8&&<div className="stk-search stk-unitsSearch"><Search/><input placeholder="Chercher une unité…" value={q} onChange={e=>setQ(e.target.value)} aria-label="Chercher une unité"/></div>}
    <div className="stk-unitGroups">{groups.map(g=>{const allOn=g.items.every(has);
      return <fieldset key={g.id} className="stk-unitGroup"><legend>{g.label}
          <button type="button" className="stk-unitAll" onClick={()=>onChange(allOn?value.filter(u=>!g.items.includes(u)):[...new Set([...value,...g.items])])}>{allOn?"Aucune":"Toutes"}</button></legend>
        <div className="stk-unitBtns">{g.items.map(u=><button type="button" key={u} role="checkbox" aria-checked={has(u)} className={"stk-unitBtn"+(has(u)?" on":"")} onClick={()=>toggle(u)}>
          <span className="stk-unitBox">{has(u)&&<Check/>}</span>{name(u)}</button>)}</div></fieldset>;})}</div>
  </div>;
}
