// Demandes de pièces WO (validation, sortie réelle), transferts et inventaires physiques.
import { Paged } from "../table/Pager.jsx";
import {champQuantite,arrondi} from "./uniteMesure.js";
import React,{useEffect,useMemo,useState} from "react";
import {Plus,Search,Check,X,PackageMinus,Lock,Send,Truck,PackageCheck,Ban,ClipboardCheck,Trash2,Wrench,RotateCcw} from "lucide-react";
import {fmt,dateTime,matches,Modal,Badge,Notice,Field,PieceSelect,MagasinSelect,ExcelTools} from "./stockShared.jsx";

const lineLabel=(pm,id)=>{const p=pm.get(id);return p?p.reference+" — "+p.designation:"Pièce "+id;};

// ---------- Demandes WO ----------
export function Requests({api,ctx,pieces,preset,openPiece,panneId=null,locked=false,onChange}){
  const [rows,setRows]=useState([]),[statut,setStatut]=useState(""),[q,setQ]=useState(""),[loading,setLoading]=useState(true),[msg,setMsg]=useState(null);
  const [creating,setCreating]=useState(!panneId&&(preset?.nouvelle||preset?.panne)?{panne_id:preset?.panne||"",piece_id:preset?.piece_id||""}:null),[action,setAction]=useState(null),[origine,setOrigine]=useState("");
  const pm=useMemo(()=>new Map(pieces.map(p=>[p.id,p])),[pieces]);
  const load=()=>{setLoading(true);const p=new URLSearchParams(Object.entries({statut,origine,panne:panneId||""}).filter(([,v])=>v));api("/api/stock/demandes?"+p).then(setRows).catch(e=>setMsg({err:e.message})).finally(()=>setLoading(false));};
  useEffect(load,[statut,origine]);
  const list=rows.filter(d=>matches(q,d.numero,d.wo,d.machine_tag,d.demandeur_nom,d.lignes.map(l=>pm.get(l.piece_id)?.reference).join(" ")));
  const run=async(path,body,ok)=>{try{await api(path,{method:"POST",body:JSON.stringify(body||{})});setMsg({ok});setAction(null);load();onChange?.();}catch(e){setMsg({err:e.message});}};
  const canValidate=ctx.droits.stock_mouvements.edit,canIssue=ctx.droits.stock_mouvements.create;
  return <section className="stk-panel">
    <div className="stk-toolbar">
      {!panneId&&<div className="stk-search"><Search/><input placeholder="N°, WO, machine, pièce, demandeur…" value={q} onChange={e=>setQ(e.target.value)}/></div>}
      {!panneId&&<select value={origine} onChange={e=>setOrigine(e.target.value)}><option value="">WO et PM</option><option value="WO">Demandes WO</option><option value="PM">Réservations PM</option></select>}
      {!panneId&&<select value={statut} onChange={e=>setStatut(e.target.value)}><option value="">Tous les statuts</option>{["En attente","Validée","Rejetée","Clôturée","Annulée"].map(s=><option key={s} value={s}>{s}</option>)}</select>}
      {ctx.droits.stock.create&&!locked&&<button type="button" className="primary" onClick={()=>setCreating(panneId?{panne_id:panneId}:{})}><Plus/> {panneId?"Demander des pièces":"Nouvelle demande"}</button>}
    </div>
    {!panneId&&<div className="stk-flow"><span>1. Le technicien demande</span><span>2. Le responsable valide</span><span>3. Le magasinier sort les pièces : elles quittent le stock</span></div>}
    <Notice message={msg} onClose={()=>setMsg(null)}/>
    {loading?<div className="stk-empty">Chargement…</div>:!list.length?<div className="stk-empty"><Wrench/>Aucune demande de pièces.</div>:
    <Paged rows={list} resetKey={q+"|"+statut} unit="demande(s)">{pageRows=><div className="stk-reqList">{pageRows.map(d=><article key={d.id} className="stk-req">
      <header><div><span className="stk-code">{d.numero}</span><strong>{d.origine==="PM"?"Réservation PM":"WO "+(d.wo||d.panne_id)}</strong>{d.priorite==="Urgente"&&<span className="stk-badge bad">Urgente</span>}<small>{d.machine_tag}{d.date_besoin?" · besoin le "+d.date_besoin.split("-").reverse().join("/"):""} · {d.demandeur_nom} · {dateTime(d.cree_le)}</small></div><Badge value={d.statut}/></header>
      <div className="tableWrap stk-table compact"><table><thead><tr><th>Pièce</th><th>Magasin</th><th className="num">Demandé</th><th className="num">Sorti</th></tr></thead>
        <tbody>{d.lignes.map(l=><tr key={l.id} className={d.statut==="Validée"&&l.qte_sortie<l.qte_demandee?"stk-rowLow":""}>
          <td><button type="button" className="stk-link" onClick={()=>openPiece(l.piece_id)}>{pm.get(l.piece_id)?.reference||l.piece_id}</button><small>{pm.get(l.piece_id)?.designation}</small></td>
          <td>{ctx.magasins.find(m=>m.id===l.magasin_id)?.code||"—"}</td><td className="num">{fmt(l.qte_demandee)}</td><td className="num strong">{fmt(l.qte_sortie)}</td></tr>)}</tbody></table></div>
      {d.commentaire&&<p className="stk-desc">{d.commentaire}</p>}{d.motif_rejet&&<p className="stk-desc bad">Rejet : {d.motif_rejet}</p>}
      {d.valide_par_nom&&<p className="stk-meta">Traitée par {d.valide_par_nom} le {dateTime(d.date_validation)}</p>}
      <footer>
        {d.statut==="En attente"&&canValidate&&<><button type="button" className="primary" onClick={()=>setAction({kind:"valider",d})}><Check/> Valider</button>
          <button type="button" className="stk-ghost" onClick={()=>setAction({kind:"rejeter",d})}><X/> Rejeter</button></>}
        {d.statut==="Validée"&&canIssue&&d.origine!=="PM"&&<button type="button" className="primary" onClick={()=>setAction({kind:"sortie",d})}><PackageMinus/> Sortie réelle</button>}
        {["Validée","En attente"].includes(d.statut)&&canValidate&&<button type="button" className="stk-ghost" onClick={()=>window.confirm("Clôturer cette demande ? Le WO n'est pas modifié.")&&run("/api/stock/demandes/"+d.id+"/cloturer",{},"Demande clôturée.")}><Lock/> Clôturer</button>}
      </footer>
    </article>)}</div>}</Paged>}
    {creating&&<RequestForm api={api} ctx={ctx} pieces={pieces} initial={creating} onClose={()=>setCreating(null)} onDone={t=>{setCreating(null);setMsg({ok:t});load();onChange?.();}}/>}
    {action?.kind==="valider"&&<ValidateForm ctx={ctx} d={action.d} pm={pm} api={api} onClose={()=>setAction(null)} onRun={(body)=>run("/api/stock/demandes/"+action.d.id+"/valider",body,"Demande validée.")}/>}
    {action?.kind==="rejeter"&&<RejectForm onClose={()=>setAction(null)} onRun={motif=>run("/api/stock/demandes/"+action.d.id+"/rejeter",{motif},"Demande rejetée.")}/>}
    {action?.kind==="sortie"&&<IssueForm ctx={ctx} d={action.d} pm={pm} onClose={()=>setAction(null)} onRun={body=>run("/api/stock/demandes/"+action.d.id+"/sortie",body,"Sortie enregistrée.")}/>}
  </section>;
}

