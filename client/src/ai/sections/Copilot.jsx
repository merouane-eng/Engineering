// AI Technician Copilot — chat conversationnel multilingue (français, anglais, arabe, darija) avec mémoire,
// historique des conversations et sources vérifiées. Les données sont limitées au périmètre du compte (serveur).
import React, {useEffect, useRef, useState} from "react";
import {Send, Bot, User, ExternalLink, Database, HelpCircle, ListChecks, ShieldAlert, AlertTriangle, Loader2, Plus, Archive, MessageSquareText, PanelLeftOpen, X, Languages, Wrench, MessageCircleQuestion, Sigma, Gauge, Eye, History, Activity, CircleHelp, ShieldCheck, BookOpen} from "lucide-react";
import {useT, useAi, Confidence, SourceModal, fmtDate, ErrorBox, ManualPages, sourceOf, isDoc, docLabel} from "../aiShared.jsx";

export const LANG_LABEL={fr:"Français",en:"English",ar:"العربية",darija:"الدارجة",darija_latin:"Darija"};
const RTL=new Set(["ar","darija"]);

const PROMPTS=[
  ["Diagnostiquer une panne","La machine s'arrête pendant le cycle, aide-moi à trouver la cause"],
  ["Pannes similaires","Trouve les pannes similaires sur cet équipement et ce qui a été fait"],
  ["Répétitives","Quelles pannes se répètent dans mon unité ?"],
  ["Après réparation","Est-ce que la panne est revenue après la dernière réparation ?"],
  ["Darija","Rahi l machine t7bes kol chwiya, wach ndir ?"],
  ["العربية","ما هي الأعطال المتكررة على هذه الآلة؟"],
  ["English","What checks should I do first for a motor overload alarm?"]
];

const LEVEL={suffisant:["Preuves suffisantes","Sufficient evidence","ok"],partiel:["Preuves partielles","Partial evidence","warn"],insuffisant:["Preuves insuffisantes","Insufficient evidence","crit"]};
const ACTION_STATUS={manuel:["Manuel technique","Technical manual"],historique:["Déjà réalisée (historique)","Done before (history)"],connaissance_validee:["Connaissance validée","Validated knowledge"],suggestion_a_verifier:["Suggestion à vérifier","Suggestion to verify"]};

