// AI Technician Copilot — diagnostic guidé : analyse, observations, checklist, vérification de réparation et rapport.
// L'IA propose des hypothèses ; seul le technicien déclare le résultat, puis le superviseur valide.
import React, {useEffect, useState} from "react";
import {Stethoscope, Plus, ArrowLeft, ArrowRight, Printer, ShieldAlert, ListChecks, ClipboardCheck, FileText, Brain, HelpCircle, ExternalLink, Loader2, CheckCircle2, AlertTriangle, History, RotateCcw, Ban, UserCheck, Save, BookOpen} from "lucide-react";
import {useT, useAi, Card, Kpi, Confidence, Loading, ErrorBox, Empty, SourceModal, fmtDate, qs, ManualPages, sourceOf, isDoc, docLabel} from "../aiShared.jsx";
import {ActionPlan, Findings} from "../CopilotAnswer.jsx";
import {printInterventionReport} from "../aiPrint.js";

const STEPS=[["analyse","Analyse",Brain],["checklist","Checklist",ListChecks],["verification","Vérification",ClipboardCheck],["rapport","Rapport",FileText]];
const ITEM_STATUS=[["Non commencé","muted"],["Fait","ok"],["Échec","crit"],["Non applicable","muted"],["À inspecter","warn"]];
const RESULTS=[["Réussie","ok"],["Partiellement réussie","warn"],["Échec","crit"],["En attente de vérification","ai"]];
const STATUS_TONE={"En cours":"ai","À vérifier":"warn","Vérifié":"ok","Clôturé":"ok","Abandonné":"muted"};

function NewDiagnostic({onCreated,onCancel,initial}){
  const t=useT();const {api}=useAi();
  const [machines,setMachines]=useState(null);const [f,setF]=useState({machine_tag:initial?.machine||"",panne_id:"",probleme:initial?.probleme||"",symptomes:"",alarmes:""});
  const [busy,setBusy]=useState(false);const [error,setError]=useState("");
  useEffect(()=>{api("/api/ai/copilot/machines").then(setMachines).catch(e=>setError(e.message));},[]);
  const set=(k,v)=>setF(x=>({...x,[k]:v}));
  async function submit(e){e.preventDefault();setBusy(true);setError("");
    try{const d=await api("/api/ai/copilot/diagnostics",{method:"POST",body:JSON.stringify(f)});onCreated(d);}catch(err){setError(err.message);}finally{setBusy(false);}}
  return <Card title={t("Nouveau diagnostic","New diagnosis")} sub={t("Décrivez la panne : le Copilot cherche les cas similaires et propose des hypothèses à vérifier.","Describe the breakdown: the Copilot finds similar cases and proposes hypotheses to check.")} icon={Stethoscope}>
    <form className="cop-form" onSubmit={submit}>
      <label><span>{t("Équipement","Equipment")}</span><select value={f.machine_tag} onChange={e=>set("machine_tag",e.target.value)}><option value="">{t("— Non précisé —","— Not specified —")}</option>{(machines||[]).map(m=><option key={m.tag} value={m.tag}>{m.tag} — {m.designation} ({m.unite})</option>)}</select></label>
      <label><span>{t("WO lié (facultatif)","Linked WO (optional)")}</span><input value={f.panne_id} onChange={e=>set("panne_id",e.target.value)} placeholder={t("N° de WO existant","Existing WO no.")}/></label>
      <label className="full"><span>{t("Problème constaté *","Observed problem *")}</span><textarea dir="auto" rows={3} required minLength={5} value={f.probleme} onChange={e=>set("probleme",e.target.value)} placeholder={t("Ex. : la remplisseuse s'arrête en milieu de cycle avec défaut variateur","E.g. the filler stops mid-cycle with a drive fault")}/></label>
      <label className="full"><span>{t("Symptômes","Symptoms")}</span><textarea dir="auto" rows={2} value={f.symptomes} onChange={e=>set("symptomes",e.target.value)} placeholder={t("Bruit, odeur, température, intermittent ou permanent…","Noise, smell, temperature, intermittent or permanent…")}/></label>
      <label><span>{t("Codes d'alarme","Alarm codes")}</span><input value={f.alarmes} onChange={e=>set("alarmes",e.target.value)} placeholder="F0001, A502…"/></label>
      <p className="aimi-note full">{t("Aucun WO n'est créé automatiquement : liez un WO existant si besoin.","No WO is created automatically: link an existing WO if needed.")}</p>
      {error&&<div className="full"><ErrorBox error={error}/></div>}
      <div className="cop-form-actions full"><button type="button" className="aimi-btn" onClick={onCancel}>{t("Annuler","Cancel")}</button><button type="submit" className="aimi-btn primary" disabled={busy||f.probleme.trim().length<5}>{busy?<Loader2 className="spin"/>:<Brain/>}{t("Lancer le diagnostic","Start diagnosis")}</button></div>
    </form>
  </Card>;
}

