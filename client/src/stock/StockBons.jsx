// Demandes de pièces avec bon de sortie : demande → approbation hiérarchique → validation et sortie magasinier.
import { Paged } from "../table/Pager.jsx";
import {champQuantite} from "./uniteMesure.js";
import React,{useEffect,useMemo,useState} from "react";
import {Plus,Search,Printer,Check,X,PackageMinus,FileText,Trash2,Ban,ClipboardList,UserCheck,Warehouse,Send} from "lucide-react";
import {fmt,dateTime,dateOnly,matches,Modal,Notice,Field,ExcelTools,useMouvement} from "./stockShared.jsx";
import {localisationName} from "../locationModel.js";
import {openPrintWindow,writeDocument,loadCompany,companyHeader,companyFooter,esc,L,card,sig} from "../print/printDocs.js";
import {translateText as T} from "../i18n.jsx";

// Bons créés avant ce champ : la date de création sert de date de demande.
const jourDemande=b=>b.date_demande||b.cree_le;
const aujourdhui=()=>{const n=new Date();return new Date(n-n.getTimezoneOffset()*6e4).toISOString().slice(0,10);};

const TONE={"En attente":"warn","Approuvée":"info","Servie":"ok","Refusée":"bad","Annulée":"muted"};

export async function printBon(b){
  const title=L("Bon de sortie ","Issue order ")+b.numero;
  const w=openPrintWindow(title);if(!w)return;
  const company=await loadCompany();
  const served=b.statut==="Servie",rendu=Boolean(b.retours?.length);
  const rows=b.lignes.map((l,i)=>`<tr><td class="muted">${i+1}</td><td class="nw"><b>${esc(l.reference)}</b></td><td>${esc(l.designation)}</td><td>${esc(l.emplacements.join(", "))}</td><td class="n">${fmt(l.qte_demandee)}</td><td class="n">${l.qte_approuvee==null?"":fmt(l.qte_approuvee)}</td><td class="n"><b>${served?fmt(l.qte_servie):""}</b></td>${rendu?`<td class="n">${fmt(l.qte_retournee)}</td><td class="n"><b>${fmt(l.qte_servie-l.qte_retournee)}</b></td>`:""}<td>${esc(l.unite_mesure)}</td></tr>`).join("");
  const when=(f,d)=>[f,d&&dateTime(d)].filter(Boolean).join(" · ");
  const tone={"Servie":"ok","Refusée":"bad","Annulée":"mut","Approuvée":"info"}[b.statut]||"warn";
  const step=(k,d,on)=>`<div class="${on?"hl":""}"><i>${esc(k)}</i><b>${d?esc(dateTime(d)):"—"}</b></div>`;
  const body=`<section class="sheet">${companyHeader(company,{kind:L("Bon de sortie de pièces","Spare parts issue order"),number:b.numero,badge:{text:T(b.statut)+(b.retour?" · "+T(b.retour):""),tone},meta:[[L("Émis le","Issued on"),dateTime(b.cree_le)],[L("Imprimé le","Printed on"),dateTime(new Date())]]})}
    <div class="cards">${card(L("Objet","Purpose"),b.objet,"","wide")}${card(L("Machine","Machine"),b.machine_tag)}${card(L("Unité","Unit"),localisationName(b.unite,{withSite:true}))}
      ${card(L("Magasin","Warehouse"),b.magasin_code+" — "+b.magasin_nom,"","wide")}${card(L("Demandeur","Requested by"),b.demandeur_nom,b.demandeur_fonction||"")}${card(L("Priorité","Priority"),T(b.priorite),L("Demandé le ","Requested on ")+dateOnly(jourDemande(b)))}</div>
    <div class="sec"><h2>${L("Suivi de la demande","Request progress")}</h2><div class="tl" style="grid-template-columns:repeat(3,1fr)">${step(L("Demande","Request"),b.cree_le)}${step(L("Approbation","Approval"),b.date_approbation)}${step(L("Sortie du magasin","Issued from warehouse"),b.date_sortie,served)}</div></div>
    <div class="sec"><h2>${L("Pièces","Parts")} <em>${b.lignes.length}</em></h2><table><thead><tr><th>#</th><th>${L("Référence","Reference")}</th><th>${L("Désignation","Description")}</th><th>${L("Emplacement","Location")}</th><th class="n">${L("Demandée","Requested")}</th><th class="n">${L("Approuvée","Approved")}</th><th class="n">${L("Servie","Issued")}</th>${rendu?`<th class="n">${L("Retournée","Returned")}</th><th class="n">${L("Gardée","Kept")}</th>`:""}<th>${L("Unité","Unit")}</th></tr></thead><tbody>${rows}</tbody></table></div>
    ${rendu?`<div class="sec"><h2>${L("Retours au magasin","Returns to warehouse")} <em>${b.retours.length}</em></h2><table><thead><tr><th>${L("Date","Date")}</th><th>${L("Référence","Reference")}</th><th class="n">${L("Quantité","Quantity")}</th><th>${L("Reçu par","Received by")}</th><th>${L("Motif","Reason")}</th></tr></thead><tbody>${b.retours.map(r=>`<tr><td class="nw">${esc(dateTime(r.date))}</td><td class="nw"><b>${esc(r.reference)}</b></td><td class="n"><b>${fmt(r.quantite)}</b></td><td>${esc(r.par)}</td><td>${esc(r.motif)}</td></tr>`).join("")}</tbody></table></div>`:""}
    ${b.commentaire?`<div class="sec"><h2>${L("Commentaire","Comment")}</h2><div class="box">${esc(b.commentaire)}</div></div>`:""}${b.motif_refus?`<div class="sec"><h2>${L("Refus","Rejection")}</h2><div class="box">${L("Refusé par","Rejected by")} ${esc(b.refuse_par)} : ${esc(b.motif_refus)}</div></div>`:""}
    <div class="grow"></div>
    <div class="sigs">${sig(L("Demandeur","Requested by"),b.demandeur_nom,when(b.demandeur_fonction,b.cree_le))}${sig(L("Approbation du responsable","Manager approval"),b.approbateur_nom,when(b.approbateur_fonction,b.date_approbation))}${sig(L("Magasinier","Storekeeper"),b.magasinier_nom,when("",b.date_sortie))}</div>
    ${companyFooter(company,title)}</section>`;
  writeDocument(w,{title,company,body});
}

