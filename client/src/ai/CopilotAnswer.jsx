// Réponse du Copilot : la solution d'abord (cause probable, plan d'action à cocher), les preuves ensuite (repliées).
import React, {useState} from "react";
import {ExternalLink, Database, HelpCircle, ListChecks, ShieldAlert, AlertTriangle, Wrench, MessageCircleQuestion, Sigma, Gauge, Eye, History, CircleHelp, ShieldCheck, BookOpen, Check, Search, FlaskConical, Clock, Package, RotateCcw, Stethoscope, TrendingUp, CircleCheck, ArrowRight, Lightbulb, Sparkles} from "lucide-react";
import {useT, Confidence, ManualPages, sourceOf, isDoc, docLabel, fmtDate, fmtNum} from "./aiShared.jsx";

export const RTL=new Set(["ar","darija"]);
const LEVEL={suffisant:["Bien documenté","Well documented","ok"],partiel:["Peu de cas connus","Few known cases","warn"],insuffisant:["Pas assez de cas connus","Not enough known cases","muted"]};
const STEP={controle:["Contrôle","Check",Search],reparation:["Réparation","Repair",Wrench],essai:["Essai","Test",FlaskConical]};
const PROOF={connaissance_validee:["Réparation validée","Validated repair","ok"],historique:["Déjà fait ici","Done here before","ok"],manuel:["Manuel technique","Technical manual","ai"],regle_art:["Règle de l'art","Good practice","muted"]};
const CONSTAT={warn:AlertTriangle,crit:TrendingUp,ok:CircleCheck};

/** Dates lisibles dans les textes calculés : 2026-08-24 devient 24/08/2026. */
const jour=x=>String(x||"").replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g,"$3/$2/$1");

/** Boutons des preuves : work order, page de manuel, connaissance validée ou calcul. */
export function Sources({keys,sources=[],pages=[],onSource}){
  const t=useT();if(!keys?.length)return null;
  const open=k=>{if(isDoc(k))return onSource(sourceOf(k,pages));const s=sources.find(x=>x.cle===k);onSource(s?.id?{id:s.id,wo:s.wo,copilot:true}:sourceOf(k,pages));};
  return <span className="aimi-srcs">{keys.map(k=>{const calc=k.startsWith("CALC-"),kb=k.startsWith("KB-");
    return <button type="button" key={k} className={"aimi-src"+(kb?" kb":"")+(calc?" calc":"")} onClick={()=>open(k)} disabled={calc||kb}
      title={kb?t("Connaissance validée par Admin / Admin2","Knowledge validated by Admin / Admin2"):calc?t("Calcul sur les WO réels","Computed from real work orders"):undefined}>{kb?<ListChecks/>:calc?<Sigma/>:isDoc(k)?<BookOpen/>:<ExternalLink/>}{isDoc(k)?docLabel(k):k}</button>;})}</span>;
}

/** Plan d'action numéroté : on coche au fur et à mesure (repère personnel, rien n'est enregistré). */
export function ActionPlan({plan,sources,pages,onSource}){
  const t=useT();const [done,setDone]=useState(()=>new Set());
  if(!plan?.etapes?.length)return null;
  const toggle=i=>setDone(s=>{const n=new Set(s);n.has(i)?n.delete(i):n.add(i);return n;});
  const parts=(plan.pieces||[]).length?plan.pieces.map(p=>[p.nom,p.reference&&p.reference!==p.nom?"("+p.reference+")":""].filter(Boolean).join(" ")).join(", "):plan.pieces_a_prevoir;
  return <section className="plan">
    <header><ListChecks/><h4>{t("Plan d'action","Action plan")}</h4><span className="plan-count">{done.size}/{plan.etapes.length}</span></header>
    <i className="plan-bar"><i style={{width:done.size/plan.etapes.length*100+"%"}}/></i>
    <ol>{plan.etapes.map((e,i)=>{const [fr,en,Icon]=STEP[e.type]||STEP.controle;const pr=PROOF[e.statut]||PROOF.regle_art;const on=done.has(i);
      return <li key={i} className={"plan-step "+e.type+(on?" done":"")}>
        <button type="button" className="plan-check" role="checkbox" aria-checked={on} aria-label={t("Étape faite","Step done")+" "+(i+1)} onClick={()=>toggle(i)}>{on?<Check/>:i+1}</button>
        <div><p className="plan-kind"><span><Icon/>{t(fr,en)}</span><em className={pr[2]}>{t(pr[0],pr[1])}</em></p>
          <p className="plan-action" dir="auto">{e.action}</p>
          {e.detail&&<p className="plan-detail" dir="auto">{e.detail}</p>}
          {e.attendu&&<p className="plan-expect" dir="auto"><b>{t("À constater","Look for")} :</b> {e.attendu}</p>}
          <Sources keys={e.sources} sources={sources} pages={pages} onSource={onSource}/></div></li>;})}</ol>
    {(plan.duree_min>0||parts||plan.prevention)&&<dl className="plan-facts">
      {plan.duree_min>0&&<div><dt><Clock/>{t("Durée habituelle","Usual duration")}</dt><dd>{plan.duree_min} min</dd></div>}
      {parts&&<div><dt><Package/>{t("Pièces à prévoir","Parts to prepare")}</dt><dd dir="auto">{parts}</dd></div>}
      {plan.prevention&&<div><dt><ShieldCheck/>{t("Pour éviter le retour","To prevent recurrence")}</dt><dd dir="auto">{plan.prevention}</dd></div>}</dl>}
  </section>;
}
export function Findings({rows,sources,pages,onSource}){
  if(!rows?.length)return null;
  return <div className="plan-findings">{rows.map((c,i)=>{const Icon=CONSTAT[c.ton]||Lightbulb;return <div key={i} className={"plan-finding "+c.ton}><Icon/><div><p dir="auto">{c.texte}</p><Sources keys={c.sources} sources={sources} pages={pages} onSource={onSource}/></div></div>;})}</div>;
}

