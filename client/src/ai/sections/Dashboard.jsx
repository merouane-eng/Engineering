import React, {useMemo, useState} from "react";
import {ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ComposedChart, Line, Area, AreaChart, ScatterChart, Scatter, ZAxis, Cell, LabelList, ReferenceLine} from "recharts";
import {Bot, Stethoscope, BookOpenCheck, Activity, Repeat, AlertOctagon, Lightbulb, ListChecks, Siren, Radar, ChevronRight, TrendingUp, Factory, Crosshair, Map as MapIcon, Gauge, BarChart3} from "lucide-react";
import {useT, useFetch, Kpi, Card, Loading, ErrorBox, Filters, Level, fmtNum, qs, Empty, CHART, chartDefs, Legend2} from "../aiShared.jsx";

const median=xs=>{const a=xs.filter(v=>Number.isFinite(v)).sort((x,y)=>x-y);if(!a.length)return null;const m=Math.floor(a.length/2);return a.length%2?a[m]:(a[m-1]+a[m])/2;};
const short=(s,n=16)=>{s=String(s||"");return s.length>n?s.slice(0,n-1)+"…":s;};

export default function Dashboard({options,go}){
  const t=useT();
  const [filters,setFilters]=useState({});
  const {data:d,loading,error,reload}=useFetch("/api/ai/dashboard?"+qs({...filters,lang:t("fr","en")}),[]);
  const scatter=useMemo(()=>(d?.mtbfMttr||[]).filter(x=>x.mtbf!=null&&x.mttr!=null),[d]);
  const medMtbf=median(scatter.map(x=>x.mtbf)),medMttr=median(scatter.map(x=>x.mttr));
  const priorities=useMemo(()=>(d?.carteCriticite||[]).filter(m=>m.niveau==="CRITICAL"||m.niveau==="HIGH").sort((a,b)=>b.score-a.score).slice(0,6),[d]);
  const quad=p=>medMtbf==null?CHART.blue:p.mtbf<medMtbf&&p.mttr>medMttr?CHART.red:p.mtbf<medMtbf||p.mttr>medMttr?CHART.amber:CHART.green;
  const TT=CHART.tooltip,AX=CHART.axis;
  return <div className="aimi-section">
    <div className="aimi-head"><h2>AI Dashboard</h2><p>{t("Centre de pilotage calculé sur les interventions réelles de SOPHAL GMAO.","Control centre computed from SOPHAL GMAO real interventions.")}</p></div>
    <Filters filters={filters} setFilters={setFilters} options={options}/>
    <ErrorBox error={error} onRetry={reload}/>
    {loading&&!d?<Loading/>:d&&<>
      <div className="aimi-kpis six">
        <Kpi icon={Activity} tone="ai" label={t("Interventions analysées","Interventions analysed")} value={fmtNum(d.kpi.interventions,0)} sub={fmtNum(d.kpi.arretHeures)+" h "+t("d'arrêt cumulé","total downtime")}/>
        <Kpi icon={Repeat} tone="warn" label={t("Pannes répétitives","Repeated failures")} value={d.kpi.repetitives} sub={t("familles détectées","families detected")} onClick={()=>go("failures")}/>
        <Kpi icon={AlertOctagon} tone="high" label={t("Équipements à risque","Equipment at risk")} value={d.kpi.risqueEleve} sub="HIGH + CRITICAL" onClick={()=>go("predictive")}/>
        <Kpi icon={Siren} tone="crit" label={t("Alertes critiques","Critical alerts")} value={d.kpi.alertesCritiques} sub={t("à traiter en priorité","to handle first")}/>
        <Kpi icon={Lightbulb} label={t("Causes probables","Probable causes")} value={d.kpi.causesProbables} sub={t("hypothèses à vérifier","hypotheses to verify")} onClick={()=>go("rca")}/>
        <Kpi icon={ListChecks} tone="ok" label={t("Recommandations","Recommendations")} value={d.kpi.recommandations} sub={t(`${d.kpi.analyses} analyses enregistrées`,`${d.kpi.analyses} saved analyses`)} onClick={()=>go("actions")}/>
      </div>

      <div className="aimi-grid">
        <Card span={8} icon={TrendingUp} title={t("Évolution mensuelle","Monthly trend")} sub={t("Nombre de pannes (barres) et heures d'arrêt (zone)","Failures (bars) and downtime hours (area)")}
          actions={<Legend2 items={[[t("Pannes","Failures"),CHART.blue],[t("Arrêt (h)","Downtime (h)"),CHART.amber,"line"]]}/>}>
          {d.evolution.length?<ResponsiveContainer width="100%" height={270}><ComposedChart data={d.evolution} margin={{top:8,right:4,left:-14,bottom:0}}>{chartDefs()}
            <CartesianGrid stroke={CHART.grid} vertical={false}/><XAxis dataKey="mois" tick={AX} tickFormatter={v=>String(v).slice(5,7)+"/"+String(v).slice(2,4)} axisLine={CHART.axisLine} tickLine={false}/>
            <YAxis yAxisId="l" tick={AX} axisLine={false} tickLine={false} allowDecimals={false}/><YAxis yAxisId="r" orientation="right" tick={AX} axisLine={false} tickLine={false}/>
            <Tooltip {...TT}/>
            <Bar yAxisId="l" dataKey="pannes" name={t("Pannes","Failures")} fill="url(#aimiBarV)" radius={[5,5,0,0]} maxBarSize={34} isAnimationActive={false}/>
            <Area yAxisId="r" dataKey="heures" name={t("Arrêt (h)","Downtime (h)")} stroke={CHART.amber} strokeWidth={2} fill="url(#aimiAreaAmber)" dot={false} isAnimationActive={false}/>
          </ComposedChart></ResponsiveContainer>:<Empty>{t("Aucune panne sur ce périmètre.","No failures in this scope.")}</Empty>}
        </Card>

        <Card span={4} icon={Radar} title={t("Priorités du moment","Current priorities")} sub={t("Équipements au score de risque le plus élevé","Equipment with the highest risk score")}>
          {priorities.length?<ul className="aimi-prio">{priorities.map(m=><li key={m.machine}><button type="button" onClick={()=>go("predictive",{machine:m.machine})}>
            <span className="aimi-prio-score" style={{"--c":CHART.level[m.niveau]}}>{m.score}</span>
            <span className="aimi-prio-main"><b>{m.machine}</b><small>{short(m.designation,28)} · {m.unite}</small></span>
            <Level value={m.niveau}/><ChevronRight className="chev"/></button></li>)}</ul>
            :<Empty>{t("Aucun équipement à risque élevé.","No high-risk equipment.")}</Empty>}
        </Card>

        <Card span={6} icon={BarChart3} title={t("Top 10 des équipements les plus défaillants","Top 10 most failing equipment")} sub={t("Nombre de pannes · cliquer pour voir les pannes répétitives","Failure count · click to see repeated failures")}>
          {d.topMachines.length?<ResponsiveContainer width="100%" height={Math.max(220,d.topMachines.length*30)}><BarChart data={d.topMachines} layout="vertical" margin={{left:0,right:34,top:0,bottom:0}}>{chartDefs()}
            <CartesianGrid stroke={CHART.grid} horizontal={false}/><XAxis type="number" tick={AX} axisLine={false} tickLine={false} allowDecimals={false}/><YAxis type="category" dataKey="machine" width={84} tick={{...AX,fill:"var(--apx-text-2)"}} axisLine={false} tickLine={false}/>
            <Tooltip {...TT} formatter={v=>[v,t("Pannes","Failures")]} labelFormatter={l=>{const m=d.topMachines.find(x=>x.machine===l);return l+" — "+(m?.designation||"");}}/>
            <Bar dataKey="pannes" fill="url(#aimiBarH)" radius={[0,5,5,0]} barSize={16} isAnimationActive={false} onClick={x=>go("failures",{machine:x.machine})} cursor="pointer">
              <LabelList dataKey="pannes" position="right" fill="var(--apx-text-2)" fontSize={11}/></Bar></BarChart></ResponsiveContainer>:<Empty>{t("Aucune panne sur ce périmètre.","No failures in this scope.")}</Empty>}
        </Card>

        <Card span={6} icon={Crosshair} title={t("Pareto des types de panne","Failure type Pareto")} sub={t("Les types en bleu expliquent 80 % des pannes","Blue types explain 80% of failures")}
          actions={<Legend2 items={[["≤ 80 %",CHART.blue],["> 80 %",CHART.slate],[t("Cumul","Cumulative"),CHART.cyan,"line"]]}/>}>
          {d.pareto.length?<ResponsiveContainer width="100%" height={300}><ComposedChart data={d.pareto} margin={{top:8,right:0,left:-14,bottom:0}}>
            <CartesianGrid stroke={CHART.grid} vertical={false}/><XAxis dataKey="label" tick={{...AX,fontSize:10}} tickFormatter={v=>short(v,14)} angle={-30} textAnchor="end" interval={0} height={78} axisLine={CHART.axisLine} tickLine={false}/>
            <YAxis yAxisId="l" tick={AX} axisLine={false} tickLine={false} allowDecimals={false}/><YAxis yAxisId="r" orientation="right" domain={[0,100]} tick={AX} unit="%" axisLine={false} tickLine={false}/>
            <Tooltip {...TT}/><ReferenceLine yAxisId="r" y={80} stroke={CHART.cyan} strokeDasharray="4 4" strokeOpacity={.6}/>
            <Bar yAxisId="l" dataKey="n" name={t("Pannes","Failures")} radius={[5,5,0,0]} maxBarSize={38} isAnimationActive={false}>{d.pareto.map((p,i)=><Cell key={i} fill={(i===0||d.pareto[i-1].cumul<80)?CHART.blue:CHART.slate}/>)}</Bar>
            <Line yAxisId="r" dataKey="cumul" name={t("Cumul %","Cumulative %")} stroke={CHART.cyan} strokeWidth={2} dot={{r:2.5,fill:CHART.cyan}} isAnimationActive={false}/></ComposedChart></ResponsiveContainer>:<Empty>—</Empty>}
        </Card>

        <Card span={7} icon={Gauge} title={t("Fiabilité des machines critiques","Critical machine reliability")} sub={t("MTBF (h) × MTTR (min) · lignes = médianes · taille = nombre de pannes","MTBF (h) × MTTR (min) · lines = medians · size = failure count")}
          actions={<Legend2 items={[[t("À traiter","Act now"),CHART.red],[t("À surveiller","Watch"),CHART.amber],[t("Fiable","Reliable"),CHART.green]]}/>}>
          {scatter.length?<ResponsiveContainer width="100%" height={290}><ScatterChart margin={{top:10,right:22,bottom:8,left:-6}}>
            <CartesianGrid stroke={CHART.grid}/><XAxis type="number" dataKey="mtbf" name="MTBF" unit=" h" tick={AX} axisLine={CHART.axisLine} tickLine={false}/><YAxis type="number" dataKey="mttr" name="MTTR" unit=" min" tick={AX} axisLine={false} tickLine={false}/><ZAxis dataKey="pannes" range={[50,320]}/>
            {medMtbf!=null&&<ReferenceLine x={medMtbf} stroke="var(--apx-border-strong)" strokeDasharray="4 4"/>}{medMttr!=null&&<ReferenceLine y={medMttr} stroke="var(--apx-border-strong)" strokeDasharray="4 4"/>}
            <Tooltip cursor={{strokeDasharray:"3 3",stroke:"var(--apx-border-strong)"}} content={({payload})=>payload?.[0]?<div className="aimi-tt"><b>{payload[0].payload.machine}</b> {payload[0].payload.designation}<br/>MTBF {payload[0].payload.mtbf} h · MTTR {payload[0].payload.mttr} min · {payload[0].payload.pannes} {t("pannes","failures")}</div>:null}/>
            <Scatter data={scatter} isAnimationActive={false} onClick={p=>go("predictive",{machine:p.machine})} cursor="pointer">{scatter.map((p,i)=><Cell key={i} fill={quad(p)} fillOpacity={.8} stroke={quad(p)}/>)}</Scatter></ScatterChart></ResponsiveContainer>
            :<Empty>{t("Pas de relevé Operating Time sur ce périmètre : MTBF non calculable.","No Operating Time readings in this scope: MTBF cannot be computed.")}</Empty>}
        </Card>

        <Card span={5} icon={AlertOctagon} title={t("Historique des risques","Risk history")} sub={t("Équipements HIGH + CRITICAL sur 6 mois","HIGH + CRITICAL equipment over 6 months")}
          actions={<Legend2 items={[["HIGH + CRITICAL",CHART.orange,"line"],["CRITICAL",CHART.red,"line"]]}/>}>
          <ResponsiveContainer width="100%" height={290}><AreaChart data={d.historiqueRisque} margin={{top:8,right:20,left:-20,bottom:0}}>{chartDefs()}
            <CartesianGrid stroke={CHART.grid} vertical={false}/><XAxis dataKey="date" tick={AX} tickFormatter={v=>String(v).slice(5,7)+"/"+String(v).slice(2,4)} axisLine={CHART.axisLine} tickLine={false}/><YAxis tick={AX} allowDecimals={false} axisLine={false} tickLine={false}/><Tooltip {...TT}/>
            <Area dataKey="eleve" name="HIGH + CRITICAL" stroke={CHART.orange} strokeWidth={2} fill="url(#aimiAreaOrange)" isAnimationActive={false}/>
            <Area dataKey="critique" name="CRITICAL" stroke={CHART.red} strokeWidth={2} fill="url(#aimiAreaRed)" isAnimationActive={false}/></AreaChart></ResponsiveContainer>
        </Card>

        <Card span={4} icon={Factory} title={t("Pannes par unité","Failures by unit")} sub={t("Pannes et heures d'arrêt","Failures and downtime hours")}
          actions={<Legend2 items={[[t("Pannes","Failures"),CHART.blue],[t("Arrêt (h)","Downtime (h)"),CHART.cyan]]}/>}>
          {d.unites.length?<ResponsiveContainer width="100%" height={Math.max(220,d.unites.length*44)}><BarChart data={d.unites} layout="vertical" margin={{left:0,right:12,top:0,bottom:0}} barGap={2}>
            <CartesianGrid stroke={CHART.grid} horizontal={false}/><XAxis type="number" tick={AX} axisLine={false} tickLine={false}/><YAxis type="category" dataKey="unite" width={64} tick={{...AX,fill:"var(--apx-text-2)"}} axisLine={false} tickLine={false}/><Tooltip {...TT}/>
            <Bar dataKey="pannes" name={t("Pannes","Failures")} fill={CHART.blue} radius={[0,4,4,0]} barSize={10} isAnimationActive={false}/>
            <Bar dataKey="heures" name={t("Arrêt (h)","Downtime (h)")} fill={CHART.cyan} radius={[0,4,4,0]} barSize={10} isAnimationActive={false}/></BarChart></ResponsiveContainer>:<Empty>—</Empty>}
        </Card>

        <Card span={8} icon={MapIcon} title={t("Carte de criticité des équipements","Equipment criticality map")} sub={t("Score de risque 0-100 · cliquer pour le détail","Risk score 0-100 · click for detail")}
          actions={<Legend2 items={[...Object.entries(CHART.level).filter(([k])=>k!=="INSUFFICIENT_DATA").map(([k,c])=>[`${k} ${d.niveaux[k]??0}`,c]),[`${t("Insuffisant","Insufficient")} ${d.niveaux.INSUFFICIENT_DATA??0}`,CHART.slate]]}/>}>
          {d.carteCriticite.length?<div className="aimi-heat">{d.carteCriticite.map(m=><button type="button" key={m.machine} className={"aimi-heat-cell "+m.niveau} style={{"--s":m.score/100}} title={`${m.machine} ${m.designation} — ${m.niveau} (${m.score}/100)`} onClick={()=>go("predictive",{machine:m.machine})}><b>{m.machine}</b><small>{m.unite}</small><em>{m.score}</em></button>)}</div>:<Empty>—</Empty>}
        </Card>

        <Card span={7} icon={Repeat} title={t("Pannes répétitives prioritaires","Priority repeated failures")} sub={t("Même équipement, même famille de panne","Same equipment, same failure family")}
          actions={<button type="button" className="aimi-btn xs" onClick={()=>go("failures")}>{t("Tout voir","See all")}<ChevronRight/></button>}>
          {d.topRepetitives.length?<div className="aimi-scroll"><table className="aimi-table"><thead><tr><th>{t("Équipement","Equipment")}</th><th>{t("Type","Type")}</th><th className="num">Occ.</th><th className="num">{t("Arrêt","Downtime")}</th><th>{t("Criticité","Criticality")}</th></tr></thead>
            <tbody>{d.topRepetitives.map(c=><tr key={c.id} className="click" onClick={()=>go("failures",{cluster:c.id,machine:c.machine})}><td><b>{c.machine}</b><small>{c.designation}</small></td><td>{c.type}</td><td className="num">{c.occurrences}</td><td className="num">{c.downtimeHeures} h</td><td><Level value={c.criticite}/></td></tr>)}</tbody></table></div>:<Empty>{t("Aucune panne répétitive détectée.","No repeated failures detected.")}</Empty>}
        </Card>
        <Card span={5} icon={TrendingUp} title={t("Hausse anormale des pannes","Abnormal failure increase")} sub={t("90 derniers jours comparés aux 270 jours précédents","Last 90 days vs previous 270 days")}>
          {d.anomalies.length?<div className="aimi-scroll"><table className="aimi-table"><thead><tr><th>{t("Équipement","Equipment")}</th><th className="num">90 j</th><th className="num">{t("Moy. avant","Prior avg")}</th><th className="num">Ratio</th></tr></thead>
            <tbody>{d.anomalies.map(a=><tr key={a.machine} className="click" onClick={()=>go("predictive",{machine:a.machine})}><td><b>{a.machine}</b><small>{a.designation}</small></td><td className="num">{a.dernier90}</td><td className="num">{a.moyenne90}</td><td className="num"><span className="aimi-chip high">{a.ratio?"×"+a.ratio:t("nouveau","new")}</span></td></tr>)}</tbody></table></div>:<Empty>{t("Aucune hausse anormale sur 90 jours.","No abnormal increase over 90 days.")}</Empty>}
        </Card>
        <CopilotCard go={go}/>
      </div>
    </>}
  </div>;
}