function Answer({m,onSource}){
  const t=useT();const r=m.reponse||{};
  const bySrc=new Map((m.sources||[]).map(s=>[s.cle,s]));
  const open=k=>{const s=bySrc.get(k);if(k.startsWith("KB-")||k.startsWith("CALC-"))return;if(isDoc(k)){onSource(sourceOf(k,r.manuel));return;}onSource(s?{id:s.id,wo:s.wo,copilot:true}:{wo:k.replace(/^WO-/,""),copilot:true});};
  const Src=({keys})=>keys?.length?<span className="aimi-srcs">{keys.map(k=>{const calc=k.startsWith("CALC-"),kb=k.startsWith("KB-");
    return <button type="button" key={k} className={"aimi-src"+(kb?" kb":"")+(calc?" calc":"")} onClick={()=>open(k)} disabled={calc}
      title={kb?t("Connaissance validée par Admin / Admin2","Knowledge validated by Admin / Admin2"):calc?t("Calcul sur les WO réels","Computed from real work orders"):undefined}>{kb?<ListChecks/>:calc?<Sigma/>:isDoc(k)?<BookOpen/>:<ExternalLink/>}{isDoc(k)?docLabel(k):k}</button>;})}</span>:null;
  const dir=RTL.has(m.langue)?"rtl":"auto";
  const lv=LEVEL[r.niveau_preuve];
  // Anciennes réponses (avant la structure en 10 parties) : faits / hypothèses.
  const facts=r.informations_verifiees||r.faits||[];
  const causes=r.causes_possibles||(r.hypotheses||[]).map(h=>({cause:h.texte,confiance:h.confiance,pourquoi:h.pourquoi,verification:h.verification,preuves:[]}));
  return <div className="aimi-answer cop-answer" dir={dir}>
    {m.mode==="donnees"&&<div className="aimi-banner muted"><AlertTriangle/><span>{t("Moteur IA non configuré : réponse construite uniquement à partir des données vérifiées et des calculs.","AI engine not configured: answer built only from verified data and calculations.")}</span></div>}
    {m.mode==="donnees_erreur_ia"&&<div className="aimi-banner muted"><AlertTriangle/><span>{t("IA indisponible pour le moment : réponse construite à partir des données vérifiées.","AI unavailable right now: answer built from verified data.")}{r.erreur_ia?" ("+r.erreur_ia+")":""}</span></div>}
    {m.error&&<div className="aimi-banner crit"><AlertTriangle/><span>{m.error}</span></div>}
    {(lv||r.equipement)&&<div className="cop-head">{lv&&<span className={"aimi-chip "+lv[2]}><Gauge/>{t(lv[0],lv[1])}</span>}{r.equipement&&<span className="aimi-chip muted" dir="auto"><Wrench/>{r.equipement}</span>}</div>}
    {r.reponse&&<p className="aimi-lead cop-text">{r.reponse}</p>}
    {r.donnees_insuffisantes&&!lv&&<div className="aimi-banner muted"><AlertTriangle/>{t("Données insuffisantes dans votre périmètre pour conclure.","Insufficient data in your scope to conclude.")}</div>}
    {r.comprehension&&<section className="cop-understand"><h4><Eye/>{t("Compréhension de la demande","Understanding of the request")}</h4><p>{r.comprehension}</p></section>}
    {facts.length>0&&<section className="cop-facts"><h4><Database/>{t("Informations vérifiées","Verified information")}</h4><ul>{facts.map((x,i)=><li key={i}>{x.texte} <Src keys={x.sources}/></li>)}</ul></section>}
    {r.historique?.length>0&&<section className="cop-history"><h4><History/>{t("Historique pertinent","Relevant history")}</h4><ul>{r.historique.map((x,i)=><li key={i}>{x.texte} <Src keys={x.sources}/></li>)}</ul></section>}
    {r.contradictions?.length>0&&<section className="cop-contra"><h4><AlertTriangle/>{t("Contradictions et anomalies dans les enregistrements","Contradictions and anomalies in the records")}</h4><ul>{r.contradictions.map((x,i)=><li key={i}>{x.texte} <Src keys={x.sources}/></li>)}</ul></section>}
    {r.analyse&&<section className="cop-analysis"><h4><Activity/>{t("Analyse technique","Technical analysis")}</h4><p>{r.analyse}</p></section>}
    {causes.length>0&&<section className="cop-hyps"><h4><HelpCircle/>{t("Causes possibles (hypothèses, non confirmées)","Possible causes (hypotheses, unconfirmed)")}</h4><ul>{causes.map((x,i)=><li key={i}><span className="cop-tag">{t("Hypothèse","Hypothesis")}</span> {x.cause} <Confidence value={x.confiance}/>{x.sans_preuve&&<span className="aimi-chip muted">{t("sans preuve dans l'historique","no evidence in history")}</span>}{x.pourquoi&&<small className="aimi-note"> — {x.pourquoi}</small>}{x.verification&&<small className="aimi-note"> · {t("Vérifier","Check")} : {x.verification}</small>} <Src keys={x.preuves}/></li>)}</ul></section>}
    {r.verifications?.length>0&&<section className="cop-steps"><h4><ListChecks/>{t("Vérifications de diagnostic","Diagnostic checks")}</h4><ol>{r.verifications.map((x,i)=><li key={i}>{x.etape}{x.attendu&&<small className="aimi-note"> → {x.attendu}</small>}</li>)}</ol></section>}
    {r.actions_correctives?.length>0&&<section className="cop-actions"><h4><Wrench/>{t("Actions correctives","Corrective actions")}</h4><ul>{r.actions_correctives.map((x,i)=>{const st=ACTION_STATUS[x.statut];return <li key={i}>{st&&<span className={"cop-tag"+(x.statut==="historique"||x.statut==="manuel"||x.statut==="connaissance_validee"?" ok":"")}>{t(st[0],st[1])}</span>} {x.action} <Src keys={x.sources}/></li>;})}</ul></section>}
    {r.manuel?.length>0&&<section className="cop-manual"><h4><BookOpen/>{t("Dans le manuel technique","In the technical manual")}</h4><ManualPages pages={r.manuel} onSource={onSource}/></section>}
    {r.securite&&<div className="cop-safety"><ShieldAlert/><span>{r.securite}</span></div>}
    {r.informations_manquantes?.length>0&&<section className="cop-missing"><h4><CircleHelp/>{t("Informations manquantes et limites","Missing information and limitations")}</h4><ul>{r.informations_manquantes.map((x,i)=><li key={i}>{x}</li>)}</ul></section>}
    {r.questions?.length>0&&<section className="cop-questions"><h4><MessageCircleQuestion/>{t("Questions pour affiner","Questions to refine")}</h4><ul>{r.questions.map((x,i)=><li key={i}>{x}</li>)}</ul></section>}
    {r.controle?.retires>0&&<p className="aimi-note cop-check"><ShieldCheck/>{t(`Contrôle qualité : ${r.controle.retires} élément(s) non vérifiable(s) retiré(s) de la réponse.`,`Quality check: ${r.controle.retires} unverifiable item(s) removed from the answer.`)}</p>}
    {m.sources?.length>0&&<details className="aimi-sources-all"><summary>{t("Sources","Sources")} ({m.sources.length})</summary><div>{m.sources.map(s=>{const calc=s.cle?.startsWith("CALC-"),kb=s.cle?.startsWith("KB-");return <button type="button" key={s.cle} className={"aimi-src"+(kb?" kb":"")+(calc?" calc":"")} disabled={calc} title={s.probleme||s.cause_confirmee} onClick={()=>!kb&&!calc&&onSource(isDoc(s.cle)?sourceOf(s.cle,r.manuel):{id:s.id,wo:s.wo,copilot:true})}>{isDoc(s.cle)?s.titre+" · p. "+s.page:s.cle}{s.date?" · "+s.date:""}{s.machine?" · "+s.machine:""}</button>;})}</div></details>}
  </div>;
}

