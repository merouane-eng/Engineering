import React, {useEffect, useRef, useState} from "react";
import {Send, Bot, User, ExternalLink, Database, Calculator, Brain, HelpCircle, ListChecks, AlertTriangle, Loader2} from "lucide-react";
import {useT, useAi, Confidence, SourceModal, fmtDate} from "../aiShared.jsx";

const STORE="engineering_ai_chat";

function Answer({m,onSource}){
  const t=useT();const r=m.reponse||{};
  const bySrc=new Map((m.sources||[]).map(s=>[s.cle,s]));
  const Src=({keys})=>keys?.length?<span className="aimi-srcs">{keys.map(k=><button type="button" key={k} className="aimi-src" onClick={()=>onSource(bySrc.get(k)||{wo:k.replace(/^WO-/,"")})}><ExternalLink/>{k}</button>)}</span>:null;
  return <div className="aimi-answer">
    {m.nonConfigure&&<div className="aimi-banner muted"><AlertTriangle/><span>{t("Moteur IA non configuré : seules les données vérifiées et les calculs sont affichés (aucune analyse simulée).","AI engine not configured: only verified data and calculations are shown (no simulated analysis).")}</span></div>}
    {m.error&&<div className="aimi-banner crit"><AlertTriangle/><span>{m.error}</span></div>}
    {r.resume&&<p className="aimi-lead">{r.resume}</p>}
    {r.donnees_insuffisantes&&<div className="aimi-banner muted"><AlertTriangle/>{t("Données insuffisantes pour répondre de façon fiable.","Insufficient data for a reliable answer.")}</div>}
    {r.donnees_verifiees?.length>0&&<section><h4><Database/>{t("1. Données historiques vérifiées","1. Verified historical data")}</h4><ul>{r.donnees_verifiees.map((x,i)=><li key={i}>{x.texte} <Src keys={x.sources}/></li>)}</ul></section>}
    {r.calculs?.length>0&&<section><h4><Calculator/>{t("2. Résultats des calculs","2. Calculation results")}</h4><ul>{r.calculs.map((x,i)=><li key={i}>{x.texte} <Src keys={x.sources}/></li>)}</ul></section>}
    {r.analyse?.length>0&&<section><h4><Brain/>{t("3. Analyse IA","3. AI analysis")}</h4><ul>{r.analyse.map((x,i)=><li key={i}>{x}</li>)}</ul></section>}
    {r.hypotheses?.length>0&&<section><h4><HelpCircle/>{t("4. Hypothèses techniques (non confirmées)","4. Technical hypotheses (unconfirmed)")}</h4><ul>{r.hypotheses.map((x,i)=><li key={i}>{x.texte} <Confidence value={x.confiance}/>{x.verification&&<small className="aimi-note"> — {t("Vérifier","Check")} : {x.verification}</small>}</li>)}</ul></section>}
    {r.recommandations?.length>0&&<section><h4><ListChecks/>{t("5. Recommandations (validation humaine requise)","5. Recommendations (human validation required)")}</h4><ul>{r.recommandations.map((x,i)=><li key={i}><span className={"aimi-chip "+({Critique:"crit",Haute:"high",Moyenne:"warn",Basse:"muted"}[x.priorite]||"muted")}>{x.priorite}</span> {x.action} <small className="aimi-note">— {x.justification}</small></li>)}</ul></section>}
    {m.sources?.length>0&&<details className="aimi-sources-all"><summary>{t("Sources consultées","Sources consulted")} ({m.sources.length})</summary><div>{m.sources.map(s=><button type="button" key={s.cle} className="aimi-src" title={s.probleme} onClick={()=>onSource(s)}><ExternalLink/>{s.cle} · {fmtDate(s.date)} · {s.machine}</button>)}</div></details>}
    <p className="aimi-note">{m.cache?t("Réponse reprise du cache. ","Cached answer. "):""}{m.usage?`${m.usage.model} · ${m.usage.in}+${m.usage.out} ${t("jetons","tokens")}${m.usage.cost!=null?" · ≈ "+m.usage.cost.toFixed(4)+" USD":""}`:""}</p>
  </div>;
}

