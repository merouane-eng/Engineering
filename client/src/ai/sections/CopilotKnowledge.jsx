// AI Technician Copilot — recherche dans l'historique des pannes (hybride) et mémoire de réparation.
// La mémoire n'est « confirmée » qu'après approbation par Admin / Admin2 (revue avec historique).
import React, {useEffect, useState} from "react";
import {Search, ExternalLink, BookOpenCheck, CheckCircle2, XCircle, MessageCircleQuestion, Pencil, History, Loader2, Package, Repeat} from "lucide-react";
import {useT, useAi, Card, Loading, ErrorBox, Empty, SourceModal, fmtDate, qs} from "../aiShared.jsx";

export function CopilotHistory(){
  const t=useT();const {api}=useAi();
  const [machines,setMachines]=useState([]);const [f,setF]=useState({q:"",machine:""});const [res,setRes]=useState(null);const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [src,setSrc]=useState(null);
  useEffect(()=>{api("/api/ai/copilot/machines").then(setMachines).catch(()=>{});},[]);
  async function go(e){e?.preventDefault();if(!f.q.trim()&&!f.machine)return;setBusy(true);setError("");
    try{setRes(await api("/api/ai/copilot/historique?"+qs(f)));}catch(err){setError(err.message);}finally{setBusy(false);}}
  const Rows=({rows})=>!rows?.length?<Empty>{t("Aucun résultat.","No result.")}</Empty>:<div className="aimi-tablewrap"><table className="aimi-table"><thead><tr><th>{t("Date","Date")}</th><th>WO</th><th>{t("Équipement","Equipment")}</th><th>{t("Problème","Problem")}</th><th>{t("Action / pièces","Action / parts")}</th><th>{t("Après réparation","After repair")}</th></tr></thead>
    <tbody>{rows.map(s=><tr key={s.cle} className="click" onClick={()=>setSrc({id:s.id,wo:s.wo,copilot:true})}><td className="nw">{fmtDate(s.date)}<small>{s.technicien}</small></td><td><span className="aimi-src"><ExternalLink/>{s.wo||s.id}</span></td><td>{s.machine}<small>{s.unite}</small></td><td dir="auto">{s.probleme}{s.correspondances?.length>0&&<small>{t("Correspond","Matches")} : {s.correspondances.slice(0,4).join(", ")}</small>}</td><td dir="auto">{s.action||"—"}<small>{s.pieces}</small></td>
      <td>{s.recidive?.statut==="recidive"?<span className="aimi-chip crit">{t("Récidive à","Recurred after")} {s.recidive.jours} j</span>:s.recidive?.statut==="sans_recidive_30j"?<span className="aimi-chip ok">{t("Pas de récidive 30 j","No recurrence 30 d")}</span>:<span className="aimi-chip muted">{t("Trop récent","Too recent")}</span>}</td></tr>)}</tbody></table></div>;
  return <div className="aimi-section">
    <div className="aimi-head"><h2>{t("Historique des pannes","Breakdown history")}</h2><p>{t("Recherche par mots, synonymes et composants dans les WO de votre périmètre, avec le résultat après réparation.","Search by words, synonyms and components in the WOs of your scope, with the outcome after repair.")}</p></div>
    <form className="aimi-filterbar open" onSubmit={go}><div className="aimi-filters">
      <label className="wide"><span>{t("Recherche","Search")}</span><input dir="auto" value={f.q} onChange={e=>setF(x=>({...x,q:e.target.value}))} placeholder={t("Ex. : roulement moteur bruit, fuite vérin, défaut variateur…","E.g. motor bearing noise, cylinder leak, drive fault…")}/></label>
      <label className="wide"><span>{t("Équipement","Equipment")}</span><select value={f.machine} onChange={e=>setF(x=>({...x,machine:e.target.value}))}><option value="">{t("Tous","All")}</option>{machines.map(m=><option key={m.tag} value={m.tag}>{m.tag} — {m.designation}</option>)}</select></label>
      <button type="submit" className="aimi-btn primary" disabled={busy||(!f.q.trim()&&!f.machine)}>{busy?<Loader2 className="spin"/>:<Search/>}{t("Rechercher","Search")}</button>
    </div></form>
    {error&&<ErrorBox error={error}/>}
    {res&&<>
      {res.connaissances?.length>0&&<Card title={t("Réparations validées","Validated repairs")} icon={BookOpenCheck}><div className="cop-kb">{res.connaissances.map(k=><div key={k.cle} className="cop-kb-item"><span className="aimi-chip ok">{k.cle} · {k.machine||"—"}</span><b dir="auto">{k.cause_confirmee}</b><small dir="auto">{k.action}</small><small>{t("Validée par","Validated by")} {k.valide_par} · {fmtDate(k.date)}</small></div>)}</div></Card>}
      <div className="aimi-grid">
        {res.repetitives?.length>0&&<Card title={t("Pannes répétitives","Repeated failures")} icon={Repeat} span={6}><ul className="cop-obs">{res.repetitives.map((c,i)=><li key={i}><b>{c.type}</b><span>{c.occurrences}× · {c.arret_h??"—"} h {t("d'arrêt","downtime")}{c.intervalle_median_j?" · "+t("tous les","every")+" "+c.intervalle_median_j+" j":""}</span><small>{c.wo.join(", ")}</small></li>)}</ul></Card>}
        {res.pieces?.length>0&&<Card title={t("Pièces les plus consommées","Most used parts")} icon={Package} span={6}><ul className="cop-obs">{res.pieces.map(p=><li key={p.piece}><b>{p.piece}</b><span>× {p.qte}</span></li>)}</ul></Card>}
      </div>
      <Card title={f.machine?t("Même équipement","Same equipment"):t("Résultats","Results")} icon={History}><Rows rows={res.meme_equipement?.length?res.meme_equipement:res.autres_equipements}/></Card>
      {f.machine&&<Card title={t("Pannes similaires sur d'autres équipements","Similar failures on other equipment")} icon={History}><Rows rows={res.autres_equipements}/></Card>}
      <p className="aimi-note">{res.total_pannes_perimetre} {t("WO dans votre périmètre.","WOs in your scope.")}</p>
    </>}
    {src&&<SourceModal source={src} onClose={()=>setSrc(null)}/>}
  </div>;
}