function Similar({d,onSource}){
  const t=useT();const r=useFetchCopilot(d.machine_tag||d.probleme?"/api/ai/copilot/historique?"+qs({machine:d.machine_tag||undefined,q:[d.probleme,d.symptomes,d.alarmes].filter(Boolean).join(" ")}):null);
  if(r.loading)return <Loading label={t("Recherche des cas similaires…","Finding similar cases…")}/>;
  if(r.error)return <ErrorBox error={r.error}/>;
  const x=r.data||{};const rows=[...(x.meme_equipement||[]),...(x.autres_equipements||[])];
  return <>
    {x.connaissances?.length>0&&<div className="cop-kb">{x.connaissances.map(k=><div key={k.cle} className="cop-kb-item"><span className="aimi-chip ok">{k.cle} · {t("réparation validée","validated repair")}</span><b>{k.cause_confirmee}</b><small>{k.action}</small></div>)}</div>}
    {x.repetitives?.length>0&&<div className="cop-reps">{x.repetitives.map((c,i)=><span key={i} className="aimi-chip warn">{c.type} · {c.occurrences}× {c.tendance?"· "+c.tendance:""}</span>)}</div>}
    {!rows.length?<Empty>{t("Aucune panne similaire dans votre périmètre.","No similar failure in your scope.")}</Empty>:
      <div className="aimi-tablewrap"><table className="aimi-table"><thead><tr><th>{t("Date","Date")}</th><th>WO</th><th>{t("Équipement","Equipment")}</th><th>{t("Problème","Problem")}</th><th>{t("Action réalisée","Action taken")}</th><th>{t("Après réparation","After repair")}</th></tr></thead>
        <tbody>{rows.slice(0,12).map(s=><tr key={s.cle} className="click" onClick={()=>onSource({id:s.id,wo:s.wo,copilot:true})}><td className="nw">{fmtDate(s.date)}</td><td><span className="aimi-src"><ExternalLink/>{s.wo||s.id}</span></td><td>{s.machine}<small>{s.unite}</small></td><td>{s.probleme}</td><td>{s.action||"—"}<small>{s.pieces}</small></td>
          <td>{s.recidive?.statut==="recidive"?<span className="aimi-chip crit">{t("Récidive à","Recurred after")} {s.recidive.jours} j</span>:s.recidive?.statut==="sans_recidive_30j"?<span className="aimi-chip ok">{t("Pas de récidive 30 j","No recurrence 30 d")}</span>:<span className="aimi-chip muted">{t("Trop récent","Too recent")}</span>}</td></tr>)}</tbody></table></div>}
    <p className="aimi-note">{t("« Pas de récidive » signifie seulement qu'aucune panne similaire n'a été enregistrée ensuite : ce n'est pas une preuve de la cause.","“No recurrence” only means no similar failure was recorded afterwards: it does not prove the cause.")}</p>
  </>;
}
function useFetchCopilot(path){
  const {api}=useAi();const [s,setS]=useState({loading:Boolean(path)});
  useEffect(()=>{if(!path){setS({loading:false});return;}let alive=true;setS({loading:true});api(path).then(data=>alive&&setS({data})).catch(e=>alive&&setS({error:e.message}));return ()=>{alive=false;};},[path]);
  return s;
}