export default function Assistant({status}){
  const t=useT();const {api}=useAi();
  const [messages,setMessages]=useState(()=>{try{return JSON.parse(sessionStorage.getItem(STORE)||"[]");}catch{return [];}});
  const [q,setQ]=useState("");const [busy,setBusy]=useState(false);const [src,setSrc]=useState(null);
  const end=useRef(null);
  useEffect(()=>{try{sessionStorage.setItem(STORE,JSON.stringify(messages.slice(-20)));}catch{}end.current?.scrollIntoView?.({behavior:"smooth"});},[messages]);
  const examples=[t("Quelles machines ont eu le plus de pannes ce trimestre ?","Which machines had the most failures this quarter?"),t("Analyse les pannes répétitives de U3-1","Analyse the repeated failures of U3-1"),t("Compare le MTBF de U4 et U5","Compare the MTBF of U4 and U5"),
    t("Quels équipements présentent le risque le plus élevé ?","Which equipment has the highest risk?"),t("Recherche toutes les interventions concernant une panne de chauffage","Find all interventions about a heating failure"),t("Propose des actions pour réduire les arrêts de production","Propose actions to reduce production downtime")];
  async function ask(question){
    const text=String(question||q).trim();if(text.length<3||busy)return;
    setQ("");setBusy(true);
    const history=messages.filter(m=>m.role==="assistant"&&m.reponse).slice(-3).map(m=>({q:m.question,r:m.reponse.resume}));
    setMessages(ms=>[...ms,{role:"user",text}]);
    try{const r=await api("/api/ai/assistant",{method:"POST",body:JSON.stringify({question:text,historique:history})});
      setMessages(ms=>[...ms,{role:"assistant",question:text,...r}]);}
    catch(e){setMessages(ms=>[...ms,{role:"assistant",question:text,error:e.message}]);}
    finally{setBusy(false);}
  }
  return <div className="aimi-section aimi-chat">
    <div className="aimi-head"><h2>AI Maintenance Assistant</h2><p>{t("Questions en français ou en anglais. Les réponses s'appuient uniquement sur les données SOPHAL GMAO et citent leurs sources.","Ask in French or English. Answers rely only on SOPHAL GMAO data and cite their sources.")}</p></div>
    {!status?.moteur?.configure&&<div className="aimi-banner muted"><AlertTriangle/><span>{t("Moteur IA non configuré : ajoutez la clé API Claude dans AI Usage & Settings. En attendant, l'assistant affiche les données et calculs trouvés.","AI engine not configured: add the Claude API key in AI Usage & Settings. Meanwhile the assistant shows the data and calculations it finds.")}</span></div>}
    <div className="aimi-thread">
      {!messages.length&&<div className="aimi-examples-grid">{examples.map(x=><button type="button" key={x} onClick={()=>ask(x)}>{x}</button>)}</div>}
      {messages.map((m,i)=><div key={i} className={"aimi-msg "+m.role}><span className="aimi-avatar">{m.role==="user"?<User/>:<Bot/>}</span>{m.role==="user"?<p>{m.text}</p>:<Answer m={m} onSource={setSrc}/>}</div>)}
      {busy&&<div className="aimi-msg assistant"><span className="aimi-avatar"><Bot/></span><p className="aimi-typing"><Loader2 className="spin"/>{t("Recherche des données et analyse…","Retrieving data and analysing…")}</p></div>}
      <div ref={end}/>
    </div>
    <form className="aimi-composer" onSubmit={e=>{e.preventDefault();ask();}}>
      <textarea value={q} rows={2} maxLength={1500} placeholder={t("Posez votre question technique…","Ask your technical question…")} onChange={e=>setQ(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();ask();}}}/>
      <button type="submit" className="aimi-btn primary" disabled={busy||q.trim().length<3}><Send/></button>
      {messages.length>0&&<button type="button" className="aimi-link" onClick={()=>setMessages([])}>{t("Nouvelle conversation","New conversation")}</button>}
    </form>
    {src&&<SourceModal source={src.id?{id:src.id,type:src.type==="PM"?"PM":"WO",wo:src.cle?.replace(/^WO-/,"")}:{wo:src.wo,type:"WO"}} onClose={()=>setSrc(null)}/>}
  </div>;
}
