// Module Stock intelligent (pièces de rechange) intégré à Engineering : une seule entrée de navigation,
// une navigation interne regroupée (Pilotage, Stock, Opérations, Configuration).
import {champQuantite} from "./uniteMesure.js";
import {modeLabel} from "./modeAchat.js";
import React,{useEffect,useMemo,useState} from "react";
import {Truck,Boxes,Package,Warehouse,ArrowLeftRight,ClipboardList,ClipboardCheck,BellRing,FileBarChart,Settings2,History,Plus,Search,RotateCcw,MapPin,Pencil,LayoutDashboard,BrainCircuit,CalendarClock,PackagePlus,Map as MapIcon,FolderTree,ShieldCheck} from "lucide-react";
import "./stock.css";
import {useRowLimit,RowLimitBar} from "../table/RowLimit.jsx";
import {fmt,dateTime,matches,Modal,Badge,Notice,Field,annoncerMouvement,useMouvement,PieceSelect,MagasinSelect,ExcelTools,critLabel} from "./stockShared.jsx";
import {PartsCatalogue,PartDetail} from "./StockParts.jsx";
import {Requests,Transfers,Inventories} from "./StockOps.jsx";
import {Alerts,Reports,StockSettings} from "./StockInsights.jsx";
import StockDashboard from "./StockDashboard.jsx";
import {StockAnalysis} from "./StockAnalysis.jsx";
import {StockPlan} from "./StockPlan.jsx";
import {StockCategories} from "./StockCategories.jsx";
import {UnitPicker,PeoplePicker} from "./UnitPicker.jsx";
import {StockBons,BonDetail} from "./StockBons.jsx";
import {RetourBon,MotifsRetour,OrigineRetour} from "./RetourBon.jsx";
import {StockSuppliers} from "./StockSuppliers.jsx";
import {localisationName} from "../locationModel.js";
import {stockDemandeSeule} from "../accessPolicy.js";
const AccessPanel=React.lazy(()=>import("../projects/AccessPanel.jsx"));

const GROUPS=[
  ["Pilotage",[["tableau","Tableau de bord",LayoutDashboard,d=>d.stock.view],["analyse","Analyse & réappro",BrainCircuit,d=>d.stock.view],["alertes","Alertes",BellRing,d=>d.stock.view]]],
  ["Stock",[["stock","Stock par magasin",Boxes,d=>d.stock.view],["pieces","Catalogue",Package,d=>d.stock.view],["fournisseurs","Fournisseurs",Truck,d=>d.stock.view],["emplacements","Emplacements & plan",MapIcon,d=>d.stock.view],["mouvements","Mouvements",History,d=>d.stock_mouvements.view]]],
  ["Opérations",[["bons","Demandes de pièces",ClipboardList,d=>d.stock_bons?.view],
    ["transferts","Transferts",ArrowLeftRight,d=>d.stock_transferts.view],["inventaires","Inventaire",ClipboardCheck,d=>d.stock_inventaire.view]]],
  ["Configuration",[["magasins","Magasins",Warehouse,d=>d.stock_magasins.view],["categories","Catégories",FolderTree,d=>d.stock.view],["rapports","Rapports",FileBarChart,d=>d.stock.view],["parametres","Paramètres",Settings2,d=>d.stock.edit||d.stock_magasins.edit],["acces","Accès au module",ShieldCheck,(d,u)=>u?.role==="admin"]]]
];