export function StockBons({api,ctx,pieces,preset,onChange,reloadPieces}){
  const [rows,setRows]=useState([]),[loading,setLoading]=useState(true),[err,setErr]=useState(""),[msg,setMsg]=useState(null);
  const [view,setView]=useState("a_traiter"),[q,setQ]=useState(""),[open,setOpen]=useState(null),[form,setForm]=useState(preset?.nouvelle?{piece_id:preset.piece_id}:null);
  const load=()=>{setLoading(true);api("/api/stock/bons").then(setRows).catch(e=>setErr(e.message)).finally(()=>setLoading(false));};
  useEffect(load,[]);useMouvement(load);
  const me=ctx.moi.id;
  const todo=rows.filter(b=>b.droits.approuver||b.droits.servir);
  const views=[["a_traiter","À traiter",todo.length],["mes","Mes demandes",rows.filter(b=>b.demandeur_id===me).length],["en_cours","En cours",rows.filter(b=>["En attente","Approuvée"].includes(b.statut)).length],["toutes","Toutes",rows.length]];
  const list=rows.filter(b=>(view==="toutes"||(view==="a_traiter"&&(b.droits.approuver||b.droits.servir))||(view==="mes"&&b.demandeur_id===me)||(view==="en_cours"&&["En attente","Approuvée"].includes(b.statut)))
    &&matches(q,b.numero,b.objet,b.demandeur_nom,b.unite,b.magasin_code,b.machine_tag,b.lignes.map(l=>l.reference+" "+l.designation).join(" ")));
  const done=(b,t)=>{setMsg({ok:t});load();onChange?.();reloadPieces?.();if(b)setOpen(b);};
  useEffect(()=>{if(!loading&&view==="a_traiter"&&!todo.length&&rows.length)setView(rows.some(b=>b.demandeur_id===me)?"mes":"toutes");},[loading]);
  return <section className="stk-panel">
    <div className="stk-bonIntro">
      <div className="stk-flow"><span><ClipboardList/> Demande</span><i/><span><UserCheck/> Approbation du responsable (magasin ou unité)</span><i/><span><Warehouse/> Validation et sortie par le magasinier</span><i/><span><FileText/> Bon de sortie</span></div>
    </div>
    <div className="stk-toolbar wrap">
      <div className="stk-seg" role="tablist">{views.map(([k,l,n])=><button key={k} type="button" role="tab" aria-selected={view===k} className={view===k?"active":""} onClick={()=>setView(k)}>{l}{n>0&&<em>{n}</em>}</button>)}</div>
      <div className="stk-search"><Search/><input placeholder="N°, objet, demandeur, pièce…" value={q} onChange={e=>setQ(e.target.value)}/></div>
      <ExcelTools api={api} sheet="bons" exportOnly/>
      {ctx.droits.stock_bons?.create&&<button type="button" className="primary" onClick={()=>setForm({})}><Plus/> Demander des pièces</button>}
    </div>
    <Notice message={msg} onClose={()=>setMsg(null)}/>{err&&<Notice message={{err}}/>}
    {loading?<div className="stk-skel tall"/>:!list.length?<div className="stk-empty"><ClipboardList/>{view==="a_traiter"?"Rien à approuver ni à servir pour le moment.":"Aucune demande."}</div>:
    <Paged rows={list} resetKey={view+"|"+q} unit="demande(s)">{pageRows=><div className="stk-bonList">{pageRows.map(b=><button type="button" key={b.id} className={"stk-bon "+(TONE[b.statut]||"")} onClick={()=>setOpen(b)}>
      <div className="stk-bonMain"><span className="stk-code">{b.numero}</span><strong>{b.objet}</strong>
        <small>{b.demandeur_nom} · {localisationName(b.unite)} · {b.magasin_code}{b.machine_tag?" · "+b.machine_tag:""}</small></div>
      <div className="stk-bonLines">{b.lignes.slice(0,3).map(l=><span key={l.id} className="stk-chip">{l.reference} × {fmt(l.qte_approuvee??l.qte_demandee)}</span>)}{b.lignes.length>3&&<span className="stk-chip">+{b.lignes.length-3}</span>}</div>
      <div className="stk-bonSide"><span className={"stk-badge "+(TONE[b.statut]||"muted")}>{b.statut}</span>{b.retour&&<span className="stk-badge info">{b.retour}</span>}{b.priorite==="Urgente"&&<span className="stk-badge bad">Urgente</span>}
        <small>{dateTime(b.cree_le)}</small>
        {(b.droits.approuver||b.droits.servir)&&<em className="stk-bonTodo">{b.droits.approuver?"À approuver":"À servir"}</em>}</div>
    </button>)}</div>}</Paged>}
    {open&&<BonDetail api={api} bon={open} onClose={()=>setOpen(null)} onDone={done}/>}
    {form&&<BonForm api={api} ctx={ctx} pieces={pieces} initial={form} onClose={()=>setForm(null)} onDone={b=>{setForm(null);setView("mes");done(b,"Demande "+b.numero+" envoyée pour approbation.");}}/>}
  </section>;
}