function RequestForm({api,ctx,pieces,initial,onClose,onDone}){
  const [wos,setWos]=useState([]),[panne,setPanne]=useState(String(initial.panne_id||"")),[lines,setLines]=useState(initial.piece_id?[{piece_id:String(initial.piece_id),quantite:1}]:[{piece_id:"",quantite:1}]);
  const [suggest,setSuggest]=useState([]),[commentaire,setCommentaire]=useState(""),[priorite,setPriorite]=useState("Normale"),[busy,setBusy]=useState(false),[err,setErr]=useState(""),[q,setQ]=useState("");
  useEffect(()=>{api("/api/stock/wo-ouverts"+(panne?"?panne="+panne:"")).then(setWos).catch(e=>setErr(e.message));},[]);
  const wo=wos.find(w=>String(w.id)===panne);
  useEffect(()=>{if(wo?.machine)api("/api/stock/machine/"+encodeURIComponent(wo.machine)).then(setSuggest).catch(()=>setSuggest([]));else setSuggest([]);},[wo?.machine]);
  const addPiece=id=>{if(lines.some(l=>String(l.piece_id)===String(id)))return;setLines([...lines.filter(l=>l.piece_id),{piece_id:String(id),quantite:1}]);};
  const submit=async()=>{setBusy(true);setErr("");try{await api("/api/stock/demandes",{method:"POST",body:JSON.stringify({panne_id:panne,lignes:lines,commentaire,priorite})});onDone("Demande envoyée au responsable pour validation.");}catch(e){setErr(e.message);}finally{setBusy(false);}};
  const woList=wos.filter(w=>matches(q,w.wo,w.machine,w.probleme,w.unite)).slice(0,200);
  return <Modal title="Demande de pièces pour un WO" onClose={onClose} onSubmit={submit} busy={busy} submitLabel="Envoyer la demande" wide>
    {err&&<Notice message={{err}}/>}
    <div className="stk-form">
      {!initial.panne_id&&<Field label="Rechercher un WO ouvert"><input value={q} onChange={e=>setQ(e.target.value)} placeholder="N° WO, machine, problème…"/></Field>}
      <Field label="Work order"><select value={panne} onChange={e=>setPanne(e.target.value)} required disabled={Boolean(initial.panne_id)}><option value="">Choisir…</option>{woList.map(w=><option key={w.id} value={w.id}>WO {w.wo||w.id} · {w.machine} · {String(w.probleme||"").slice(0,50)}</option>)}</select></Field>
    </div>
    {suggest.length>0&&<div className="stk-suggest"><span>Pièces compatibles avec {wo.machine} :</span>{suggest.map(p=><button type="button" key={p.id} className={"stk-chip"+(p.disponible>0?"":" off")} onClick={()=>addPiece(p.id)}>{p.reference} · dispo {fmt(p.disponible)}</button>)}</div>}
    <div className="stk-lines">{lines.map((l,i)=>{const p=pieces.find(x=>String(x.id)===String(l.piece_id));return <div className="stk-line" key={i}>
      <PieceSelect pieces={pieces} value={l.piece_id} onChange={v=>setLines(lines.map((x,j)=>j===i?{...x,piece_id:v}:x))} required/>
      <input type="number" {...champQuantite(p?.unite)} value={l.quantite} onChange={e=>setLines(lines.map((x,j)=>j===i?{...x,quantite:e.target.value}:x))} aria-label="Quantité" required/>
      <span className="stk-avail">{p?"Dispo "+fmt(p.disponible):""}</span>
      <button type="button" className="stk-icon" aria-label="Retirer" onClick={()=>setLines(lines.filter((_,j)=>j!==i))}><Trash2/></button></div>;})}
      <button type="button" className="stk-ghost" onClick={()=>setLines([...lines,{piece_id:"",quantite:1}])}><Plus/> Ajouter une pièce</button></div>
    <Field label="Priorité"><select value={priorite} onChange={e=>setPriorite(e.target.value)}><option value="Urgente">Urgente</option><option value="Normale">Normale</option><option value="Basse">Basse</option></select></Field>
    <Field label="Commentaire" full><textarea rows={2} value={commentaire} onChange={e=>setCommentaire(e.target.value)}/></Field>
  </Modal>;
}

