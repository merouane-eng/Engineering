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
