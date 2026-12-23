import React, {useEffect, useState} from "react";
import {Check, X, Pencil, Save, FileDown, ShieldCheck, RotateCcw} from "lucide-react";
import {useT, useAi, useFetch, Card, Loading, ErrorBox, fmtDate, qs, Empty} from "../aiShared.jsx";
import {SubjectPicker} from "./RootCause.jsx";
import {printRecommendations} from "../aiPrint.js";

const STATUS={proposee:["À valider","Pending","muted"],acceptee:["Acceptée","Accepted","ok"],modifiee:["Modifiée","Edited","ai"],rejetee:["Rejetée","Rejected","crit"]};
const PRIOS=["Critique","Haute","Moyenne","Basse"];

function Row({r,onChange,editable=true}){
  const t=useT();const [edit,setEdit]=useState(false);const [draft,setDraft]=useState(r);
  useEffect(()=>setDraft(r),[r]);
  const st=STATUS[r.statut||"proposee"];
  if(edit)return <tr className="editing"><td colSpan={5}><div className="aimi-edit">
    <textarea value={draft.action} onChange={e=>setDraft({...draft,action:e.target.value})} rows={2}/>
    <select value={draft.priorite} onChange={e=>setDraft({...draft,priorite:e.target.value})}>{PRIOS.map(p=><option key={p} value={p}>{p}</option>)}</select>
    <textarea value={draft.justification} onChange={e=>setDraft({...draft,justification:e.target.value})} rows={2}/>
    <input value={draft.resultat??draft.resultat_attendu??""} onChange={e=>setDraft({...draft,resultat:e.target.value})}/>
    <div><button type="button" className="aimi-btn primary xs" onClick={()=>{onChange({...draft,statut:"modifiee"});setEdit(false);}}><Check/>{t("Valider la modification","Confirm edit")}</button><button type="button" className="aimi-btn xs" onClick={()=>setEdit(false)}>{t("Annuler","Cancel")}</button></div></div></td></tr>;
  return <tr className={"st-"+(r.statut||"proposee")}>
    <td><small className="muted">{r.categorieLabel||r.categorie}</small><div>{r.action}</div></td>
    <td><span className={"aimi-chip "+({Critique:"crit",Haute:"high",Moyenne:"warn",Basse:"muted"}[r.priorite]||"muted")}>{r.priorite}</span></td>
    <td className="muted">{r.justification}</td><td>{r.resultat??r.resultat_attendu}</td>
    <td className="aimi-rowbtns"><span className={"aimi-chip "+st[2]}>{t(st[0],st[1])}</span>{editable&&<>
      <button type="button" className="aimi-icon ok" title="Accept Recommendation" onClick={()=>onChange({...r,statut:"acceptee"})}><Check/></button>
      <button type="button" className="aimi-icon" title="Edit Recommendation" onClick={()=>setEdit(true)}><Pencil/></button>
      <button type="button" className="aimi-icon crit" title="Reject Recommendation" onClick={()=>onChange({...r,statut:"rejetee"})}><X/></button>
      {r.statut&&r.statut!=="proposee"&&<button type="button" className="aimi-icon" title={t("Remettre à valider","Reset to pending")} onClick={()=>onChange({...r,statut:"proposee"})}><RotateCcw/></button>}</>}</td>
  </tr>;
}

export function RecTable({rows,onChange,editable}){
  const t=useT();
  return <div className="aimi-scroll"><table className="aimi-table recs"><thead><tr><th>Action</th><th>{t("Priorité","Priority")}</th><th>{t("Justification","Justification")}</th><th>{t("Résultat attendu","Expected result")}</th><th>{t("Validation","Validation")}</th></tr></thead>
    <tbody>{rows.map((r,i)=><Row key={r.id||i} r={r} editable={editable} onChange={next=>onChange(i,next)}/>)}</tbody></table></div>;
}

