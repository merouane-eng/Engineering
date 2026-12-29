import { Paged } from "../../table/Pager.jsx";
import React, {useState} from "react";
import {ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, ReferenceLine} from "recharts";
import {Radar, AlertTriangle, Info, GitBranch, Save} from "lucide-react";
import {useT, useAi, useFetch, Card, Loading, ErrorBox, Filters, Level, fmtDate, qs, Empty, CHART} from "../aiShared.jsx";

export default function Predictive({options,focus,go}){
  const t=useT();const {api}=useAi();
  const [filters,setFilters]=useState({});
  const {data,loading,error,reload}=useFetch("/api/ai/risque?"+qs({...filters,lang:t("fr","en")}));
  const [sel,setSel]=useState(focus?.machine||null);
  const [showInsufficient,setShowInsufficient]=useState(false);
  const [msg,setMsg]=useState("");
  const rows=(data?.machines||[]).filter(r=>showInsufficient||r.niveau!=="INSUFFICIENT_DATA");
  const current=(data?.machines||[]).find(r=>r.machine===sel);
  async function save(){
    try{await api("/api/ai/analyses",{method:"POST",body:JSON.stringify({type:"risque",titre:t("Évaluation des risques","Risk assessment")+(filters.unite?" — "+filters.unite:""),unite:filters.unite,
      resultat:{date:data.date,methode:data.methode,machines:data.machines.slice(0,80)}})});setMsg(t("Évaluation enregistrée.","Assessment saved."));}catch(e){setMsg(e.message);}
  }
  return <div className="aimi-section">
    <div className="aimi-head"><h2>Predictive Maintenance</h2><p>{t("Évaluation statistique du risque de panne par équipement (LOW, MEDIUM, HIGH, CRITICAL).","Statistical failure-risk assessment per equipment (LOW, MEDIUM, HIGH, CRITICAL).")}</p></div>
    <div className="aimi-banner muted"><Info/><span>{data?.methode||t("Aucune date de panne n'est prédite.","No failure date is predicted.")}</span></div>
    <Filters filters={filters} setFilters={setFilters} options={options} show={["site","unite","machine","criticite"]}/>
    <div className="aimi-toolbar"><label className="check"><input type="checkbox" checked={showInsufficient} onChange={e=>setShowInsufficient(e.target.checked)}/>{t("Afficher les équipements sans données suffisantes","Show equipment with insufficient data")}</label>
      {data&&<button type="button" className="aimi-btn" onClick={save}><Save/>{t("Enregistrer l'évaluation","Save assessment")}</button>}{msg&&<span className="aimi-note">{msg}</span>}</div>
    <ErrorBox error={error} onRetry={reload}/>
    {loading&&!data?<Loading/>:data&&<div className="aimi-split">
      <Card title={t("Équipements nécessitant une attention prioritaire","Equipment needing priority attention")} icon={Radar}>
        {rows.length?<Paged rows={rows}>{(pageRows,start)=><div className="aimi-scroll"><table className="aimi-table"><thead><tr><th>#</th><th>{t("Équipement","Equipment")}</th><th>{t("Niveau","Level")}</th><th>Score</th><th>{t("Facteur principal","Main factor")}</th></tr></thead>
          <tbody>{pageRows.map((r,i)=><tr key={r.machine} className={"click "+(sel===r.machine?"sel":"")} onClick={()=>setSel(r.machine)}><td>{start+i+1}</td><td><b>{r.machine}</b><small>{r.designation} · {r.unite}{r.critique?" · ★":""}</small></td><td><Level value={r.niveau}/></td><td>{r.score??"—"}</td><td className="muted">{r.facteurs[0]?.label||"—"}</td></tr>)}</tbody></table></div>}</Paged>:<Empty>—</Empty>}
      </Card>
      <Card title={current?current.machine+" — "+current.designation:t("Détail du risque","Risk detail")}>
        {!current?<Empty>{t("Sélectionnez un équipement.","Select equipment.")}</Empty>:<div className="aimi-risk">
          <div className="aimi-risk-top"><Level value={current.niveau}/>{current.score!=null&&<div className="aimi-gauge" style={{"--v":current.score}}><b>{current.score}</b><small>/100</small></div>}</div>
          {current.niveau==="INSUFFICIENT_DATA"&&<div className="aimi-banner muted"><AlertTriangle/><b>INSUFFICIENT DATA FOR RELIABLE PREDICTION</b></div>}
          <h4>{t("Facteurs de risque","Risk factors")}</h4>
          {current.facteurs.length?<ul className="aimi-factors">{current.facteurs.map(f=><li key={f.key}><span>{f.label}</span><em>{String(f.value)}</em><b>+{f.points}</b></li>)}</ul>:<p className="aimi-note">{t("Aucun facteur significatif.","No significant factor.")}</p>}
          <h4>{t("Évolution du risque (6 mois)","Risk trend (6 months)")}</h4>
          <ResponsiveContainer width="100%" height={150}><LineChart data={current.historique}><XAxis dataKey="date" tick={{fontSize:10,fill:"var(--apx-muted)"}} tickFormatter={v=>String(v).slice(0,7)}/><YAxis domain={[0,100]} tick={{fontSize:10,fill:"var(--apx-muted)"}}/>
            <ReferenceLine y={60} stroke={CHART.red} strokeDasharray="4 4"/><ReferenceLine y={40} stroke={CHART.orange} strokeDasharray="4 4"/><Tooltip {...CHART.tooltip}/><Line dataKey="score" stroke={CHART.blue} strokeWidth={2} isAnimationActive={false}/></LineChart></ResponsiveContainer>
          <h4>{t("Historique utilisé","History used")}</h4>
          <p className="aimi-note">{current.donnees.pannes} WO ({fmtDate(current.donnees.premiere)} → {fmtDate(current.donnees.derniere)}) · {current.donnees.releves} {t("relevés Operating Time","Operating Time readings")} · {current.donnees.pm} PM{current.mtbf!=null?" · MTBF 180 j : "+current.mtbf+" h":""}</p>
          <h4>{t("Inspection recommandée","Recommended inspection")}</h4>{current.inspection.length?<ul className="aimi-ul">{current.inspection.map((x,i)=><li key={i}>{x}</li>)}</ul>:<p className="aimi-note">—</p>}
          <h4>{t("Actions préventives suggérées","Suggested preventive actions")}</h4>{current.actionsPreventives.length?<ul className="aimi-ul">{current.actionsPreventives.map((x,i)=><li key={i}>{x}</li>)}</ul>:<p className="aimi-note">—</p>}
          <p className="aimi-note">{t("Estimation statistique, pas une certitude. À valider par l'équipe maintenance.","Statistical estimate, not a certainty. To be validated by the maintenance team.")}</p>
          <div className="aimi-actions-row"><button type="button" className="aimi-btn" onClick={()=>go("rca",{machine:current.machine})}><GitBranch/>{t("Analyser les causes","Analyse causes")}</button><button type="button" className="aimi-btn" onClick={()=>go("failures",{machine:current.machine})}>{t("Pannes répétitives","Repeated failures")}</button></div>
        </div>}
      </Card>
    </div>}
  </div>;
}