function AnalyseStep({d,readOnly,run,onSource}){
  const t=useT();const a=d.etat?.analyse||{};const prev=d.etat?.precedente;
  const [answers,setAnswers]=useState({});const [free,setFree]=useState("");const [showPrev,setShowPrev]=useState(false);
  const shown=showPrev&&prev?prev:a;
  const submit=()=>run("/continuer",{observations:Object.entries(answers).map(([question,reponse])=>({question,reponse})),texte:free},()=>{setAnswers({});setFree("");});
  return <div className="cop-step">
    {shown.mode&&shown.mode!=="ia"&&<div className="aimi-banner muted"><AlertTriangle/><span>{shown.erreur_ia?t("IA indisponible : ","AI unavailable: ")+shown.erreur_ia:t("Moteur IA non configuré : analyse faite avec les work orders et les manuels.","AI engine not configured: analysis built from work orders and manuals.")}</span></div>}
    {prev&&<div className="cop-versions"><History/><span>{t("Version","Version")} {(d.etat?.versions||[]).length} · {fmtDate(a.genere_le)}</span><button type="button" className="aimi-btn xs" onClick={()=>setShowPrev(v=>!v)}>{showPrev?t("Voir l'analyse actuelle","Show current analysis"):t("Voir l'analyse précédente","Show previous analysis")}</button></div>}
    {shown.resume&&<p className="aimi-lead" dir="auto">{shown.resume}</p>}
    {shown.donnees_insuffisantes&&<div className="aimi-banner muted"><AlertTriangle/>{t("Données insuffisantes : complétez avec vos observations.","Insufficient data: add your observations.")}</div>}
    <div className="cop-hyp-grid">{(shown.hypotheses||[]).map((h,i)=><article key={i} className="cop-hyp">
      <header><span className="cop-rank">{i+1}</span><b dir="auto">{h.cause}</b><Confidence value={h.confiance}/></header>
      <span className="cop-tag">{t("Hypothèse — non confirmée","Hypothesis — unconfirmed")}</span>
      {h.pourquoi&&<p dir="auto">{h.pourquoi}</p>}
      {h.verification&&<p className="cop-check" dir="auto"><b>{t("Comment vérifier","How to check")} :</b> {h.verification}</p>}
      {h.observation_attendue&&<p className="aimi-note" dir="auto">{t("Observation qui confirme / infirme","Observation confirming / rejecting")} : {h.observation_attendue}</p>}
      {h.preuves?.length>0&&<span className="aimi-srcs">{h.preuves.map(k=><button type="button" key={k} className={"aimi-src"+(k.startsWith("KB-")?" kb":"")} onClick={()=>!k.startsWith("KB-")&&onSource(sourceOf(k,shown.manuel))}><ExternalLink/>{isDoc(k)?docLabel(k):k}</button>)}</span>}
    </article>)}</div>
    {shown.plan&&<div className="cop-answer plan-host"><Findings rows={shown.plan.constats} pages={shown.manuel} onSource={onSource}/><ActionPlan key={shown.genere_le} plan={shown.plan} pages={shown.manuel} onSource={onSource}/></div>}
    {!shown.plan&&(shown.solutions||[]).length>0&&<Card title={t("Solutions proposées","Proposed solutions")} icon={ListChecks} sub={t("D'abord ce qui a réussi dans les work orders, puis le manuel technique","First what worked in the work orders, then the technical manual")}><ol className="cop-ol">{shown.solutions.map((x,i)=><li key={i} dir="auto">{x.action} {x.sources?.length?<span className="aimi-srcs">{x.sources.map(k=><button type="button" key={k} className="aimi-src" disabled={!/^(WO|DOC)-/.test(k)} onClick={()=>onSource(sourceOf(k,shown.manuel))}><ExternalLink/>{isDoc(k)?docLabel(k):k}</button>)}</span>:<small className="cop-tag">{t("Suggestion à vérifier","Suggestion to verify")}</small>}</li>)}</ol></Card>}
    {(shown.manuel||[]).length>0&&<Card title={t("Dans le manuel technique","In the technical manual")} icon={BookOpen}><ManualPages pages={shown.manuel} onSource={onSource}/></Card>}
    {!shown.plan&&(shown.verifications||[]).length>0&&<Card title={t("Vérifications dans l'ordre","Checks in order")} icon={ListChecks} span={12}><ol className="cop-ol">{shown.verifications.map((v,i)=><li key={i} dir="auto">{v.etape}{v.attendu&&<small className="aimi-note"> → {v.attendu}</small>}</li>)}</ol></Card>}
    {shown.securite&&<div className="cop-safety"><ShieldAlert/><span dir="auto">{shown.securite}</span></div>}
    {(d.etat?.observations||[]).length>0&&<Card title={t("Observations enregistrées","Recorded observations")} icon={History}><ul className="cop-obs">{d.etat.observations.map((o,i)=><li key={i}><small>{fmtDate(o.date)} · {o.par}</small>{o.question&&<i dir="auto">{o.question}</i>}<span dir="auto">{o.reponse}</span></li>)}</ul></Card>}
    {!readOnly&&!showPrev&&<Card title={t("Enregistrer une observation et continuer","Record an observation and continue")} icon={HelpCircle} sub={t("Répondez aux questions utiles ; le diagnostic est recalculé avec vos observations.","Answer the useful questions; the diagnosis is recomputed with your observations.")}>
      <div className="cop-qa">{(a.questions||[]).map(qq=><label key={qq}><span dir="auto">{qq}</span><input dir="auto" value={answers[qq]||""} onChange={e=>setAnswers(x=>({...x,[qq]:e.target.value}))}/></label>)}
        <label><span>{t("Observation libre","Free observation")}</span><textarea dir="auto" rows={2} value={free} onChange={e=>setFree(e.target.value)} placeholder={t("Ce que vous avez mesuré, vu, entendu…","What you measured, saw, heard…")}/></label></div>
      <div className="aimi-actions-row"><button type="button" className="aimi-btn primary" disabled={!free.trim()&&!Object.values(answers).some(v=>v.trim())} onClick={submit}><Brain/>{t("Continuer le diagnostic","Continue diagnosis")}</button></div>
    </Card>}
    <Card title={t("Historique des pannes similaires","Similar failure history")} icon={History} sub={t("Même équipement d'abord, puis autres équipements de votre périmètre","Same equipment first, then other equipment in your scope")}><Similar d={d} onSource={onSource}/></Card>
  </div>;
}