export default function Actions({options,focus}){
  const t=useT();const {api}=useAi();
  const [subject,setSubject]=useState(focus?{cluster:focus.cluster,machine:focus.machine,start:focus.start,end:focus.end,type:focus.type}:{});
  const ok=subject.cluster||subject.machine;
  const {data,loading,error}=useFetch(ok?"/api/ai/causes?"+qs({...subject,lang:t("fr","en")}):null);
  const [rows,setRows]=useState([]);
  const [msg,setMsg]=useState("");
  useEffect(()=>{setRows((data?.recommandations||[]).map(r=>({...r,statut:"proposee"})));setMsg("");},[data]);
  const saved=useFetch("/api/ai/recommandations?"+qs({machine:subject.machine}),[]);
  async function saveAll(){
    try{await api("/api/ai/recommandations",{method:"POST",body:JSON.stringify({machine:data.sujet.machine,unite:data.sujet.unite,lignes:rows})});setMsg(t("Recommandations enregistrées avec leur statut de validation.","Recommendations saved with their validation status."));saved.reload();}
    catch(e){setMsg(e.message);}
  }
  async function patchSaved(i,next){
    const r=saved.data[i];try{await api("/api/ai/recommandations/"+r.id,{method:"PATCH",body:JSON.stringify({statut:next.statut,action:next.action!==r.action?next.action:undefined,priorite:next.priorite!==r.priorite?next.priorite:undefined,justification:next.justification!==r.justification?next.justification:undefined,resultat:next.resultat})});saved.reload();}catch(e){setMsg(e.message);}
  }
  return <div className="aimi-section">
    <div className="aimi-head"><h2>Corrective Action Recommendations</h2><p>{t("Actions immédiates, correctives et préventives issues des causes probables. L'IA ne crée, ne clôture aucun WO et ne modifie pas le planning PM.","Immediate, corrective and preventive actions derived from probable causes. The AI never creates or closes WOs nor changes the PM planner.")}</p></div>
    <div className="aimi-banner ai"><ShieldCheck/><span>{t("Validation humaine obligatoire : chaque recommandation doit être acceptée, modifiée ou rejetée par un administrateur.","Mandatory human validation: each recommendation must be accepted, edited or rejected by an administrator.")}</span></div>
    {subject.cluster?<div className="aimi-subject"><span>{t("Panne répétitive","Repeated failure")} : <b>{focus?.label||subject.cluster}</b></span><button type="button" className="aimi-link" onClick={()=>setSubject({machine:subject.machine})}>{t("Changer","Change")}</button></div>:<SubjectPicker options={options} subject={subject} setSubject={setSubject}/>}
    <ErrorBox error={error}/>
    {ok&&loading&&!data?<Loading/>:data&&<Card title={t("Recommandations proposées","Proposed recommendations")+" — "+data.sujet.machine+" "+(data.sujet.designation||"")} actions={<>
        <button type="button" className="aimi-btn primary" onClick={saveAll} disabled={!rows.length}><Save/>Save Recommendation</button>
        <button type="button" className="aimi-btn" disabled={!rows.length} onClick={()=>printRecommendations({sujet:data.sujet,rows,lang:t("fr","en")})}><FileDown/>Generate PDF Report</button></>}>
      {rows.length?<RecTable rows={rows} editable onChange={(i,next)=>setRows(rows.map((r,j)=>j===i?next:r))}/>:<Empty>{t("Pas assez de données pour proposer des actions.","Not enough data to propose actions.")}</Empty>}
      {msg&&<p className="aimi-note">{msg}</p>}
    </Card>}
    <Card title={t("Recommandations enregistrées","Saved recommendations")+(subject.machine?" — "+subject.machine:"")} actions={saved.data?.length>0&&<button type="button" className="aimi-btn" onClick={()=>printRecommendations({sujet:{machine:subject.machine||t("Toutes machines","All machines")},rows:saved.data.map(r=>({...r,resultat:r.resultat_attendu})),lang:t("fr","en"),saved:true})}><FileDown/>PDF</button>}>
      {saved.loading&&!saved.data?<Loading/>:saved.data?.length?<>
        <RecTable rows={saved.data.map(r=>({...r,resultat:r.resultat_attendu,categorieLabel:(r.machine||"")+" · "+(r.categorie||"")+" · "+fmtDate(r.cree_le).slice(0,10)}))} editable onChange={patchSaved}/>
        <p className="aimi-note">{t("Dernière validation par","Last validation by")} {saved.data[0]?.modifie_par||"—"}.</p></>:<Empty>{t("Aucune recommandation enregistrée.","No saved recommendations.")}</Empty>}
    </Card>
  </div>;
}