function ValidateForm({api,ctx,d,pm,onClose,onRun}){
  const [choice,setChoice]=useState({}),[avail,setAvail]=useState({}),[busy,setBusy]=useState(false);
  useEffect(()=>{Promise.all(d.lignes.map(l=>api("/api/stock/pieces/"+l.piece_id).then(p=>[l.piece_id,p.stock]).catch(()=>[l.piece_id,[]]))).then(x=>setAvail(Object.fromEntries(x)));},[]);
  const submit=async()=>{setBusy(true);await onRun({lignes:Object.entries(choice).map(([id,magasin_id])=>({id:Number(id),magasin_id:Number(magasin_id)}))});setBusy(false);};
  return <Modal title={"Valider "+d.numero} onClose={onClose} onSubmit={submit} busy={busy} submitLabel="Valider">
    <p className="stk-meta">Les pièces quitteront le stock à la sortie. Laissez « Automatique » pour prendre le magasin de vos unités le mieux fourni.</p>
    <div className="stk-lines">{d.lignes.map(l=><div className="stk-line" key={l.id}><span className="stk-lineName">{lineLabel(pm,l.piece_id)} × {fmt(l.qte_demandee)}</span>
      <select value={choice[l.id]||""} onChange={e=>setChoice({...choice,[l.id]:e.target.value})}><option value="">Automatique</option>
        {(avail[l.piece_id]||[]).filter(s=>ctx.mes_magasins.includes(s.magasin_id)).map(s=><option key={s.magasin_id} value={s.magasin_id}>{s.code} · dispo {fmt(s.disponible)}</option>)}</select></div>)}</div>
  </Modal>;
}
function RejectForm({onClose,onRun}){
  const [motif,setMotif]=useState("");
  return <Modal title="Rejeter la demande" onClose={onClose} onSubmit={()=>onRun(motif)} submitLabel="Rejeter"><Field label="Motif du rejet" full><textarea rows={3} value={motif} onChange={e=>setMotif(e.target.value)} required/></Field></Modal>;
}
function IssueForm({ctx,d,pm,onClose,onRun}){
  const [cle]=useState(()=>crypto.randomUUID?crypto.randomUUID():String(Date.now()));
  const [q,setQ]=useState(Object.fromEntries(d.lignes.map(l=>[l.id,Math.max(0,arrondi(l.qte_demandee-l.qte_sortie))||""]))),[mag,setMag]=useState({}),[busy,setBusy]=useState(false);
  const submit=async()=>{setBusy(true);await onRun({cle,lignes:d.lignes.map(l=>({id:l.id,quantite:q[l.id],magasin_id:mag[l.id]||l.magasin_id})).filter(x=>Number(x.quantite)>0)});setBusy(false);};
  return <Modal title={"Sortie réelle — "+d.numero} onClose={onClose} onSubmit={submit} busy={busy} submitLabel="Enregistrer la sortie">
    <p className="stk-meta">Indiquez les quantités réellement sorties du magasin.</p>
    <div className="stk-lines">{d.lignes.map(l=><div className="stk-line" key={l.id}><span className="stk-lineName">{lineLabel(pm,l.piece_id)}<small>demandé {fmt(l.qte_demandee)} · déjà sorti {fmt(l.qte_sortie)}</small></span>
      {!l.magasin_id&&<MagasinSelect magasins={ctx.magasins} only={ctx.mes_magasins} value={mag[l.id]} onChange={v=>setMag({...mag,[l.id]:v})}/>}
      <input type="number" {...champQuantite(pm.get(l.piece_id)?.unite,true)} value={q[l.id]} onChange={e=>setQ({...q,[l.id]:e.target.value})} aria-label="Quantité sortie"/></div>)}</div>
  </Modal>;
}

