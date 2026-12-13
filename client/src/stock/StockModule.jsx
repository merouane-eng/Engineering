// Module Stock intelligent (pièces de rechange) intégré à Engineering : une seule entrée de navigation, des onglets internes.
import React,{useEffect,useMemo,useState} from "react";
import {Boxes,Package,Warehouse,ArrowLeftRight,ClipboardList,ClipboardCheck,BellRing,FileBarChart,Settings2,History,Plus,Search,RotateCcw,MapPin,Pencil} from "lucide-react";
import "./stock.css";
import {fmt,dateTime,matches,Modal,Badge,Notice,Field,PieceSelect,MagasinSelect} from "./stockShared.jsx";
import {PartsCatalogue,PartDetail} from "./StockParts.jsx";
import {Requests,Transfers,Inventories} from "./StockOps.jsx";
import {Alerts,Reports,StockSettings} from "./StockInsights.jsx";
import {localisationName} from "../locationModel.js";

const TABS=[
  ["stock","Stock",Boxes,d=>d.stock.view],
  ["pieces","Catalogue",Package,d=>d.stock.view],
  ["demandes","Demandes WO",ClipboardList,d=>d.stock.view],
  ["mouvements","Mouvements",History,d=>d.stock_mouvements.view],
  ["transferts","Transferts",ArrowLeftRight,d=>d.stock_transferts.view],
  ["inventaires","Inventaire",ClipboardCheck,d=>d.stock_inventaire.view],
  ["magasins","Magasins",Warehouse,d=>d.stock_magasins.view],
  ["alertes","Alertes",BellRing,d=>d.stock.view],
  ["rapports","Rapports",FileBarChart,d=>d.stock.view],
  ["parametres","Paramètres",Settings2,d=>d.stock.edit||d.stock_magasins.edit]
];

export default function StockModule({api,user,preset,onNavigate}){
  const [ctx,setCtx]=useState(null),[error,setError]=useState("");
  const [tab,setTab]=useState(preset?.tab||"stock");
  const [pieces,setPieces]=useState([]),[detail,setDetail]=useState(preset?.piece||null);
  const loadCtx=()=>api("/api/stock/context").then(setCtx).catch(e=>setError(e.message));
  const loadPieces=()=>api("/api/stock/pieces").then(setPieces).catch(e=>setError(e.message));
  useEffect(()=>{loadCtx();loadPieces();},[]);
  if(error&&!ctx)return <div className="stk"><Notice message={{err:error}}/></div>;
  if(!ctx)return <div className="stk"><div className="stk-skel"/><div className="stk-skel tall"/></div>;
  const tabs=TABS.filter(t=>t[3](ctx.droits));
  const current=tabs.some(t=>t[0]===tab)?tab:tabs[0]?.[0];
  const shared={api,ctx,user,pieces,reloadPieces:loadPieces,reloadCtx:loadCtx,openPiece:id=>setDetail(id),onNavigate};
  return <div className="stk">
    <section className="stk-hero">
      <div><span className="stk-eyebrow">ENGINEERING · STOCK PIÈCES DE RECHANGE</span><h1>Gestion du stock</h1>
        <p>Pièces, magasins, réservations WO, consommations PM, transferts et inventaires. Tous les mouvements sont tracés.</p></div>
      <div className="stk-heroStats"><div><strong>{fmt(pieces.filter(p=>p.actif!==false).length)}</strong><span>pièces</span></div>
        <div><strong>{fmt(ctx.magasins.filter(m=>m.statut==="Actif").length)}</strong><span>magasins</span></div>
        <div><strong>{fmt(pieces.reduce((a,p)=>a+Number(p.disponible||0),0))}</strong><span>disponible</span></div></div>
    </section>
    <div className="stk-tabs" role="tablist" aria-label="Sections du stock">{tabs.map(([id,label,Icon])=>
      <button key={id} type="button" role="tab" aria-selected={current===id} className={current===id?"active":""} onClick={()=>setTab(id)}><Icon/>{label}</button>)}</div>
    {error&&<Notice message={{err:error}} onClose={()=>setError("")}/>}
    {current==="stock"&&<Balances {...shared}/>}
    {current==="pieces"&&<PartsCatalogue {...shared}/>}
    {current==="demandes"&&<Requests {...shared} preset={preset}/>}
    {current==="mouvements"&&<Movements {...shared}/>}
    {current==="transferts"&&<Transfers {...shared}/>}
    {current==="inventaires"&&<Inventories {...shared}/>}
    {current==="magasins"&&<Warehouses {...shared}/>}
    {current==="alertes"&&<Alerts {...shared}/>}
    {current==="rapports"&&<Reports {...shared}/>}
    {current==="parametres"&&<StockSettings {...shared}/>}
    {detail&&<PartDetail {...shared} id={detail} onClose={()=>setDetail(null)}/>}
  </div>;
}