function ChecklistStep({d,readOnly,lead,run,api,reload}){
  const t=useT();const [items,setItems]=useState(d.checklist||[]);const [dirty,setDirty]=useState(false);
  useEffect(()=>{setItems(d.checklist||[]);setDirty(false);},[d.checklist]);
  const upd=(id,k,v)=>{setItems(xs=>xs.map(x=>x.id===id?{...x,[k]:v}:x));setDirty(true);};
  const approved=Boolean(d.checklist_approuvee_par);
  const done=items.filter(x=>x.statut!=="Non commencé").length;
  return <div className="cop-step">
    <div className="aimi-actions-row">
      {!readOnly&&<button type="button" className="aimi-btn" onClick={()=>run("/checklist",{})}><RotateCcw/>{items.length?t("Regénérer la checklist","Regenerate checklist"):t("Générer la checklist","Generate checklist")}</button>}
      {items.length>0&&(approved?<span className="aimi-chip ok"><CheckCircle2/>{t("Approuvée par","Approved by")} {d.checklist_approuvee_par} · {fmtDate(d.checklist_approuvee_le)}</span>:<span className="aimi-chip warn">{t("Suggestion IA — non approuvée","AI suggestion — not approved")}</span>)}
      {items.length>0&&!approved&&lead&&<button type="button" className="aimi-btn ok" onClick={()=>run("/checklist/approuver",{})}><UserCheck/>{t("Approuver la checklist","Approve checklist")}</button>}
      {items.length>0&&<span className="aimi-note">{done}/{items.length} {t("traités","handled")}</span>}
    </div>
    {!items.length?<Empty>{t("Générez la checklist à partir des hypothèses et de l'historique.","Generate the checklist from the hypotheses and history.")}</Empty>:
    <ol className="cop-checklist">{items.map(x=>{const tone=ITEM_STATUS.find(s=>s[0]===x.statut)?.[1]||"muted";return <li key={x.id} className={"st-"+tone}>
      <div className="cop-ck-main"><span className="cop-ck-num">{x.id}</span><div><p dir="auto">{x.texte}</p><small className="aimi-note">{x.categorie} · {x.origine}{x.base?.length?" · "+x.base.join(", "):""}</small></div></div>
      <div className="cop-ck-ctrl">
        <select value={x.statut} disabled={readOnly} onChange={e=>upd(x.id,"statut",e.target.value)} aria-label={t("Statut","Status")}>{ITEM_STATUS.map(([s])=><option key={s} value={s}>{s}</option>)}</select>
        <input value={x.note||""} disabled={readOnly} placeholder={t("Note / mesure","Note / reading")} onChange={e=>upd(x.id,"note",e.target.value)}/>
      </div></li>;})}</ol>}
    {!readOnly&&dirty&&<div className="aimi-actions-row"><button type="button" className="aimi-btn primary" onClick={()=>run("",{checklist:items.map(({id,statut,note})=>({id,statut,note}))},null,"PUT")}><Save/>{t("Enregistrer la checklist","Save checklist")}</button></div>}
  </div>;
}