export default function StockModule({api,user,preset,onNavigate,tools}){
  const [ctx,setCtx]=useState(null),[error,setError]=useState("");
  const [tab,setTab]=useState(preset?.tab||"tableau");
  const [pieces,setPieces]=useState([]),[detail,setDetail]=useState(preset?.piece||null),[find,setFind]=useState(""),[moving,setMoving]=useState(null),[msg,setMsg]=useState(null);
  const [planFocus,setPlanFocus]=useState(null),[reqPreset,setReqPreset]=useState(preset?.tab==="bons"?preset:null),[reqKey,setReqKey]=useState(0),[counts,setCounts]=useState({}),[collapsed,setCollapsed]=useState(()=>localStorage.getItem("stk_nav_collapsed")==="1"),[drawer,setDrawer]=useState(false);
  const loadCtx=()=>api("/api/stock/context").then(setCtx).catch(e=>setError(e.message));
  const loadCounts=()=>api("/api/stock/actions").then(setCounts).catch(()=>{});
  useEffect(()=>{loadCounts();},[tab]);
  // Mobile : la puce active reste visible dans la barre de navigation défilante.
  useEffect(()=>{const n=document.querySelector(".stk-subTabs"),b=n?.querySelector("button.active");if(b&&n.scrollWidth>n.clientWidth)n.scrollLeft=b.offsetLeft-(n.clientWidth-b.offsetWidth)/2;},[tab,Boolean(ctx)]);
  const pick=(id,mag)=>{if(mag)setPlanFocus({magasin_id:mag,k:Date.now()});setTab(id);setDrawer(false);};
  const loadPieces=()=>api("/api/stock/pieces").then(setPieces).catch(e=>setError(e.message));
  useEffect(()=>{loadCtx();loadPieces();},[]);
  const [maj,setMaj]=useState(0);
  useMouvement(()=>{loadPieces();loadCounts();setMaj(n=>n+1);});
  const hits=useMemo(()=>find.trim().length<2?[]:pieces.filter(p=>matches(find,p.reference,p.designation,p.fabricant,p.ref_fabricant,p.categorie,(p.machines||[]).join(" "))).slice(0,8),[find,pieces]);
  if(error&&!ctx)return <div className="stk"><Notice message={{err:error}}/></div>;
  if(!ctx)return <div className="stk"><div className="stk-skel"/><div className="stk-skel tall"/></div>;
  // Techniciens (par défaut) : seulement « Demandes de pièces », sans tableau de bord ni consultation du stock.
  const seule=stockDemandeSeule(ctx.droits);
  const groups=GROUPS.map(([g,items])=>[g,items.filter(t=>t[3](ctx.droits,user)&&(!seule||t[0]==="bons"))]).filter(([,items])=>items.length);
  const flat=groups.flatMap(([,items])=>items);
  const current=flat.some(t=>t[0]===tab)?tab:flat[0]?.[0];
  const label=flat.find(t=>t[0]===current)?.[1];
  // « Voir sur le plan » : ouvre le plan du magasin où se trouve la pièce (stock réel, sinon magasin dédié).
  const locate=p=>{const s=(p.stock||[]).find(x=>x.physique>0),mag=s?.magasin_id||Number(p.magasin_id)||null;
    const emp=mag&&Number(p.magasin_id)===mag&&p.emplacement_id?Number(p.emplacement_id):(ctx.magasins.find(m=>m.id===mag)?.emplacements.find(e=>s?.emplacements?.some(x=>x.code===e.code))?.id||null);
    setPlanFocus({magasin_id:mag,emplacement_id:emp,reference:p.reference,k:Date.now()});pick("emplacements");};
  const shared={api,ctx,user,pieces,reloadPieces:loadPieces,reloadCtx:loadCtx,openPiece:id=>setDetail(id),onNavigate,go:pick};
  const active=pieces.filter(p=>p.actif!==false);
  // Pastilles : ce qui attend l'utilisateur dans chaque section (données du centre d'actions).
  const badge={tableau:0,bons:(counts.bons_a_approuver||0)+(counts.bons_a_servir||0),pm:0,
    transferts:(counts.transferts_a_approuver||0)+(counts.transferts_a_expedier||0)+(counts.transferts_a_recevoir||0),
    inventaires:(counts.inventaires_a_valider||0),alertes:counts.ruptures||0,analyse:counts.a_reapprovisionner||0};
  const tone={alertes:"bad",analyse:"warn"};
  // Navigation à deux niveaux : la rubrique (Pilotage, Stock, Opérations, Configuration) puis ses écrans.
  const curGroup=groups.find(([,items])=>items.some(t=>t[0]===current))||groups[0];
  const groupBadge=items=>items.reduce((t,[id])=>t+(badge[id]||0),0);
  return <div className="stk stk-v3">
    <div className="stk-head">
    <div className={"stk-topWrap"+(tools?" withTools":"")}>
    <header className="stk-top">
      <div className="stk-topTitle"><span className="stk-logo"><Boxes/></span><div><span className="stk-eyebrow">Stock pièces de rechange</span><h1>{label}</h1></div></div>
      {!seule&&<><div className="stk-finder"><Search/><input placeholder="Trouver une pièce : référence, désignation, fabricant, machine…" value={find} onChange={e=>setFind(e.target.value)} aria-label="Rechercher une pièce"/>
        {hits.length>0&&<div className="stk-finderList" role="listbox">{hits.map(p=><button key={p.id} type="button" onClick={()=>{setDetail(p.id);setFind("");}}>
          <span><strong>{p.reference}</strong> {p.designation}<small>{p.categorie}{p.machines?.length?" · "+p.machines.slice(0,3).join(", "):""}</small></span><b className={p.disponible>0?"pos":"neg"}>{fmt(p.disponible)}</b></button>)}</div>}</div>
      <div className="stk-topStats"><span><b>{fmt(active.length)}</b> pièces</span><span><b>{fmt(ctx.magasins.filter(m=>(ctx.admin||ctx.mes_magasins.includes(m.id))&&m.statut==="Actif").length)}</b> magasins</span><span><b>{fmt(active.reduce((a,p)=>a+Number(p.disponible||0),0))}</b> disponible</span></div></>}
      <div className="stk-topActions">
        {ctx.droits.stock_bons?.create&&<button type="button" className="stk-ghost" onClick={()=>{setReqPreset({nouvelle:true});setReqKey(k=>k+1);pick("bons");}}><ClipboardList/> Demander des pièces</button>}
        {ctx.droits.stock_mouvements.create&&<button type="button" className="primary" onClick={()=>setMoving({type:"SORTIE"})}><PackagePlus/> Mouvement de matériel</button>}
      </div>
    </header>
    {/* Hors du bandeau : le panneau de la cloche garde les couleurs normales du thème et n'est pas rogné. */}
    {tools&&<div className="stk-topTools">{tools}</div>}
    </div>
    <nav id="stk-nav" className="stk-nav2" aria-label="Sections du stock">
      {groups.length>1&&<div className="stk-groupTabs" role="tablist" aria-label="Rubriques">
        {groups.map(([g,items])=>{const on=curGroup[0]===g,n=groupBadge(items);return <button key={g} type="button" role="tab" aria-selected={on} className={on?"active":""} onClick={()=>!on&&pick(items[0][0])}>{g}{n>0&&<em>{n}</em>}</button>;})}
      </div>}
      <div className="stk-subTabs">
        {curGroup[1].map(([id,l,Icon])=><button key={id} type="button" aria-current={current===id?"page":undefined} className={current===id?"active":""} onClick={()=>pick(id)}>
          <Icon/><span>{l}</span>{badge[id]>0&&<em className={tone[id]||""}>{badge[id]}</em>}</button>)}
      </div>
    </nav>
    </div>
    <div className="stk-layout2">
      <main className="stk-main">
        {error&&<Notice message={{err:error}} onClose={()=>setError("")}/>}
        <Notice message={msg} onClose={()=>setMsg(null)}/>
        {current==="tableau"&&<StockDashboard key={maj} {...shared} go={pick}/>}
        {current==="analyse"&&<StockAnalysis key={maj} {...shared}/>}
        {current==="stock"&&<Balances {...shared}/>}
        {current==="pieces"&&<PartsCatalogue {...shared}/>}
        {current==="emplacements"&&<StockPlan key={planFocus?.k||0} {...shared} focus={planFocus}/>}
        {current==="categories"&&<StockCategories {...shared}/>}
        {current==="bons"&&<StockBons key={reqKey} {...shared} preset={reqPreset} onChange={loadCounts}/>}
        {current==="mouvements"&&<Movements {...shared}/>}
        {current==="transferts"&&<Transfers {...shared}/>}
        {current==="inventaires"&&<Inventories {...shared}/>}
        {current==="magasins"&&<Warehouses {...shared}/>}
        {current==="fournisseurs"&&<StockSuppliers {...shared}/>}
        {current==="alertes"&&<Alerts key={maj} {...shared}/>}
        {current==="rapports"&&<Reports key={maj} {...shared}/>}
        {current==="parametres"&&<StockSettings {...shared}/>}
        {current==="acces"&&user?.role==="admin"&&<React.Suspense fallback={null}><AccessPanel api={api} base="/api/stock/acces" moduleName="Stock" withRights={false}
          intro="Seuls les administrateurs et les personnes de cette liste voient le module Stock. Les autres ne l'ont plus dans le menu mais demandent toujours des pièces dans la saisie de panne et les PM. Seuls les administrateurs modifient cette liste."/></React.Suspense>}
      </main>
    </div>
    {detail&&<PartDetail {...shared} id={detail} onClose={()=>setDetail(null)} onLocate={locate} onRequest={p=>{setReqPreset({nouvelle:true,piece_id:p.id});setReqKey(k=>k+1);pick("bons");}}/>}
    {moving&&<MovementForm api={api} ctx={ctx} pieces={pieces} initial={moving} onClose={()=>setMoving(null)} onDone={m=>{setMoving(null);setMsg({ok:m});loadPieces();}}/>}
  </div>;
}