function Steps({b}){
  const st=[["Demande",b.demandeur_nom,b.cree_le,true],["Approbation",b.approbateur_nom,b.date_approbation,Boolean(b.date_approbation)],["Sortie magasin",b.magasinier_nom,b.date_sortie,Boolean(b.date_sortie)]];
  return <ol className="stk-steps">{st.map(([l,n,d,ok],i)=><li key={l} className={ok?"done":b.statut==="Refusée"&&i===(b.date_approbation?2:1)?"ko":""}>
    <span className="stk-stepDot">{ok?<Check/>:i+1}</span><div><b>{l}</b><small>{ok?n+" · "+dateTime(d):b.statut==="Refusée"&&i===(b.date_approbation?2:1)?"Refusée par "+b.refuse_par:"En attente"}</small></div></li>)}</ol>;
}

export function BonDetail({api,bon,onClose,onDone,notice}){
  const [b,setB]=useState(bon),[qty,setQty]=useState({}),[busy,setBusy]=useState(false),[err,setErr]=useState(""),[refus,setRefus]=useState(null),[comment,setComment]=useState("");
  useEffect(()=>{api("/api/stock/bons/"+bon.id).then(setB).catch(()=>{});},[bon.id]);
  const mode=b.droits.approuver?"approuver":b.droits.servir?"servir":null;
  const val=l=>qty[l.id]??(mode==="approuver"?l.qte_demandee:Math.min(Number(l.qte_approuvee||0),Number(l.qte_reservee||0)+Math.max(0,Number(l.disponible||0))));
  const act=async(path,body,text)=>{setBusy(true);setErr("");try{const out=await api("/api/stock/bons/"+b.id+"/"+path,{method:"POST",body:JSON.stringify(body||{})});setB(out);onDone(out,text);}catch(e){setErr(e.message);}finally{setBusy(false);}};
  const approve=()=>act("approuver",{commentaire:comment,lignes:b.lignes.map(l=>({id:l.id,qte_approuvee:Number(val(l))}))},"Demande "+b.numero+" approuvée. Les pièces sortiront du stock dès la validation du magasinier.");
  const remove=async()=>{
    if(!window.confirm("Supprimer définitivement la demande "+b.numero+" ?"+(b.statut==="Servie"?" Les sorties déjà faites restent dans les mouvements de stock.":"")))return;
    setBusy(true);setErr("");
    try{await api("/api/stock/bons/"+b.id,{method:"DELETE"});onClose();onDone(null,"Demande "+b.numero+" supprimée.");}catch(e){setErr(e.message);setBusy(false);}
  };
  const serve=()=>act("servir",{lignes:b.lignes.map(l=>({id:l.id,quantite:Number(val(l))}))},"Sortie du bon "+b.numero+" validée.");
  return <Modal title={"Demande "+b.numero} onClose={onClose} wide footer={<>
      <button type="button" className="stk-ghost" onClick={()=>printBon(b)}><Printer/> Imprimer le bon</button>
      {b.droits.annuler&&<button type="button" className="stk-ghost" disabled={busy} onClick={()=>window.confirm("Annuler cette demande ?")&&act("annuler",{},"Demande annulée.")}><Ban/> Annuler</button>}
      {b.droits.refuser&&<button type="button" className="stk-ghost danger" disabled={busy} onClick={()=>setRefus("")}><X/> Refuser</button>}
      {b.droits.supprimer&&<button type="button" className="stk-ghost danger" disabled={busy} onClick={remove}><Trash2/> Supprimer</button>}
      {mode==="approuver"&&<button type="button" className="primary" disabled={busy} onClick={approve}><Check/> Approuver</button>}
      {mode==="servir"&&<button type="button" className="primary" disabled={busy} onClick={serve}><PackageMinus/> Valider la sortie</button>}</>}>
    {notice&&<Notice message={{ok:notice}}/>}{err&&<Notice message={{err}}/>}
    <Steps b={b}/>
    <dl className="stk-bonInfo"><dt>Objet</dt><dd>{b.objet}</dd><dt>Demandeur</dt><dd>{b.demandeur_nom}{b.demandeur_fonction?" · "+b.demandeur_fonction:""}</dd>
      <dt>Unité</dt><dd>{localisationName(b.unite,{withSite:true})}</dd><dt>Magasin</dt><dd>{b.magasin_code} — {b.magasin_nom}</dd>
      {b.machine_tag&&<><dt>Machine</dt><dd>{b.machine_tag}</dd></>}<dt>Date de demande</dt><dd>{dateOnly(jourDemande(b))}</dd><dt>Priorité</dt><dd>{b.priorite}</dd>
      {b.commentaire&&<><dt>Commentaire</dt><dd>{b.commentaire}</dd></>}{b.commentaire_approbation&&<><dt>Note d'approbation</dt><dd>{b.commentaire_approbation}</dd></>}
      {b.motif_refus&&<><dt>Motif du refus</dt><dd className="neg">{b.motif_refus}</dd></>}</dl>
    <div className="tableWrap stk-table compact stk-bonTable stk-stackMobile"><table><thead><tr><th>Pièce</th><th>Empl.</th><th className="num">Dem.</th><th className="num">Appr.</th><th className="num" title="Disponible dans le magasin">Dispo</th><th className="num">Servie</th>{b.retours?.length>0&&<><th className="num">Retournée</th><th className="num">Gardée</th></>}
      {mode&&<th className="num">{mode==="approuver"?"À approuver":"À sortir"}</th>}</tr></thead>
      <tbody>{b.lignes.map(l=><tr key={l.id}><td className="sm-head"><strong>{l.reference}</strong><small>{l.designation}</small></td><td data-label="Emplacement">{l.emplacements.join(", ")||"—"}</td>
        <td className="num" data-label="Demandée">{fmt(l.qte_demandee)}</td><td className="num" data-label="Approuvée">{l.qte_approuvee==null?"—":fmt(l.qte_approuvee)}</td>
        <td data-label="Disponible" className={"num "+(Number(l.disponible)<=0?"neg":"")}>{fmt(l.disponible)}</td><td className="num strong" data-label="Servie">{fmt(l.qte_servie)}</td>{b.retours?.length>0&&<><td className="num" data-label="Retournée">{fmt(l.qte_retournee)}</td><td className="num strong" data-label="Gardée">{fmt(l.qte_servie-l.qte_retournee)}</td></>}
        {mode&&<td className="num" data-label={mode==="approuver"?"À approuver":"À sortir"}><input className="stk-qty" type="number" {...champQuantite(l.unite_mesure,true)} max={mode==="approuver"?l.qte_demandee:l.qte_approuvee} value={val(l)} onChange={e=>setQty({...qty,[l.id]:e.target.value})} aria-label={"Quantité "+l.reference}/></td>}</tr>)}</tbody></table></div>
    {b.retours?.length>0&&<><h4 className="stk-formTitle">Retours au magasin</h4><ul className="stk-retours">{b.retours.map(r=><li key={r.id}><strong data-i18n-skip="">{r.reference} × {fmt(r.quantite)}</strong><span data-i18n-skip="">{dateTime(r.date)} · {r.par}</span><small data-i18n-skip="">{r.motif}</small></li>)}</ul></>}
    {mode==="approuver"&&<Field label="Note pour le magasinier (facultatif)" full><input value={comment} onChange={e=>setComment(e.target.value)} maxLength={500}/></Field>}
    {mode==="servir"&&<p className="stk-meta">Dès votre validation, ces quantités sont enlevées du stock.</p>}
    {refus!=null&&<div className="stk-refus"><Field label="Motif du refus" full><input autoFocus value={refus} onChange={e=>setRefus(e.target.value)} maxLength={300}/></Field>
      <div className="stk-inline"><button type="button" onClick={()=>setRefus(null)}>Retour</button><button type="button" className="danger" disabled={!refus.trim()||busy} onClick={()=>act("refuser",{motif:refus},"Demande "+b.numero+" refusée.")}>Confirmer le refus</button></div></div>}
  </Modal>;
}

export function BonForm({api,ctx,pieces,initial,onClose,onDone}){
  const mags=ctx.magasins.filter(m=>m.statut==="Actif"&&(ctx.admin||ctx.mes_magasins.includes(m.id)));
  const first=initial.piece_id&&pieces.find(p=>p.id===Number(initial.piece_id));
  const [d,setD]=useState({magasin_id:first?.magasin_id&&mags.some(m=>m.id===Number(first.magasin_id))?first.magasin_id:(mags.length===1?mags[0].id:""),unite:initial.unite||"",objet:initial.objet||"",machine_tag:initial.machine_tag||"",priorite:"Normale",date_demande:aujourdhui(),commentaire:"",
    lignes:first?[{piece_id:first.id,quantite:1}]:[]});
  const [q,setQ]=useState(""),[busy,setBusy]=useState(false),[err,setErr]=useState("");
  const mag=mags.find(m=>m.id===Number(d.magasin_id));
  const units=ctx.unites.filter(u=>!mag||!mag.unites.length||mag.unites.includes(u)||ctx.admin);
  useEffect(()=>{if(!d.unite||!units.includes(d.unite))setD(x=>({...x,unite:mag&&units.length===1?units[0]:""}));},[d.magasin_id]);
  const machineTag=String(d.machine_tag||"").toLowerCase(),compatible=p=>machineTag&&(p.machines||[]).some(t=>String(t).toLowerCase()===machineTag);
  const active=pieces.filter(p=>p.actif!==false);
  // Sans recherche : les pièces compatibles avec la machine choisie sont proposées d'office.
  const hits=active.filter(p=>!d.lignes.some(l=>l.piece_id===p.id)&&(q.trim()?matches(q,p.reference,p.designation,p.ref_fabricant,(p.machines||[]).join(" ")):compatible(p)))
    .sort((a,b)=>Number(compatible(b))-Number(compatible(a))).slice(0,8);
  const setLine=(i,v)=>setD(x=>({...x,lignes:x.lignes.map((l,j)=>j===i?{...l,quantite:v}:l)}));
  const submit=async()=>{setBusy(true);setErr("");try{const b=await api("/api/stock/bons",{method:"POST",body:JSON.stringify(d)});onDone(b);}catch(e){setErr(e.message);}finally{setBusy(false);}};
  return <Modal title="Demande de pièces" onClose={onClose} onSubmit={submit} busy={busy} submitLabel="Envoyer pour approbation" wide>
    {err&&<Notice message={{err}}/>}
    <div className="stk-form">
      <Field label="Magasin"><select value={d.magasin_id} onChange={e=>setD({...d,magasin_id:e.target.value})} required><option value="">Choisir…</option>{mags.map(m=><option key={m.id} value={m.id}>{m.code} — {m.nom}</option>)}</select></Field>
      <Field label="Unité (facultatif)"><select value={d.unite} onChange={e=>setD({...d,unite:e.target.value})}><option value="">Non précisée</option>{units.map(u=><option key={u} value={u}>{localisationName(u,{withSite:true})}</option>)}</select></Field>
      <Field label="Objet (utilisation prévue)" full><input value={d.objet} onChange={e=>setD({...d,objet:e.target.value})} required maxLength={300} placeholder="ex. Remplacement préventif des roulements du convoyeur"/></Field>
      <Field label="Machine (facultatif)"><input list="stk-bon-machines" value={d.machine_tag} onChange={e=>setD({...d,machine_tag:e.target.value})} placeholder="TAG"/>
        <datalist id="stk-bon-machines">{ctx.machines.map(m=><option key={m.tag} value={m.tag}>{m.designation}</option>)}</datalist></Field>
      <Field label="Priorité"><select value={d.priorite} onChange={e=>setD({...d,priorite:e.target.value})}><option value="Urgente">Urgente</option><option value="Normale">Normale</option><option value="Basse">Basse</option></select></Field>
      <Field label="Date de demande"><input type="date" value={d.date_demande} max={aujourdhui()} onChange={e=>setD({...d,date_demande:e.target.value})} required/></Field>
      <Field label="Commentaire (obligatoire)"><input value={d.commentaire} onChange={e=>setD({...d,commentaire:e.target.value})} maxLength={500} required/></Field>
    </div>
    <h4 className="stk-formTitle">Pièces demandées</h4>
    <div className="stk-machinePick"><div className="stk-search"><Search/><input placeholder="Chercher une pièce : référence, désignation, machine…" value={q} onChange={e=>setQ(e.target.value)}/></div>
      {hits.length>0&&<div className="stk-hits">{hits.map(p=><button type="button" key={p.id} onClick={()=>{setD(x=>({...x,lignes:[...x.lignes,{piece_id:p.id,quantite:1}]}));setQ("");}}>
        <strong>{p.reference}</strong> {p.designation}<small>{compatible(p)?"★ Compatible "+d.machine_tag+" · ":""}Disponible {fmt(p.disponible)} {p.unite}</small></button>)}</div>}</div>
    {d.lignes.length?<div className="tableWrap stk-table"><table><thead><tr><th>Pièce</th><th className="num">Disponible</th><th className="num">Quantité</th><th/></tr></thead>
      <tbody>{d.lignes.map((l,i)=>{const p=pieces.find(x=>x.id===l.piece_id)||{};return <tr key={l.piece_id}><td><strong>{p.reference}</strong><small>{p.designation}</small></td>
        <td className={"num "+(Number(p.disponible)<Number(l.quantite)?"neg":"")}>{fmt(p.disponible)}</td>
        <td className="num"><input className="stk-qty" type="number" {...champQuantite(p.unite)} value={l.quantite} onChange={e=>setLine(i,e.target.value)} aria-label={"Quantité "+p.reference} required/></td>
        <td><button type="button" className="stk-icon" aria-label="Retirer" onClick={()=>setD(x=>({...x,lignes:x.lignes.filter((_,j)=>j!==i)}))}><Trash2/></button></td></tr>;})}</tbody></table></div>
      :<div className="stk-empty small">Ajoutez les pièces avec la recherche ci-dessus.</div>}
  </Modal>;
}