// ---------- Transferts ----------
export function Transfers({api,ctx,pieces}){
  const [rows,setRows]=useState([]),[loading,setLoading]=useState(true),[msg,setMsg]=useState(null),[creating,setCreating]=useState(false),[step,setStep]=useState(null),[statut,setStatut]=useState("");
  const pm=useMemo(()=>new Map(pieces.map(p=>[p.id,p])),[pieces]);
  const load=()=>{setLoading(true);api("/api/stock/transferts").then(setRows).catch(e=>setMsg({err:e.message})).finally(()=>setLoading(false));};
  useEffect(load,[]);
  const code=id=>ctx.magasins.find(m=>m.id===id)?.code||"?";
  const mine=id=>ctx.mes_magasins.includes(id);
  const run=async(path,body,ok)=>{try{await api(path,{method:"POST",body:JSON.stringify(body||{})});setMsg({ok});setStep(null);load();}catch(e){setMsg({err:e.message});}};
  const list=rows.filter(t=>!statut||t.statut===statut);
  return <section className="stk-panel">
    <div className="stk-toolbar"><select value={statut} onChange={e=>setStatut(e.target.value)}><option value="">Tous les statuts</option>{["Brouillon","En attente de validation","Approuvé","En transit","Partiellement reçu","Reçu","Annulé"].map(s=><option key={s} value={s}>{s}</option>)}</select>
      <ExcelTools api={api} sheet="transferts" exportOnly/>
      {ctx.droits.stock_transferts.create&&<button className="primary" type="button" onClick={()=>setCreating(true)}><Plus/> Nouveau transfert</button>}</div>
    <Notice message={msg} onClose={()=>setMsg(null)}/>
    {loading?<div className="stk-empty">Chargement…</div>:!list.length?<div className="stk-empty"><Truck/>Aucun transfert.</div>:
    <Paged rows={list} resetKey={statut} unit="transfert(s)">{pageRows=><div className="stk-reqList">{pageRows.map(t=><article key={t.id} className="stk-req">
      <header><div><span className="stk-code">{t.numero}</span><strong>{code(t.source_magasin_id)} → {code(t.dest_magasin_id)}</strong><small>{t.demandeur_nom} · {dateTime(t.cree_le)}</small></div><Badge value={t.statut}/></header>
      <div className="tableWrap stk-table compact"><table><thead><tr><th>Pièce</th><th className="num">Demandé</th><th className="num">Expédié</th><th className="num">Reçu</th><th>Écart</th></tr></thead>
        <tbody>{t.lignes.map(l=>{const gap=Number(l.qte_expediee)-Number(l.qte_recue);return <tr key={l.id}><td>{lineLabel(pm,l.piece_id)}</td><td className="num">{fmt(l.qte_demandee)}</td><td className="num">{fmt(l.qte_expediee)}</td><td className="num strong">{fmt(l.qte_recue)}</td>
          <td>{["Reçu","Partiellement reçu"].includes(t.statut)&&gap?<span className="stk-badge warn">{fmt(gap)} manquant{l.ecart_motif?" · "+l.ecart_motif:""}</span>:"—"}</td></tr>;})}</tbody></table></div>
      {t.notes&&<p className="stk-desc">{t.notes}</p>}
      <p className="stk-meta">{[t.valideur_nom&&"Approuvé par "+t.valideur_nom,t.expedie_par&&"expédié par "+t.expedie_par,t.recu_par&&"reçu par "+t.recu_par].filter(Boolean).join(" · ")}</p>
      <footer>
        {t.statut==="Brouillon"&&ctx.droits.stock_transferts.create&&<button type="button" className="primary" onClick={()=>run("/api/stock/transferts/"+t.id+"/soumettre",{},"Transfert envoyé en validation.")}><Send/> Soumettre</button>}
        {t.statut==="En attente de validation"&&ctx.droits.stock_transferts.edit&&mine(t.source_magasin_id)&&<button type="button" className="primary" onClick={()=>run("/api/stock/transferts/"+t.id+"/approuver",{},"Transfert approuvé.")}><Check/> Approuver</button>}
        {t.statut==="Approuvé"&&ctx.droits.stock_transferts.edit&&mine(t.source_magasin_id)&&<button type="button" className="primary" onClick={()=>setStep({kind:"expedier",t})}><Truck/> Expédier</button>}
        {["En transit","Partiellement reçu"].includes(t.statut)&&ctx.droits.stock_transferts.edit&&mine(t.dest_magasin_id)&&<button type="button" className="primary" onClick={()=>setStep({kind:"recevoir",t})}><PackageCheck/> Réceptionner</button>}
        {["Brouillon","En attente de validation","Approuvé"].includes(t.statut)&&ctx.droits.stock_transferts.create&&<button type="button" className="stk-ghost" onClick={()=>window.confirm("Annuler ce transfert ?")&&run("/api/stock/transferts/"+t.id+"/annuler",{},"Transfert annulé.")}><Ban/> Annuler</button>}
      </footer></article>)}</div>}</Paged>}
    {creating&&<TransferForm api={api} ctx={ctx} pieces={pieces} onClose={()=>setCreating(false)} onDone={t=>{setCreating(false);setMsg({ok:t});load();}}/>}
    {step&&<TransferStep ctx={ctx} pm={pm} step={step} onClose={()=>setStep(null)} onRun={(body)=>run("/api/stock/transferts/"+step.t.id+"/"+step.kind,body,step.kind==="expedier"?"Transfert expédié : stock sorti du magasin source.":"Réception enregistrée.")}/>}
  </section>;
}
function TransferForm({api,ctx,pieces,onClose,onDone}){
  const [d,setD]=useState({source_magasin_id:"",dest_magasin_id:"",notes:"",lignes:[{piece_id:"",quantite:1}]}),[busy,setBusy]=useState(false),[err,setErr]=useState("");
  const submit=async(soumettre)=>{setBusy(true);setErr("");try{await api("/api/stock/transferts",{method:"POST",body:JSON.stringify({...d,soumettre})});onDone(soumettre?"Transfert créé et envoyé en validation.":"Brouillon de transfert enregistré.");}catch(e){setErr(e.message);}finally{setBusy(false);}};
  return <Modal title="Nouveau transfert entre magasins" onClose={onClose} onSubmit={()=>submit(true)} busy={busy} submitLabel="Créer et soumettre" wide>
    {err&&<Notice message={{err}}/>}
    <div className="stk-form"><Field label="Magasin source"><MagasinSelect magasins={ctx.magasins} only={ctx.admin?undefined:ctx.mes_magasins} value={d.source_magasin_id} onChange={v=>setD({...d,source_magasin_id:v})} required/></Field>
      <Field label="Magasin destination"><MagasinSelect magasins={ctx.magasins.filter(m=>String(m.id)!==String(d.source_magasin_id))} value={d.dest_magasin_id} onChange={v=>setD({...d,dest_magasin_id:v})} required/></Field></div>
    <div className="stk-lines">{d.lignes.map((l,i)=><div className="stk-line" key={i}><PieceSelect pieces={pieces} value={l.piece_id} onChange={v=>setD({...d,lignes:d.lignes.map((x,j)=>j===i?{...x,piece_id:v}:x)})} required/>
      <input type="number" {...champQuantite(pieces.find(x=>String(x.id)===String(l.piece_id))?.unite)} value={l.quantite} onChange={e=>setD({...d,lignes:d.lignes.map((x,j)=>j===i?{...x,quantite:e.target.value}:x)})} aria-label="Quantité"/>
      <button type="button" className="stk-icon" aria-label="Retirer" onClick={()=>setD({...d,lignes:d.lignes.filter((_,j)=>j!==i)})}><Trash2/></button></div>)}
      <button type="button" className="stk-ghost" onClick={()=>setD({...d,lignes:[...d.lignes,{piece_id:"",quantite:1}]})}><Plus/> Ajouter une pièce</button></div>
    <Field label="Notes" full><textarea rows={2} value={d.notes} onChange={e=>setD({...d,notes:e.target.value})}/></Field>
    <button type="button" className="stk-ghost" disabled={busy} onClick={()=>submit(false)}>Enregistrer en brouillon</button>
  </Modal>;
}
function TransferStep({ctx,pm,step,onClose,onRun}){
  const {t,kind}=step,exp=kind==="expedier";
  const [cle]=useState(()=>crypto.randomUUID?crypto.randomUUID():String(Date.now()));
  const [q,setQ]=useState(Object.fromEntries(t.lignes.map(l=>[l.id,exp?l.qte_demandee:Math.max(0,arrondi(l.qte_expediee-l.qte_recue))]))),[ecart,setEcart]=useState({}),[emp,setEmp]=useState({}),[solder,setSolder]=useState(false),[busy,setBusy]=useState(false);
  const emps=ctx.magasins.find(m=>m.id===t.dest_magasin_id)?.emplacements||[];
  const submit=async()=>{setBusy(true);await onRun({cle,solder,lignes:t.lignes.map(l=>({id:l.id,quantite:q[l.id],ecart_motif:ecart[l.id],emplacement_id:emp[l.id]}))});setBusy(false);};
  return <Modal title={(exp?"Expédier ":"Réceptionner ")+t.numero} onClose={onClose} onSubmit={submit} busy={busy} submitLabel={exp?"Confirmer l'expédition":"Confirmer la réception"}>
    <div className="stk-lines">{t.lignes.map(l=>{const max=exp?l.qte_demandee:arrondi(l.qte_expediee-l.qte_recue);return <div className="stk-line" key={l.id}>
      <span className="stk-lineName">{lineLabel(pm,l.piece_id)}<small>{exp?"demandé "+fmt(l.qte_demandee):"expédié "+fmt(l.qte_expediee)+" · déjà reçu "+fmt(l.qte_recue)}</small></span>
      <input type="number" {...champQuantite(pm.get(l.piece_id)?.unite,true)} max={max} value={q[l.id]} onChange={e=>setQ({...q,[l.id]:e.target.value})} aria-label="Quantité"/>
      {!exp&&emps.length>0&&<select value={emp[l.id]||""} onChange={e=>setEmp({...emp,[l.id]:e.target.value})}><option value="">Sans emplacement</option>{emps.map(e=><option key={e.id} value={e.id}>{e.code}</option>)}</select>}
      {!exp&&Number(q[l.id])<max&&<input placeholder="Motif de l'écart" value={ecart[l.id]||""} onChange={e=>setEcart({...ecart,[l.id]:e.target.value})}/>}</div>;})}</div>
    {!exp&&<label className="stk-check"><input type="checkbox" checked={solder} onChange={e=>setSolder(e.target.checked)}/> Solder le transfert même s'il reste un écart (statut Reçu)</label>}
  </Modal>;
}

// ---------- Inventaires physiques ----------
export function Inventories({api,ctx,pieces}){
  const [rows,setRows]=useState([]),[open,setOpen]=useState(null),[creating,setCreating]=useState(false),[msg,setMsg]=useState(null),[loading,setLoading]=useState(true);
  const load=()=>{setLoading(true);api("/api/stock/inventaires").then(setRows).catch(e=>setMsg({err:e.message})).finally(()=>setLoading(false));};
  useEffect(load,[]);
  const code=id=>ctx.magasins.find(m=>m.id===id)?.code||"?";
  return <section className="stk-panel">
    <div className="stk-toolbar"><ExcelTools api={api} sheet="inventaires" exportOnly/>{ctx.droits.stock_inventaire.create&&<button className="primary" type="button" onClick={()=>setCreating(true)}><Plus/> Nouvel inventaire</button>}</div>
    <div className="stk-flow"><span>1. Création : quantités théoriques figées</span><span>2. Comptage et motifs d'écart</span><span>3. Validation autorisée : ajustements appliqués</span><span>4. Clôture</span></div>
    <Notice message={msg} onClose={()=>setMsg(null)}/>
    {loading?<div className="stk-empty">Chargement…</div>:!rows.length?<div className="stk-empty"><ClipboardCheck/>Aucun inventaire.</div>:
    <Paged rows={rows} unit="inventaire(s)">{pageRows=><div className="tableWrap stk-table"><table><thead><tr><th>N°</th><th>Magasin</th><th>Périmètre</th><th>Statut</th><th>Responsable</th><th>Créé le</th><th>Validé par</th><th/></tr></thead>
      <tbody>{pageRows.map(i=><tr key={i.id}><td><strong>{i.numero}</strong></td><td>{code(i.magasin_id)}</td>
        <td>{[i.emplacement_id&&"Emplacement "+(ctx.magasins.find(m=>m.id===i.magasin_id)?.emplacements.find(e=>e.id===i.emplacement_id)?.code||""),i.categorie_id&&ctx.categories.find(c=>c.id===i.categorie_id)?.nom,i.piece_id&&pieces.find(p=>p.id===i.piece_id)?.reference].filter(Boolean).join(" · ")||"Tout le magasin"}</td>
        <td><Badge value={i.statut}/></td><td>{i.responsable_nom}</td><td>{dateTime(i.cree_le)}</td><td>{i.valide_par_nom||"—"}</td><td><button type="button" className="stk-mini" onClick={()=>setOpen(i.id)}>Ouvrir</button></td></tr>)}</tbody></table></div>}</Paged>}
    {creating&&<InventoryForm api={api} ctx={ctx} pieces={pieces} onClose={()=>setCreating(false)} onDone={inv=>{setCreating(false);load();setOpen(inv.id);}}/>}
    {open&&<InventorySheet api={api} ctx={ctx} id={open} onClose={()=>{setOpen(null);load();}} onMsg={setMsg}/>}
  </section>;
}
function InventoryForm({api,ctx,pieces,onClose,onDone}){
  const [d,setD]=useState({magasin_id:"",emplacement_id:"",categorie_id:"",piece_id:"",notes:""}),[busy,setBusy]=useState(false),[err,setErr]=useState("");
  const emps=ctx.magasins.find(m=>String(m.id)===String(d.magasin_id))?.emplacements||[];
  const submit=async()=>{setBusy(true);setErr("");try{onDone(await api("/api/stock/inventaires",{method:"POST",body:JSON.stringify(d)}));}catch(e){setErr(e.message);}finally{setBusy(false);}};
  return <Modal title="Nouvel inventaire physique" onClose={onClose} onSubmit={submit} busy={busy} submitLabel="Démarrer le comptage">
    {err&&<Notice message={{err}}/>}
    <div className="stk-form"><Field label="Magasin"><MagasinSelect magasins={ctx.magasins} only={ctx.mes_magasins} value={d.magasin_id} onChange={v=>setD({...d,magasin_id:v,emplacement_id:""})} required/></Field>
      <Field label="Emplacement"><select value={d.emplacement_id} onChange={e=>setD({...d,emplacement_id:e.target.value})}><option value="">Tous</option>{emps.map(e=><option key={e.id} value={e.id}>{e.code}</option>)}</select></Field>
      <Field label="Catégorie"><select value={d.categorie_id} onChange={e=>setD({...d,categorie_id:e.target.value})}><option value="">Toutes</option>{ctx.categories.map(c=><option key={c.id} value={c.id}>{c.nom}</option>)}</select></Field>
      <Field label="Pièce"><PieceSelect pieces={pieces} value={d.piece_id} onChange={v=>setD({...d,piece_id:v})} placeholder="Toutes"/></Field>
      <Field label="Notes" full><input value={d.notes} onChange={e=>setD({...d,notes:e.target.value})}/></Field></div>
  </Modal>;
}
function InventorySheet({api,ctx,id,onClose,onMsg}){
  const [inv,setInv]=useState(null),[draft,setDraft]=useState({}),[busy,setBusy]=useState(false),[err,setErr]=useState(""),[q,setQ]=useState("");
  const load=()=>api("/api/stock/inventaires/"+id).then(x=>{setInv(x);setDraft(Object.fromEntries(x.lignes.map(l=>[l.id,{qte_comptee:l.qte_comptee??"",motif:l.motif||""}])));}).catch(e=>setErr(e.message));
  useEffect(()=>{load();},[id]);
  if(!inv)return <Modal title="Inventaire" onClose={onClose}>{err?<Notice message={{err}}/>:<div className="stk-skel"/>}</Modal>;
  const editable=["En cours","Brouillon"].includes(inv.statut)&&ctx.droits.stock_inventaire.create;
  const save=async soumettre=>{setBusy(true);setErr("");try{const x=await api("/api/stock/inventaires/"+id+"/comptage",{method:"POST",body:JSON.stringify({soumettre,lignes:Object.entries(draft).map(([k,v])=>({id:Number(k),...v}))})});
    setInv(x);onMsg({ok:soumettre?"Comptage envoyé en validation.":"Comptage enregistré."});if(soumettre)onClose();}catch(e){setErr(e.message);}finally{setBusy(false);}};
  const step=async(path,ok)=>{setBusy(true);setErr("");try{await api("/api/stock/inventaires/"+id+"/"+path,{method:"POST",body:"{}"});onMsg({ok});onClose();}catch(e){setErr(e.message);}finally{setBusy(false);}};
  const lines=inv.lignes.filter(l=>matches(q,l.reference,l.designation));
  const gaps=inv.lignes.filter(l=>{const v=draft[l.id]?.qte_comptee;return v!==""&&v!=null&&Number(v)!==Number(l.qte_theorique);}).length;
  return <Modal title={inv.numero+" — "+(ctx.magasins.find(m=>m.id===inv.magasin_id)?.code||"")} onClose={onClose} wide footer={<>
    {editable&&<><button type="button" disabled={busy} onClick={()=>save(false)}>Enregistrer</button><button type="button" className="primary" disabled={busy} onClick={()=>save(true)}><Send/> Envoyer en validation</button></>}
    {inv.statut==="En attente de validation"&&ctx.droits.stock_inventaire.edit&&<><button type="button" disabled={busy} onClick={()=>step("rouvrir","Inventaire renvoyé au comptage.")}><RotateCcw/> Renvoyer au comptage</button>
      <button type="button" className="primary" disabled={busy} onClick={()=>window.confirm("Valider l'inventaire ? Les écarts seront appliqués au stock par des ajustements tracés.")&&step("valider","Inventaire validé : ajustements appliqués.")}><Check/> Valider les ajustements</button></>}
    {inv.statut==="Validé"&&ctx.droits.stock_inventaire.edit&&<button type="button" className="primary" disabled={busy} onClick={()=>step("cloturer","Inventaire clôturé.")}><Lock/> Clôturer</button>}
    {["Brouillon","En cours","En attente de validation"].includes(inv.statut)&&ctx.droits.stock_inventaire.create&&<button type="button" disabled={busy} onClick={()=>window.confirm("Annuler cet inventaire ? Aucun stock ne sera modifié.")&&step("annuler","Inventaire annulé.")}><Ban/> Annuler</button>}
  </>}>
    {err&&<Notice message={{err}}/>}
    <div className="stk-toolbar"><Badge value={inv.statut}/><span className="stk-meta">{inv.lignes.length} ligne(s) · {gaps} écart(s)</span><div className="stk-search"><Search/><input placeholder="Filtrer…" value={q} onChange={e=>setQ(e.target.value)}/></div></div>
    <Paged rows={lines} resetKey={q}>{pageRows=><div className="tableWrap stk-table"><table><thead><tr><th>Pièce</th><th>Emplacement</th><th className="num">Théorique</th><th className="num">Compté</th><th className="num">Écart</th><th>Motif</th></tr></thead>
      <tbody>{pageRows.map(l=>{const v=draft[l.id]||{};const gap=v.qte_comptee===""||v.qte_comptee==null?null:arrondi(Number(v.qte_comptee)-Number(l.qte_theorique));
        return <tr key={l.id} className={gap?"stk-rowLow":""}><td><strong>{l.reference}</strong><small>{l.designation}</small></td><td>{l.emplacement_id?ctx.magasins.find(m=>m.id===inv.magasin_id)?.emplacements.find(e=>e.id===l.emplacement_id)?.code:"—"}</td>
        <td className="num">{fmt(l.qte_theorique)}</td>
        <td className="num">{editable?<input className="stk-count" type="number" {...champQuantite(l.unite,true)} value={v.qte_comptee} onChange={e=>setDraft({...draft,[l.id]:{...v,qte_comptee:e.target.value}})} aria-label={"Quantité comptée "+l.reference}/>:fmt(l.qte_comptee)}</td>
        <td className={"num strong "+(gap>0?"pos":gap<0?"neg":"")}>{gap==null?"—":(gap>0?"+":"")+fmt(gap)}</td>
        <td>{editable?<input value={v.motif} onChange={e=>setDraft({...draft,[l.id]:{...v,motif:e.target.value}})} placeholder={gap?"Motif obligatoire":""}/>:l.motif}</td></tr>;})}</tbody></table></div>}</Paged>
  </Modal>;
}