export default function Copilot({focus}){
  const t=useT();const {api}=useAi();
  const [convs,setConvs]=useState(null);const [convErr,setConvErr]=useState("");
  const [active,setActive]=useState(null);// {id,titre,langue,contexte}
  const [messages,setMessages]=useState([]);
  const [q,setQ]=useState(focus?.question||"");const [busy,setBusy]=useState(false);const [loadingConv,setLoadingConv]=useState(false);
  const [src,setSrc]=useState(null);const [listOpen,setListOpen]=useState(false);
  const end=useRef(null);const box=useRef(null);
  const loadConvs=()=>api("/api/ai/copilot/conversations").then(r=>{setConvs(r);setConvErr("");}).catch(e=>setConvErr(e.message));
  useEffect(()=>{loadConvs();},[]);
  useEffect(()=>{end.current?.scrollIntoView?.({behavior:"smooth",block:"end"});},[messages,busy]);
  useEffect(()=>{const el=box.current;if(el){el.style.height="auto";el.style.height=Math.min(180,el.scrollHeight)+"px";}},[q]);

  async function openConv(c){
    setListOpen(false);setLoadingConv(true);
    try{const r=await api("/api/ai/copilot/conversations/"+c.id);setActive(r);
      setMessages(r.messages.map(x=>x.role==="user"?{role:"user",text:x.contenu,langue:x.langue}:{role:"assistant",reponse:x.reponse||{reponse:x.contenu},sources:x.sources||[],langue:x.langue,mode:x.reponse?.mode}));}
    catch(e){setConvErr(e.message);}finally{setLoadingConv(false);}
  }
  function newConv(){setActive(null);setMessages([]);setListOpen(false);setTimeout(()=>box.current?.focus(),50);}
  async function archive(c){
    try{await api("/api/ai/copilot/conversations/"+c.id+"/archiver",{method:"POST"});if(active?.id===c.id)newConv();loadConvs();}catch(e){setConvErr(e.message);}
  }
  async function send(text0){
    const text=String(text0??q).trim();if(!text||busy)return;
    setQ("");setBusy(true);setMessages(ms=>[...ms,{role:"user",text}]);
    try{const r=await api("/api/ai/copilot/chat",{method:"POST",body:JSON.stringify({message:text,conversation_id:active?.id||undefined})});
      setMessages(ms=>{const copy=[...ms];copy[copy.length-1]={...copy[copy.length-1],langue:r.langue};return [...copy,{role:"assistant",reponse:r.reponse,sources:r.sources,langue:r.langue,mode:r.mode}];});
      if(!active||active.id!==r.conversation_id){setActive({id:r.conversation_id,titre:r.titre,langue:r.langue,contexte:r.reponse?.memoire});}
      else setActive(a=>({...a,langue:r.langue,contexte:r.reponse?.memoire}));
      loadConvs();}
    catch(e){setMessages(ms=>[...ms,{role:"assistant",error:e.message,reponse:{}}]);}
    finally{setBusy(false);}
  }
  const mem=active?.contexte||{};
  const memItems=[mem.machine&&[t("Équipement","Equipment"),mem.machine],mem.alarmes?.length&&[t("Alarmes","Alarms"),mem.alarmes.join(", ")],mem.symptomes?.length&&[t("Symptômes","Symptoms"),mem.symptomes.slice(-4).join(" · ")]].filter(Boolean);

  return <div className="aimi-section cop">
    <div className="cop-layout">
      {listOpen&&<button type="button" className="cop-scrim" aria-label={t("Fermer","Close")} onClick={()=>setListOpen(false)}/>}
      <aside className={"cop-list"+(listOpen?" open":"")} aria-label={t("Conversations","Conversations")}>
        <div className="cop-list-head"><b>{t("Conversations","Conversations")}</b><button type="button" className="aimi-icon cop-close" onClick={()=>setListOpen(false)} aria-label={t("Fermer","Close")}><X/></button></div>
        <button type="button" className="aimi-btn primary cop-new" onClick={newConv}><Plus/>{t("Nouvelle conversation","New conversation")}</button>
        {convErr&&<ErrorBox error={convErr} onRetry={loadConvs}/>}
        {!convs?<p className="aimi-note">…</p>:!convs.length?<p className="aimi-note cop-empty-list">{t("Aucune conversation enregistrée.","No saved conversation.")}</p>:
          <ul>{convs.map(c=><li key={c.id} className={active?.id===c.id?"active":""}>
            <button type="button" className="cop-conv" onClick={()=>openConv(c)}><MessageSquareText/><span><b dir="auto">{c.titre||"—"}</b><small>{fmtDate(c.maj_le)}{c.contexte?.machine?" · "+c.contexte.machine:""}</small></span></button>
            <button type="button" className="cop-arch" title={t("Archiver","Archive")} aria-label={t("Archiver","Archive")} onClick={()=>archive(c)}><Archive/></button></li>)}</ul>}
      </aside>
      <div className="cop-main">
        <div className="cop-bar">
          <button type="button" className="aimi-btn xs cop-open-list" onClick={()=>setListOpen(true)}><PanelLeftOpen/>{t("Conversations","Conversations")}</button>
          <div className="cop-title"><Bot/><div><b dir="auto">{active?.titre||t("AI Technician Copilot","AI Technician Copilot")}</b><small>{t("Réponses basées sur l'historique réel de vos unités · hypothèses toujours signalées","Answers based on your units' real history · hypotheses always flagged")}</small></div></div>
          {active?.langue&&<span className="aimi-chip ai cop-lang"><Languages/>{LANG_LABEL[active.langue]||active.langue}</span>}
        </div>
        {memItems.length>0&&<div className="cop-memory"><Wrench/><span>{t("Contexte retenu","Remembered context")} :</span>{memItems.map(([k,v])=><span key={k} className="aimi-chip muted" dir="auto">{k} : {v}</span>)}</div>}
        <div className="cop-thread" aria-live="polite">
          {loadingConv&&<div className="aimi-typing"><Loader2 className="spin"/>{t("Chargement…","Loading…")}</div>}
          {!messages.length&&!loadingConv&&<div className="cop-welcome">
            <span className="cop-welcome-icon"><Bot/></span>
            <h3>{t("Comment puis-je vous aider sur le terrain ?","How can I help you in the field?")}</h3>
            <p>{t("Écrivez en français, en anglais, en arabe ou en darija (même mélangés). Citez le TAG de l'équipement, le code d'alarme et ce que vous observez.","Write in French, English, Arabic or Darija (even mixed). Mention the equipment TAG, the alarm code and what you observe.")}</p>
            <div className="cop-prompts">{PROMPTS.map(([label,text])=><button type="button" key={label} onClick={()=>send(text)}><b>{label}</b><span dir="auto">{text}</span></button>)}</div>
          </div>}
          {messages.map((m,i)=><div key={i} className={"aimi-msg "+m.role}>
            <span className="aimi-avatar">{m.role==="user"?<User/>:<Bot/>}</span>
            {m.role==="user"?<p dir={RTL.has(m.langue)?"rtl":"auto"}>{m.text}</p>:<Answer m={m} onSource={setSrc}/>}
          </div>)}
          {busy&&<div className="aimi-msg assistant"><span className="aimi-avatar"><Bot/></span><p className="aimi-typing cop-dots"><i/><i/><i/><span>{t("Recherche dans l'historique et analyse…","Searching history and analysing…")}</span></p></div>}
          <div ref={end}/>
        </div>
        <form className="aimi-composer cop-composer" onSubmit={e=>{e.preventDefault();send();}}>
          <textarea ref={box} dir="auto" value={q} rows={1} maxLength={2000} placeholder={t("Décrivez la panne, l'alarme, vos observations…","Describe the breakdown, alarm, observations…")}
            onChange={e=>setQ(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();send();}}}/>
          <button type="submit" className="aimi-btn primary" disabled={busy||!q.trim()} aria-label={t("Envoyer","Send")}>{busy?<Loader2 className="spin"/>:<Send/>}</button>
        </form>
        <p className="cop-disclaimer"><kbd>Entrée</kbd> {t("envoyer","send")} · <kbd>Maj+Entrée</kbd> {t("nouvelle ligne","new line")} · {t("Le Copilot propose, le technicien décide : aucune réparation n'est confirmée sans validation humaine. Ne contournez jamais une sécurité.","The Copilot suggests, the technician decides: no repair is confirmed without human validation. Never bypass a safety device.")}</p>
      </div>
    </div>
    {src&&<SourceModal source={src} onClose={()=>setSrc(null)}/>}
  </div>;
}