// ---------- Stock par magasin ----------
function Balances({api,ctx,openPiece,pieces}){
  const [rows,setRows]=useState([]),[mag,setMag]=useState(""),[q,setQ]=useState(""),[only,setOnly]=useState(""),[loading,setLoading]=useState(true),[moving,setMoving]=useState(null),[msg,setMsg]=useState(null);
  const load=()=>{setLoading(true);api("/api/stock/soldes"+(mag?"?magasin="+mag:"")).then(setRows).catch(e=>setMsg({err:e.message})).finally(()=>setLoading(false));};
  useEffect(load,[mag]);useMouvement(load);
  const magName=id=>ctx.magasins.find(m=>m.id===id)?.code||"?";
  const empName=(magId,id)=>ctx.magasins.find(m=>m.id===magId)?.emplacements.find(e=>e.id===id)?.code||"?";
  const list=rows.filter(r=>matches(q,r.reference,r.designation,r.categorie,magName(r.magasin_id))&&(only!=="dispo"||r.disponible>0)&&(only!=="vide"||r.disponible<=0))
    .sort((a,b)=>a.reference.localeCompare(b.reference)||magName(a.magasin_id).localeCompare(magName(b.magasin_id)));
  const lim=useRowLimit(list);
  return <section className="stk-panel">
    <div className="stk-toolbar">
      <div className="stk-search"><Search/><input placeholder="Référence, désignation, catégorie…" value={q} onChange={e=>setQ(e.target.value)}/></div>
      <MagasinSelect magasins={ctx.magasins} only={ctx.admin?undefined:ctx.mes_magasins} value={mag} onChange={setMag} placeholder="Tous les magasins"/>
      <select value={only} onChange={e=>setOnly(e.target.value)}><option value="">Toutes les lignes</option><option value="dispo">Disponible</option><option value="vide">Sans disponible</option></select>
      <ExcelTools api={api} sheet="stock" canImport={ctx.droits.stock_mouvements.create} onImported={load}/>
      {ctx.droits.stock_mouvements.create&&<button className="primary" type="button" onClick={()=>setMoving({type:"SORTIE"})}><Plus/> Mouvement de matériel</button>}
    </div>
    <Notice message={msg} onClose={()=>setMsg(null)}/>
    <div className="stk-kpiRow"><div><span>Disponible</span><strong>{fmt(list.reduce((a,r)=>a+Number(r.disponible||0),0))}</strong></div><div><span>Lignes</span><strong>{list.length}</strong></div></div>
    {loading?<div className="stk-empty">Chargement du stock…</div>:!list.length?<div className="stk-empty"><Boxes/>{rows.length?"Aucune ligne pour ces filtres.":ctx.magasins.length?"Aucun stock enregistré. Utilisez « Mouvement » puis « Stock initial ».":"Créez d'abord un magasin dans l'onglet Magasins."}</div>:
    <><RowLimitBar state={lim} unit="ligne(s)"/><div className={"tableWrap stk-table stk-stackMobile"+(lim.expanded?" rl-scroll":"")}><table><thead><tr><th>Référence</th><th>Désignation</th><th>Magasin</th><th>Emplacements</th><th className="num">Disponible</th><th>Criticité</th><th/></tr></thead>
      <tbody>{lim.visible.map(r=><tr key={r.piece_id+":"+r.magasin_id} className={r.disponible<=0?"stk-rowOut":r.disponible<r.stock_min?"stk-rowLow":""}>
        <td className="sm-head"><button type="button" className="stk-link" onClick={()=>openPiece(r.piece_id)}>{r.reference}</button></td><td className="sm-head2">{r.designation}<small>{r.categorie}</small></td><td data-label="Magasin">{magName(r.magasin_id)}</td>
        <td data-label="Emplacements" className={r.emplacements.length?"":"sm-hide"}>{r.emplacements.map(e=><span className="stk-chip" key={e.emplacement_id}><MapPin/>{empName(r.magasin_id,e.emplacement_id)} · {fmt(e.qte)}</span>)}</td>
        <td className="num strong" data-label="Disponible">{fmt(r.disponible)} <small>{r.unite}</small></td><td data-label="Criticité"><span className={"stk-crit c-"+(r.criticite||"Moyenne")}>{critLabel(r.criticite)}</span></td>
        <td className="sm-actions">{ctx.droits.stock_mouvements.create&&ctx.mes_magasins.includes(r.magasin_id)&&<button type="button" className="stk-mini" onClick={()=>setMoving({type:"SORTIE",piece_id:r.piece_id,magasin_id:r.magasin_id})}>Mouvement</button>}</td>
      </tr>)}</tbody></table></div></>}
    {moving&&<MovementForm api={api} ctx={ctx} pieces={pieces} initial={moving} onClose={()=>setMoving(null)} onDone={m=>{setMoving(null);setMsg({ok:m});load();}}/>}
  </section>;
}

