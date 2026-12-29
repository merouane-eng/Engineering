import React, {useState} from "react";
import {ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid} from "recharts";
import {GitBranch, Sparkles, ListChecks, ExternalLink, AlertTriangle, HelpCircle, Wrench, BookOpen} from "lucide-react";
import {useT, useAi, useFetch, Card, Loading, ErrorBox, Confidence, SourceModal, fmtDate, qs, Empty, CHART, ManualPages, WorkOrderSolutions, sourceOf, isDoc, docLabel} from "../aiShared.jsx";

const AX={fontSize:11,fill:"var(--apx-muted)"};

export function SubjectPicker({options,subject,setSubject}){
  const t=useT();
  return <div className="aimi-filters">
    <label className="wide"><span>{t("Équipement","Equipment")}</span><select value={subject.machine||""} onChange={e=>setSubject({machine:e.target.value||undefined})}><option value="">{t("Choisir…","Choose…")}</option>{(options?.machines||[]).map(m=><option key={m.tag} value={m.tag}>{m.tag} — {m.designation}</option>)}</select></label>
    <label><span>{t("Type de panne","Failure type")}</span><select value={subject.type||""} disabled={!subject.machine} onChange={e=>setSubject({...subject,cluster:undefined,type:e.target.value||undefined})}><option value="">{t("Tous","All")}</option>{(options?.types||[]).map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
    <label><span>{t("Du","From")}</span><input type="date" value={subject.start||""} onChange={e=>setSubject({...subject,start:e.target.value||undefined})}/></label>
    <label><span>{t("Au","To")}</span><input type="date" value={subject.end||""} onChange={e=>setSubject({...subject,end:e.target.value||undefined})}/></label>
  </div>;
}

export default function RootCause({options,focus,go}){
  const t=useT();const {api}=useAi();
  const [subject,setSubject]=useState(focus?{cluster:focus.cluster,machine:focus.machine,start:focus.start,end:focus.end,site:focus.site,unite:focus.unite}:{});
  const ok=subject.cluster||subject.machine;
  const {data,loading,error,reload}=useFetch(ok?"/api/ai/causes?"+qs({...subject,lang:t("fr","en")}):null);
  const [src,setSrc]=useState(null);
  const [ia,setIa]=useState({state:"idle"});
  async function runIa(force=false){
    setIa({state:"loading"});
    try{const r=await api("/api/ai/causes/ia",{method:"POST",body:JSON.stringify({...subject,forcer:force,lang:t("fr","en")})});
      setIa(r.nonConfigure?{state:"off",message:r.message}:r.insuffisant?{state:"off",message:r.message}:{state:"done",data:r.ia,cache:r.cache,usage:r.usage,analyse:r.analyse});}
    catch(e){setIa({state:"error",message:e.message});}
  }
  const rca=data?.rca;
  return <div className="aimi-section">
    <div className="aimi-head"><h2>Root Cause Analysis</h2><p>{t("Causes probables classées à partir de l'historique réel. Une cause supposée n'est jamais une cause confirmée.","Probable causes ranked from real history. A supposed cause is never a confirmed cause.")}</p></div>
    {subject.cluster?<div className="aimi-subject"><GitBranch/><span>{t("Panne répétitive","Repeated failure")} : <b>{focus?.label||subject.cluster}</b></span><button type="button" className="aimi-link" onClick={()=>setSubject({machine:subject.machine})}>{t("Changer","Change")}</button></div>
      :<SubjectPicker options={options} subject={subject} setSubject={setSubject}/>}
    {!ok&&<Empty>{t("Choisissez un équipement ou ouvrez une panne répétitive depuis Failure Detection.","Choose equipment or open a repeated failure from Failure Detection.")}</Empty>}
    <ErrorBox error={error} onRetry={reload}/>
    {ok&&loading&&!data?<Loading/>:rca&&<>
      <div className="aimi-banner warn"><AlertTriangle/><span>{t("Hypothèses non confirmées : appliquer les vérifications et la méthode de confirmation avant toute conclusion.","Unconfirmed hypotheses: apply the checks and confirmation method before concluding.")}{rca.insuffisant?" "+t("Peu d'interventions : confiance limitée.","Few interventions: limited confidence."):""}</span></div>
      <div className="aimi-kpis small"><div className="aimi-kpi"><span>{t("Interventions analysées","Interventions analysed")}</span><b>{rca.total}</b></div><div className="aimi-kpi"><span>{t("Arrêt cumulé","Total downtime")}</span><b>{Math.round(data.arret/6)/10} h</b></div><div className="aimi-kpi"><span>{t("Techniciens différents","Different technicians")}</span><b>{rca.techniciens.length}</b></div></div>
      <Card title={t("Classement des causes probables","Probable causes ranking")} icon={HelpCircle}>
        {rca.hypotheses.map(h=><div key={h.rang} className="aimi-hyp">
          <div className="aimi-hyp-rank">{h.rang}</div>
          <div className="aimi-hyp-main">
            <div className="aimi-hyp-top"><b>{h.cause}</b><span className="aimi-chip ai">{h.m6}</span>{h.composant&&<span className="aimi-chip muted">{h.composantLabel}</span>}<Confidence value={h.confiance}/><span className="aimi-chip muted">{t("Hypothèse","Hypothesis")}</span></div>
            <div className="aimi-score"><i style={{width:h.score+"%"}}/><span>{h.score}/100</span></div>
            <p>{h.explication}</p>
            {h.indices.length>0&&<p className="aimi-note">{t("Éléments historiques","Historical evidence")} : {h.indices.map(i=>i.label+" "+i.pct+"%").join(" · ")}{h.support!=null?` · ${t("composant présent dans","component present in")} ${h.support}% ${t("des WO","of WOs")}`:""}</p>}
            <div className="aimi-grid2 tight"><div><h4>{t("Vérifications nécessaires","Required checks")}</h4><p>{h.verifications}</p></div><div><h4>{t("Méthode de confirmation","Confirmation method")}</h4><p>{h.confirmation}</p></div></div>
            <p className="aimi-sources">{h.sources.map(s=><button type="button" key={s.id} className="aimi-src" title={s.probleme} onClick={()=>setSrc({id:s.id,type:"WO",wo:s.wo})}><ExternalLink/>WO {s.wo||s.id} · {fmtDate(s.date)}</button>)}</p>
          </div></div>)}
      </Card>
      <Card title={t("Solutions selon les work orders","Solutions from the work orders")} icon={Wrench} sub={t("Ce qui a été fait, et si la panne est revenue dans les 30 jours","What was done, and whether the failure came back within 30 days")}>
        {data.solutions?.work_orders?.length?<WorkOrderSolutions rows={data.solutions.work_orders} onSource={setSrc}/>:<Empty>{t("Aucune action décrite dans ces work orders.","No action described in these work orders.")}</Empty>}</Card>
      <Card title={t("Solutions selon le manuel technique","Solutions from the technical manual")} icon={BookOpen} sub={data.solutions?.documents?.map(d=>d.titre).join(" · ")}>
        {data.solutions?.manuel?.length?<ManualPages pages={data.solutions.manuel} onSource={setSrc}/>:<div className="man-empty"><p className="aimi-note">{data.solutions?.documents?.length?t("Aucune page du manuel ne correspond à cette panne.","No page of the manual matches this failure."):t("Aucun manuel importé pour cette machine.","No manual imported for this machine.")}</p><button type="button" className="aimi-btn" onClick={()=>go("manuals",{machine:data.sujet.machine})}><BookOpen/>{t("Manuels de cette machine","Manuals of this machine")}</button></div>}</Card>
      <div className="aimi-grid2">
        <Card title={t("Pareto des composants","Component Pareto")}><ResponsiveContainer width="100%" height={240}><BarChart data={rca.pareto.composants.slice(0,8)} layout="vertical" margin={{left:10}}><CartesianGrid stroke="var(--aimi-grid)" horizontal={false}/><XAxis type="number" tick={AX}/><YAxis type="category" dataKey="label" width={150} tick={{...AX,fontSize:10}}/><Tooltip {...CHART.tooltip}/><Bar dataKey="n" fill={CHART.blue} isAnimationActive={false}/></BarChart></ResponsiveContainer></Card>
        <Card title={t("Diagramme d'Ishikawa (6M)","Ishikawa diagram (6M)")}><div className="aimi-ishikawa">{rca.ishikawa.map(b=><div key={b.m6} className={b.indices.length||b.hypotheses.length?"on":""}><h4>{b.m6}</h4>{b.indices.map(i=><span key={i.id}>{i.label}{i.pct!=null?" ("+i.pct+"%)":""}</span>)}{b.hypotheses.map(x=><em key={x}>{x}</em>)}{!b.indices.length&&!b.hypotheses.length&&<small>—</small>}</div>)}<div className="aimi-ishikawa-head">{t("Effet","Effect")} : {focus?.label||subject.machine}</div></div></Card>
        <Card title={t("Efficacité des réparations passées","Effectiveness of past repairs")}>{rca.efficacite.length?<table className="aimi-table"><thead><tr><th>{t("Action","Action")}</th><th>{t("Fois","Times")}</th><th>{t("Récidive < 30 j","Recurrence < 30 d")}</th></tr></thead><tbody>{rca.efficacite.map(e=><tr key={e.id}><td>{e.label}</td><td>{e.fois}</td><td><span className={"aimi-chip "+(e.taux>=50?"crit":e.taux>=25?"warn":"ok")}>{e.recidive30j} ({e.taux??"—"}%)</span></td></tr>)}</tbody></table>:<Empty>—</Empty>}
          <p className="aimi-note">{t("Une action suivie souvent d'une récidive rapide ne traite probablement pas la cause racine.","An action often followed by quick recurrence probably does not address the root cause.")}</p></Card>
        <Card title={t("Corrélation entre incidents","Incident correlation")}>{rca.correlations.length?<ul className="aimi-ul">{rca.correlations.map(c=><li key={c.paire}>{c.paire} <b>×{c.n}</b></li>)}</ul>:<Empty>{t("Aucune association répétée.","No repeated association.")}</Empty>}
          <h4>{t("Heure de survenue","Time of occurrence")}</h4><div className="aimi-hours">{rca.heures.map((n,h)=><i key={h} title={h+"h : "+n} style={{"--h":Math.max(...rca.heures)?n/Math.max(...rca.heures):0}}/>)}</div></Card>
      </div>
      <Card title={t("Analyse IA approfondie (5 WHY, Ishikawa, modes de défaillance)","In-depth AI analysis (5 WHY, Ishikawa, failure modes)")} icon={Sparkles} actions={<>
        {ia.state!=="loading"&&<button type="button" className="aimi-btn primary" onClick={()=>runIa(false)}><Sparkles/>{t("Lancer l'analyse IA","Run AI analysis")}</button>}
        {ia.state==="done"&&ia.cache&&<button type="button" className="aimi-btn" onClick={()=>runIa(true)}>{t("Relancer (nouvel appel)","Re-run (new call)")}</button>}</>}>
        {ia.state==="idle"&&<p className="aimi-note">{t("L'analyse IA n'est lancée que sur votre demande (consommation de jetons). Les analyses identiques sont réutilisées depuis le cache 7 jours.","AI analysis runs only on request (token usage). Identical analyses are reused from a 7-day cache.")}</p>}
        {ia.state==="loading"&&<Loading label={t("Analyse IA en cours…","AI analysis running…")}/>}
        {(ia.state==="off"||ia.state==="error")&&<div className={"aimi-banner "+(ia.state==="off"?"muted":"crit")}><AlertTriangle/><span>{ia.message}</span></div>}
        {ia.state==="done"&&ia.data&&<div className="aimi-ia">
          {ia.cache&&<p className="aimi-note">{t("Résultat repris du cache (aucun nouvel appel facturé).","Result reused from cache (no new billed call).")}</p>}
          <p className="aimi-lead">{ia.data.synthese}</p>
          {ia.data.donnees_insuffisantes&&<div className="aimi-banner muted"><AlertTriangle/>INSUFFICIENT DATA</div>}
          <h4>5 WHY</h4><ol className="aimi-why">{ia.data.cinq_pourquoi.map((w,i)=><li key={i}><b>{w.pourquoi}</b><span>{w.reponse}</span>{w.etaye_par?.length>0&&<small>{w.etaye_par.join(", ")}</small>}</li>)}</ol>
          <h4>{t("Causes probables (IA)","Probable causes (AI)")}</h4>
          {ia.data.hypotheses.map((h,i)=><div key={i} className="aimi-hyp compact"><div className="aimi-hyp-rank">{i+1}</div><div className="aimi-hyp-main"><div className="aimi-hyp-top"><b>{h.cause}</b><Confidence value={h.confiance}/><span className="aimi-chip muted">{t("Hypothèse","Hypothesis")}</span></div><p>{h.explication}</p>
            <p className="aimi-note">{h.elements_historiques.join(" · ")}</p><div className="aimi-grid2 tight"><div><h4>{t("Vérifications","Checks")}</h4><p>{h.verifications}</p></div><div><h4>{t("Confirmation","Confirmation")}</h4><p>{h.confirmation}</p></div></div></div></div>)}
          {ia.data.solutions?.length>0&&<><h4>{t("Solutions proposées (work orders + manuel)","Proposed solutions (work orders + manual)")}</h4><ol className="cop-ol">{ia.data.solutions.map((x,i)=><li key={i}><b>{x.action}</b>{x.pourquoi&&<small className="aimi-note"> — {x.pourquoi}</small>} {x.sources.length?<span className="aimi-srcs">{x.sources.map(k=><button type="button" key={k} className="aimi-src" onClick={()=>setSrc(sourceOf(k,data.solutions?.manuel,false))}><ExternalLink/>{isDoc(k)?docLabel(k):k}</button>)}</span>:<small className="cop-tag">{t("Suggestion à vérifier","Suggestion to verify")}</small>}</li>)}</ol></>}
          <h4>Ishikawa (IA)</h4><div className="aimi-ishikawa">{ia.data.ishikawa.map(b=><div key={b.categorie} className={b.elements.length?"on":""}><h4>{b.categorie}</h4>{b.elements.map((e,i)=><span key={i}>{e}</span>)}</div>)}</div>
          {ia.usage&&<p className="aimi-note">{ia.usage.model} · {ia.usage.in} + {ia.usage.out} {t("jetons","tokens")}{ia.usage.cost!=null?` · ≈ ${ia.usage.cost.toFixed(4)} USD`:""}</p>}
        </div>}
      </Card>
      <div className="aimi-actions-row"><button type="button" className="aimi-btn primary" onClick={()=>go("actions",{...subject,label:focus?.label})}><ListChecks/>{t("Voir les actions correctives","See corrective actions")}</button></div>
    </>}
    {src&&<SourceModal source={src} onClose={()=>setSrc(null)}/>}
  </div>;
}