function VerificationStep({d,readOnly,lead,run}){
  const t=useT();const [v,setV]=useState(d.verification||{});const [res,setRes]=useState(d.resultat||"");const [confirm,setConfirm]=useState(false);const [wo,setWo]=useState("");
  useEffect(()=>{setV(d.verification||{});setRes(d.resultat||"");},[d.id,d.maj_le]);
  const F=(k,label,rows=2)=><label className={rows>1?"full":""}><span>{label}</span>{rows>1?<textarea dir="auto" rows={rows} value={v[k]||""} disabled={readOnly} onChange={e=>setV(x=>({...x,[k]:e.target.value}))}/>:<input dir="auto" value={v[k]||""} disabled={readOnly} onChange={e=>setV(x=>({...x,[k]:e.target.value}))}/>}</label>;
  const technicianDone=Boolean(d.valide_par_technicien_le);
  return <div className="cop-step">
    <div className="aimi-banner ai"><ShieldAlert/><span>{t("C'est vous qui déclarez le résultat : le Copilot ne déclare jamais un équipement opérationnel.","You declare the result: the Copilot never declares equipment operational.")}</span></div>
    <form className="cop-form" onSubmit={e=>e.preventDefault()}>
      {F("cause_confirmee",t("Cause confirmée (constatée par vous)","Confirmed cause (observed by you)"))}
      {F("actions",t("Actions correctives réalisées *","Corrective actions performed *"),3)}
      {F("composants_inspectes",t("Composants inspectés","Components inspected"),1)}
      {F("pieces_remplacees",t("Pièces remplacées","Parts replaced"),1)}
      {F("tests",t("Tests réalisés","Tests performed"))}
      {F("resultats_tests",t("Résultats des tests","Test results"))}
      {F("anomalies_restantes",t("Anomalies restantes","Remaining anomalies"),1)}
      <label><span>{t("État de l'équipement (déclaré)","Equipment state (declared)")}</span><select value={v.etat_equipement||""} disabled={readOnly} onChange={e=>setV(x=>({...x,etat_equipement:e.target.value}))}><option value="">—</option>{[t("En marche","Running"),t("En marche dégradée","Running degraded"),t("À l'arrêt","Stopped"),t("En attente de pièce","Waiting for part")].map(o=><option key={o} value={o}>{o}</option>)}</select></label>
      {F("suivi",t("Suivi recommandé","Recommended follow-up"))}
      <fieldset className="full cop-results"><legend>{t("Résultat de l'intervention","Intervention result")}</legend>{RESULTS.map(([r,tone])=><label key={r} className={"cop-res "+tone+(res===r?" on":"")}><input type="radio" name="res" value={r} checked={res===r} disabled={readOnly} onChange={()=>setRes(r)}/>{r}</label>)}</fieldset>
      {!readOnly&&<div className="cop-form-actions full"><button type="button" className="aimi-btn" onClick={()=>run("",{verification:v,resultat:res||null,etape:"verification"},null,"PUT")}><Save/>{t("Enregistrer","Save")}</button></div>}
    </form>
    {!readOnly&&<Card title={t("Lier un WO existant","Link an existing WO")} icon={FileText}><div className="aimi-actions-row"><input value={wo} placeholder={d.panne_id?t("WO lié : ","Linked WO: ")+d.panne_id:t("N° de WO","WO no.")} onChange={e=>setWo(e.target.value)} style={{maxWidth:220}}/><button type="button" className="aimi-btn" disabled={!wo.trim()} onClick={()=>run("",{panne_id:wo.trim()},()=>setWo(""),"PUT")}>{t("Lier","Link")}</button></div></Card>}
    <Card title={t("Validation","Validation")} icon={UserCheck}>
      <div className="cop-valid">
        <div><b>{t("Technicien","Technician")}</b>{technicianDone?<span className="aimi-chip ok"><CheckCircle2/>{d.technicien_nom} · {fmtDate(d.valide_par_technicien_le)}</span>:!readOnly?<>
          <label className="check"><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/>{t("Je confirme avoir réalisé ces actions et constaté ce résultat.","I confirm I performed these actions and observed this result.")}</label>
          <button type="button" className="aimi-btn primary" disabled={!confirm||!d.resultat||!d.verification?.actions} onClick={()=>run("/valider",{confirmation:true})}><CheckCircle2/>{t("Valider l'intervention","Validate intervention")}</button>
          {(!d.resultat||!d.verification?.actions)&&<small className="aimi-note">{t("Enregistrez d'abord le résultat et les actions.","Save the result and actions first.")}</small>}</>:<span className="aimi-chip muted">{t("En attente","Pending")}</span>}</div>
        <div><b>{t("Superviseur","Supervisor")}</b>{d.superviseur_valide_le?<span className="aimi-chip ok"><CheckCircle2/>{d.superviseur_nom} · {fmtDate(d.superviseur_valide_le)}</span>:d.peut_valider_superviseur&&technicianDone?<button type="button" className="aimi-btn ok" onClick={()=>run("/valider-superviseur",{})}><UserCheck/>{t("Valider en tant que superviseur","Validate as supervisor")}</button>:<span className="aimi-chip muted">{technicianDone?t("En attente du superviseur","Waiting for supervisor"):t("Après la validation du technicien","After technician validation")}</span>}</div>
      </div>
    </Card>
  </div>;
}