// Mouvement de matériel (demande de Merouane, 22 déc) : sortie, retour, ajustement du stock d'ouverture. Les réceptions passent par « Nouvelle réception ».
const MANUAL=[["SORTIE","Sortie"],["RETOUR","Retour"],["AJUSTEMENT","Ajustement du stock d'ouverture"]];
export function MovementForm({api,ctx,pieces,initial,onClose,onDone}){
  const [d,setD]=useState({type:"SORTIE",sens:"+",quantite:"",motif:"",emplacement_id:"",machine_tag:"",...initial,type:MANUAL.some(t=>t[0]===initial?.type)?initial.type:"SORTIE"}),[busy,setBusy]=useState(false),[err,setErr]=useState("");
  const [cle]=useState(()=>crypto.randomUUID?crypto.randomUUID():String(Date.now()));
  const mags=ctx.magasins.filter(m=>ctx.mes_magasins.includes(m.id));
  const emps=ctx.magasins.find(m=>String(m.id)===String(d.magasin_id))?.emplacements.filter(e=>e.actif!==false)||[];
  const types=MANUAL.filter(([t])=>t!=="AJUSTEMENT"||ctx.droits.stock_inventaire.edit);
  // Retour : lié à un bon de sortie, sauf choix « Sans bon de sortie ».
  const [bon,setBon]=useState(null),[qtes,setQtes]=useState({}),[libre,setLibre]=useState(false),[fait,setFait]=useState(null);
  const surBon=d.type==="RETOUR"&&!libre;
  const submit=async()=>{setErr("");
    if(surBon){
      if(!bon)return setErr("Choisissez le bon de sortie.");
      setBusy(true);
      try{setFait(await api("/api/stock/bons/"+bon.id+"/retour",{method:"POST",body:JSON.stringify({cle,motif:d.motif,emplacement_id:d.emplacement_id,lignes:Object.entries(qtes).map(([id,q])=>({id:Number(id),quantite:Number(q)||0}))})}));annoncerMouvement();}
      catch(e){setErr(e.message);}finally{setBusy(false);}
      return;
    }
    setBusy(true);
    try{await api("/api/stock/mouvements",{method:"POST",body:JSON.stringify({...d,cle})});annoncerMouvement();
      onDone((types.find(t=>t[0]===d.type)?.[1]||"Mouvement")+" enregistré(e).");}catch(e){setErr(e.message);}finally{setBusy(false);}};
  const fini=()=>onDone("Retour enregistré : bon "+fait.numero+" mis à jour.");
  if(fait)return <BonDetail api={api} bon={fait} notice="Retour enregistré. Le bon de sortie est à jour, vous pouvez l'imprimer." onClose={fini} onDone={fini}/>;
  const empsBon=bon&&ctx.magasins.find(m=>m.id===Number(bon.magasin_id))?.emplacements.filter(e=>e.actif!==false)||[];
  return <Modal title="Mouvement de matériel" onClose={onClose} onSubmit={submit} busy={busy} submitLabel={surBon?"Valider le retour":"Enregistrer"} wide={surBon} footer={surBon&&!bon?<button type="button" onClick={onClose}>Annuler</button>:null}>
    {err&&<Notice message={{err}}/>}
    {!mags.length&&<Notice message={{err:"Aucun magasin n'est affecté à vos unités."}}/>}
    <div className="stk-form">
      <Field label="Mouvement"><select value={d.type} onChange={e=>setD({...d,type:e.target.value})}>{types.map(([v,l])=>v==="RETOUR"?<option key={v} value={v} data-i18n-skip="">{document.documentElement.lang==="en"?"Return":l}</option>:<option key={v} value={v}>{l}</option>)}</select></Field>
      {d.type==="AJUSTEMENT"&&<Field label="Sens"><select value={d.sens} onChange={e=>setD({...d,sens:e.target.value})}><option value="+">Augmenter (+)</option><option value="-">Diminuer (−)</option></select></Field>}
      {d.type==="RETOUR"&&<OrigineRetour libre={libre} onChange={v=>{setLibre(v);setErr("");}}/>}
      {surBon&&<RetourBon api={api} pieceId={initial?.piece_id} bon={bon} qtes={qtes} onQtes={setQtes} onBon={b=>{setBon(b);setQtes({});setErr("");setD(x=>({...x,emplacement_id:""}));}}/>}
      {surBon&&bon&&empsBon.length>0&&<Field label="Emplacement"><select value={d.emplacement_id} onChange={e=>setD({...d,emplacement_id:e.target.value})}><option value="">Sans emplacement</option>{empsBon.map(e=><option key={e.id} value={e.id}>{e.code}{e.nom?" — "+e.nom:""}</option>)}</select></Field>}
      {!surBon&&<>
      <Field label="Pièce" full><PieceSelect pieces={pieces} value={d.piece_id} onChange={v=>setD({...d,piece_id:v})} required/></Field>
      <Field label="Magasin"><MagasinSelect magasins={mags} value={d.magasin_id} onChange={v=>setD({...d,magasin_id:v,emplacement_id:""})} required/></Field>
      <Field label="Emplacement"><select value={d.emplacement_id} onChange={e=>setD({...d,emplacement_id:e.target.value})}><option value="">{["INITIAL","ENTREE","RETOUR"].includes(d.type)||d.sens==="+"?"Sans emplacement":"Automatique"}</option>{emps.map(e=><option key={e.id} value={e.id}>{e.code}{e.nom?" — "+e.nom:""}</option>)}</select></Field>
      <Field label={d.type==="SORTIE"?"Quantité sortie":d.type==="RETOUR"?"Quantité retournée":"Quantité"}><input type="number" {...champQuantite(pieces.find(p=>String(p.id)===String(d.piece_id))?.unite)} value={d.quantite} onChange={e=>setD({...d,quantite:e.target.value})} required/></Field>
      <Field label="Machine concernée" hint="Facultatif : sert à l'historique de consommation par équipement."><input list="stk-machines" value={d.machine_tag} onChange={e=>setD({...d,machine_tag:e.target.value})} placeholder="TAG machine"/>
        <datalist id="stk-machines">{ctx.machines.map(m=><option key={m.tag} value={m.tag}>{m.designation}</option>)}</datalist></Field>
      </>}
      {(!surBon||bon)&&<>
      <Field label={"Motif"+(["SORTIE","RETOUR","AJUSTEMENT"].includes(d.type)?" (obligatoire)":"")} full><input value={d.motif} onChange={e=>setD({...d,motif:e.target.value})} maxLength={300} required={["SORTIE","RETOUR","AJUSTEMENT"].includes(d.type)}/></Field>
      {d.type==="RETOUR"&&<MotifsRetour onPick={m=>setD({...d,motif:m})}/>}</>}
    </div>
  </Modal>;
}

