// « Pièce en stock ? » sur l'Accueil, pour tout utilisateur connecté : en stock oui / non et magasins, sans quantité ni prix.
import React,{useEffect,useRef,useState} from "react";
import {Search,PackageCheck,PackageX} from "lucide-react";

export default function PartLookup({api}){
  const [q,setQ]=useState(""),[rows,setRows]=useState(null),[err,setErr]=useState(""),seq=useRef(0);
  useEffect(()=>{const t=q.trim();if(t.length<2){setRows(null);return;}
    const n=++seq.current;const h=setTimeout(()=>api("/api/stock/en-stock?q="+encodeURIComponent(t))
      .then(r=>{if(n===seq.current){setRows(r);setErr("");}}).catch(e=>{if(n===seq.current)setErr(e.message);}),250);
    return ()=>clearTimeout(h);},[q]);
  return <section className="hm-panel stk-lookup" aria-label="Pièce en stock ?">
    <div className="hm-panelHead"><div><h3>Pièce en stock ?</h3><span className="stk-lookupSub">Tapez une référence, une désignation ou un code ERP.</span></div></div>
    <div className="stk-lookupField"><Search aria-hidden="true"/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Ex. roulement 6204" aria-label="Rechercher une pièce"/></div>
    {err&&<p className="stk-lookupMsg">{err}</p>}
    {rows&&!rows.length&&<p className="stk-lookupMsg">Aucune pièce trouvée.</p>}
    {rows&&rows.length>0&&<ul className="stk-lookupList">{rows.map(r=><li key={r.reference}>
      <div><strong>{r.reference}</strong><small>{r.designation}</small></div>
      {r.en_stock?<span className="stk-lookupTag ok"><PackageCheck/> En stock<small>{r.magasins.join(", ")}</small></span>
        :<span className="stk-lookupTag out"><PackageX/> Rupture</span>}</li>)}</ul>}
  </section>;
}