const ST_TONE={"Proposée":"ai","Approuvée":"ok","Rejetée":"crit","Informations demandées":"warn"};
function Review({k,onDone}){
  const t=useT();const {api}=useAi();
  const [m,setM]=useState({composant:k.composant||"",symptomes:k.symptomes||"",cause_confirmee:k.cause_confirmee||"",action_corrective:k.action_corrective||"",pieces:k.pieces||""});
  const [comment,setComment]=useState("");const [edit,setEdit]=useState(false);const [busy,setBusy]=useState("");const [error,setError]=useState("");
  async function decide(decision){setBusy(decision);setError("");
    try{const r=await api("/api/ai/copilot/connaissances/"+k.id+"/revue",{method:"POST",body:JSON.stringify({decision,commentaire:comment,modifications:edit?m:undefined})});onDone(r);setEdit(false);setComment("");}
    catch(e){setError(e.message);}finally{setBusy("");}}
  const F=(key,label,rows=2)=><label className="full"><span>{label}</span><textarea dir="auto" rows={rows} value={m[key]} onChange={e=>setM(x=>({...x,[key]:e.target.value}))}/></label>;
  return <div className="cop-review">
    {edit&&<div className="cop-form">{F("composant",t("Composant","Component"),1)}{F("symptomes",t("Symptômes","Symptoms"))}{F("cause_confirmee",t("Cause confirmée","Confirmed cause"))}{F("action_corrective",t("Action corrective","Corrective action"),3)}{F("pieces",t("Pièces","Parts"),1)}</div>}
    <label className="cop-comment"><span>{t("Commentaire de revue","Review comment")}</span><input dir="auto" value={comment} onChange={e=>setComment(e.target.value)}/></label>
    <div className="aimi-actions-row">
      <button type="button" className="aimi-btn ok" disabled={!!busy} onClick={()=>decide("approuver")}><CheckCircle2/>{edit?t("Enregistrer et approuver","Save and approve"):t("Approuver","Approve")}</button>
      {!edit?<button type="button" className="aimi-btn" onClick={()=>setEdit(true)}><Pencil/>{t("Modifier","Edit")}</button>:<button type="button" className="aimi-btn" disabled={!!busy} onClick={()=>decide("modifier")}><Pencil/>{t("Enregistrer les modifications","Save changes")}</button>}
      <button type="button" className="aimi-btn" disabled={!!busy} onClick={()=>decide("info")}><MessageCircleQuestion/>{t("Demander des informations","Request more info")}</button>
      <button type="button" className="aimi-btn crit" disabled={!!busy} onClick={()=>decide("rejeter")}><XCircle/>{t("Rejeter","Reject")}</button>
      {busy&&<Loader2 className="spin"/>}
    </div>
    {error&&<ErrorBox error={error}/>}
  </div>;
}