function ReportStep({d}){
  const t=useT();const {api,lang}=useAi();const [busy,setBusy]=useState(false);const [error,setError]=useState("");
  const a=d.etat?.analyse||{};const v=d.verification||{};
  async function print(){setBusy(true);setError("");try{const r=await api("/api/ai/copilot/diagnostics/"+d.id+"/rapport",{method:"POST"});await printInterventionReport(d,{panne:r.panne,lang});}catch(e){setError(e.message);}finally{setBusy(false);}}
  const rows=[[t("Équipement","Equipment"),[d.machine_tag,d.unite].filter(Boolean).join(" · ")],[t("Problème","Problem"),d.probleme],[t("Hypothèses IA","AI hypotheses"),(a.hypotheses||[]).map(h=>h.cause).join(" ; ")],
    [t("Cause confirmée","Confirmed cause"),v.cause_confirmee],[t("Actions","Actions"),v.actions],[t("Pièces remplacées","Parts replaced"),v.pieces_remplacees],[t("Tests","Tests"),[v.tests,v.resultats_tests].filter(Boolean).join(" → ")],
    [t("Résultat","Result"),d.resultat],[t("Technicien","Technician"),d.technicien_nom+(d.valide_par_technicien_le?" ✓ "+fmtDate(d.valide_par_technicien_le):"")],[t("Superviseur","Supervisor"),d.superviseur_nom?d.superviseur_nom+" ✓ "+fmtDate(d.superviseur_valide_le):"—"]];
  return <div className="cop-step">
    <Card title={t("Rapport d'intervention","Intervention report")} icon={FileText} actions={<button type="button" className="aimi-btn primary" disabled={busy} onClick={print}>{busy?<Loader2 className="spin"/>:<Printer/>}{t("Imprimer / PDF","Print / PDF")}</button>}>
      <dl className="aimi-dl">{rows.map(([k,val])=><React.Fragment key={k}><dt>{k}</dt><dd dir="auto">{val||"—"}</dd></React.Fragment>)}</dl>
      {error&&<ErrorBox error={error}/>}
      <p className="aimi-note">{t("Le rapport comprend l'en-tête société, le diagnostic, la checklist, la vérification et les signatures. Aucun WO n'est créé ni clôturé automatiquement.","The report includes the company header, diagnosis, checklist, verification and signatures. No WO is created or closed automatically.")}</p>
    </Card>
  </div>;
}