// ---------- Stock par magasin ----------
function Balances({api,ctx,openPiece,pieces}){
  const [rows,setRows]=useState([]),[mag,setMag]=useState(""),[q,setQ]=useState(""),[only,setOnly]=useState(""),[loading,setLoading]=useState(true),[moving,setMoving]=useState(null),[msg,setMsg]=useState(null);
  const load=()=>{setLoading(true);api("/api/stock/soldes"+(mag?"?magasin="+mag:"")).then(setRows).catch(e=>setMsg({err:e.message})).finally(()=>setLoading(false));};
  useEffect(load,[mag]);
  const magName=id=>ctx.magasins.find(m=>m.id===id)?.code||"?";
  const empName=(magId,id)=>ctx.magasins.find(m=>m.id===magId)?.emplacements.find(e=>e.id===id)?.code||"?";
  const list=rows.filter(r=>matches(q,r.reference,r.designation,r.categorie,magName(r.magasin_id))&&(only!=="dispo"||r.disponible>0)&&(only!=="reserve"||r.reservee>0)&&(only!=="vide"||r.disponible<=0))
    .sort((a,b)=>a.reference.localeCompare(b.reference)||magName(a.magasin_id).localeCompare(magName(b.magasin_id)));
  const tot=list.reduce((a,r)=>({p:a.p+r.physique,r:a.r+r.reservee}),{p:0,r:0});
  return <section className="stk-panel">
    <div className="stk-toolbar">
      <div className="stk-search"><Search/><input placeholder="Référence, désignation, catégorie…" value={q} onChange={e=>setQ(e.target.value)}/></div>
      <MagasinSelect magasins={ctx.magasins} value={mag} onChange={setMag} placeholder="Tous les magasins"/>
      <select value={only} onChange={e=>setOnly(e.target.value)}><option value="">Toutes les lignes</option><option value="dispo">Disponible</option><option value="reserve">Avec réservation</option><option value="vide">Sans disponible</option></select>
      {ctx.droits.stock_mouvements.create&&<button className="primary" type="button" onClick={()=>setMoving({type:"ENTREE"})}><Plus/> Mouvement</button>}
    </div>
    <Notice message={msg} onClose={()=>setMsg(null)}/>
    <div className="stk-kpiRow"><div><span>Quantité physique</span><strong>{fmt(tot.p)}</strong></div><div><span>Réservée</span><strong>{fmt(tot.r)}</strong></div><div><span>Disponible</span><strong>{fmt(tot.p-tot.r)}</strong></div><div><span>Lignes</span><strong>{list.length}</strong></div></div>
    {loading?<div className="stk-empty">Chargement du stock…</div>:!list.length?<div className="stk-empty"><Boxes/>{rows.length?"Aucune ligne pour ces filtres.":ctx.magasins.length?"Aucun stock enregistré. Utilisez « Mouvement » puis « Stock initial ».":"Créez d'abord un magasin dans l'onglet Magasins."}</div>:
    <div className="tableWrap stk-table"><table><thead><tr><th>Référence</th><th>Désignation</th><th>Magasin</th><th>Emplacements</th><th className="num">Physique</th><th className="num">Réservé</th><th className="num">Disponible</th><th>Criticité</th><th/></tr></thead>
      <tbody>{list.map(r=><tr key={r.piece_id+":"+r.magasin_id} className={r.disponible<=0?"stk-rowOut":r.disponible<r.stock_min?"stk-rowLow":""}>
        <td><button type="button" className="stk-link" onClick={()=>openPiece(r.piece_id)}>{r.reference}</button></td><td>{r.designation}<small>{r.categorie}</small></td><td>{magName(r.magasin_id)}</td>
        <td>{r.emplacements.map(e=><span className="stk-chip" key={e.emplacement_id}><MapPin/>{empName(r.magasin_id,e.emplacement_id)} · {fmt(e.qte)}</span>)}</td>
        <td className="num">{fmt(r.physique)}</td><td className="num">{fmt(r.reservee)}</td><td className="num strong">{fmt(r.disponible)} <small>{r.unite}</small></td><td><Badge value={r.criticite}/></td>
        <td>{ctx.droits.stock_mouvements.create&&ctx.mes_magasins.includes(r.magasin_id)&&<button type="button" className="stk-mini" onClick={()=>setMoving({type:"SORTIE",piece_id:r.piece_id,magasin_id:r.magasin_id})}>Mouvement</button>}</td>
      </tr>)}</tbody></table></div>}
    {moving&&<MovementForm api={api} ctx={ctx} pieces={pieces} initial={moving} onClose={()=>setMoving(null)} onDone={m=>{setMoving(null);setMsg({ok:m});load();}}/>}
  </section>;
}

