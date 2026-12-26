import { Paged } from "../../table/Pager.jsx";
import React, {useState} from "react";
import {ResponsiveContainer, BarChart, Bar, XAxis, Tooltip} from "recharts";
import {History, GitBranch, Save, TrendingUp, TrendingDown, Minus, X} from "lucide-react";
import {useT, useAi, useFetch, Card, Loading, ErrorBox, Filters, Level, Confidence, SourceModal, fmtDate, qs, Empty, CHART} from "../aiShared.jsx";

export function FailureHistoryModal({cluster,onClose}){
  const t=useT();const [src,setSrc]=useState(null);
  const {data,loading}=useFetch("/api/ai/causes?"+qs({...(cluster.filters||{}),type:undefined,criticite:undefined,cluster:cluster.id,lang:t("fr","en")}));
  return <div className="aimi-modal" role="dialog" aria-modal="true" onClick={e=>e.target===e.currentTarget&&onClose()}>
    <div className="aimi-modal-box wide">
      <header><History/><h3>{t("Historique des pannes","Failure history")} — {cluster.machine} · {cluster.type}</h3><button type="button" className="aimi-icon" onClick={onClose}><X/></button></header>
      {loading?<Loading/>:<Paged rows={(data?.interventions||[])}>{pageRows=><table className="aimi-table"><thead><tr><th>WO</th><th>Date</th><th>{t("Problème","Problem")}</th><th>{t("Action réalisée","Action taken")}</th><th>{t("Technicien","Technician")}</th><th>{t("Arrêt","Downtime")}</th><th/></tr></thead>
        <tbody>{pageRows.map(p=><tr key={p.id}><td><b>{p.wo||"—"}</b></td><td>{fmtDate(p.date)}</td><td>{p.probleme}</td><td className="muted">{p.commentaire}</td><td>{p.technicien}</td><td>{p.downtime} min</td><td><button type="button" className="aimi-btn xs" onClick={()=>setSrc({id:p.id,type:"WO",wo:p.wo})}>VIEW SOURCE</button></td></tr>)}</tbody></table>}</Paged>}
      {src&&<SourceModal source={src} onClose={()=>setSrc(null)}/>}
    </div></div>;
}

const Trend=({v})=>{const t=useT();return v==="hausse"?<span className="aimi-chip crit"><TrendingUp/>{t("En hausse","Increasing")}</span>:v==="baisse"?<span className="aimi-chip ok"><TrendingDown/>{t("En baisse","Decreasing")}</span>:<span className="aimi-chip muted"><Minus/>{t("Stable","Stable")}</span>;};

