// Besoins PM : PM planifiées à venir avec leur kit de pièces, couverture par le stock, réservation anticipée ; gestion des kits par machine.
import React,{useEffect,useMemo,useState} from "react";
import {CalendarClock,Lock,Unlock,Plus,Trash2,Search,Wrench,Package} from "lucide-react";
import {fmt,dateOnly,matches,Notice,Field,PieceSelect,ExcelTools} from "./stockShared.jsx";
import {pmTone} from "./StockDashboard.jsx";

export function PmNeeds({api,ctx,pieces,openPiece}){
  const [view,setView]=useState("besoins");
  return <section className="stk-panel">
    <div className="stk-seg" role="tablist">
      <button type="button" role="tab" aria-selected={view==="besoins"} className={view==="besoins"?"active":""} onClick={()=>setView("besoins")}><CalendarClock/> PM à venir</button>
      <button type="button" role="tab" aria-selected={view==="kits"} className={view==="kits"?"active":""} onClick={()=>setView("kits")}><Wrench/> Kits par machine</button>
    </div>
    {view==="besoins"?<Upcoming api={api} ctx={ctx} openPiece={openPiece}/>:<Kits api={api} ctx={ctx} pieces={pieces}/>}
  </section>;
}

function Upcoming({api,ctx,openPiece}){
  const [x,setX]=useState(null),[err,setErr]=useState(""),[msg,setMsg]=useState(null),[q,setQ]=useState(""),[statut,setStatut]=useState(""),[busy,setBusy]=useState(null);
  const load=()=>api("/api/stock/pm-besoins").then(setX).catch(e=>setErr(e.message));
  useEffect(()=>{load();},[]);
  const canReserve=ctx.droits.stock_mouvements.edit;
  const act=async(n,kind)=>{setBusy(n.pm_id);try{await api("/api/stock/pm/"+n.pm_id+"/"+kind,{method:"POST",body:"{}"});
    setMsg({ok:kind==="reserver"?"Kit de la PM "+n.machine_tag+" réservé : il ne peut plus être pris par un autre WO ou une autre PM.":"Réservation libérée."});load();}
    catch(e){setMsg({err:e.message});}finally{setBusy(null);}};
  const reserveAll=async()=>{const due=list.filter(n=>!n.statut.startsWith("Réservée")&&n.jours<=x.parametres.reservation_pm_jours);let ok=0,ko=[];
    for(const n of due){try{await api("/api/stock/pm/"+n.pm_id+"/reserver",{method:"POST",body:"{}"});ok++;}catch(e){ko.push(n.machine_tag+" : "+e.message);}}
    setMsg(ko.length?{err:ok+" kit(s) réservé(s). Échecs : "+ko.join(" · ")}:{ok:ok+" kit(s) réservé(s)."});load();};
  if(err)return <Notice message={{err}}/>;
  if(!x)return <div className="stk-skel tall"/>;
  const list=x.besoins.filter(n=>matches(q,n.machine_tag,n.machine_designation,n.frequence,n.lignes.map(l=>l.reference).join(" "))&&(!statut||n.statut===statut));
  const due=list.filter(n=>!n.statut.startsWith("Réservée")&&n.jours<=x.parametres.reservation_pm_jours).length;
  return <>
    <div className="stk-toolbar wrap">
      <div className="stk-search"><Search/><input placeholder="Machine, fréquence, pièce…" value={q} onChange={e=>setQ(e.target.value)}/></div>
      <select value={statut} onChange={e=>setStatut(e.target.value)}><option value="">Tous les statuts</option>{["Non couverte","Partielle","Couverte","Réservée","Réservée partiellement"].map(s=><option key={s}>{s}</option>)}</select>
      {canReserve&&due>0&&<button type="button" className="primary" onClick={reserveAll}><Lock/> Réserver les {due} kit(s) dus</button>}
    </div>
    <div className="stk-flow"><span>1. Un kit de pièces est défini par machine (et fréquence)</span><span>2. Le stock est alloué aux PM par ordre de date</span><span>3. Réservation {x.parametres.reservation_pm_jours} j avant</span><span>4. À la réalisation, seule la consommation réelle est déduite</span></div>
    <Notice message={msg} onClose={()=>setMsg(null)}/>
    {!list.length?<div className="stk-empty"><CalendarClock/>Aucune PM planifiée avec kit sur les {x.parametres.horizon_pm_jours} prochains jours. Ajoutez des kits dans l'onglet « Kits par machine ».</div>:
    <div className="stk-pmList">{list.map(n=><article key={n.pm_id} className={"stk-pmCard "+pmTone(n.statut)}>
      <header><div><strong>{n.machine_tag}</strong><small>{n.machine_designation} · {n.frequence} · {n.unite}</small></div>
        <div className="stk-pmDate"><b>{dateOnly(n.date_prevue)}</b><small>{n.en_retard?"en retard":n.jours===0?"aujourd'hui":"dans "+n.jours+" j"}</small></div>
        <span className={"stk-badge "+pmTone(n.statut)}>{n.statut}</span></header>
      <ul>{n.lignes.map(l=><li key={l.piece_id}><button type="button" className="stk-link" onClick={()=>openPiece(l.piece_id)}>{l.reference}</button><span>{l.designation}</span>
        <span className="q">× {fmt(l.quantite)}</span>{l.reservee>0&&<span className="stk-badge info">réservé {fmt(l.reservee)}</span>}{l.manque>0&&<span className="stk-badge bad">manque {fmt(l.manque)}</span>}</li>)}</ul>
      {canReserve&&<footer>{n.demande_id?<><span className="stk-meta">Réservation {n.demande_numero}</span><button type="button" className="stk-ghost" disabled={busy===n.pm_id} onClick={()=>act(n,"liberer")}><Unlock/> Libérer</button></>
        :<button type="button" className="primary" disabled={busy===n.pm_id||n.statut==="Non couverte"} onClick={()=>act(n,"reserver")}><Lock/> Réserver le kit</button>}</footer>}
    </article>)}</div>}
  </>;
}