const MANUAL=[["INITIAL","Stock initial"],["ENTREE","Entrée autorisée"],["SORTIE","Sortie"],["RETOUR","Retour"],["AJUSTEMENT","Ajustement"]];
export function MovementForm({api,ctx,pieces,initial,onClose,onDone}){
  const [d,setD]=useState({type:"ENTREE",sens:"+",quantite:"",motif:"",emplacement_id:"",machine_tag:"",...initial}),[busy,setBusy]=useState(false),[err,setErr]=useState("");
  const [cle]=useState(()=>crypto.randomUUID?crypto.randomUUID():String(Date.now()));
  const mags=ctx.magasins.filter(m=>ctx.mes_magasins.includes(m.id));
  const emps=ctx.magasins.find(m=>String(m.id)===String(d.magasin_id))?.emplacements.filter(e=>e.actif!==false)||[];
  const types=MANUAL.filter(([t])=>t!=="AJUSTEMENT"||ctx.droits.stock_inventaire.edit);
  const submit=async()=>{setBusy(true);setErr("");
    try{await api("/api/stock/mouvements",{method:"POST",body:JSON.stringify({...d,cle})});
      onDone((types.find(t=>t[0]===d.type)?.[1]||"Mouvement")+" enregistré(e).");}catch(e){setErr(e.message);}finally{setBusy(false);}};
  return <Modal title="Nouveau mouvement de stock" onClose={onClose} onSubmit={submit} busy={busy}>
    {err&&<Notice message={{err}}/>}
    {!mags.length&&<Notice message={{err:"Aucun magasin n'est affecté à vos unités."}}/>}
    <div className="stk-form">
      <Field label="Type"><select value={d.type} onChange={e=>setD({...d,type:e.target.value})}>{types.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field>
      {d.type==="AJUSTEMENT"&&<Field label="Sens"><select value={d.sens} onChange={e=>setD({...d,sens:e.target.value})}><option value="+">Augmenter (+)</option><option value="-">Diminuer (−)</option></select></Field>}
      <Field label="Pièce" full><PieceSelect pieces={pieces} value={d.piece_id} onChange={v=>setD({...d,piece_id:v})} required/></Field>
      <Field label="Magasin"><MagasinSelect magasins={mags} value={d.magasin_id} onChange={v=>setD({...d,magasin_id:v,emplacement_id:""})} required/></Field>
      <Field label="Emplacement"><select value={d.emplacement_id} onChange={e=>setD({...d,emplacement_id:e.target.value})}><option value="">{["INITIAL","ENTREE","RETOUR"].includes(d.type)||d.sens==="+"?"Sans emplacement":"Automatique"}</option>{emps.map(e=><option key={e.id} value={e.id}>{e.code}{e.nom?" — "+e.nom:""}</option>)}</select></Field>
      <Field label="Quantité"><input type="number" min="0.01" step="any" value={d.quantite} onChange={e=>setD({...d,quantite:e.target.value})} required/></Field>
      <Field label="Machine concernée" hint="Facultatif : sert à l'historique de consommation par équipement."><input list="stk-machines" value={d.machine_tag} onChange={e=>setD({...d,machine_tag:e.target.value})} placeholder="TAG machine"/>
        <datalist id="stk-machines">{ctx.machines.map(m=><option key={m.tag} value={m.tag}>{m.designation}</option>)}</datalist></Field>
      <Field label={"Motif"+(["SORTIE","RETOUR","AJUSTEMENT"].includes(d.type)?" (obligatoire)":"")} full><input value={d.motif} onChange={e=>setD({...d,motif:e.target.value})} maxLength={300}/></Field>
    </div>
  </Modal>;
}

// ---------- Historique des mouvements ----------
function Movements({api,ctx,pieces,openPiece}){
  const [rows,setRows]=useState([]),[f,setF]=useState({type:"",magasin:"",piece:"",du:"",au:"",machine:""}),[q,setQ]=useState(""),[loading,setLoading]=useState(true),[err,setErr]=useState("");
  const load=()=>{setLoading(true);const p=new URLSearchParams(Object.entries(f).filter(([,v])=>v));api("/api/stock/mouvements?"+p).then(setRows).catch(e=>setErr(e.message)).finally(()=>setLoading(false));};
  useEffect(load,[f]);
  const pm=useMemo(()=>new Map(pieces.map(p=>[p.id,p])),[pieces]);
  const list=rows.filter(r=>matches(q,r.reference,pm.get(r.piece_id)?.reference,pm.get(r.piece_id)?.designation,r.machine_tag,r.wo,r.utilisateur_nom,r.motif));
  return <section className="stk-panel">
    <div className="stk-toolbar wrap">
      <div className="stk-search"><Search/><input placeholder="Pièce, machine, WO, utilisateur…" value={q} onChange={e=>setQ(e.target.value)}/></div>
      <select value={f.type} onChange={e=>setF({...f,type:e.target.value})}><option value="">Tous les types</option>{Object.entries(ctx.types).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
      <MagasinSelect magasins={ctx.magasins} value={f.magasin} onChange={v=>setF({...f,magasin:v})} placeholder="Tous les magasins"/>
      <input type="date" value={f.du} onChange={e=>setF({...f,du:e.target.value})} aria-label="Du"/><input type="date" value={f.au} onChange={e=>setF({...f,au:e.target.value})} aria-label="Au"/>
      <button type="button" className="stk-ghost" onClick={()=>{setF({type:"",magasin:"",piece:"",du:"",au:"",machine:""});setQ("");}}><RotateCcw/> Effacer</button>
    </div>
    <Notice message={err?{err}:null}/>
    {loading?<div className="stk-empty">Chargement…</div>:!list.length?<div className="stk-empty"><History/>Aucun mouvement.</div>:
    <div className="tableWrap stk-table"><table><thead><tr><th>Date</th><th>Type</th><th>Pièce</th><th>Magasin</th><th className="num">Quantité</th><th className="num">Solde après</th><th>Lien</th><th>Utilisateur</th><th>Motif</th></tr></thead>
      <tbody>{list.map(r=>{const p=pm.get(r.piece_id);const res=r.type==="RESERVATION"||r.type==="LIBERATION";const q=res?r.variation_reservee:r.quantite;
        return <tr key={r.id}><td className="nowrap">{dateTime(r.cree_le)}<small>{r.reference}</small></td><td><span className={"stk-type t-"+r.type}>{ctx.types[r.type]}</span></td>
        <td><button type="button" className="stk-link" onClick={()=>openPiece(r.piece_id)}>{p?.reference||r.piece_id}</button><small>{p?.designation}</small></td>
        <td>{ctx.magasins.find(m=>m.id===r.magasin_id)?.code}</td><td className={"num strong "+(q>0?"pos":q<0?"neg":"")}>{q>0?"+":""}{fmt(q)}{res&&<small>réservé</small>}</td><td className="num">{fmt(r.solde_apres)}</td>
        <td>{[r.machine_tag,r.wo&&"WO "+r.wo,r.pm_programmee_id&&"PM "+r.pm_programmee_id].filter(Boolean).join(" · ")}</td><td>{r.utilisateur_nom}</td><td>{r.motif}</td></tr>;})}</tbody></table></div>}
  </section>;
}

// ---------- Magasins (création libre, affectation multiple aux unités) ----------
function Warehouses({api,ctx,reloadCtx}){
  const [edit,setEdit]=useState(null),[place,setPlace]=useState(null),[msg,setMsg]=useState(null),[q,setQ]=useState("");
  const list=ctx.magasins.filter(m=>matches(q,m.code,m.nom,m.localisation,m.responsable_nom,m.unites.join(" ")));
  return <section className="stk-panel">
    <div className="stk-toolbar"><div className="stk-search"><Search/><input placeholder="Code, nom, unité…" value={q} onChange={e=>setQ(e.target.value)}/></div>
      {ctx.droits.stock_magasins.create&&<button className="primary" type="button" onClick={()=>setEdit({statut:"Actif",unites:[]})}><Plus/> Nouveau magasin</button>}</div>
    <Notice message={msg} onClose={()=>setMsg(null)}/>
    {!list.length?<div className="stk-empty"><Warehouse/>Aucun magasin. Les magasins sont créés librement par un utilisateur autorisé ; aucun n'est créé automatiquement.</div>:
    <div className="stk-cards">{list.map(m=><article key={m.id} className={"stk-card"+(m.statut==="Inactif"?" off":"")}>
      <header><span className="stk-code">{m.code}</span><Badge value={m.statut}/>{ctx.mes_magasins.includes(m.id)&&<span className="stk-badge info">Mes unités</span>}</header>
      <h3>{m.nom}</h3>{m.description&&<p>{m.description}</p>}
      <dl><dt>Localisation</dt><dd>{m.localisation||"—"}</dd><dt>Responsable</dt><dd>{m.responsable_nom||"—"}</dd>
        <dt>Unités</dt><dd>{m.unites.length?m.unites.map(u=><span key={u} className="stk-chip">{u}</span>):"Aucune unité affectée"}</dd>
        <dt>Emplacements</dt><dd>{m.emplacements.length?m.emplacements.map(e=><span key={e.id} className={"stk-chip"+(e.actif===false?" off":"")}>{e.code}</span>):"—"}</dd></dl>
      <footer>{ctx.droits.stock_magasins.edit&&<button type="button" className="stk-mini" onClick={()=>setEdit(m)}><Pencil/> Modifier</button>}
        {ctx.droits.stock_magasins.create&&<button type="button" className="stk-mini" onClick={()=>setPlace(m)}><MapPin/> Emplacement</button>}</footer>
    </article>)}</div>}
    {edit&&<WarehouseForm api={api} ctx={ctx} initial={edit} onClose={()=>setEdit(null)} onDone={t=>{setEdit(null);setMsg({ok:t});reloadCtx();}}/>}
    {place&&<LocationForm api={api} magasin={place} onClose={()=>setPlace(null)} onDone={t=>{setPlace(null);setMsg({ok:t});reloadCtx();}}/>}
  </section>;
}
function WarehouseForm({api,ctx,initial,onClose,onDone}){
  const [d,setD]=useState({...initial,unites:[...(initial.unites||[])]}),[busy,setBusy]=useState(false),[err,setErr]=useState(""),[people,setPeople]=useState([]);
  useEffect(()=>{api("/api/settings/access").then(r=>setPeople((r.people||[]).filter(p=>p.actif!==false))).catch(()=>{});},[]);
  const toggle=u=>setD({...d,unites:d.unites.includes(u)?d.unites.filter(x=>x!==u):[...d.unites,u]});
  const submit=async()=>{setBusy(true);setErr("");try{
    await api(d.id?"/api/stock/magasins/"+d.id:"/api/stock/magasins",{method:d.id?"PUT":"POST",body:JSON.stringify(d)});
    onDone(d.id?"Magasin modifié.":"Magasin créé.");}catch(e){setErr(e.message);}finally{setBusy(false);}};
  return <Modal title={d.id?"Modifier le magasin "+d.code:"Nouveau magasin"} onClose={onClose} onSubmit={submit} busy={busy} wide>
    {err&&<Notice message={{err}}/>}
    <div className="stk-form">
      <Field label="Code magasin"><input value={d.code||""} disabled={Boolean(d.id)} onChange={e=>setD({...d,code:e.target.value.toUpperCase()})} required maxLength={30} placeholder="ex. MAG-STERILE-01"/></Field>
      <Field label="Nom"><input value={d.nom||""} onChange={e=>setD({...d,nom:e.target.value})} required maxLength={120}/></Field>
      <Field label="Localisation physique"><input value={d.localisation||""} onChange={e=>setD({...d,localisation:e.target.value})} maxLength={200}/></Field>
      <Field label="Responsable">{people.length?<select value={d.responsable_id||""} onChange={e=>{const p=people.find(x=>x.id===e.target.value);setD({...d,responsable_id:e.target.value,responsable_nom:p?[p.nom,p.prenom].filter(Boolean).join(" "):""});}}>
        <option value="">—</option>{people.map(p=><option key={p.id} value={p.id}>{p.nom} {p.prenom} {p.fonction?"· "+p.fonction:""}</option>)}</select>
        :<input value={d.responsable_nom||""} onChange={e=>setD({...d,responsable_nom:e.target.value})}/>}</Field>
      <Field label="Statut"><select value={d.statut} onChange={e=>setD({...d,statut:e.target.value})}><option>Actif</option><option>Inactif</option></select></Field>
      <Field label="Description" full><textarea rows={2} value={d.description||""} onChange={e=>setD({...d,description:e.target.value})}/></Field>
      <div className="stk-field full"><span>Unités affectées ({d.unites.length})</span><small>Un magasin peut servir plusieurs unités, et une unité peut avoir plusieurs magasins. L'affectation donne l'accès aux opérations.</small>
        <div className="stk-unitGrid">{ctx.unites.map(u=><label key={u} className={d.unites.includes(u)?"on":""}><input type="checkbox" checked={d.unites.includes(u)} onChange={()=>toggle(u)}/>{localisationName(u,{withSite:true})||u}</label>)}</div></div>
    </div>
  </Modal>;
}
function LocationForm({api,magasin,onClose,onDone}){
  const [d,setD]=useState({code:"",nom:""}),[busy,setBusy]=useState(false),[err,setErr]=useState("");
  const submit=async()=>{setBusy(true);setErr("");try{await api("/api/stock/magasins/"+magasin.id+"/emplacements",{method:"POST",body:JSON.stringify(d)});onDone("Emplacement "+d.code.toUpperCase()+" ajouté à "+magasin.code+".");}catch(e){setErr(e.message);}finally{setBusy(false);}};
  return <Modal title={"Nouvel emplacement — "+magasin.code} onClose={onClose} onSubmit={submit} busy={busy}>
    {err&&<Notice message={{err}}/>}
    <div className="stk-form"><Field label="Code"><input value={d.code} onChange={e=>setD({...d,code:e.target.value})} required placeholder="ex. A-01-03"/></Field>
      <Field label="Description"><input value={d.nom} onChange={e=>setD({...d,nom:e.target.value})} placeholder="Allée A, étagère 1, niveau 3"/></Field></div>
  </Modal>;
}
