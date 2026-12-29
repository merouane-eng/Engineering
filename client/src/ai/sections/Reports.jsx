import { Paged } from "../../table/Pager.jsx";
import React, {useState} from "react";
import {ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid} from "recharts";
import {FileText, FileDown, Sheet, Sparkles, Archive, CheckCircle2, XCircle, Eye, ArchiveRestore, GitCompare, X, Download} from "lucide-react";
import {useT, useAi, useFetch, Card, Loading, ErrorBox, Filters, fmtDate, qs, Empty, CHART} from "../aiShared.jsx";
import {printReport} from "../aiPrint.js";

const VALID={a_valider:["À valider","Pending","muted"],validee:["Validée","Validated","ok"],rejetee:["Rejetée","Rejected","crit"]};

async function download(url,name){
  const r=await fetch(url,{headers:{Authorization:"Bearer "+localStorage.getItem("engineering_token")}});
  if(!r.ok){const b=await r.json().catch(()=>({}));throw new Error(b.error||"Export impossible.");}
  const blob=await r.blob();const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
function csv(rows){return rows.map(r=>r.map(v=>{const s=String(v??"");return /[";\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;}).join(";")).join("\n");}

function ReportPreview({report}){
  const t=useT();
  return <div className="aimi-report">
    <header><h3>{report.titre}</h3><p>{report.sousTitre} · {fmtDate(report.periode.debut)} → {fmtDate(report.periode.fin)} · {report.perimetre} · {t("demandé par","requested by")} {report.demandeur}</p>
      <p className="aimi-note">{t("Sources","Sources")} : {report.sources.map(s=>s.table+" ("+s.lignes+")").join(", ")}{report.iaStatut?" · "+report.iaStatut:""}</p></header>
    {report.indicateurs.length>0&&<div className="aimi-kpis small">{report.indicateurs.map(([k,v])=><div key={k} className="aimi-kpi"><span>{k}</span><b>{String(v)}</b></div>)}</div>}
    <div className="aimi-grid2">{report.graphiques.filter(g=>g.donnees.length).map(g=><Card key={g.titre} title={g.titre}><ResponsiveContainer width="100%" height={Math.max(160,g.donnees.length*24)}><BarChart data={g.donnees} layout="vertical" margin={{left:10}}><CartesianGrid stroke="var(--aimi-grid)" horizontal={false}/><XAxis type="number" tick={{fontSize:10,fill:"var(--apx-muted)"}}/><YAxis type="category" dataKey="label" width={150} tick={{fontSize:10,fill:"var(--apx-muted)"}}/><Tooltip {...CHART.tooltip}/><Bar dataKey="valeur" fill={CHART.blue} isAnimationActive={false}/></BarChart></ResponsiveContainer></Card>)}</div>
    {report.ia&&<Card title={t("Synthèse IA","AI summary")} icon={Sparkles}><p className="aimi-lead">{report.ia.synthese}</p><ul className="aimi-ul">{report.ia.points_cles.map((p,i)=><li key={i}>{p}</li>)}</ul></Card>}
    {report.analyse.length>0&&<Card title={t("Analyse technique","Technical analysis")}><ul className="aimi-ul">{report.analyse.map((a,i)=><li key={i}>{a}</li>)}</ul></Card>}
    {report.sections.map(s=><Card key={s.titre} title={s.titre}>{s.lignes.length?<Paged rows={s.lignes}>{pageRows=><div className="aimi-scroll"><table className="aimi-table"><thead><tr>{s.colonnes.map(c=><th key={c}>{c}</th>)}</tr></thead><tbody>{pageRows.map((l,i)=><tr key={i}>{l.map((v,j)=><td key={j}>{String(v??"")}</td>)}</tr>)}</tbody></table></div>}</Paged>:<Empty>—</Empty>}</Card>)}
    {(report.recommandations.length>0||report.ia?.recommandations?.length>0)&&<Card title={t("Recommandations","Recommendations")}><table className="aimi-table"><thead><tr><th>Action</th><th>{t("Priorité","Priority")}</th><th>Justification</th><th>{t("Résultat attendu","Expected result")}</th></tr></thead>
      <tbody>{[...(report.ia?.recommandations||[]),...report.recommandations].map((r,i)=><tr key={i}><td>{r.action}</td><td>{r.priorite}</td><td className="muted">{r.justification}</td><td>{r.resultat}</td></tr>)}</tbody></table></Card>}
  </div>;
}

function AnalysisDetail({id,onClose}){
  const t=useT();const {data,loading}=useFetch("/api/ai/analyses/"+id);
  return <div className="aimi-modal" onClick={e=>e.target===e.currentTarget&&onClose()}><div className="aimi-modal-box wide">
    <header><Eye/><h3>{data?.titre||"…"}</h3><button type="button" className="aimi-icon" onClick={onClose}><X/></button></header>
    {loading||!data?<Loading/>:<>
      <dl className="aimi-dl"><dt>{t("Date","Date")}</dt><dd>{fmtDate(data.cree_le)}</dd><dt>{t("Administrateur","Administrator")}</dt><dd>{data.admin_nom}</dd><dt>Type</dt><dd>{data.type}</dd><dt>{t("Équipement","Equipment")}</dt><dd>{data.machine||"—"}</dd>
        <dt>{t("Moteur","Engine")}</dt><dd>{data.fournisseur} {data.modele} {data.tokens_entree?`· ${data.tokens_entree}+${data.tokens_sortie} ${t("jetons","tokens")}`:""}</dd><dt>{t("Confiance","Confidence")}</dt><dd>{data.confiance||"—"}</dd>
        <dt>{t("Validation","Validation")}</dt><dd>{data.statut_validation}{data.valide_par?" · "+data.valide_par+" "+fmtDate(data.valide_le):""}{data.commentaire_validation?" — "+data.commentaire_validation:""}</dd>
        <dt>{t("Sources","Sources")}</dt><dd>{(data.sources||[]).slice(0,40).map(s=>s.cle||s.wo||s.table||s.id).join(", ")}{data.sources?.length>40?" …":""}</dd></dl>
      {data.question&&<p><b>{t("Question","Question")} :</b> {data.question}</p>}
      {data.resultat?.rapport?<ReportPreview report={data.resultat.rapport}/>:<pre className="aimi-pre">{JSON.stringify(data.resultat,null,2).slice(0,20000)}</pre>}
    </>}</div></div>;
}

function Compare({ids,onClose}){
  const t=useT();const a=useFetch("/api/ai/analyses/"+ids[0]),b=useFetch("/api/ai/analyses/"+ids[1]);
  const sum=d=>!d?[]:[["Type",d.type],[t("Date","Date"),fmtDate(d.cree_le)],[t("Équipement","Equipment"),d.machine||"—"],[t("Confiance","Confidence"),d.confiance||"—"],[t("Validation","Validation"),d.statut_validation],[t("Sources","Sources"),(d.sources||[]).length],
    ...(d.resultat?.rapport?d.resultat.rapport.indicateurs:[]),...(d.resultat?.clusters?[[t("Familles répétitives","Repeated families"),d.resultat.clusters.length]]:[]),...(d.resultat?.machines?[["HIGH+CRITICAL",d.resultat.machines.filter(m=>["HIGH","CRITICAL"].includes(m.niveau)).length]]:[]),
    ...((d.resultat?.ia?.hypotheses||d.resultat?.hypothesesMoteur||[]).slice(0,3).map((h,i)=>[t("Cause ","Cause ")+(i+1),h.cause]))];
  return <div className="aimi-modal" onClick={e=>e.target===e.currentTarget&&onClose()}><div className="aimi-modal-box wide">
    <header><GitCompare/><h3>{t("Comparaison d'analyses","Compare analyses")}</h3><button type="button" className="aimi-icon" onClick={onClose}><X/></button></header>
    {(!a.data||!b.data)?<Loading/>:<div className="aimi-grid2">{[a.data,b.data].map(d=><Card key={d.id} title={"#"+d.id+" — "+d.titre}><dl className="aimi-dl">{sum(d).map(([k,v],i)=><React.Fragment key={i}><dt>{k}</dt><dd>{String(v)}</dd></React.Fragment>)}</dl></Card>)}</div>}
  </div></div>;
}

export default function Reports({options}){
  const t=useT();const {api,lang}=useAi();
  const [type,setType]=useState("mensuel");const [filters,setFilters]=useState({});const [withIa,setWithIa]=useState(false);
  const [state,setState]=useState({});
  const [hist,setHist]=useState({type:"",statut:"",archives:""});
  const list=useFetch("/api/ai/analyses?"+qs(hist));
  const journal=useFetch("/api/ai/journal");
  const [detail,setDetail]=useState(null);const [cmp,setCmp]=useState([]);const [showCmp,setShowCmp]=useState(false);
  async function generate(){
    setState({loading:true});
    try{const r=await api("/api/ai/rapport",{method:"POST",body:JSON.stringify({type,...filters,ia:withIa,lang})});setState({report:r});list.reload();}catch(e){setState({error:e.message});}
  }
  async function validate(id,statut){const commentaire=statut==="rejetee"?window.prompt(t("Motif du rejet (facultatif)","Rejection reason (optional)"))||"":"";try{await api("/api/ai/analyses/"+id,{method:"PATCH",body:JSON.stringify({statut_validation:statut,commentaire})});list.reload();journal.reload();}catch(e){alert(e.message);}}
  async function archive(id,restaurer=false){if(!restaurer&&!window.confirm(t("Archiver cette analyse ? Elle reste consultable dans les archives.","Archive this analysis? It remains available in archives.")))return;try{await api("/api/ai/analyses/"+id+"/archiver",{method:"POST",body:JSON.stringify({restaurer})});list.reload();journal.reload();}catch(e){alert(e.message);}}
  const exportList=()=>{const rows=[["ID","Date","Admin","Type","Titre","Machine","Confiance","Validation","Validé par","Fournisseur","Modèle","Jetons entrée","Jetons sortie","Coût USD"],...(list.data||[]).map(a=>[a.id,a.cree_le,a.admin_nom,a.type,a.titre,a.machine,a.confiance,a.statut_validation,a.valide_par,a.fournisseur,a.modele,a.tokens_entree,a.tokens_sortie,a.cout_estime])];
    const blob=new Blob(["﻿"+csv(rows)],{type:"text/csv;charset=utf-8"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="AI_historique_analyses.csv";a.click();};
  const rep=(options?.rapports||[]);
  return <div className="aimi-section">
    <div className="aimi-head"><h2>AI Reports</h2><p>{t("Rapports professionnels générés à partir des données réelles, exportables en PDF et Excel, et historique complet des analyses.","Professional reports from real data, exportable to PDF and Excel, plus the full analysis history.")}</p></div>
    <Card title={t("Générateur de rapports","Report generator")} icon={FileText}>
      <div className="aimi-reptypes">{rep.map(r=><button type="button" key={r.id} className={type===r.id?"active":""} onClick={()=>setType(r.id)}><b>{r.en}</b><small>{r.fr}</small></button>)}</div>
      <Filters filters={filters} setFilters={setFilters} options={options} show={["site","unite","machine","start","end"]}/>
      <div className="aimi-toolbar"><label className="check"><input type="checkbox" checked={withIa} onChange={e=>setWithIa(e.target.checked)}/>{t("Ajouter une synthèse IA (consomme des jetons)","Add an AI summary (uses tokens)")}</label>
        <button type="button" className="aimi-btn primary" onClick={generate} disabled={state.loading}><FileText/>{t("Générer le rapport","Generate report")}</button>
        {state.report&&<><button type="button" className="aimi-btn" onClick={()=>printReport(state.report,lang)}><FileDown/>PDF</button>
          <button type="button" className="aimi-btn" onClick={()=>download("/api/ai/rapport/excel?"+qs({type,...filters,lang}),`AI_${type}.xlsx`).catch(e=>setState(s=>({...s,error:e.message})))}><Sheet/>Excel</button></>}</div>
      <ErrorBox error={state.error}/>{state.loading&&<Loading label={t("Génération du rapport…","Generating report…")}/>}
    </Card>
    {state.report&&<ReportPreview report={state.report}/>}
    <Card title={t("Historique des analyses IA & audit","AI analysis history & audit trail")} actions={<>
      <select value={hist.type} onChange={e=>setHist({...hist,type:e.target.value})}><option value="">{t("Tous types","All types")}</option>{["assistant","causes","repetitives","risque","rapport"].map(x=><option key={x} value={x}>{x}</option>)}</select>
      <select value={hist.statut} onChange={e=>setHist({...hist,statut:e.target.value})}><option value="">{t("Toutes validations","All validations")}</option>{Object.entries(VALID).map(([k,v])=><option key={k} value={k}>{t(v[0],v[1])}</option>)}</select>
      <label className="check"><input type="checkbox" checked={hist.archives==="1"} onChange={e=>setHist({...hist,archives:e.target.checked?"1":""})}/>{t("Archives","Archives")}</label>
      {cmp.length===2&&<button type="button" className="aimi-btn xs" onClick={()=>setShowCmp(true)}><GitCompare/>{t("Comparer","Compare")}</button>}
      <button type="button" className="aimi-btn xs" onClick={exportList}><Download/>CSV</button></>}>
      {list.loading&&!list.data?<Loading/>:list.data?.length?<Paged rows={list.data} resetKey={JSON.stringify(hist)}>{pageRows=><div className="aimi-scroll"><table className="aimi-table"><thead><tr><th/><th>#</th><th>Date</th><th>Admin</th><th>Type</th><th>{t("Titre","Title")}</th><th>{t("Équipement","Equipment")}</th><th>{t("Confiance","Confidence")}</th><th>{t("Validation","Validation")}</th><th>{t("Moteur","Engine")}</th><th/></tr></thead>
        <tbody>{pageRows.map(a=>{const v=VALID[a.statut_validation]||VALID.a_valider;return <tr key={a.id}>
          <td><input type="checkbox" checked={cmp.includes(a.id)} onChange={e=>setCmp(e.target.checked?[...cmp,a.id].slice(-2):cmp.filter(x=>x!==a.id))} aria-label={t("Comparer","Compare")}/></td>
          <td>{a.id}</td><td>{fmtDate(a.cree_le)}</td><td>{a.admin_nom}</td><td>{a.type}</td><td>{a.titre}</td><td>{a.machine||"—"}</td><td>{a.confiance||"—"}</td>
          <td><span className={"aimi-chip "+v[2]}>{t(v[0],v[1])}</span>{a.valide_par&&<small>{a.valide_par}</small>}</td><td className="muted">{a.modele||a.fournisseur}{a.cout_estime?` · ${Number(a.cout_estime).toFixed(4)} $`:""}</td>
          <td className="aimi-rowbtns"><button type="button" className="aimi-icon" title={t("Consulter","View")} onClick={()=>setDetail(a.id)}><Eye/></button>
            <button type="button" className="aimi-icon ok" title={t("Valider","Validate")} onClick={()=>validate(a.id,"validee")}><CheckCircle2/></button>
            <button type="button" className="aimi-icon crit" title={t("Rejeter","Reject")} onClick={()=>validate(a.id,"rejetee")}><XCircle/></button>
            {hist.archives==="1"?<button type="button" className="aimi-icon" title={t("Restaurer","Restore")} onClick={()=>archive(a.id,true)}><ArchiveRestore/></button>:<button type="button" className="aimi-icon" title={t("Archiver","Archive")} onClick={()=>archive(a.id)}><Archive/></button>}</td></tr>;})}</tbody></table></div>}</Paged>:<Empty>{t("Aucune analyse enregistrée.","No saved analyses.")}</Empty>}
    </Card>
    <Card title={t("Journal des actions","Action log")}>{journal.data?.length?<Paged rows={journal.data}>{pageRows=><div className="aimi-scroll short"><table className="aimi-table"><tbody>{pageRows.map(j=><tr key={j.id}><td>{fmtDate(j.cree_le)}</td><td>{j.admin_nom}</td><td>{j.action}</td><td className="muted">{j.cible}</td></tr>)}</tbody></table></div>}</Paged>:<Empty>—</Empty>}</Card>
    {detail&&<AnalysisDetail id={detail} onClose={()=>setDetail(null)}/>}
    {showCmp&&<Compare ids={cmp} onClose={()=>setShowCmp(false)}/>}
  </div>;
}
