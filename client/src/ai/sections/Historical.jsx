import React, {useState} from "react";
import {Search, ExternalLink} from "lucide-react";
import {useT, useFetch, Card, Loading, ErrorBox, Filters, SourceModal, fmtDate, qs, Empty} from "../aiShared.jsx";

export default function Historical({options,focus}){
  const t=useT();
  const [q,setQ]=useState(focus?.q||"");
  const [query,setQuery]=useState(focus?.q||"");
  const [filters,setFilters]=useState({});
  const [source,setSource]=useState("");
  const ready=query||Object.values(filters).some(Boolean);
  const {data,loading,error}=useFetch(ready?"/api/ai/recherche?"+qs({q:query,...filters,source,limit:100}):null);
  const [src,setSrc]=useState(null);
  const examples=[t("moteur","motor"),t("roulement bruit","bearing noise"),t("fuite vérin","cylinder leak"),t("chauffage","heating"),t("décalage impression date","date printing offset"),"8549"];
  return <div className="aimi-section">
    <div className="aimi-head"><h2>Historical Intelligence</h2><p>{t("Recherche dans les WO, réalisations PM et pièces : par machine, composant, symptôme, type, date, unité, référence OT ou mots-clés. La recherche reconnaît les synonymes français/anglais d'un même composant (ex. roulement = bearing).","Search WOs, PM completions and parts by machine, component, symptom, type, date, unit, WO reference or keywords. French/English synonyms of the same component are recognised (e.g. roulement = bearing).")}</p></div>
    <form className="aimi-search" onSubmit={e=>{e.preventDefault();setQuery(q.trim());}}>
      <Search/><input value={q} onChange={e=>setQ(e.target.value)} placeholder={t("Ex. : panne de chauffage, roulement, WO 8549…","E.g. heating failure, bearing, WO 8549…")} maxLength={300}/>
      <select value={source} onChange={e=>setSource(e.target.value)}><option value="">{t("Toutes sources","All sources")}</option><option value="WO">Work Orders</option><option value="PM">{t("Réalisations PM","PM completions")}</option><option value="PIECE">{t("Pièces","Spare parts")}</option></select>
      <button type="submit" className="aimi-btn primary">{t("Rechercher","Search")}</button></form>
    <p className="aimi-examples">{examples.map(x=><button type="button" key={x} onClick={()=>{setQ(x);setQuery(x);}}>{x}</button>)}</p>
    <Filters filters={filters} setFilters={setFilters} options={options} show={["site","unite","machine","start","end"]}/>
    <ErrorBox error={error}/>
    {!ready?<Empty>{t("Saisissez une recherche ou choisissez un filtre.","Enter a search or choose a filter.")}</Empty>:loading&&!data?<Loading label={t("Recherche…","Searching…")}/>:data&&<Card title={`${data.total} ${t("résultat(s)","result(s)")}`+(data.concepts.length?" · "+t("concepts reconnus","recognised concepts")+" : "+data.concepts.join(", "):"")}>
      {data.resultats.length?<div className="aimi-results">{data.resultats.map(r=><article key={r.type+r.id} className="aimi-result">
        <div className="aimi-result-head"><span className={"aimi-chip "+(r.type==="WO"?"ai":r.type==="PM"?"ok":"warn")}>{r.type}</span><b>{r.type==="WO"?"WO "+(r.ref||r.id):r.ref}</b><span>{fmtDate(r.date)}</span><span><b>{r.machine}</b> {r.designation}</span><span className="muted">{r.unite}</span>
          {r.type!=="PIECE"&&<button type="button" className="aimi-btn xs" onClick={()=>setSrc({id:r.id,type:r.type,wo:r.ref})}><ExternalLink/>VIEW SOURCE</button>}</div>
        <p><b>{r.titre}</b>{r.texte?<> — <span className="muted">{r.texte}</span></>:null}</p>
        <p className="aimi-note">{r.technicien?r.technicien+" · ":""}{r.downtime!=null?r.downtime+" min · ":""}{r.statut?r.statut+" · ":""}{r.correspondances.length?t("Correspondances","Matches")+" : "+r.correspondances.join(", "):""}</p>
      </article>)}</div>:<Empty>{t("Aucune intervention ne correspond.","No matching intervention.")}</Empty>}
    </Card>}
    {src&&<SourceModal source={src} onClose={()=>setSrc(null)}/>}
  </div>;
}