function DiagnosticDetail({id,onBack,lead}){
  const t=useT();const {api}=useAi();
  const [d,setD]=useState(null);const [error,setError]=useState("");const [busy,setBusy]=useState("");const [step,setStep]=useState(null);const [src,setSrc]=useState(null);
  const load=()=>api("/api/ai/copilot/diagnostics/"+id).then(x=>{setD(x);setStep(s=>s||(x.etape==="rapport"&&!x.valide_par_technicien_le?"verification":x.etape)||"analyse");}).catch(e=>setError(e.message));
  useEffect(()=>{load();},[id]);
  async function run(path,body,after,method="POST"){
    setBusy(path||method);setError("");
    try{const x=await api("/api/ai/copilot/diagnostics/"+id+path,{method,body:JSON.stringify(body||{})});setD(cur=>({...cur,...x}));after?.();if(x.ia_erreur)setError(t("IA indisponible, checklist construite depuis l'historique : ","AI unavailable, checklist built from history: ")+x.ia_erreur);}
    catch(e){setError(e.message);}finally{setBusy("");}
  }
  if(!d)return error?<ErrorBox error={error} onRetry={load}/>:<Loading/>;
  const readOnly=!d.proprietaire||["Clôturé","Abandonné"].includes(d.statut);
  const i=STEPS.findIndex(s=>s[0]===step);
  return <div className="aimi-section">
    <div className="cop-dhead">
      <button type="button" className="aimi-btn xs" onClick={onBack}><ArrowLeft/>{t("Diagnostics","Diagnoses")}</button>
      <div className="cop-dtitle"><h2>{d.reference}</h2><p dir="auto">{[d.machine_tag,d.unite,d.technicien_nom].filter(Boolean).join(" · ")} · {fmtDate(d.cree_le)}</p></div>
      <span className={"aimi-chip "+(STATUS_TONE[d.statut]||"muted")}>{d.statut}</span>{d.resultat&&<span className={"aimi-chip "+(RESULTS.find(r=>r[0]===d.resultat)?.[1]||"muted")}>{d.resultat}</span>}
      {!readOnly&&<button type="button" className="aimi-btn xs crit" onClick={()=>{if(window.confirm(t("Abandonner ce diagnostic ? Il restera consultable.","Abandon this diagnosis? It will remain viewable.")))run("",{statut:"Abandonné"},null,"PUT");}}><Ban/>{t("Abandonner","Abandon")}</button>}
    </div>
    <p className="cop-problem" dir="auto"><b>{t("Problème","Problem")} :</b> {d.probleme}{d.symptomes?" · "+d.symptomes:""}{d.alarmes?" · "+t("Alarmes","Alarms")+" : "+d.alarmes:""}</p>
    <nav className="cop-stepper" aria-label={t("Étapes","Steps")}>{STEPS.map(([sid,label,Icon],k)=><button type="button" key={sid} className={(sid===step?"active ":"")+(k<i?"done":"")} aria-current={sid===step?"step":undefined} onClick={()=>setStep(sid)}><span>{k+1}</span><Icon/><b>{t(label,{Analyse:"Analysis",Checklist:"Checklist",Vérification:"Verification",Rapport:"Report"}[label])}</b></button>)}</nav>
    {error&&<ErrorBox error={error}/>}
    {busy&&<div className="aimi-typing cop-dots"><i/><i/><i/><span>{busy==="/continuer"?t("Mise à jour du diagnostic avec vos observations…","Updating diagnosis with your observations…"):busy==="/checklist"?t("Préparation de la checklist…","Preparing checklist…"):t("Enregistrement…","Saving…")}</span></div>}
    {step==="analyse"&&<AnalyseStep d={d} readOnly={readOnly} run={run} onSource={setSrc}/>}
    {step==="checklist"&&<ChecklistStep d={d} readOnly={readOnly} lead={lead} run={run}/>}
    {step==="verification"&&<VerificationStep d={d} readOnly={readOnly} lead={lead} run={run}/>}
    {step==="rapport"&&<ReportStep d={d}/>}
    <div className="cop-nav"><button type="button" className="aimi-btn" disabled={i<=0} onClick={()=>setStep(STEPS[i-1][0])}><ArrowLeft/>{t("Étape précédente","Previous step")}</button>
      <button type="button" className="aimi-btn primary" disabled={i>=STEPS.length-1} onClick={()=>setStep(STEPS[i+1][0])}>{t("Étape suivante","Next step")}<ArrowRight/></button></div>
    {src&&<SourceModal source={src} onClose={()=>setSrc(null)}/>}
  </div>;
}