export function CopilotKnowledge(){
  const t=useT();const {api}=useAi();
  const [data,setData]=useState(null);const [error,setError]=useState("");const [filter,setFilter]=useState("Proposée");const [open,setOpen]=useState(null);
  const load=()=>api("/api/ai/copilot/connaissances").then(d=>{setData(d);if(!d.admin)setFilter("Approuvée");}).catch(e=>setError(e.message));
  useEffect(()=>{load();},[]);
  if(!data)return error?<ErrorBox error={error} onRetry={load}/>:<Loading/>;
  const counts=data.items.reduce((a,x)=>{a[x.statut]=(a[x.statut]||0)+1;return a;},{});
  const rows=data.items.filter(x=>!filter||x.statut===filter);
  return <div className="aimi-section">
    <div className="aimi-head"><h2>{t("Mémoire de réparation","Repair knowledge")}</h2><p>{data.admin?t("Réparations proposées après validation d'un technicien. Seules les entrées approuvées deviennent des connaissances confirmées utilisées par le Copilot.","Repairs proposed after a technician's validation. Only approved entries become confirmed knowledge used by the Copilot."):t("Réparations confirmées par Admin / Admin2 pour les équipements de votre périmètre.","Repairs confirmed by Admin / Admin2 for equipment in your scope.")}</p></div>
    {data.admin&&<div className="aimi-reptypes">{["Proposée","Informations demandées","Approuvée","Rejetée",""].map(s=><button type="button" key={s||"all"} className={filter===s?"active":""} onClick={()=>setFilter(s)}><b>{s||t("Toutes","All")}</b><small>{s?counts[s]||0:data.items.length}</small></button>)}</div>}
    {!rows.length?<Empty>{data.admin?t("Aucune entrée dans cette catégorie. Les propositions arrivent quand un technicien valide une réparation réussie avec une cause établie.","No entry in this category. Proposals arrive when a technician validates a successful repair with an established cause."):t("Aucune réparation confirmée pour l'instant.","No confirmed repair yet.")}</Empty>:
    <div className="cop-kb-list">{rows.map(k=><Card key={k.id} className="cop-kb-card" title={<>{"KB-"+k.id} · {k.machine_tag||t("Sans équipement","No equipment")}</>} sub={[k.unite,k.composant,k.propose_par&&t("Proposée par ","Proposed by ")+k.propose_par,fmtDate(k.cree_le||k.revu_le)].filter(Boolean).join(" · ")}
      actions={<span className={"aimi-chip "+(ST_TONE[k.statut]||"muted")}>{k.statut==="Approuvée"?t("Confirmée","Confirmed"):k.statut}</span>}>
      <dl className="aimi-dl"><dt>{t("Symptômes","Symptoms")}</dt><dd dir="auto">{k.symptomes||"—"}</dd><dt>{t("Cause","Cause")}</dt><dd dir="auto">{k.cause_confirmee||"—"}</dd><dt>{t("Action corrective","Corrective action")}</dt><dd dir="auto">{k.action_corrective||"—"}</dd><dt>{t("Pièces","Parts")}</dt><dd>{k.pieces||"—"}</dd><dt>{t("Résultat","Result")}</dt><dd>{k.resultat||"—"}</dd>
        {k.revu_par&&<><dt>{t("Revue","Review")}</dt><dd>{k.revu_par} · {fmtDate(k.revu_le)}{k.commentaire_revue?" — "+k.commentaire_revue:""}</dd></>}</dl>
      {data.admin&&<div className="aimi-actions-row">
        <button type="button" className="aimi-btn xs" onClick={()=>setOpen(open===k.id?null:k.id)}>{open===k.id?t("Fermer la revue","Close review"):t("Revoir","Review")}</button>
        {k.historique?.length>0&&<details className="cop-hist"><summary><History/>{t("Historique","History")} ({k.historique.length})</summary><ul>{k.historique.map((h,i)=><li key={i}>{fmtDate(h.date)} · {h.par} · {h.action}{h.statut?" → "+h.statut:""}{h.champs_modifies?.length?" ("+h.champs_modifies.join(", ")+")":""}{h.commentaire?" — "+h.commentaire:""}</li>)}</ul></details>}
      </div>}
      {data.admin&&open===k.id&&<Review k={k} onDone={r=>{setData(d=>({...d,items:d.items.map(x=>x.id===r.id?r:x)}));setOpen(null);}}/>}
    </Card>)}</div>}
  </div>;
}