function Ranking({rows,onAsk,onSource}){
  const t=useT();const max=Math.max(...rows.map(r=>r.fois),1);
  return <ol className="rank">{rows.map((r,i)=><li key={r.machine+r.type}>
    <span className="cop-rank">{i+1}</span>
    <div className="rank-main"><b>{r.machine} · {r.type}</b><small>{[r.designation,r.unite].filter(Boolean).join(" · ")}</small>
      <i className="plan-bar"><i style={{width:r.fois/max*100+"%"}}/></i>
      <p className="rank-nums"><b>{r.fois}×</b>{r.arret_h>0&&<span>{fmtNum(r.arret_h)} h {t("d'arrêt","down")}</span>}{r.intervalle_j>0&&<span>{t(`tous les ${r.intervalle_j} j`,`every ${r.intervalle_j} d`)}</span>}<span>{t("dernière","last")} {fmtDate(r.derniere)}</span></p>
      {r.solution&&<p className="rank-fix" dir="auto"><CircleCheck/><span>{r.solution} <Sources keys={[r.source].filter(Boolean)} onSource={onSource}/></span></p>}</div>
    {onAsk&&<button type="button" className="aimi-btn xs" onClick={()=>onAsk(`${r.machine} : ${r.type}`)}>{t("Plan d'action","Action plan")}<ArrowRight/></button>}</li>)}</ol>;
}