/** Indicateurs AI Technician Copilot (tables ai_diagnostics, ai_connaissances, ai_conversations). */
function CopilotCard({go}){
  const t=useT();const {data:s,error}=useFetch("/api/ai/copilot/stats");
  const RES=[["Réussie",CHART.green],["Partiellement réussie",CHART.amber],["Échec",CHART.red],["En attente de vérification",CHART.blue]];
  const KB=[["Proposée",CHART.blue],["Approuvée",CHART.green],["Informations demandées",CHART.amber],["Rejetée",CHART.red]];
  const res=s?RES.map(([k,c])=>({k,n:s.resultats?.[k]||0,c})):[];const kb=s?KB.map(([k,c])=>({k,n:s.connaissances?.[k]||0,c})):[];
  const TT=CHART.tooltip,AX=CHART.axis;
  const bars=(rows,label)=>rows.some(r=>r.n)?<ResponsiveContainer width="100%" height={150}><BarChart data={rows} layout="vertical" margin={{top:0,right:24,left:0,bottom:0}}>
    <CartesianGrid stroke={CHART.grid} horizontal={false}/><XAxis type="number" tick={AX} axisLine={false} tickLine={false} allowDecimals={false}/><YAxis type="category" dataKey="k" width={150} tick={AX} axisLine={false} tickLine={false}/>
    <Tooltip {...TT}/><Bar dataKey="n" name={label} radius={[0,5,5,0]} maxBarSize={18} isAnimationActive={false}>{rows.map(r=><Cell key={r.k} fill={r.c}/>)}<LabelList dataKey="n" position="right" fill="var(--apx-text-2)" fontSize={11}/></Bar></BarChart></ResponsiveContainer>
    :<Empty>{t("Données insuffisantes","Insufficient data")}</Empty>;
  return <Card span={12} icon={Bot} title="AI Technician Copilot" sub={t("Diagnostics guidés, vérifications de réparation et mémoire de réparation","Guided diagnoses, repair verification and repair knowledge")}
    actions={<button type="button" className="aimi-btn xs" onClick={()=>go("diagnostic")}>{t("Ouvrir","Open")}<ChevronRight/></button>}>
    {error?<ErrorBox error={error}/>:!s?<Loading/>:<>
      <div className="aimi-kpis small">
        <Kpi icon={Stethoscope} label={t("Diagnostics","Diagnoses")} value={s.diagnostics} sub={t(`${s.rapports} rapports générés`,`${s.rapports} reports generated`)}/>
        <Kpi icon={ListChecks} tone={s.a_verifier?"warn":""} label={t("À vérifier","To verify")} value={s.a_verifier}/>
        <Kpi icon={BookOpenCheck} tone="ok" label={t("Connaissances confirmées","Confirmed knowledge")} value={s.connaissances?.["Approuvée"]||0} sub={t(`${s.connaissances?.["Proposée"]||0} à revoir`,`${s.connaissances?.["Proposée"]||0} to review`)} onClick={()=>go("knowledge")}/>
        <Kpi icon={Bot} label={t("Conversations","Conversations")} value={s.conversations} sub={t(`${s.appels_ia} appels IA`,`${s.appels_ia} AI calls`)}/>
      </div>
      <div className="aimi-grid2">
        <div><h4 className="cop-h4">{t("Résultat des interventions (déclaré par le technicien)","Intervention results (declared by technician)")}</h4>{bars(res,t("Interventions","Interventions"))}</div>
        <div><h4 className="cop-h4">{t("Mémoire de réparation","Repair knowledge")}</h4>{bars(kb,t("Entrées","Entries"))}</div>
      </div>
    </>}
  </Card>;
}