export default function CopilotDiagnostic({access,focus}){
  const t=useT();const {api}=useAi();
  const [list,setList]=useState(null);const [stats,setStats]=useState(null);const [error,setError]=useState("");
  const [view,setView]=useState(focus?.diagnostic?{id:focus.diagnostic}:focus?.nouveau?"new":null);// null | "new" | {id}
  const load=()=>{api("/api/ai/copilot/diagnostics").then(setList).catch(e=>setError(e.message));api("/api/ai/copilot/stats").then(setStats).catch(()=>{});};
  useEffect(()=>{if(!view)load();},[view]);
  if(view?.id)return <DiagnosticDetail id={view.id} lead={access?.lead} onBack={()=>setView(null)}/>;
  const Row=({r})=><tr className="click" onClick={()=>setView({id:r.id})}><td className="nw"><b>{r.reference}</b><small>{fmtDate(r.cree_le)}</small></td><td>{r.machine_tag||"—"}<small>{r.unite}</small></td><td dir="auto">{r.probleme}</td><td>{r.technicien_nom}</td>
    <td><span className={"aimi-chip "+(STATUS_TONE[r.statut]||"muted")}>{r.statut}</span></td><td>{r.resultat?<span className={"aimi-chip "+(RESULTS.find(x=>x[0]===r.resultat)?.[1]||"muted")}>{r.resultat}</span>:"—"}</td></tr>;
  const Table=({rows})=><div className="aimi-tablewrap"><table className="aimi-table"><thead><tr><th>{t("Référence","Reference")}</th><th>{t("Équipement","Equipment")}</th><th>{t("Problème","Problem")}</th><th>{t("Technicien","Technician")}</th><th>{t("Statut","Status")}</th><th>{t("Résultat","Result")}</th></tr></thead><tbody>{rows.map(r=><Row key={r.id} r={r}/>)}</tbody></table></div>;
  const s=stats;
  return <div className="aimi-section">
    <div className="aimi-head cop-head-row"><div><h2>{t("Diagnostic guidé","Guided diagnosis")}</h2><p>{t("Analyse, observations, checklist, vérification de la réparation et rapport — à partir de l'historique réel de vos unités.","Analysis, observations, checklist, repair verification and report — from your units' real history.")}</p></div>
      {view!=="new"&&<button type="button" className="aimi-btn primary" onClick={()=>setView("new")}><Plus/>{t("Nouveau diagnostic","New diagnosis")}</button>}</div>
    {s&&<div className="aimi-kpis small">
      <Kpi label={t("Diagnostics","Diagnoses")} value={s.diagnostics} icon={Stethoscope}/>
      <Kpi label={t("Réussis","Successful")} value={s.diagnostics?(s.resultats?.["Réussie"]||0):"—"} sub={s.diagnostics?null:t("Données insuffisantes","Insufficient data")} tone="ok" icon={CheckCircle2}/>
      <Kpi label={t("À vérifier","To verify")} value={s.a_verifier} tone={s.a_verifier?"warn":""} icon={ClipboardCheck}/>
      <Kpi label={t("Rapports générés","Reports generated")} value={s.rapports} icon={FileText}/>
    </div>}
    {view==="new"&&<NewDiagnostic initial={focus} onCancel={()=>setView(null)} onCreated={d=>setView({id:d.id})}/>}
    {error&&<ErrorBox error={error} onRetry={load}/>}
    {!list?(!error&&<Loading/>):<>
      {list.a_valider?.length>0&&<Card title={t("À valider (superviseur)","To validate (supervisor)")} icon={UserCheck} sub={t("Interventions validées par le technicien dans votre périmètre","Interventions validated by the technician in your scope")}><Table rows={list.a_valider}/></Card>}
      <Card title={t("Mes diagnostics","My diagnoses")} icon={Stethoscope}>{list.mes_diagnostics.length?<Table rows={list.mes_diagnostics}/>:<Empty>{t("Aucun diagnostic pour l'instant. Lancez-en un depuis « Nouveau diagnostic ».","No diagnosis yet. Start one with “New diagnosis”.")}</Empty>}</Card>
    </>}
  </div>;
}