/** `onAsk` et `onDiagnostic` ne sont donnés que pour la dernière réponse : les anciennes restent en lecture seule. */
export default function Answer({m,onSource,onAsk,onDiagnostic}){
  const t=useT();const r=m.reponse||{};const srcs=m.sources||[],pages=r.manuel||[];
  const Src=({keys})=><Sources keys={keys} sources={srcs} pages={pages} onSource={onSource}/>;
  if(m.error)return <div className="aimi-answer"><div className="aimi-banner crit"><AlertTriangle/><span>{m.error}</span></div></div>;
  const lv=r.niveau_preuve&&m.mode!=="clarification"&&!r.choix?.length?LEVEL[r.niveau_preuve]:null;
  // Anciennes réponses (avant la structure actuelle) : faits / hypothèses.
  const facts=r.informations_verifiees||r.faits||[];
  const causes=r.causes_possibles||(r.hypotheses||[]).map(h=>({cause:h.texte,confiance:h.confiance,pourquoi:h.pourquoi,verification:h.verification,preuves:[]}));
  const plan=r.plan?.etapes?.length?r.plan:null;const ask=r.choix?.length>0;
  const simple=m.mode==="accueil"||m.mode==="classement"||m.mode==="clarification";
  const list=(Icon,title,rows,cls="")=>rows?.length>0&&<section className={cls}><h4><Icon/>{title}</h4><ul>{rows.map((x,i)=><li key={i} dir="auto">{typeof x==="string"?jour(x):<>{jour(x.texte)} <Src keys={x.sources}/></>}</li>)}</ul></section>;
  const details=!simple&&(r.comprehension||facts.length||r.historique?.length||r.contradictions?.length||pages.length||r.informations_manquantes?.length||srcs.length);
  return <div className="aimi-answer cop-answer" dir={RTL.has(m.langue)?"rtl":"auto"}>
    <section className="ans-main">
      {(r.equipement||lv||m.mode)&&!simple&&<div className="cop-head">{r.equipement&&<span className="aimi-chip ai" dir="auto"><Wrench/>{r.equipement}</span>}{lv&&<span className={"aimi-chip "+lv[2]}><Gauge/>{t(lv[0],lv[1])}</span>}{m.mode==="ia"&&<span className="aimi-chip ok"><Sparkles/>{t("Analyse IA","AI analysis")}</span>}{m.mode==="donnees_erreur_ia"&&<span className="aimi-chip warn" title={r.erreur_ia}><AlertTriangle/>{t("IA indisponible, données vérifiées","AI unavailable, verified data")}</span>}</div>}
      {r.reponse&&<p className="cop-text">{jour(r.reponse)}</p>}
      {r.analyse&&<p className="ans-why" dir="auto">{jour(r.analyse)}</p>}
      {ask&&onAsk&&<div className="ans-choices"><b>{m.mode==="clarification"?t("Quelle machine ?","Which machine?"):t("Que fait la machine ?","What is the machine doing?")}</b><div>{r.choix.map(c=><button type="button" key={c.label} onClick={()=>onAsk(c.texte)}>{c.label}</button>)}</div></div>}
      {r.frequentes?.length>0&&ask&&<p className="aimi-note">{t("Déjà vu sur cette machine (12 mois) : ","Already seen on this machine (12 months): ")}{r.frequentes.map(f=>f.type+" "+f.fois+"×").join(" · ")}</p>}
      {m.mode==="clarification"&&!(ask&&onAsk)&&r.questions?.map((x,i)=><p key={i} dir="auto">{x}</p>)}
    </section>
    {r.classement?.length>0&&<Ranking rows={r.classement} onAsk={onAsk} onSource={onSource}/>}
    <Findings rows={plan?.constats} sources={srcs} pages={pages} onSource={onSource}/>
    {!simple&&r.securite&&<div className="cop-safety"><ShieldAlert/><span>{r.securite}</span></div>}
    {plan&&<ActionPlan plan={plan} sources={srcs} pages={pages} onSource={onSource}/>}
    {/* sécurité juste avant le geste, causes détaillées après le plan */}
    {!plan&&r.verifications?.length>0&&<section><h4><ListChecks/>{t("Vérifications","Checks")}</h4><ol>{r.verifications.map((x,i)=><li key={i} dir="auto">{x.etape}{x.attendu&&<small className="aimi-note"> ({x.attendu})</small>}</li>)}</ol></section>}
    {!plan&&r.actions_correctives?.length>0&&<section><h4><Wrench/>{t("Actions correctives","Corrective actions")}</h4><ul>{r.actions_correctives.map((x,i)=><li key={i} dir="auto">{x.action} <Src keys={x.sources}/></li>)}</ul></section>}
    {!simple&&!ask&&r.questions?.length>0&&list(MessageCircleQuestion,t("À préciser pour affiner","To refine the answer"),r.questions)}
    {!simple&&causes.length>0&&!ask&&<section className="ans-causes"><h4><HelpCircle/>{t("Causes possibles, à confirmer sur la machine","Possible causes, to confirm on the machine")}</h4><ol>{causes.map((x,i)=><li key={i} className={i?"":"top"}><span className="cop-rank">{i+1}</span><div><p><b dir="auto">{x.cause}</b> <Confidence value={x.confiance}/></p>{x.pourquoi&&<small dir="auto">{x.pourquoi}</small>}{!plan&&x.verification&&<small dir="auto">{t("Vérifier","Check")} : {x.verification}</small>}<Src keys={x.preuves?.slice(0,3)}/></div></li>)}</ol></section>}
    {plan&&!ask&&<section className="ans-next">{plan.si_echec&&<p dir="auto"><b>{t("Si la panne reste","If the failure remains")} :</b> {plan.si_echec}</p>}
      {(onAsk||onDiagnostic)&&<div className="aimi-actions-row">{onAsk&&<button type="button" className="aimi-btn" onClick={()=>onAsk(t("Toujours en panne après ces étapes.","Still down after these steps."))}><RotateCcw/>{t("Toujours en panne","Still down")}</button>}{onDiagnostic&&<button type="button" className="aimi-btn" onClick={onDiagnostic}><Stethoscope/>{t("Ouvrir un diagnostic guidé","Open a guided diagnosis")}</button>}</div>}</section>}
    {details&&<details className="ans-details"><summary><Database/>{t("Preuves et détails","Evidence and details")}{srcs.length>0&&<em>{srcs.length} {t("sources","sources")}</em>}</summary><div>
      {r.comprehension&&<section><h4><Eye/>{t("Demande comprise","Request understood")}</h4><p dir="auto">{r.comprehension}</p></section>}
      {list(Database,t("Informations vérifiées","Verified information"),facts)}
      {list(History,t("Historique","History"),r.historique)}
      {list(AlertTriangle,t("Contradictions dans les enregistrements","Contradictions in the records"),r.contradictions,"cop-contra")}
      {pages.length>0&&<section><h4><BookOpen/>{t("Dans le manuel technique","In the technical manual")}</h4><ManualPages pages={pages} onSource={onSource}/></section>}
      {list(CircleHelp,t("Informations manquantes","Missing information"),r.informations_manquantes)}
      {srcs.length>0&&<section><h4><ExternalLink/>{t("Sources","Sources")}</h4><Src keys={srcs.map(s=>s.cle).filter(k=>!k.startsWith("CALC-"))}/></section>}
      {r.controle?.retires>0&&<p className="aimi-note cop-check"><ShieldCheck/>{t(`Contrôle qualité : ${r.controle.retires} élément(s) non vérifiable(s) retiré(s).`,`Quality check: ${r.controle.retires} unverifiable item(s) removed.`)}</p>}
    </div></details>}
  </div>;
}
