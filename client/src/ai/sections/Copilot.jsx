// AI Technician Copilot — chat conversationnel multilingue (français, anglais, arabe, darija) avec mémoire,
// historique des conversations et sources vérifiées. Les données sont limitées au périmètre du compte (serveur).
import React, {useEffect, useRef, useState} from "react";
import {Send, Bot, User, Loader2, Plus, Archive, MessageSquareText, PanelLeftOpen, X, Languages, Wrench, KeyRound, Repeat, Stethoscope, Droplets, Printer, Thermometer, CircleHelp} from "lucide-react";
import {useT, useAi, SourceModal, fmtDate, ErrorBox} from "../aiShared.jsx";
import Answer, {RTL} from "../CopilotAnswer.jsx";

export const LANG_LABEL={fr:"Français",en:"English",ar:"العربية",darija:"الدارجة",darija_latin:"Darija"};

const PROMPTS=[
  [Repeat,"Pannes qui se répètent","Repeated failures","Quelles pannes se répètent ?","Which failures keep repeating?"],
  [Stethoscope,"La machine s'arrête","The machine stops","La machine s'arrête pendant le cycle","The machine stops during the cycle",true],
  [Thermometer,"Moteur ou surchauffe","Motor or overheating","Le moteur chauffe et disjoncte","The motor overheats and trips",true],
  [Printer,"Impression / dateur","Printing / date stamp","L'impression de la date est illisible","The printed date is not readable",true],
  [Droplets,"Fuite","Leak","Il y a une fuite","There is a leak",true]
];

