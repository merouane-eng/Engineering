// Tableau détaillé : tri par colonne, recherche, pagination et export CSV.
import React,{useMemo,useState} from "react";
import {ArrowDown,ArrowUp,ArrowUpDown,Download,Search} from "lucide-react";
import {translateText} from "../i18nLookup.js";
import {fmt} from "./charts.jsx";

function csvValue(v){const s=String(v??"");return /^[=+\-@\t\r]/.test(s)?"'"+s:s;}
export function downloadCSV(name,headers,rows){
 const esc=v=>'"'+csvValue(v).replaceAll('"','""')+'"';
 const content="﻿"+[headers.map(translateText),...rows].map(r=>r.map(esc).join(";")).join("\r\n");
 const url=URL.createObjectURL(new Blob([content],{type:"text/csv;charset=utf-8"}));
 const a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1500);
}

/**
 * @param {{columns:{key:string,label:string,type?:"number"|"text"|"date",digits?:number,render?:(row:any)=>any,csv?:(row:any)=>any}[],
 *   rows:any[],fileName:string,pageSize?:number,initialSort?:{key:string,dir:"asc"|"desc"},loading?:boolean,caption?:string}} props
 */
export default function DataTable({columns,rows,fileName,pageSize=15,initialSort,loading,caption}){
 const [query,setQuery]=useState(""),[sort,setSort]=useState(initialSort||{key:columns[0].key,dir:"asc"}),[page,setPage]=useState(0);
 const filtered=useMemo(()=>{
  const q=query.normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().trim();
  const base=q?rows.filter(r=>columns.some(c=>String(r[c.key]??"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().includes(q))):rows;
  const col=columns.find(c=>c.key===sort.key);const k=sort.key,d=sort.dir==="asc"?1:-1;
  return [...base].sort((a,b)=>{const x=a[k],y=b[k];
   if(x===null||x===undefined||x==="")return 1;if(y===null||y===undefined||y==="")return -1;
   return (col?.type==="number"?Number(x)-Number(y):String(x).localeCompare(String(y),"fr",{numeric:true}))*d;});
 },[rows,columns,query,sort]);
 const pages=Math.max(1,Math.ceil(filtered.length/pageSize)),current=Math.min(page,pages-1);
 const visible=filtered.slice(current*pageSize,current*pageSize+pageSize);
 const toggle=key=>{setPage(0);setSort(s=>s.key===key?{key,dir:s.dir==="asc"?"desc":"asc"}:{key,dir:columns.find(c=>c.key===key)?.type==="number"?"desc":"asc"});};
 const exportCSV=()=>downloadCSV(fileName,columns.map(c=>c.label),filtered.map(r=>columns.map(c=>c.csv?c.csv(r):c.type==="number"&&r[c.key]!=null?fmt(r[c.key],c.digits??1):r[c.key]??"")));
 const cell=(c,r)=>c.render?c.render(r):c.type==="number"?fmt(r[c.key],c.digits??1):(r[c.key]??"—");
 return <div className="sm-table">
  <div className="sm-tableBar">
   <label className="sm-search"><Search size={15}/><input type="search" value={query} placeholder="Rechercher dans le tableau" aria-label="Rechercher dans le tableau" onChange={e=>{setQuery(e.target.value);setPage(0);}}/></label>
   <span className="sm-tableCount">{filtered.length} ligne(s)</span>
   <button type="button" className="sm-export" onClick={exportCSV} disabled={!filtered.length}><Download size={14}/> Export CSV</button>
  </div>
  <div className="sm-tableWrap" tabIndex={0} aria-label={caption||"Tableau détaillé"}>
   <table>{caption&&<caption className="sm-srOnly">{caption}</caption>}
    <thead><tr>{columns.map(c=>{const active=sort.key===c.key;const Icon=!active?ArrowUpDown:sort.dir==="asc"?ArrowUp:ArrowDown;
     return <th key={c.key} scope="col" aria-sort={active?(sort.dir==="asc"?"ascending":"descending"):"none"} className={c.type==="number"?"num":""}>
      <button type="button" onClick={()=>toggle(c.key)}>{c.label}<Icon size={12}/></button></th>;})}</tr></thead>
    <tbody>{loading?Array.from({length:5},(_,i)=><tr key={i}>{columns.map(c=><td key={c.key}><span className="sm-skel sm-skel-line"/></td>)}</tr>):
     visible.length?visible.map((r,i)=><tr key={r.id??r.tag??r.name??i}>{columns.map(c=><td key={c.key} className={c.type==="number"?"num":""}>{cell(c,r)}</td>)}</tr>):
     <tr><td colSpan={columns.length} className="sm-tableEmpty">Aucune ligne ne correspond à la sélection.</td></tr>}</tbody>
   </table>
  </div>
  {pages>1&&<div className="sm-pager"><button type="button" onClick={()=>setPage(current-1)} disabled={current===0}>Précédent</button>
   <span>Page {current+1} / {pages}</span><button type="button" onClick={()=>setPage(current+1)} disabled={current>=pages-1}>Suivant</button></div>}
 </div>;
}