// ---------- Historique des mouvements ----------
function Movements({api,ctx,pieces,openPiece}){
  const [rows,setRows]=useState([]),[f,setF]=useState({type:"",magasin:"",piece:"",du:"",au:"",machine:""}),[q,setQ]=useState(""),[loading,setLoading]=useState(true),[err,setErr]=useState("");
  const load=()=>{setLoading(true);const p=new URLSearchParams(Object.entries(f).filter(([,v])=>v));api("/api/stock/mouvements?"+p).then(setRows).catch(e=>setErr(e.message)).finally(()=>setLoading(false));};
  useEffect(load,[f]);useMouvement(load);
  const pm=useMemo(()=>new Map(pieces.map(p=>[p.id,p])),[pieces]);
  const list=rows.filter(r=>matches(q,r.reference,pm.get(r.piece_id)?.reference,pm.get(r.piece_id)?.designation,r.machine_tag,r.wo,r.utilisateur_nom,r.motif));
  const lim=useRowLimit(list);
  return <section className="stk-panel">
    <div className="stk-toolbar wrap">
      <div className="stk-search"><Search/><input placeholder="Pièce, machine, WO, utilisateur…" value={q} onChange={e=>setQ(e.target.value)}/></div>
      <select value={f.type} onChange={e=>setF({...f,type:e.target.value})}><option value="">Tous les types</option>{Object.entries(ctx.types).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
      <MagasinSelect magasins={ctx.magasins} only={ctx.admin?undefined:ctx.mes_magasins} value={f.magasin} onChange={v=>setF({...f,magasin:v})} placeholder="Tous les magasins"/>
      <input type="date" value={f.du} onChange={e=>setF({...f,du:e.target.value})} aria-label="Du"/><input type="date" value={f.au} onChange={e=>setF({...f,au:e.target.value})} aria-label="Au"/>
      <button type="button" className="stk-ghost" onClick={()=>{setF({type:"",magasin:"",piece:"",du:"",au:"",machine:""});setQ("");}}><RotateCcw/> Effacer</button>
      <ExcelTools api={api} sheet="mouvements" exportOnly/>
    </div>
    <Notice message={err?{err}:null}/>
    {loading?<div className="stk-empty">Chargement…</div>:!list.length?<div className="stk-empty"><History/>Aucun mouvement.</div>:
    <><RowLimitBar state={lim} unit="mouvement(s)"/><div className={"tableWrap stk-table"+(lim.expanded?" rl-scroll":"")}><table><thead><tr><th>Date</th><th>Type</th><th>Pièce</th><th>Magasin</th><th className="num">Quantité</th><th className="num">Solde après</th><th>Lien</th><th>Utilisateur</th><th>Motif</th></tr></thead>
      <tbody>{lim.visible.map(r=>{const p=pm.get(r.piece_id);const res=r.type==="RESERVATION"||r.type==="LIBERATION";const q=res?r.variation_reservee:r.quantite;
        return <tr key={r.id}><td className="nowrap">{dateTime(r.cree_le)}<small>{r.reference}</small></td><td><span className={"stk-type t-"+r.type}>{ctx.types[r.type]}</span>{r.mode_achat&&<small>{modeLabel(r.mode_achat,p?.origine)}</small>}</td>
        <td><button type="button" className="stk-link" onClick={()=>openPiece(r.piece_id)}>{p?.reference||r.piece_id}</button><small>{p?.designation}</small></td>
        <td>{ctx.magasins.find(m=>m.id===r.magasin_id)?.code}</td><td className={"num strong "+(q>0?"pos":q<0?"neg":"")}>{q>0?"+":""}{fmt(q)}{res&&<small>réservé</small>}</td><td className="num">{fmt(r.solde_apres)}</td>
        <td>{[r.machine_tag,r.wo&&"WO "+r.wo,r.pm_programmee_id&&"PM "+r.pm_programmee_id].filter(Boolean).join(" · ")}</td><td>{r.utilisateur_nom}</td><td>{r.motif}</td></tr>;})}</tbody></table></div></>}
  </section>;
}

// ---------- Magasins (création libre, affectation multiple aux unités) ----------
function Warehouses({api,ctx,reloadCtx,go}){
  const [edit,setEdit]=useState(null),[place,setPlace]=useState(null),[msg,setMsg]=useState(null),[q,setQ]=useState("");
  const list=ctx.magasins.filter(m=>(ctx.admin||ctx.mes_magasins.includes(m.id))&&matches(q,m.code,m.nom,m.localisation,m.responsable_nom,(m.responsables||[]).concat(m.magasiniers||[]).map(p=>p.nom).join(" "),m.unites.join(" ")));
  return <section className="stk-panel">
    <div className="stk-toolbar"><div className="stk-search"><Search/><input placeholder="Code, nom, unité…" value={q} onChange={e=>setQ(e.target.value)}/></div>
      <ExcelTools api={api} sheet="magasins" canImport={ctx.droits.stock_magasins.create} onImported={reloadCtx}/>
      {ctx.droits.stock_magasins.create&&<button className="primary" type="button" onClick={()=>setEdit({statut:"Actif",unites:[]})}><Plus/> Nouveau magasin</button>}</div>
    <Notice message={msg} onClose={()=>setMsg(null)}/>
    {!list.length?<div className="stk-empty"><Warehouse/>Aucun magasin. Les magasins sont créés librement par un utilisateur autorisé ; aucun n'est créé automatiquement.</div>:
    <div className="stk-cards">{list.map(m=><article key={m.id} className={"stk-card"+(m.statut==="Inactif"?" off":"")}>
      <header><span className="stk-code">{m.code}</span><Badge value={m.statut}/>{ctx.mes_magasins.includes(m.id)&&<span className="stk-badge info">Mes unités</span>}</header>
      <h3>{m.nom}</h3>{m.description&&<p>{m.description}</p>}
      <dl><dt>Localisation</dt><dd>{m.localisation||"—"}</dd><dt>Responsables</dt><dd>{(m.responsables||[]).length?m.responsables.map(p=><span key={p.id} className="stk-chip">{p.nom||"—"}</span>):(m.responsable_nom||"—")}</dd>
        <dt>Magasiniers</dt><dd>{(m.magasiniers||[]).length?m.magasiniers.map(p=><span key={p.id} className="stk-chip">{p.nom||"—"}</span>):"—"}</dd>
        <dt>Unités</dt><dd>{m.unites.length?m.unites.map(u=><span key={u} className="stk-chip">{u}</span>):"Aucune unité affectée"}</dd>
        <dt>Emplacements</dt><dd>{m.emplacements.length?m.emplacements.map(e=><span key={e.id} className={"stk-chip"+(e.actif===false?" off":"")}>{e.code}</span>):"—"}</dd></dl>
      <footer>{ctx.droits.stock_magasins.edit&&<button type="button" className="stk-mini" onClick={()=>setEdit(m)}><Pencil/> Modifier</button>}
        {ctx.droits.stock_magasins.create&&<button type="button" className="stk-mini" onClick={()=>setPlace(m)}><MapPin/> Emplacement</button>}
        {go&&<button type="button" className="stk-mini" onClick={()=>go("emplacements",m.id)}><MapIcon/> Plan</button>}</footer>
    </article>)}</div>}
    {edit&&<WarehouseForm api={api} ctx={ctx} initial={edit} onClose={()=>setEdit(null)} onDone={t=>{setEdit(null);setMsg({ok:t});reloadCtx();}}/>}
    {place&&<LocationForm api={api} magasin={place} onClose={()=>setPlace(null)} onDone={t=>{setPlace(null);setMsg({ok:t});reloadCtx();}}/>}
  </section>;
}
function WarehouseForm({api,ctx,initial,onClose,onDone}){
  const [d,setD]=useState({...initial,unites:[...(initial.unites||[])],
    responsables:initial.responsables?[...initial.responsables]:initial.responsable_id?[{id:initial.responsable_id,nom:initial.responsable_nom||""}]:[],
    magasiniers:[...(initial.magasiniers||[])]}),[busy,setBusy]=useState(false),[err,setErr]=useState(""),[people,setPeople]=useState([]);
  useEffect(()=>{api("/api/stock/magasins-personnes").then(r=>setPeople(Array.isArray(r)?r:[])).catch(()=>{});},[]);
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
      <Field label="Statut"><select value={d.statut} onChange={e=>setD({...d,statut:e.target.value})}><option value="Actif">Actif</option><option value="Inactif">Inactif</option></select></Field>
      <div className="stk-field full"><span>Responsables du magasin</span><small>Ils approuvent les demandes de pièces de ce magasin. Le premier de la liste est le responsable principal.</small>
        <PeoplePicker people={people} value={d.responsables} onChange={v=>setD(x=>({...x,responsables:v}))} label="Responsables du magasin" emptyLabel="Aucun responsable"/></div>
      <div className="stk-field full"><span>Magasiniers</span><small>Ils ont accès au module Stock et valident la sortie des pièces une fois la demande approuvée.</small>
        <PeoplePicker people={people} value={d.magasiniers} onChange={v=>setD(x=>({...x,magasiniers:v}))} label="Magasiniers" emptyLabel="Aucun magasinier"/></div>
      <Field label="Description" full><textarea rows={2} value={d.description||""} onChange={e=>setD({...d,description:e.target.value})}/></Field>
      <div className="stk-field full"><span>Unités affectées</span><small>Un magasin peut servir plusieurs unités, et une unité peut avoir plusieurs magasins. L'affectation donne l'accès aux opérations.</small>
        <UnitPicker units={ctx.unites} value={d.unites} onChange={v=>setD(x=>({...x,unites:v}))} emptyLabel="Aucune unité affectée"/></div>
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