export default function Copilot({focus,go,status}){
  const t=useT();const {api}=useAi();
  const [convs,setConvs]=useState(null);const [convErr,setConvErr]=useState("");
  const [active,setActive]=useState(null);// {id,titre,langue,contexte}
  const [messages,setMessages]=useState([]);
  const [q,setQ]=useState(focus?.question||"");const [busy,setBusy]=useState(false);const [loadingConv,setLoadingConv]=useState(false);
  const [src,setSrc]=useState(null);const [listOpen,setListOpen]=useState(false);
  const last=useRef(null);const box=useRef(null);
  const loadConvs=()=>api("/api/ai/copilot/conversations").then(r=>{setConvs(r);setConvErr("");}).catch(e=>setConvErr(e.message));
  useEffect(()=>{loadConvs();},[]);
  // La dernière question remonte en haut : la réponse se lit depuis son début, sans défiler en arrière.
  useEffect(()=>{last.current?.scrollIntoView?.({behavior:"smooth",block:"start"});},[messages,busy]);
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
    if(window.matchMedia?.("(pointer:coarse)").matches)box.current?.blur();// téléphone : le clavier se ferme, la réponse reste visible
    setQ("");setBusy(true);setMessages(ms=>[...ms,{role:"user",text}]);
    try{const r=await api("/api/ai/copilot/chat",{method:"POST",body:JSON.stringify({message:text,conversation_id:active?.id||undefined})});
      setMessages(ms=>{const copy=[...ms];copy[copy.length-1]={...copy[copy.length-1],langue:r.langue};return [...copy,{role:"assistant",reponse:r.reponse,sources:r.sources,langue:r.langue,mode:r.mode}];});
      if(!active||active.id!==r.conversation_id){setActive({id:r.conversation_id,titre:r.titre,langue:r.langue,contexte:r.reponse?.memoire});}
      else setActive(a=>({...a,langue:r.langue,contexte:r.reponse?.memoire}));
      loadConvs();}
    catch(e){setMessages(ms=>[...ms,{role:"assistant",error:e.message,reponse:{}}]);}
    finally{setBusy(false);}
  }
  const prefill=text=>{setQ(text);setTimeout(()=>{const el=box.current;if(el){el.focus();el.setSelectionRange(0,0);}},30);};
  const lastUser=messages.map(m=>m.role).lastIndexOf("user");
  const diagnostic=()=>go("diagnostic",{nouveau:true,machine:active?.contexte?.machine||"",probleme:messages.filter(m=>m.role==="user").slice(-3).map(m=>m.text).join(" · ")});
  const sansIa=status?.moteur?!status.moteur.configure:messages.at(-1)?.mode==="donnees";
  const mem=active?.contexte||{};
  const memItems=[mem.machine&&[t("Équipement","Equipment"),mem.machine],mem.alarmes?.length&&[t("Alarmes","Alarms"),mem.alarmes.join(", ")],mem.rejetees?.length&&[t("Déjà écarté","Already ruled out"),mem.rejetees.join(" · ")]].filter(Boolean);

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
          <div className="cop-title"><Bot/><div><b dir="auto">{active?.titre||"AI Copilot"}</b><small>{t("Solutions tirées des work orders et des manuels de vos machines","Solutions from your machines' work orders and manuals")}</small></div></div>
          {active?.langue&&<span className="aimi-chip ai cop-lang"><Languages/>{LANG_LABEL[active.langue]||active.langue}</span>}
          {messages.length>0&&<button type="button" className="aimi-btn xs cop-new-top" onClick={newConv}><Plus/>{t("Nouvelle","New")}</button>}
        </div>
        {memItems.length>0&&<div className="cop-memory"><Wrench/><span>{t("Contexte retenu","Remembered context")} :</span>{memItems.map(([k,v])=><span key={k} className="aimi-chip muted" dir="auto">{k} : {v}</span>)}</div>}
        {sansIa&&<div className="aimi-banner warn cop-noai"><KeyRound/><span>{t("IA non branchée ici : réponses tirées des work orders et des manuels.","AI not connected here: answers come from work orders and manuals.")}</span>{status&&<button type="button" className="aimi-btn xs" onClick={()=>go("settings",{onglet:"settings"})}>{t("Saisir la clé","Enter the key")}</button>}</div>}
        <div className="cop-thread" aria-live="polite">
          {loadingConv&&<div className="aimi-typing"><Loader2 className="spin"/>{t("Chargement…","Loading…")}</div>}
          {!messages.length&&!loadingConv&&<div className="cop-welcome">
            <span className="cop-welcome-icon"><Bot/></span>
            <h3>{t("Quelle panne voulez-vous régler ?","Which failure do you want to fix?")}</h3>
            <p>{t("Donnez le TAG ou la marque de la machine et ce qu'elle fait. Vous recevez la cause probable et les étapes de réparation. Français, anglais, arabe ou darija.","Give the machine TAG or brand and what it does. You get the likely cause and the repair steps. French, English, Arabic or Darija.")}</p>
            <div className="cop-prompts">{PROMPTS.map(([Icon,fr,en,qfr,qen,machine])=><button type="button" key={fr} onClick={()=>machine?prefill(" : "+t(qfr,qen)):send(t(qfr,qen))}><Icon/><span><b>{t(fr,en)}</b><small>{machine?t("Ajoutez le TAG de la machine","Add the machine TAG"):t("Classement sur 12 mois","12-month ranking")}</small></span></button>)}</div>
          </div>}
          {messages.map((m,i)=><div key={i} ref={i===lastUser?last:null} className={"aimi-msg "+m.role}>
            <span className="aimi-avatar">{m.role==="user"?<User/>:<Bot/>}</span>
            {m.role==="user"?<p dir={RTL.has(m.langue)?"rtl":"auto"}>{m.text}</p>:<Answer m={m} onSource={setSrc} onAsk={i===messages.length-1&&!busy?send:undefined} onDiagnostic={i===messages.length-1&&!busy?diagnostic:undefined}/>}
          </div>)}
          {busy&&<div className="aimi-msg assistant"><span className="aimi-avatar"><Bot/></span><p className="aimi-typing cop-dots"><i/><i/><i/><span>{t("Lecture des work orders et du manuel…","Reading work orders and the manual…")}</span></p></div>}
        </div>
        <form className="aimi-composer cop-composer" onSubmit={e=>{e.preventDefault();send();}}>
          <textarea ref={box} dir="auto" value={q} rows={1} maxLength={2000} placeholder={t("Ex. BLS-0007 la chaîne casse","E.g. BLS-0007 chain breaks")}
            onChange={e=>setQ(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();send();}}}/>
          <button type="submit" className="aimi-btn primary" disabled={busy||!q.trim()} aria-label={t("Envoyer","Send")}>{busy?<Loader2 className="spin"/>:<Send/>}</button>
        </form>
        <p className="cop-disclaimer"><span><kbd>{t("Entrée","Enter")}</kbd> {t("envoyer","send")} · <kbd>{t("Maj+Entrée","Shift+Enter")}</kbd> {t("nouvelle ligne","new line")} · </span>{t("Le Copilot propose, le technicien décide.","The Copilot suggests, the technician decides.")}</p>
      </div>
    </div>
    {src&&<SourceModal source={src} onClose={()=>setSrc(null)}/>}
  </div>;
}
