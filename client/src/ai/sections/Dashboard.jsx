import React, {useState} from "react";
import {ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ComposedChart, Line, ScatterChart, Scatter, ZAxis, LineChart, Legend, Cell} from "recharts";
import {Activity, Repeat, AlertOctagon, Lightbulb, ListChecks, Brain, Siren, Clock, Timer, Gauge} from "lucide-react";
import {useT, useFetch, Kpi, Card, Loading, ErrorBox, Filters, Level, fmtDate, fmtNum, qs, Empty} from "../aiShared.jsx";

const AX={fontSize:11,fill:"var(--aimi-muted)"};
const TT={contentStyle:{background:"#0f1b33",border:"1px solid #24365c",borderRadius:8,color:"#e6edf7",fontSize:12}};
const TONE={LOW:"#22c55e",MEDIUM:"#f59e0b",HIGH:"#f97316",CRITICAL:"#ef4444"};

export default function Dashboard({options,go}){
  const t=useT();
  const [filters,setFilters]=useState({});
  const {data:d,loading,error,reload}=useFetch("/api/ai/dashboard?"+qs({...filters,lang:t("fr","en")}),[]);
  return <div className="aimi-section">
    <div className="aimi-head"><h2>AI Dashboard</h2><p>{t("Centre de pilotage calculé sur les interventions réelles d'Engineering.","Control centre computed from Engineering's real interventions.")}</p></div>
    <Filters filters={filters} setFilters={setFilters} options={options}/>
    <ErrorBox error={error} onRetry={reload}/>
    {loading&&!d?<Loading/>:d&&<>
      <div className="aimi-kpis">
        <Kpi icon={Activity} label={t("Interventions analysées","Interventions analysed")} value={fmtNum(d.kpi.interventions,0)} sub={fmtNum(d.kpi.arretHeures)+" h "+t("d'arrêt","downtime")}/>
        <Kpi icon={Repeat} tone="warn" label={t("Pannes répétitives","Repeated failures")} value={d.kpi.repetitives} sub={t("familles détectées","families detected")}/>
        <Kpi icon={AlertOctagon} tone="high" label={t("Équipements à risque élevé","High-risk equipment")} value={d.kpi.risqueEleve} sub="HIGH + CRITICAL"/>
        <Kpi icon={Lightbulb} label={t("Causes probables identifiées","Probable causes identified")} value={d.kpi.causesProbables} sub={t("hypothèses à vérifier","hypotheses to verify")}/>
        <Kpi icon={ListChecks} tone="ok" label={t("Recommandations","Recommendations")} value={d.kpi.recommandations} sub={t("enregistrées","saved")}/>
        <Kpi icon={Brain} tone="ai" label={t("Analyses effectuées","Analyses performed")} value={d.kpi.analyses}/>
        <Kpi icon={Siren} tone="crit" label={t("Alertes critiques","Critical alerts")} value={d.kpi.alertesCritiques}/>
        <Kpi icon={Clock} label={t("Données chargées","Data loaded")} value={fmtDate(d.chargeLe).slice(11)||"—"} sub={fmtDate(d.chargeLe).slice(0,10)}/>
      </div>
      <div className="aimi-grid2">
        <Card title={t("Top 10 des équipements les plus défaillants","Top 10 most failing equipment")}>
          {d.topMachines.length?<ResponsiveContainer width="100%" height={300}><BarChart data={d.topMachines} layout="vertical" margin={{left:10,right:16}}>
            <CartesianGrid stroke="var(--aimi-grid)" horizontal={false}/><XAxis type="number" tick={AX}/><YAxis type="category" dataKey="machine" width={86} tick={AX}/>
            <Tooltip {...TT} formatter={(v,n)=>[v,n==="pannes"?t("Pannes","Failures"):t("Arrêt (h)","Downtime (h)")]} labelFormatter={(l)=>{const m=d.topMachines.find(x=>x.machine===l);return l+" — "+(m?.designation||"");}}/>
            <Bar dataKey="pannes" fill="#3b82f6" radius={[0,4,4,0]} isAnimationActive={false} onClick={x=>go("failures",{machine:x.machine})} cursor="pointer"/></BarChart></ResponsiveContainer>:<Empty>{t("Aucune panne sur ce périmètre.","No failures in this scope.")}</Empty>}
        </Card>
        <Card title={t("Pareto des causes de panne (type)","Failure cause Pareto (type)")}>
          {d.pareto.length?<ResponsiveContainer width="100%" height={300}><ComposedChart data={d.pareto} margin={{bottom:60}}>
            <CartesianGrid stroke="var(--aimi-grid)" vertical={false}/><XAxis dataKey="label" tick={{...AX,fontSize:10}} angle={-35} textAnchor="end" interval={0} height={70}/>
            <YAxis yAxisId="l" tick={AX}/><YAxis yAxisId="r" orientation="right" domain={[0,100]} tick={AX} unit="%"/><Tooltip {...TT}/>
            <Bar yAxisId="l" dataKey="n" name={t("Pannes","Failures")} fill="#6366f1" isAnimationActive={false}/><Line yAxisId="r" dataKey="cumul" name={t("Cumul %","Cumulative %")} stroke="#22d3ee" strokeWidth={2} dot={{r:2}} isAnimationActive={false}/></ComposedChart></ResponsiveContainer>:<Empty>—</Empty>}
        </Card>
        <Card title={t("Évolution mensuelle des pannes","Monthly failure trend")}>
          <ResponsiveContainer width="100%" height={260}><ComposedChart data={d.evolution}>
            <CartesianGrid stroke="var(--aimi-grid)" vertical={false}/><XAxis dataKey="mois" tick={AX}/><YAxis yAxisId="l" tick={AX}/><YAxis yAxisId="r" orientation="right" tick={AX}/><Tooltip {...TT}/><Legend wrapperStyle={{fontSize:12}}/>
            <Bar yAxisId="l" dataKey="pannes" name={t("Pannes","Failures")} fill="#3b82f6" isAnimationActive={false}/><Line yAxisId="r" dataKey="heures" name={t("Arrêt (h)","Downtime (h)")} stroke="#f59e0b" strokeWidth={2} isAnimationActive={false}/></ComposedChart></ResponsiveContainer>
        </Card>
        <Card title={t("Comparaison des pannes par unité","Failures by unit")}>
          <ResponsiveContainer width="100%" height={260}><BarChart data={d.unites}>
            <CartesianGrid stroke="var(--aimi-grid)" vertical={false}/><XAxis dataKey="unite" tick={AX}/><YAxis tick={AX}/><Tooltip {...TT}/><Legend wrapperStyle={{fontSize:12}}/>
            <Bar dataKey="pannes" name={t("Pannes","Failures")} fill="#6366f1" isAnimationActive={false}/><Bar dataKey="heures" name={t("Arrêt (h)","Downtime (h)")} fill="#22d3ee" isAnimationActive={false}/></BarChart></ResponsiveContainer>
        </Card>
        <Card title={t("Analyse MTBF / MTTR (machines critiques)","MTBF / MTTR analysis (critical machines)")}>
          {d.mtbfMttr.filter(x=>x.mtbf!=null&&x.mttr!=null).length?<ResponsiveContainer width="100%" height={280}><ScatterChart margin={{top:10,right:16,bottom:20}}>
            <CartesianGrid stroke="var(--aimi-grid)"/><XAxis type="number" dataKey="mtbf" name="MTBF" unit=" h" tick={AX}/><YAxis type="number" dataKey="mttr" name="MTTR" unit=" min" tick={AX}/><ZAxis dataKey="pannes" range={[40,260]}/>
            <Tooltip {...TT} cursor={{strokeDasharray:"3 3"}} formatter={(v,n)=>[v,n]} labelFormatter={()=>""} content={({payload})=>payload?.[0]?<div className="aimi-tt"><b>{payload[0].payload.machine}</b> {payload[0].payload.designation}<br/>MTBF {payload[0].payload.mtbf} h · MTTR {payload[0].payload.mttr} min · {payload[0].payload.pannes} {t("pannes","failures")}</div>:null}/>
            <Scatter data={d.mtbfMttr.filter(x=>x.mtbf!=null&&x.mttr!=null)} fill="#f97316" isAnimationActive={false}/></ScatterChart></ResponsiveContainer>:<Empty>{t("Pas de relevé Operating Time sur ce périmètre : MTBF non calculable.","No Operating Time readings in this scope: MTBF cannot be computed.")}</Empty>}
          <p className="aimi-note">{t("En bas à droite : fiable et rapide à réparer. En haut à gauche : à traiter en priorité.","Bottom right: reliable and quick to repair. Top left: priority.")}</p>
        </Card>
        <Card title={t("Historique des risques (6 mois)","Risk history (6 months)")}>
          <ResponsiveContainer width="100%" height={280}><LineChart data={d.historiqueRisque}>
            <CartesianGrid stroke="var(--aimi-grid)" vertical={false}/><XAxis dataKey="date" tick={AX} tickFormatter={v=>String(v).slice(0,7)}/><YAxis tick={AX} allowDecimals={false}/><Tooltip {...TT}/><Legend wrapperStyle={{fontSize:12}}/>
            <Line dataKey="eleve" name="HIGH + CRITICAL" stroke="#f97316" strokeWidth={2} isAnimationActive={false}/><Line dataKey="critique" name="CRITICAL" stroke="#ef4444" strokeWidth={2} isAnimationActive={false}/></LineChart></ResponsiveContainer>
        </Card>
      </div>
      <Card title={t("Carte de criticité des équipements","Equipment criticality map")} actions={<div className="aimi-legend">{Object.entries(TONE).map(([k,c])=><span key={k}><i style={{background:c}}/>{k} ({d.niveaux[k]})</span>)}<span><i style={{background:"#475569"}}/>{t("Données insuffisantes","Insufficient data")} ({d.niveaux.INSUFFICIENT_DATA})</span></div>}>
        <div className="aimi-heat">{d.carteCriticite.map(m=><button type="button" key={m.machine} className={"aimi-heat-cell "+m.niveau} style={{"--s":m.score/100}} title={`${m.machine} ${m.designation} — ${m.niveau} (${m.score}/100)`} onClick={()=>go("predictive",{machine:m.machine})}><b>{m.machine}</b><small>{m.unite}</small><em>{m.score}</em></button>)}</div>
      </Card>
      <div className="aimi-grid2">
        <Card title={t("Pannes répétitives prioritaires","Priority repeated failures")}>
          {d.topRepetitives.length?<table className="aimi-table"><thead><tr><th>{t("Équipement","Equipment")}</th><th>{t("Type","Type")}</th><th>Occ.</th><th>{t("Arrêt","Downtime")}</th><th>{t("Criticité","Criticality")}</th></tr></thead>
            <tbody>{d.topRepetitives.map(c=><tr key={c.id} className="click" onClick={()=>go("failures",{cluster:c.id,machine:c.machine})}><td><b>{c.machine}</b><small>{c.designation}</small></td><td>{c.type}</td><td>{c.occurrences}</td><td>{c.downtimeHeures} h</td><td><Level value={c.criticite}/></td></tr>)}</tbody></table>:<Empty>{t("Aucune panne répétitive détectée.","No repeated failures detected.")}</Empty>}
        </Card>
        <Card title={t("Augmentation anormale de la fréquence","Abnormal frequency increase")}>
          {d.anomalies.length?<table className="aimi-table"><thead><tr><th>{t("Équipement","Equipment")}</th><th>{t("90 derniers j","Last 90 d")}</th><th>{t("Moyenne 90 j avant","Prior 90 d avg")}</th><th>Ratio</th></tr></thead>
            <tbody>{d.anomalies.map(a=><tr key={a.machine} className="click" onClick={()=>go("predictive",{machine:a.machine})}><td><b>{a.machine}</b><small>{a.designation}</small></td><td>{a.dernier90}</td><td>{a.moyenne90}</td><td>{a.ratio?"×"+a.ratio:t("nouveau","new")}</td></tr>)}</tbody></table>:<Empty>{t("Aucune hausse anormale sur 90 jours.","No abnormal increase over 90 days.")}</Empty>}
        </Card>
      </div>
    </>}
  </div>;
}