export default function Failures({options,focus,go}){
  const t=useT();const {api}=useAi();
  const [filters,setFilters]=useState(focus?.machine?{machine:focus.machine}:{});
  const [min,setMin]=useState("");
  const {data,loading,error,reload}=useFetch("/api/ai/repetitives?"+qs({...filters,min,lang:t("fr","en")}));
  const [history,setHistory]=useState(null);
  const [msg,setMsg]=useState("");
  const [open,setOpen]=useState(focus?.cluster||null);
  async function save(){
    try{await api("/api/ai/analyses",{method:"POST",body:JSON.stringify({type:"repetitives",titre:t("Pannes répétitives","Repeated failures")+(filters.machine?" — "+filters.machine:filters.unite?" — "+filters.unite:""),machine:filters.machine,unite:filters.unite,periode_debut:filters.start,periode_fin:filters.end,
      sources:data.clusters.flatMap(c=>c.wos.map(w=>({id:w.id,wo:w.wo}))).slice(0,300),resultat:{clusters:data.clusters.slice(0,40).map(({evolution,firstHalfSpan,...c})=>c),anomalies:data.anomalies,filtres:filters}})});setMsg(t("Analyse enregistrée dans l'historique.","Analysis saved to history."));}
    catch(e){setMsg(e.message);}
  }
  return <div className="aimi-section">
    <div className="aimi-head"><h2>Repeated Failure Detection</h2><p>{t("Regroupement des pannes d'un même équipement par famille de composant ou de symptôme (pas seulement par mot commun).","Failures of the same equipment grouped by component or symptom family (not just shared words).")}</p></div>
    <Filters filters={filters} setFilters={setFilters} options={options}/>
    <div className="aimi-toolbar"><label>{t("Occurrences minimum","Minimum occurrences")} <input type="number" min="2" max="20" value={min} placeholder="3" onChange={e=>setMin(e.target.value)}/></label>
      {data&&<button type="button" className="aimi-btn" onClick={save}><Save/>{t("Enregistrer l'analyse","Save analysis")}</button>}{msg&&<span className="aimi-note">{msg}</span>}</div>
    <ErrorBox error={error} onRetry={reload}/>
    {loading&&!data?<Loading/>:data&&<>
      <p className="aimi-note">{data.interventions} {t("interventions analysées","interventions analysed")} · {data.clusters.length} {t("familles répétitives","repeated families")} ({t("seuil","threshold")} {data.seuil})</p>
      {!data.clusters.length&&<Empty>{t("Aucune panne répétitive sur ce périmètre.","No repeated failures in this scope.")}</Empty>}
      <div className="aimi-list">{data.clusters.map(c=><article key={c.id} className={"aimi-failure "+c.criticite+(open===c.id?" open":"")}>
        <header role="button" tabIndex={0} aria-expanded={open===c.id} onClick={()=>setOpen(open===c.id?null:c.id)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();setOpen(open===c.id?null:c.id);}}}>
          <div><b>{c.machine}</b> <span>{c.designation}</span><small>{c.unite}{c.critique?" · "+t("machine critique","critical machine"):""}</small></div>
          <div className="aimi-failure-type">{c.type}</div>
          <div className="aimi-failure-stats"><span><b>{c.occurrences}</b> {t("occurrences","occurrences")}</span><span><b>{c.downtimeHeures}</b> h</span><span>{t("tous les","every")} <b>{c.intervalleMedian??"—"}</b> j</span></div>
          <Level value={c.criticite}/>
        </header>
        {open===c.id&&<div className="aimi-failure-body">
          <div className="aimi-grid3">
            <div><h4>{t("Dates des interventions","Intervention dates")}</h4><p className="aimi-dates">{c.dates.map((d,i)=><span key={i}>{fmtDate(d)}</span>)}</p>
              <p className="aimi-note">{t("Première","First")} {fmtDate(c.premier)} · {t("dernière","last")} {fmtDate(c.dernier)} · {c.derniers90j} {t("sur 90 j","in last 90 d")}</p></div>
            <div><h4>{t("Composants concernés","Components involved")}</h4><p className="aimi-tags">{c.composants.length?c.composants.map(x=><span key={x.id}>{x.label} ×{x.n}</span>):"—"}</p>
              <h4>{t("Symptômes","Symptoms")}</h4><p className="aimi-tags">{c.symptomes.length?c.symptomes.map(x=><span key={x.id}>{x.label} ×{x.n}</span>):"—"}</p></div>
            <div><h4>{t("Évolution de la fréquence","Frequency trend")}</h4><Trend v={c.tendance}/>
              <ResponsiveContainer width="100%" height={90}><BarChart data={c.evolution}><XAxis dataKey="mois" hide/><Tooltip {...CHART.tooltip}/><Bar dataKey="n" fill={CHART.blue} isAnimationActive={false}/></BarChart></ResponsiveContainer>
              <p className="aimi-note">{t("Regroupement","Grouping")} : <Confidence value={c.confianceRegroupement}/></p></div>
          </div>
          <h4>{t("Actions précédemment effectuées","Previous actions")}</h4>
          <table className="aimi-table"><tbody>{c.actionsPrecedentes.map((a,i)=><tr key={i}><td><b>{a.wo}</b></td><td>{fmtDate(a.date)}</td><td>{a.technicien}</td><td className="muted">{a.action||"—"}</td></tr>)}</tbody></table>
          <div className="aimi-actions-row">
            <button type="button" className="aimi-btn primary" onClick={()=>setHistory({...c,filters})}><History/>VIEW FAILURE HISTORY</button>
            <button type="button" className="aimi-btn" onClick={()=>go("rca",{cluster:c.id,machine:c.machine,start:filters.start,end:filters.end,site:filters.site,unite:filters.unite,label:c.machine+" · "+c.type})}><GitBranch/>{t("Analyser les causes","Analyse root causes")}</button>
          </div>
        </div>}
      </article>)}</div>
      <div className="aimi-grid2">
        <Card title={t("Pièces remplacées fréquemment","Frequently replaced parts")}>{data.frequentParts.length?<table className="aimi-table"><thead><tr><th>{t("Machine","Machine")}</th><th>{t("Pièce","Part")}</th><th>{t("Fois","Times")}</th><th>WO</th></tr></thead><tbody>{data.frequentParts.slice(0,20).map((p,i)=><tr key={i}><td>{p.machine}</td><td>{p.reference||p.nom}</td><td>{p.fois}</td><td className="muted">{p.wos.slice(-5).join(", ")}</td></tr>)}</tbody></table>:<Empty>{t("Historique des pièces insuffisant.","Not enough parts history.")}</Empty>}</Card>
        <Card title={t("Augmentation anormale de la fréquence","Abnormal frequency increase")}>{data.anomalies.length?<table className="aimi-table"><tbody>{data.anomalies.map(a=><tr key={a.machine}><td><b>{a.machine}</b><small>{a.designation}</small></td><td>{a.dernier90} / 90 j</td><td>{t("moy.","avg")} {a.moyenne90}</td></tr>)}</tbody></table>:<Empty>—</Empty>}</Card>
      </div>
    </>}
    {history&&<FailureHistoryModal cluster={history} onClose={()=>setHistory(null)}/>}
  </div>;
}