function Kits({api,ctx,pieces}){
  const [machine,setMachine]=useState(""),[rows,setRows]=useState([]),[all,setAll]=useState([]),[freqs,setFreqs]=useState([]),[d,setD]=useState({piece_id:"",quantite:1,frequence:""}),[msg,setMsg]=useState(null),[compat,setCompat]=useState([]);
  const canEdit=ctx.droits.stock.edit;
  const loadAll=()=>api("/api/stock/kits").then(setAll).catch(e=>setMsg({err:e.message}));
  useEffect(()=>{loadAll();api("/api/pm/context").then(c=>setFreqs(c.frequencies||[])).catch(()=>{});},[]);
  useEffect(()=>{setRows(all.filter(k=>k.machine_tag===machine));if(machine)api("/api/stock/machine/"+encodeURIComponent(machine)).then(setCompat).catch(()=>setCompat([]));else setCompat([]);},[machine,all]);
  const machines=useMemo(()=>{const m=new Map();for(const k of all)m.set(k.machine_tag,(m.get(k.machine_tag)||0)+1);return [...m];},[all]);
  const save=async()=>{try{await api("/api/stock/kits",{method:"POST",body:JSON.stringify({...d,machine_tag:machine})});setD({piece_id:"",quantite:1,frequence:d.frequence});setMsg({ok:"Kit mis à jour."});loadAll();}catch(e){setMsg({err:e.message});}};
  const remove=async k=>{if(!window.confirm("Retirer "+k.reference+" du kit ?"))return;try{await api("/api/stock/kits/"+k.id,{method:"DELETE"});loadAll();}catch(e){setMsg({err:e.message});}};
  const info=ctx.machines.find(m=>m.tag===machine);
  const sorted=[...pieces].sort((a,b)=>Number(compat.some(c=>c.id===b.id))-Number(compat.some(c=>c.id===a.id))||a.reference.localeCompare(b.reference));
  return <>
    <div className="stk-toolbar end"><ExcelTools api={api} sheet="kits" canImport={canEdit} onImported={loadAll}/></div>
    <Notice message={msg} onClose={()=>setMsg(null)}/>
    <div className="stk-kitLayout">
      <aside className="stk-kitSide"><Field label="Machine"><input list="stk-kit-machines" value={machine} onChange={e=>setMachine(e.target.value.trim())} placeholder="TAG machine"/>
        <datalist id="stk-kit-machines">{ctx.machines.map(m=><option key={m.tag} value={m.tag}>{m.designation}</option>)}</datalist></Field>
        <span className="stk-meta">Machines avec un kit ({machines.length})</span>
        <div className="stk-kitMachines">{machines.length?machines.map(([tag,n])=><button type="button" key={tag} className={tag===machine?"active":""} onClick={()=>setMachine(tag)}><Wrench/>{tag}<b>{n}</b></button>):<small className="stk-meta">Aucun kit défini.</small>}</div>
      </aside>
      <div className="stk-kitMain">
        {!machine?<div className="stk-empty"><Package/>Choisissez une machine pour voir ou définir son kit de pièces PM. Une ligne sans fréquence s'applique à toutes les PM de la machine ; une ligne avec fréquence la remplace pour cette fréquence.</div>:<>
          <h3 className="stk-formTitle">{machine}{info?" — "+info.designation:""}</h3>
          {rows.length?<div className="tableWrap stk-table compact"><table><thead><tr><th>Pièce</th><th>Fréquence</th><th className="num">Quantité</th><th className="num">Disponible</th><th/></tr></thead>
            <tbody>{rows.map(k=><tr key={k.id}><td><strong>{k.reference}</strong><small>{k.designation}</small></td><td>{k.frequence||"Toutes"}</td><td className="num">{fmt(k.quantite)} <small>{k.unite}</small></td>
              <td className={"num strong "+(k.disponible<k.quantite?"neg":"")}>{fmt(k.disponible)}</td><td>{canEdit&&<button type="button" className="stk-icon" aria-label="Retirer" onClick={()=>remove(k)}><Trash2/></button>}</td></tr>)}</tbody></table></div>
            :<div className="stk-empty">Aucune pièce dans le kit de cette machine.</div>}
          {canEdit&&<form className="stk-kitForm" onSubmit={e=>{e.preventDefault();save();}}>
            <PieceSelect pieces={sorted.filter(p=>p.actif!==false)} value={d.piece_id} onChange={v=>setD({...d,piece_id:v})} required placeholder="Pièce (compatibles en premier)…"/>
            <select value={d.frequence} onChange={e=>setD({...d,frequence:e.target.value})}><option value="">Toutes les fréquences</option>{freqs.map(f=><option key={f}>{f}</option>)}</select>
            <input type="number" min="0.01" step="any" value={d.quantite} onChange={e=>setD({...d,quantite:e.target.value})} aria-label="Quantité" required/>
            <button type="submit" className="primary"><Plus/> Ajouter au kit</button></form>}
          {compat.length>0&&<p className="stk-meta">Pièces compatibles avec {machine} : {compat.map(c=>c.reference).join(", ")}</p>}
        </>}
      </div>
    </div>
  </>;
}
