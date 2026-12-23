// Catalogue des pièces de rechange, fiche pièce (stock, compatibilité machines, historique, QR).
import React,{useEffect,useMemo,useRef,useState} from "react";
import {Search,Plus,Package,Pencil,QrCode,Printer,Download,Trash2,Link2,Wrench,MapPin,Users,ClipboardList,LayoutGrid,List,ChevronLeft,ChevronRight,ChevronsLeft,ChevronsRight,Check,PackagePlus} from "lucide-react";
import {localisationName} from "../locationModel.js";
import {UnitPicker} from "./UnitPicker.jsx";
import {fmt,money,dateTime,matches,Modal,Badge,Notice,Field,ExcelTools,critLabel,CritOptions,CritPicker} from "./stockShared.jsx";
import {DocumentsField,DocumentChips,uploadDocuments,abandonDocuments} from "./PartDocuments.jsx";
import {partQrDataUrl,partUrl} from "../qr/qrModel.js";
import {printQrLabels,LABEL_SIZES,sizeHint} from "../qr/qrLabels.js";
import "../qr/qr.css";
import {PER_PAGE,pageSlice} from "./stockPaging.js";

const status=p=>Number(p.disponible)<=0?["Rupture","bad"]:Number(p.stock_min)>0&&p.disponible<p.stock_min?["Sous le minimum","warn"]:["Disponible","ok"];
const unitName=u=>u?(localisationName(u)||u):"";
const unitsOf=p=>Array.isArray(p.unites_affectees)&&p.unites_affectees.length?p.unites_affectees:p.unite_affectee?[p.unite_affectee]:[];
// Libellé d'affectation : unité et magasin / emplacement dédiés.
export function placeLabel(p,ctx){
  const m=ctx.magasins.find(x=>x.id===Number(p.magasin_id)),e=m?.emplacements.find(x=>x.id===Number(p.emplacement_id));
  return [m?.code,e?.code].filter(Boolean).join(" · ");
}

// Cache des QR des pièces (calculés une fois par référence).
const qrCache=new Map();
function usePartQrs(refs){
  const [,tick]=useState(0);
  useEffect(()=>{let alive=true;const todo=refs.filter(r=>!qrCache.has(r)).slice(0,300);
    if(!todo.length)return;
    Promise.all(todo.map(r=>partQrDataUrl(r).then(u=>qrCache.set(r,u)).catch(()=>{}))).then(()=>alive&&tick(x=>x+1));
    return ()=>{alive=false;};},[refs.join("|")]);
  return r=>qrCache.get(r);
}
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
// Étiquettes QR des pièces : cadre avec référence et nom, sans logo (planche A4 dans une fenêtre dédiée).
export function printPartLabels(list,ctx,size="small",options={}){
  return printQrLabels({kind:"piece",title:"Étiquettes QR pièces",size,...options,
    items:list.map(p=>({code:p.reference,name:p.designation,meta:[p.categorie,placeLabel(p,ctx)].filter(Boolean).join(" · ")})),
    qrFor:it=>qrCache.get(it.code)||partQrDataUrl(it.code)});
}
const TONE={Rupture:"bad","Sous le minimum":"warn",Disponible:"ok"};
function Pager({info,total,onPage}){
  if(total<=0)return null;
  return <div className="stk-pager" role="group" aria-label="Pages du catalogue">
    <span className="stk-pagerInfo">{info.from}–{info.to} sur {total}</span>
    <div className="stk-pagerBtns">
      <button type="button" className="stk-icon" disabled={info.page<=1} onClick={()=>onPage(1)} aria-label="Première page" title="Première page"><ChevronsLeft/></button>
      <button type="button" className="stk-icon" disabled={info.page<=1} onClick={()=>onPage(info.page-1)} aria-label="Page précédente" title="Page précédente"><ChevronLeft/></button>
      <span className="stk-pagerNum">Page <b>{info.page}</b> / {info.pages}</span>
      <button type="button" className="stk-icon" disabled={info.page>=info.pages} onClick={()=>onPage(info.page+1)} aria-label="Page suivante" title="Page suivante"><ChevronRight/></button>
      <button type="button" className="stk-icon" disabled={info.page>=info.pages} onClick={()=>onPage(info.pages)} aria-label="Dernière page" title="Dernière page"><ChevronsRight/></button>
    </div>
  </div>;
}

export function PartsCatalogue({api,ctx,pieces,reloadPieces,openPiece}){
  const [q,setQ]=useState(""),[cat,setCat]=useState(""),[crit,setCrit]=useState(""),[etat,setEtat]=useState(""),[actifs,setActifs]=useState("1"),[unit,setUnit]=useState(""),[mag,setMag]=useState(""),[orig,setOrig]=useState(""),[edit,setEdit]=useState(null),[msg,setMsg]=useState(null);
  const [view,setView]=useState(()=>localStorage.getItem("stk_parts_view")==="liste"?"liste":"cartes"),[page,setPage]=useState(1);
  const [sel,setSel]=useState(()=>new Set()),[size,setSize]=useState(()=>localStorage.getItem("qr_piece_size")||"small"),[copies,setCopies]=useState(1),[busy,setBusy]=useState(false),[grouped,setGrouped]=useState(()=>localStorage.getItem("stk_cat_group")!=="0");
  const units=[...new Set(pieces.flatMap(unitsOf))].sort();
  const topOf=p=>{const c=ctx.categories.find(x=>x.id===p.categorie_id);return c?.parent_id?ctx.categories.find(x=>x.id===c.parent_id):c;};
  const list=pieces.filter(p=>matches(q,p.reference,p.designation,p.fabricant,p.ref_fabricant,p.numero_ca,p.code_article,p.modele,p.sous_categorie,p.fournisseur,p.pays_origine,p.machines.join(" "))&&(!cat||String(p.categorie_id)===cat||String(ctx.categories.find(c=>c.id===p.categorie_id)?.parent_id)===cat)&&(!crit||p.criticite===crit)
    &&(!etat||status(p)[0]===etat)&&(actifs!=="1"||p.actif!==false)&&(!unit||(unit==="-"?!unitsOf(p).length:unitsOf(p).includes(unit)))&&(!mag||String(p.magasin_id)===mag)&&(!orig||(orig==="-"?!p.origine:p.origine===orig))).sort((a,b)=>a.reference.localeCompare(b.reference));
  // Regroupement : tri par catégorie puis référence, pour que chaque page garde ses catégories ensemble.
  const catKey=p=>topOf(p)?.nom||"Sans catégorie";
  const ordered=useMemo(()=>grouped?[...list].sort((a,b)=>{const x=catKey(a),y=catKey(b);
    return x===y?0:x==="Sans catégorie"?1:y==="Sans catégorie"?-1:x.localeCompare(y);}):list,[list,grouped]);
  useEffect(()=>{setPage(1);},[q,cat,crit,etat,actifs,unit,mag,orig,grouped,view]);
  const info=pageSlice(ordered,page,PER_PAGE[view]),shown=info.items;
  const goPage=n=>{setPage(n);document.querySelector(".stk-partsTop")?.scrollIntoView({block:"start",behavior:"smooth"});};
  const qr=usePartQrs(view==="cartes"?shown.map(p=>p.reference):[]);
  const groups=useMemo(()=>{if(!grouped)return [["",null,shown]];const m=new Map();
    for(const p of shown){const k=catKey(p);if(!m.has(k))m.set(k,[]);m.get(k).push(p);}
    return [...m].map(([k,v])=>[k,k,v]);},[shown,grouped]);
  const pickView=v=>{setView(v);localStorage.setItem("stk_parts_view",v);};
  const toggle=id=>setSel(s=>{const n=new Set(s);n.has(id)?n.delete(id):n.add(id);return n;});
  const setMany=(items,on)=>setSel(s=>{const n=new Set(s);for(const p of items)on?n.add(p.id):n.delete(p.id);return n;});
  const chosen=pieces.filter(p=>sel.has(p.id)).sort((a,b)=>a.reference.localeCompare(b.reference));
  const print=async()=>{setBusy(true);try{await printPartLabels(chosen,ctx,size,{copies});}finally{setBusy(false);}};
  const pickCategory=id=>{if(!id)return;const items=pieces.filter(p=>(p.actif!==false)&&(String(p.categorie_id)===id||String(ctx.categories.find(c=>c.id===p.categorie_id)?.parent_id)===id));setMany(items,true);
    setMsg({ok:items.length+" pièce(s) de « "+(ctx.categories.find(c=>String(c.id)===id)?.nom||"")+" » ajoutée(s) à la sélection."});};
  const removeParts=async tout=>{
    const n=tout?pieces.length:sel.size;
    if(tout){if(window.prompt("Supprimer définitivement les "+n+" pièces du catalogue, avec leur stock et leurs mouvements ?\nTapez SUPPRIMER pour confirmer.")!=="SUPPRIMER")return;}
    else if(!window.confirm("Supprimer définitivement "+n+" pièce(s), avec leur stock et leurs mouvements ?"))return;
    setBusy(true);
    try{const out=await api("/api/stock/pieces/supprimer",{method:"POST",body:JSON.stringify(tout?{tout:true}:{ids:[...sel]})});
      setSel(new Set());setMsg(out.avertissement?{err:out.avertissement}:{ok:out.supprimees+" pièce(s) supprimée(s)."});reloadPieces();}
    catch(e){setMsg({err:e.message});}finally{setBusy(false);}
  };
  const allOn=list.length>0&&list.every(p=>sel.has(p.id));
  const [qrOpen,setQrOpen]=useState(()=>typeof window!=="undefined"&&window.innerWidth>760);
  return <section className="stk-panel stk-partsTop">
    <div className="stk-catBar">
    <div className="stk-catTop">
      <div className="stk-search"><Search/><input placeholder="Référence, désignation, fabricant, machine…" value={q} onChange={e=>setQ(e.target.value)}/></div>
      <div className="stk-viewSwitch" role="group" aria-label="Affichage">
        <button type="button" className={view==="cartes"?"active":""} aria-pressed={view==="cartes"} onClick={()=>pickView("cartes")} title="Cartes (10 par page)"><LayoutGrid/> Cartes</button>
        <button type="button" className={view==="liste"?"active":""} aria-pressed={view==="liste"} onClick={()=>pickView("liste")} title="Liste (20 par page)"><List/> Liste</button>
      </div>
      <ExcelTools api={api} sheet="pieces" canImport={ctx.droits.stock.edit} onImported={reloadPieces}/>
      {ctx.droits.stock.edit&&<button className="primary" type="button" onClick={()=>setEdit({criticite:"Moyenne",unite:"Pièce",actif:true,machines:[],stock_min:0,qte_initiale:"",unites_affectees:!ctx.admin&&ctx.unites.length===1?[ctx.unites[0]]:[],magasin_id:ctx.mes_magasins.length===1?ctx.mes_magasins[0]:""})}><Plus/> Nouvelle réception</button>}
    </div>
    {ctx.admin&&<div className="stk-delBar">
      <button type="button" className="stk-dangerBtn" disabled={!sel.size||busy} onClick={()=>removeParts(false)}><Trash2/> Supprimer la sélection{sel.size?" ("+sel.size+")":""}</button>
      <button type="button" className="stk-dangerBtn ghost" disabled={!pieces.length||busy} onClick={()=>removeParts(true)}><Trash2/> Supprimer toutes les pièces</button>
      <small>Cochez les pièces sur les cartes ou dans la liste. Suppression définitive, avec leur stock et leurs mouvements.</small>
    </div>}
    <div className="stk-catFilters">
      <select value={cat} onChange={e=>setCat(e.target.value)}><option value="">Toutes catégories</option>{ctx.categories.filter(c=>!c.parent_id).map(c=><React.Fragment key={c.id}><option value={c.id}>{c.nom}</option>
        {ctx.categories.filter(x=>Number(x.parent_id)===c.id).map(x=><option key={x.id} value={x.id}>   └ {x.nom}</option>)}</React.Fragment>)}</select>
      <select value={crit} onChange={e=>setCrit(e.target.value)}><option value="">Toute criticité</option><CritOptions/></select>
      <select value={etat} onChange={e=>setEtat(e.target.value)}><option value="">Tous les états</option><option>Disponible</option><option>Sous le minimum</option><option>Rupture</option></select>
      <select value={unit} onChange={e=>setUnit(e.target.value)} aria-label="Unité"><option value="">Toutes unités</option><option value="-">Pièces communes</option>{units.map(u=><option key={u} value={u}>{unitName(u)}</option>)}</select>
      <select value={mag} onChange={e=>setMag(e.target.value)} aria-label="Magasin"><option value="">Tous magasins</option>{ctx.magasins.filter(m=>ctx.admin||ctx.mes_magasins.includes(m.id)).map(m=><option key={m.id} value={m.id}>{m.code}</option>)}</select>
      <select value={orig} onChange={e=>setOrig(e.target.value)} aria-label="Origine"><option value="">Locales et importées</option><option value="Locale">Locales</option><option value="Importée">Importées</option><option value="-">Origine non précisée</option></select>
      <select value={actifs} onChange={e=>setActifs(e.target.value)}><option value="1">Actives</option><option value="">Toutes</option></select>
    </div>
    </div>
    <details className="stk-qrWrap" open={qrOpen||sel.size>0} onToggle={e=>setQrOpen(e.currentTarget.open)}>
    <summary><QrCode/> Étiquettes QR{sel.size>0&&<b>{sel.size}</b>}<small>Sélectionner des pièces et imprimer leurs étiquettes</small></summary>
    <div className={"stk-qrBar"+(sel.size?" active":"")}>
      <label className="stk-qrAll"><input type="checkbox" checked={allOn} onChange={e=>setMany(list,e.target.checked)}/> Tout le filtre ({list.length})</label>
      <select value="" onChange={e=>pickCategory(e.target.value)} aria-label="Sélectionner une catégorie"><option value="">+ Sélectionner une catégorie…</option>
        {ctx.categories.filter(c=>!c.parent_id&&c.actif!==false).map(c=><React.Fragment key={c.id}><option value={c.id}>{c.nom}</option>
          {ctx.categories.filter(x=>Number(x.parent_id)===c.id&&x.actif!==false).map(x=><option key={x.id} value={x.id}>   └ {x.nom}</option>)}</React.Fragment>)}</select>
      <span className="stk-qrCount"><QrCode/><b>{sel.size}</b> pièce(s) sélectionnée(s)</span>
      {sel.size>0&&<button type="button" className="stk-mini" onClick={()=>setSel(new Set())}>Vider</button>}
      <label className="stk-qrGroup"><input type="checkbox" checked={grouped} onChange={e=>{setGrouped(e.target.checked);localStorage.setItem("stk_cat_group",e.target.checked?"1":"0");}}/> Regrouper par catégorie</label>
      <select value={size} onChange={e=>{setSize(e.target.value);localStorage.setItem("qr_piece_size",e.target.value);}} aria-label="Taille des étiquettes">{Object.entries(LABEL_SIZES).map(([k,l])=><option key={k} value={k}>{l.label} ({sizeHint(k,"piece")})</option>)}</select>
      <label className="stk-qrCopies" title="Exemplaires par pièce">× <input type="number" min="1" max="20" value={copies} onChange={e=>setCopies(e.target.value)} aria-label="Exemplaires par pièce"/></label>
      <button type="button" className="primary" disabled={!sel.size||busy} onClick={print}><Printer/> {busy?"Préparation…":"Imprimer les QR"}</button>
    </div>
    </details>
    <Notice message={msg} onClose={()=>setMsg(null)}/>
    {!list.length?<div className="stk-empty"><Package/>{pieces.length?"Aucune pièce pour ces filtres.":"Le catalogue est vide. Ajoutez la première pièce."}</div>:<>
    <Pager info={info} total={list.length} onPage={goPage}/>
    {groups.map(([key,label,items])=>{const gOn=items.every(p=>sel.has(p.id));return <div key={key||"all"} className="stk-partSection">
      {label!=null&&<div className="stk-partSectionHead"><h3>{label}</h3><span>{items.length} pièce(s) sur cette page</span>
        <button type="button" className="stk-mini" onClick={()=>setMany(items,!gOn)}><QrCode/> {gOn?"Désélectionner":"Sélectionner"} ces pièces</button></div>}
      {view==="cartes"?<div className="stk-partGrid">{items.map(p=><PartCard key={p.id} p={p} ctx={ctx} qr={qr(p.reference)} selected={sel.has(p.id)} onToggle={()=>toggle(p.id)} onOpen={()=>openPiece(p.id)}/>)}</div>
        :<PartTable items={items} ctx={ctx} sel={sel} toggle={toggle} setMany={setMany} openPiece={openPiece}/>}
    </div>;})}
    <Pager info={info} total={list.length} onPage={goPage}/></>}
    {edit&&<PartForm api={api} ctx={ctx} initial={edit} onClose={()=>setEdit(null)} onDone={t=>{setEdit(null);setMsg(t);reloadPieces();}}/>}
  </section>;
}

function PartTable({items,ctx,sel,toggle,setMany,openPiece}){
  const allOn=items.length>0&&items.every(p=>sel.has(p.id));
  return <div className="tableWrap stk-table stk-partTable"><table><thead><tr>
    <th className="stk-colCheck"><input type="checkbox" checked={allOn} onChange={e=>setMany(items,e.target.checked)} aria-label="Sélectionner les pièces de la page"/></th>
    <th>Référence</th><th>Désignation</th><th>Catégorie</th><th>Réf. fabricant</th><th>Magasin</th><th className="num">Disponible</th><th className="num">Min</th><th>État</th><th>Criticité</th></tr></thead>
    <tbody>{items.map(p=>{const [s]=status(p),tone=TONE[s]||"ok";return <tr key={p.id} className={"stk-rowLink"+(p.actif===false?" off":"")} onClick={()=>openPiece(p.id)}>
      <td className="stk-colCheck" onClick={e=>e.stopPropagation()}><input type="checkbox" checked={sel.has(p.id)} onChange={()=>toggle(p.id)} aria-label={"Sélectionner "+p.reference}/></td>
      <td className="nowrap"><span className="stk-code">{p.reference}</span></td>
      <td><strong>{p.designation}</strong>{p.actif===false&&<small>Inactive</small>}</td>
      <td>{[p.categorie,p.sous_categorie].filter(Boolean).join(" › ")||"—"}</td>
      <td>{p.ref_fabricant||"—"}</td>
      <td className="nowrap">{placeLabel(p,ctx)||"—"}</td>
      <td className="num strong">{fmt(p.disponible)} <small>{p.unite||"Pièce"}</small></td>
      <td className="num">{fmt(p.stock_min)}</td>
      <td><span className={"stk-badge "+tone}>{s}</span></td>
      <td><span className={"stk-crit c-"+(p.criticite||"Moyenne")}>{critLabel(p.criticite)}</span></td>
    </tr>;})}</tbody></table></div>;
}

function PartCard({p,ctx,qr,selected,onToggle,onOpen}){
  const [s]=status(p),tone=TONE[s]||"ok",u=unitsOf(p),place=placeLabel(p,ctx);
  const min=Number(p.stock_min)||0,dispo=Number(p.disponible)||0,scale=Math.max(min*2,dispo,1),pct=Math.min(100,Math.round(dispo/scale*100));
  return <article className={"stk-pcard "+tone+(selected?" sel":"")+(p.actif===false?" off":"")}>
    <header className="stk-pcardHead">
      <label className="stk-pcardCheck" title="Sélectionner pour imprimer le QR"><input type="checkbox" checked={selected} onChange={onToggle} aria-label={"Sélectionner "+p.reference}/></label>
      <span className="stk-code">{p.reference}</span>
      <span className={"stk-badge "+tone}>{s}</span>
    </header>
    <button type="button" className="stk-pcardBody" onClick={onOpen}>
      <div className="stk-pcardInfo">
        <strong>{p.designation}</strong>
        <small>{[p.categorie,p.sous_categorie].filter(Boolean).join(" › ")||"Sans catégorie"}</small>
        {(p.fabricant||p.ref_fabricant)&&<small className="muted">{[p.fabricant,p.ref_fabricant].filter(Boolean).join(" · ")}</small>}
      </div>
      <span className="stk-pcardQr">{qr?<img src={qr} alt={"QR "+p.reference}/>:<QrCode/>}</span>
    </button>
    <div className="stk-pcardStock">
      <div className="stk-pcardDispo"><strong>{fmt(dispo)}</strong><span>{p.unite||"Pièce"} disponible(s)</span></div>
      <div className="stk-pcardMeta"><span>Min <b>{fmt(min)}</b></span></div>
      <div className="stk-pcardBar" aria-hidden="true"><i style={{width:pct+"%"}}/>{min>0&&<em style={{left:Math.min(100,min/scale*100)+"%"}}/>}</div>
    </div>
    <footer className="stk-pcardFoot">
      <span className={"stk-crit c-"+(p.criticite||"Moyenne")} title="Criticité">{critLabel(p.criticite)}</span>
      {u.length>0&&<span className="stk-chip" title={"Unités : "+u.join(", ")}><Users/>{u.length>2?u.slice(0,2).join(", ")+" +"+(u.length-2):u.join(", ")}</span>}
      {place&&<span className="stk-chip" title="Magasin dédié"><MapPin/>{place}</span>}
      {p.machines.length>0&&<span className="stk-chip"><Wrench/>{p.machines.length}</span>}
      {p.actif===false&&<span className="stk-badge muted">Inactive</span>}
    </footer>
  </article>;
}

// Mode d'achat : bagage personnel ou acheteur pour l'international, cash ou acheteur pour le local.
const MODES_ACHAT={"Importée":["Bagage personnel","Acheteur"],"Locale":["Cash","Acheteur"]};
const MODE_LABELS={"Bagage personnel":"Bagage personnel","Cash":"Cash","Acheteur":"Par acheteur"};
const modesFor=origine=>MODES_ACHAT[origine]||Object.keys(MODE_LABELS);
function ModeAchat({origine,value,onChange}){
  return <div className="stk-field"><span>Mode d'achat (facultatif)</span><div className="stk-seg" role="radiogroup" aria-label="Mode d'achat">
    {modesFor(origine).map(m=><button type="button" key={m} role="radio" aria-checked={value===m} className={value===m?"on":""} onClick={()=>onChange(value===m?"":m)}>{MODE_LABELS[m]}</button>)}</div></div>;
}

export function PartForm({api,ctx,initial,onClose,onDone}){
  const [d,setD]=useState({...initial,documents:initial.documents||[],unites_affectees:unitsOf(initial),origine:initial.origine||"",mode_achat:initial.mode_achat||"",devise:initial.devise||"DZD",
    machines_compatibles:(initial.machines||[]).map(m=>typeof m==="string"?m:m.machine_tag).filter(Boolean),
    prix_devise:initial.prix_devise??""}),[busy,setBusy]=useState(false),[err,setErr]=useState(""),[rates,setRates]=useState(null);
  const canPrice=Boolean(ctx.droits.stock_couts?.edit);
  useEffect(()=>{if(canPrice)api("/api/stock/taux").then(setRates).catch(()=>setRates({taux:{},erreur:"indisponible"}));},[]);
  const set=(k,v)=>setD(x=>({...x,[k]:v}));
  // L'origine change (choix direct ou fournisseur) : un mode d'achat qui n'existe pas pour elle est retiré.
  useEffect(()=>{if(d.mode_achat&&!modesFor(d.origine).includes(d.mode_achat))set("mode_achat","");},[d.origine]);
  // Catégorie principale + sous-catégorie choisie dans les sous-catégories créées dans l'écran Catégories.
  const tops=ctx.categories.filter(c=>!c.parent_id&&(c.actif!==false||c.id===Number(d.categorie_id)));
  const subs=ctx.categories.filter(c=>c.parent_id&&Number(c.parent_id)===Number(d.categorie_id)&&c.actif!==false);
  const units=ctx.unites;
  // Magasins proposés : ceux où l'utilisateur peut agir, et qui servent l'unité choisie (si une unité est choisie).
  const mags=ctx.magasins.filter(m=>m.statut==="Actif"&&ctx.mes_magasins.includes(m.id)&&(!d.unites_affectees.length||!m.unites.length||m.unites.some(u=>d.unites_affectees.includes(u))||m.id===Number(d.magasin_id)));
  const mag=ctx.magasins.find(m=>m.id===Number(d.magasin_id));
  const canMove=ctx.droits.stock_mouvements.create,canQty=!d.id&&canMove;
  // Modification : le stock physique se corrige ici, dans le magasin dédié (ou le seul magasin qui a du stock).
  const stockRows=initial.stock||[];
  const qMag=Number(d.magasin_id)||(stockRows.length===1?stockRows[0].magasin_id:null);
  const qMagInfo=ctx.magasins.find(m=>m.id===qMag);
  const qCur=stockRows.filter(s=>s.magasin_id===qMag).reduce((t,s)=>t+Number(s.physique||0),0);
  const qRes=stockRows.filter(s=>s.magasin_id===qMag).reduce((t,s)=>t+Number(s.reservee||0),0);
  const canFix=Boolean(d.id&&canMove&&qMag&&(ctx.admin||ctx.mes_magasins.includes(qMag)));
  const qVal=d.qte_physique??(qMag?qCur:"");
  // Fichiers déjà envoyés : effacés de Supabase si le formulaire est fermé sans enregistrer.
  const sent=useRef([]);
  const close=()=>{if(busy)return;abandonDocuments(api,sent.current);onClose();};
  const submit=async()=>{setBusy(true);setErr("");try{
    const changed=d.id&&canFix&&d.qte_physique!==undefined&&d.qte_physique!==""&&Number(d.qte_physique)!==qCur;
    const {stock,mouvements,qte_physique,machines,...all}=d;
    all.documents=await uploadDocuments(api,d.documents,(url,docs)=>{sent.current.push(url);set("documents",docs);});
    const rest=d.devise==="DZD"?{...all,prix_devise:undefined}:{...all,prix_unitaire:undefined};
    const payload=changed?{...rest,qte_physique:Number(d.qte_physique),qte_magasin_id:qMag}:rest;
    const out=await api(d.id?"/api/stock/pieces/"+d.id:"/api/stock/pieces",{method:d.id?"PUT":"POST",body:JSON.stringify(payload)});
    abandonDocuments(api,sent.current.filter(u=>!all.documents.some(x=>x.url===u)));
    onDone(out?.avertissement?{err:out.avertissement}:{ok:d.id?"Pièce "+d.reference+" modifiée"+(changed?" : quantité disponible dans "+(qMagInfo?.code||"le magasin")+" passé de "+fmt(qCur)+" à "+fmt(d.qte_physique)+".":"."):"Pièce "+(d.reference||"")+" créée"+(Number(d.qte_initiale)>0?" avec "+d.qte_initiale+" en stock dans "+(mag?.code||"le magasin")+".":".")});}
    catch(e){setErr(e.message);}finally{setBusy(false);}};
  return <Modal title={d.id?"Modifier "+d.reference:"Nouvelle réception"} onClose={close} onSubmit={submit} busy={busy} wide>
    {err&&<Notice message={{err}}/>}
    <h4 className="stk-formTitle">Identification</h4>
    <div className="stk-form">
      <Field label="Référence interne (Code ERP)"><input value={d.reference||""} disabled={Boolean(d.id)} onChange={e=>set("reference",e.target.value.toUpperCase())} required maxLength={60}/></Field>
      <Field label="Désignation"><input value={d.designation||""} onChange={e=>set("designation",e.target.value)} required maxLength={200}/></Field>
      <Field label="Catégorie"><select value={d.categorie_id||""} onChange={e=>setD(x=>({...x,categorie_id:e.target.value,sous_categorie:""}))}><option value="">—</option>{tops.map(c=><option key={c.id} value={c.id}>{c.nom}</option>)}</select></Field>
      <Field label="Sous-catégorie" hint={d.categorie_id&&!subs.length?"Aucune sous-catégorie : créez-en dans Configuration › Catégories.":undefined}>
        <select value={d.sous_categorie||""} onChange={e=>set("sous_categorie",e.target.value)} disabled={!d.categorie_id||(!subs.length&&!d.sous_categorie)}><option value="">—</option>
          {subs.map(c=><option key={c.id} value={c.nom}>{c.nom}</option>)}{d.sous_categorie&&!subs.some(c=>c.nom===d.sous_categorie)&&<option value={d.sous_categorie}>{d.sous_categorie}</option>}</select></Field>
      <Field label="Fabricant"><input value={d.fabricant||""} onChange={e=>set("fabricant",e.target.value)}/></Field>
      <Field label="Référence fabricant"><input value={d.ref_fabricant||""} onChange={e=>set("ref_fabricant",e.target.value)}/></Field>
      <Field label="N° de commande d'achat (CA)" hint="Facultatif."><input value={d.numero_ca||""} onChange={e=>set("numero_ca",e.target.value.toUpperCase())} maxLength={60}/></Field>
      {d.id&&<Field label="Réapprovisionnement"><label className="stk-check stk-orderChk"><input type="checkbox" checked={Boolean(d.en_commande)} onChange={e=>set("en_commande",e.target.checked)}/> En commande <small>Se décoche toute seule à la réception.</small></label></Field>}
      <Field label="Modèle"><input value={d.modele||""} onChange={e=>set("modele",e.target.value)}/></Field>
      <Field label="Unité de mesure"><select value={d.unite||"Pièce"} onChange={e=>set("unite",e.target.value)}>{ctx.unites_mesure.filter(u=>u.actif!==false||u.code===d.unite).map(u=><option key={u.code} value={u.code}>{u.libelle}</option>)}</select></Field>
      <Field label="N° de série (facultatif)"><input value={d.numero_serie||""} onChange={e=>set("numero_serie",e.target.value)}/></Field>
      <div className="stk-field full"><span>Criticité</span><CritPicker value={d.criticite} onChange={v=>set("criticite",v)}/></div>
      <Field label="Description technique" full><textarea rows={3} value={d.description||""} onChange={e=>set("description",e.target.value)}/></Field>
    </div>
    <h4 className="stk-formTitle">Unités et magasin dédiés</h4>
    <div className="stk-form">
      <div className="stk-field full"><span>Unités</span>
        <UnitPicker units={units} value={d.unites_affectees} onChange={v=>setD(x=>({...x,unites_affectees:v}))} emptyLabel="Aucune unité cochée : pièce commune à toutes les unités"/></div>
      <Field label="Magasin (entrepôt) dédié"><select value={d.magasin_id||""} onChange={e=>setD(x=>({...x,magasin_id:e.target.value,emplacement_id:""}))}><option value="">Aucun magasin dédié</option>
        {mags.map(m=><option key={m.id} value={m.id}>{m.code} — {m.nom}</option>)}{mag&&!mags.includes(mag)&&<option value={mag.id}>{mag.code} — {mag.nom}</option>}</select></Field>
      <Field label="Emplacement"><select value={d.emplacement_id||""} onChange={e=>set("emplacement_id",e.target.value)} disabled={!mag}><option value="">{mag?"—":"Choisissez d'abord un magasin"}</option>
        {(mag?.emplacements||[]).filter(e=>e.actif!==false||e.id===Number(d.emplacement_id)).map(e=><option key={e.id} value={e.id}>{e.code}{e.nom?" — "+e.nom:""}</option>)}</select></Field>
    </div>
    <h4 className="stk-formTitle">Équipements compatibles</h4>
    <MachinesPicker machines={ctx.machines} units={d.unites_affectees} value={d.machines_compatibles} onChange={v=>set("machines_compatibles",v)}/>
    <h4 className="stk-formTitle">Origine et approvisionnement</h4>
    <div className="stk-form">
      <div className="stk-field"><span>Origine</span><div className="stk-seg" role="radiogroup" aria-label="Origine">
        {[["","Non précisée"],["Locale","Locale"],["Importée","Importée"]].map(([k,l])=><button type="button" key={l} role="radio" aria-checked={d.origine===k} className={d.origine===k?"on":""}
          onClick={()=>setD(x=>({...x,origine:k,pays_origine:k==="Locale"&&!x.pays_origine?"Algérie":k==="Importée"&&x.pays_origine==="Algérie"?"":x.pays_origine,
            devise:k==="Importée"&&x.devise==="DZD"&&!x.prix_unitaire?"USD":x.devise}))}>{l}</button>)}</div></div>
      {d.origine?<ModeAchat origine={d.origine} value={d.mode_achat} onChange={v=>set("mode_achat",v)}/>
        :<div className="stk-field"><span>Mode d'achat (facultatif)</span><small className="stk-meta">Choisissez d'abord Locale ou Importée.</small></div>}
      <Field label="Pays d'origine"><input value={d.pays_origine||""} onChange={e=>set("pays_origine",e.target.value)} list="stk-pays" maxLength={80} placeholder={d.origine==="Importée"?"ex. Allemagne":"Algérie"}/>
        <datalist id="stk-pays">{PAYS.map(p=><option key={p} value={p}/>)}</datalist></Field>
      <Field label="Fournisseur (facultatif)" hint={!d.fournisseur_id&&d.fournisseur?"Nom saisi avant : "+d.fournisseur+". Choisissez la fiche correspondante pour la lier.":!(ctx.fournisseurs||[]).length?"Ajoutez vos fournisseurs dans Stock › Fournisseurs.":undefined}>
        <select value={d.fournisseur_id||""} onChange={e=>{const f=(ctx.fournisseurs||[]).find(x=>String(x.id)===e.target.value);
          setD(x=>!f?{...x,fournisseur_id:"",fournisseur:""}:{...x,fournisseur_id:f.id,fournisseur:f.nom,
            origine:x.origine||(f.origine==="Étranger"?"Importée":f.origine==="Local"?"Locale":""),pays_origine:x.pays_origine||f.pays||"",
            delai_appro_jours:x.delai_appro_jours!=null&&x.delai_appro_jours!==""?x.delai_appro_jours:(f.delai_jours??""),devise:x.prix_unitaire||x.prix_devise?x.devise:(f.devise||x.devise)});}}>
          <option value="">— Aucun fournisseur —</option>
          {(ctx.fournisseurs||[]).filter(f=>f.actif!==false||f.id===Number(d.fournisseur_id)).map(f=><option key={f.id} value={f.id}>{f.nom}{f.pays?" · "+f.pays:""}</option>)}</select></Field>
      <Field label="Délai d'approvisionnement (jours)" hint={d.origine==="Importée"?"Commande, transport et dédouanement compris.":"Entre la commande et la réception."}>
        <input type="number" min="0" max="3650" step="1" inputMode="numeric" value={d.delai_appro_jours??""} onChange={e=>set("delai_appro_jours",e.target.value)} placeholder={d.origine==="Importée"?"ex. 60":"ex. 7"}/></Field>
    </div>
    <h4 className="stk-formTitle">Stock</h4>
    <div className="stk-form">
      <Field label="Stock minimum" hint="En dessous, la pièce passe en alerte."><input type="number" min="0" step="any" value={d.stock_min??""} onChange={e=>set("stock_min",e.target.value)}/></Field>
      {d.id?<Field label={"Quantité disponible"+(qMagInfo?" dans "+qMagInfo.code:"")} hint={!canMove?"Modification réservée aux utilisateurs autorisés à faire des mouvements.":!qMag?"Choisissez le magasin dédié pour saisir la quantité.":!canFix?"Ce magasin n'est pas affecté à vos unités.":qRes>0?fmt(qRes)+" réservé(s) : minimum "+fmt(qRes)+".":"La modification est enregistrée dans l'historique des mouvements."}>
          <input type="number" min={qRes||0} step="any" value={qVal} disabled={!canFix} onChange={e=>set("qte_physique",e.target.value)}/></Field>
        :<Field label="Quantité disponible" hint={!canQty?"Saisie réservée aux utilisateurs autorisés à faire des mouvements.":!mag?"Choisissez le magasin dédié pour enregistrer la quantité.":"Enregistrée comme stock initial dans "+mag.code+"."}>
          <input type="number" min="0" step="any" value={d.qte_initiale??""} disabled={!canQty||!mag} onChange={e=>set("qte_initiale",e.target.value)} placeholder="0"/></Field>}
      {canPrice&&<PriceFields d={d} set={set} rates={rates} initial={initial}/>}
    </div>
    <h4 className="stk-formTitle">Documents</h4>
    <DocumentsField value={d.documents} onChange={v=>set("documents",v)}/>
    {d.id&&<label className="stk-check"><input type="checkbox" checked={d.actif!==false} onChange={e=>set("actif",e.target.checked)}/> Pièce active</label>}
  </Modal>;
}

// Équipements compatibles : liste des machines des unités cochées pour la pièce (toutes si aucune unité), à cocher.
function MachinesPicker({machines,units=[],value,onChange}){
  const [q,setQ]=useState("");
  const pool=units.length?machines.filter(m=>units.includes(m.unite)):machines;
  const hits=pool.filter(m=>!q||matches(q,m.tag,m.designation)).sort((a,b)=>String(a.unite).localeCompare(String(b.unite))||a.tag.localeCompare(b.tag));
  const byUnit=[...hits.reduce((g,m)=>g.set(m.unite||"—",[...(g.get(m.unite||"—")||[]),m]),new Map())];
  const has=t=>value.includes(t),toggle=t=>onChange(has(t)?value.filter(x=>x!==t):[...value,t]);
  const name=t=>machines.find(m=>m.tag===t);
  const outside=value.filter(t=>units.length&&name(t)&&!units.includes(name(t).unite));
  return <div className="stk-machinePick stk-equip">
    <div className="stk-equipHead"><strong>{value.length?value.length+(value.length>1?" équipements choisis":" équipement choisi"):"Aucun équipement choisi"}</strong>
      <small>{units.length?pool.length+" équipement(s) dans "+units.map(localisationName).join(", "):"Cochez des unités plus haut pour ne voir que leurs équipements."}</small></div>
    {value.length>0&&<div className="stk-chips">{value.map(t=><span key={t} className={"stk-chip"+(outside.includes(t)?" off":"")} title={outside.includes(t)?"Équipement d'une unité non cochée":name(t)?.designation||""}>{t}
      <button type="button" aria-label={"Retirer "+t} onClick={()=>toggle(t)}>×</button></span>)}</div>}
    <div className="stk-search"><Search/><input placeholder="Chercher un TAG ou une désignation…" value={q} onChange={e=>setQ(e.target.value)} aria-label="Chercher un équipement"/></div>
    <div className="stk-equipList">{!byUnit.length?<div className="stk-peopleNone">{pool.length?"Aucun équipement trouvé":"Aucun équipement pour ces unités"}</div>:byUnit.map(([u,list])=>
      <div key={u} className="stk-equipGroup"><div className="stk-equipUnit"><span>{localisationName(u)||u}</span>
        <button type="button" className="stk-unitAll" onClick={()=>{const all=list.every(m=>has(m.tag));onChange(all?value.filter(t=>!list.some(m=>m.tag===t)):[...new Set([...value,...list.map(m=>m.tag)])]);}}>{list.every(m=>has(m.tag))?"Décocher":"Tout cocher"}</button></div>
        {list.map(m=><button type="button" key={m.tag} role="checkbox" aria-checked={has(m.tag)} className={"stk-equipRow"+(has(m.tag)?" on":"")} onClick={()=>toggle(m.tag)}>
          <span className="stk-unitBox">{has(m.tag)&&<Check/>}</span><strong>{m.tag}</strong><span className="stk-equipName">{m.designation}</span></button>)}</div>)}</div>
  </div>;
}

// Nouvelle réception d'une pièce déjà au catalogue : la quantité reçue s'ajoute au disponible du magasin choisi.
function ReceptionForm({api,ctx,piece:p,onClose,onDone}){
  const mags=ctx.magasins.filter(m=>ctx.mes_magasins.includes(m.id)&&m.statut!=="Inactif");
  const allowed=id=>mags.some(m=>m.id===Number(id));
  const start=allowed(p.magasin_id)?p.magasin_id:p.stock.length===1&&allowed(p.stock[0].magasin_id)?p.stock[0].magasin_id:mags.length===1?mags[0].id:"";
  const [d,setD]=useState({magasin_id:start,emplacement_id:Number(start)===Number(p.magasin_id)&&p.emplacement_id?p.emplacement_id:"",quantite:"",motif:"",mode_achat:modesFor(p.origine).includes(p.mode_achat)?p.mode_achat:""}),[busy,setBusy]=useState(false),[err,setErr]=useState("");
  const [cle]=useState(()=>crypto.randomUUID?crypto.randomUUID():String(Date.now()));
  const mag=mags.find(m=>m.id===Number(d.magasin_id)),emps=mag?.emplacements.filter(e=>e.actif!==false)||[];
  const before=Number(p.stock.find(s=>s.magasin_id===Number(d.magasin_id))?.disponible||0),q=Number(d.quantite);
  const submit=async()=>{setBusy(true);setErr("");
    try{await api("/api/stock/mouvements",{method:"POST",body:JSON.stringify({type:"ENTREE",piece_id:p.id,...d,cle})});onDone("Réception enregistrée.");}
    catch(e){setErr(e.message);}finally{setBusy(false);}};
  return <Modal title={"Nouvelle réception — "+p.reference} onClose={onClose} onSubmit={submit} busy={busy} submitLabel="Enregistrer la réception">
    {err&&<Notice message={{err}}/>}
    <p className="stk-meta">{p.designation}</p>
    <div className="stk-form">
      <Field label="Quantité reçue"><input type="number" min="0.01" step="any" autoFocus value={d.quantite} onChange={e=>setD({...d,quantite:e.target.value})} required/></Field>
      <Field label="Magasin"><select value={d.magasin_id} onChange={e=>setD({...d,magasin_id:e.target.value,emplacement_id:""})} required><option value="">Magasin…</option>{mags.map(m=><option key={m.id} value={m.id}>{m.code} — {m.nom}</option>)}</select></Field>
      <Field label="Emplacement"><select value={d.emplacement_id} onChange={e=>setD({...d,emplacement_id:e.target.value})}><option value="">Sans emplacement</option>{emps.map(e=><option key={e.id} value={e.id}>{e.code}{e.nom?" — "+e.nom:""}</option>)}</select></Field>
      <ModeAchat origine={p.origine} value={d.mode_achat} onChange={v=>setD({...d,mode_achat:v})}/>
      <Field label="Note (facultatif)"><input value={d.motif} onChange={e=>setD({...d,motif:e.target.value})} maxLength={300} placeholder="Ex. n° de bon de livraison"/></Field>
    </div>
    {mag&&<div className="stk-kpiRow small"><div><span>Disponible avant</span><strong>{fmt(before)}</strong></div><div><span>Disponible après</span><strong>{fmt(before+(q>0?q:0))}</strong></div></div>}
    {p.en_commande&&<p className="stk-meta">La case « En commande » sera décochée automatiquement.</p>}
  </Modal>;
}

export function PartDetail({api,ctx,id,reference,onClose,reloadPieces,onNavigate,onLocate,onRequest}){
  const [p,setP]=useState(null),[err,setErr]=useState(""),[tab,setTab]=useState("stock"),[edit,setEdit]=useState(false),[recv,setRecv]=useState(false),[qr,setQr]=useState(""),[link,setLink]=useState({machine_tag:"",quantite_par_machine:1,critique:false}),[msg,setMsg]=useState(null);
  const load=()=>api(reference?"/api/stock/scan/"+encodeURIComponent(reference):"/api/stock/pieces/"+(p?.id||id)).then(setP).catch(e=>setErr(e.message));
  useEffect(()=>{load();},[id,reference]);
  useEffect(()=>{if(p?.reference)partQrDataUrl(p.reference).then(setQr).catch(()=>{});},[p?.reference]);
  const addLink=async()=>{try{await api("/api/stock/pieces/"+p.id+"/machines",{method:"POST",body:JSON.stringify(link)});setLink({machine_tag:"",quantite_par_machine:1,critique:false});setMsg({ok:"Machine associée."});load();reloadPieces?.();}catch(e){setMsg({err:e.message});}};
  const removeLink=async l=>{if(!window.confirm("Retirer "+l.machine_tag+" des machines compatibles ?"))return;try{await api("/api/stock/piece-machines/"+l.id,{method:"DELETE"});load();reloadPieces?.();}catch(e){setMsg({err:e.message});}};
  const printQr=()=>printQrLabels({kind:"piece",title:"QR "+p.reference,size:"large",items:[{code:p.reference,name:p.designation,qr}]});
  if(err)return <Modal title="Pièce" onClose={onClose}><Notice message={{err}}/></Modal>;
  if(!p)return <Modal title="Chargement…" onClose={onClose}><div className="stk-skel"/></Modal>;
  if(edit)return <PartForm api={api} ctx={ctx} initial={p} onClose={()=>setEdit(false)} onDone={m=>{setEdit(false);setMsg(m);load();reloadPieces?.();}}/>;
  if(recv)return <ReceptionForm api={api} ctx={ctx} piece={p} onClose={()=>setRecv(false)} onDone={m=>{setRecv(false);setMsg({ok:m});load();reloadPieces?.();}}/>;
  const [s,tone]=status(p);
  const canReceive=ctx.droits.stock_mouvements?.create&&p.actif!==false&&ctx.mes_magasins.length>0;
  return <Modal title={p.reference+" — "+p.designation} onClose={onClose} wide footer={<>
      {onLocate&&<button type="button" onClick={()=>{onClose();onLocate(p);}}><MapPin/> Voir sur le plan</button>}
      {ctx.droits.stock_bons?.create&&(onRequest||onNavigate)&&<button type="button" onClick={()=>{onClose();onRequest?onRequest(p):onNavigate("stock",{tab:"bons",nouvelle:true,piece_id:p.id});}}><ClipboardList/> Demander cette pièce</button>}
      {canReceive&&<button type="button" onClick={()=>setRecv(true)}><PackagePlus/> Nouvelle réception</button>}
      {ctx.droits.stock.edit&&<button type="button" className="primary" onClick={()=>setEdit(true)}><Pencil/> Modifier</button>}</>}>
    <Notice message={msg} onClose={()=>setMsg(null)}/>
    <div className="stk-detailHead">
      {p.image_url?<img className="stk-detailImg" src={p.image_url} alt=""/>:<span className="stk-partIcon big"><Package/></span>}
      <div className="stk-detailInfo">
        <div className="stk-chips"><span className={"stk-badge "+tone}>{s}</span><Badge value={p.criticite} label={"Criticité "+critLabel(p.criticite)}/>{p.actif===false&&<span className="stk-badge muted">Inactive</span>}</div>
        <dl><dt>Catégorie</dt><dd>{[p.categorie,p.sous_categorie].filter(Boolean).join(" / ")||"—"}</dd><dt>Fabricant</dt><dd>{p.fabricant||"—"}</dd>
          <dt>Réf. fabricant</dt><dd>{p.ref_fabricant||"—"}</dd><dt>N° CA</dt><dd>{p.numero_ca||"—"}</dd>{p.code_article&&<><dt>Code ERP</dt><dd>{p.code_article}</dd></>}<dt>En commande</dt><dd>{p.en_commande?"Oui":"Non"}</dd><dt>Modèle</dt><dd>{p.modele||"—"}</dd><dt>Unité de mesure</dt><dd>{p.unite}</dd>
          <dt>Unités dédiées</dt><dd>{unitsOf(p).length?unitsOf(p).map(u=>localisationName(u)||u).join(", "):"Commune à toutes"}</dd><dt>Magasin dédié</dt><dd>{placeLabel(p,ctx)||"—"}</dd>{p.numero_serie&&<><dt>N° série</dt><dd>{p.numero_serie}</dd></>}
          <dt>Origine</dt><dd>{p.origine?<span className={"stk-badge "+(p.origine==="Importée"?"info":"ok")}>{p.origine}</span>:"—"}{p.pays_origine?" "+p.pays_origine:""}</dd>{p.mode_achat&&<><dt>Mode d'achat</dt><dd>{MODE_LABELS[p.mode_achat]||p.mode_achat}</dd></>}
          {p.fournisseur&&<><dt>Fournisseur</dt><dd>{p.fournisseur}</dd></>}{p.delai_appro_jours!=null&&<><dt>Délai d'appro.</dt><dd>{p.delai_appro_jours} j</dd></>}</dl>
        {p.description&&<p className="stk-desc">{p.description}</p>}
        <DocumentChips api={api} piece={p} onError={m=>setMsg({err:m})}/>
      </div>
      {qr&&<div className="stk-qr"><img src={qr} alt={"QR code "+p.reference}/><div><button type="button" className="stk-mini" onClick={printQr}><Printer/> Imprimer</button>
        <a className="stk-mini" href={qr} download={"QR_"+p.reference+".png"}><Download/> PNG</a></div><small>{partUrl(p.reference).replace(/^https?:\/\//,"")}</small></div>}
    </div>
    <div className="stk-kpiRow"><div><span>Disponible</span><strong>{fmt(p.disponible)}</strong></div>
      <div><span>Stock minimum</span><strong>{fmt(p.stock_min)}</strong></div>{ctx.droits.stock_couts?.view&&<div><span>Prix unitaire</span><strong>{p.prix_unitaire!=null?money(p.prix_unitaire):"—"}</strong>
        {p.devise&&p.devise!=="DZD"&&p.prix_devise!=null&&<small className="stk-fxNote">{Number(p.prix_devise).toLocaleString("fr-FR",{minimumFractionDigits:2})} {p.devise==="USD"?"$":"€"} × {Number(p.taux_change).toLocaleString("fr-FR")}</small>}</div>}</div>
    <div className="stk-subtabs" role="tablist">{[["stock","Stock par magasin"],["machines","Machines ("+p.machines.length+")"],["historique","Historique ("+p.mouvements.length+")"]].map(([k,l])=><button key={k} type="button" className={tab===k?"active":""} onClick={()=>setTab(k)}>{l}</button>)}</div>
    {tab==="stock"&&(p.stock.length?<div className="tableWrap stk-table"><table><thead><tr><th>Magasin</th><th>Emplacements</th><th className="num">Disponible</th></tr></thead>
      <tbody>{p.stock.map(s=><tr key={s.magasin_id}><td><strong>{s.code}</strong><small>{s.nom}</small></td><td>{s.emplacements.map((e,i)=><span key={i} className="stk-chip">{e.code} · {fmt(e.qte)}</span>)}</td><td className="num strong">{fmt(s.disponible)}</td></tr>)}</tbody></table></div>
      :<div className="stk-empty">Aucun stock enregistré pour cette pièce.</div>)}
    {tab==="machines"&&<>
      {p.machines.length?<div className="tableWrap stk-table"><table><thead><tr><th>Machine</th><th>Localisation</th><th className="num">Qté / machine</th><th>Critique</th><th className="num">Consommé</th><th/></tr></thead>
        <tbody>{p.machines.map(l=><tr key={l.id}><td><strong>{l.machine_tag}</strong><small>{l.designation}</small></td><td>{l.unite}</td><td className="num">{fmt(l.quantite_par_machine)}</td><td>{l.critique?<span className="stk-badge bad">Critique</span>:"—"}</td><td className="num">{fmt(l.consommation)}</td>
          <td>{ctx.droits.stock.edit&&<button type="button" className="stk-icon" aria-label="Retirer" onClick={()=>removeLink(l)}><Trash2/></button>}</td></tr>)}</tbody></table></div>
        :<div className="stk-empty">Aucune machine compatible enregistrée.</div>}
      {ctx.droits.stock.edit&&<div className="stk-linkForm"><input list="stk-machines-detail" placeholder="TAG machine" value={link.machine_tag} onChange={e=>setLink({...link,machine_tag:e.target.value})}/>
        <datalist id="stk-machines-detail">{ctx.machines.map(m=><option key={m.tag} value={m.tag}>{m.designation}</option>)}</datalist>
        <input type="number" min="1" step="any" value={link.quantite_par_machine} onChange={e=>setLink({...link,quantite_par_machine:e.target.value})} aria-label="Quantité par machine"/>
        <label className="stk-check"><input type="checkbox" checked={link.critique} onChange={e=>setLink({...link,critique:e.target.checked})}/> Critique</label>
        <button type="button" className="primary" disabled={!link.machine_tag} onClick={addLink}><Link2/> Associer</button></div>}
    </>}
    {tab==="historique"&&(p.mouvements.length?<div className="tableWrap stk-table"><table><thead><tr><th>Date</th><th>Type</th><th>Magasin</th><th className="num">Qté</th><th>Machine / WO / PM</th><th>Utilisateur</th></tr></thead>
      <tbody>{p.mouvements.map(m=>{const res=m.type==="RESERVATION"||m.type==="LIBERATION";const q=res?m.variation_reservee:m.quantite;return <tr key={m.id}><td className="nowrap">{dateTime(m.cree_le)}</td><td><span className={"stk-type t-"+m.type}>{ctx.types[m.type]}</span>{m.mode_achat&&<small>{MODE_LABELS[m.mode_achat]||m.mode_achat}</small>}</td><td>{ctx.magasins.find(x=>x.id===m.magasin_id)?.code}</td>
        <td className={"num strong "+(q>0?"pos":q<0?"neg":"")}>{q>0?"+":""}{fmt(q)}</td><td>{[m.machine_tag,m.wo&&"WO "+m.wo,m.pm_programmee_id&&"PM "+m.pm_programmee_id].filter(Boolean).join(" · ")}</td><td>{m.utilisateur_nom}</td></tr>;})}</tbody></table></div>
      :<div className="stk-empty">Aucun mouvement.</div>)}
  </Modal>;
}

// Fiche ouverte par le scan du QR d'une pièce (mobile).
export function PartScan({api,reference,onClose,onNavigate}){
  const [ctx,setCtx]=useState(null),[err,setErr]=useState("");
  useEffect(()=>{api("/api/stock/context").then(setCtx).catch(e=>setErr(e.message));},[]);
  if(err)return <div className="stk"><Notice message={{err}}/><button type="button" className="stk-ghost" onClick={onClose}>Fermer</button></div>;
  if(!ctx)return <div className="stk"><div className="stk-skel"/></div>;
  return <div className="stk"><PartDetail api={api} ctx={ctx} reference={reference} onClose={onClose} onNavigate={onNavigate}/></div>;
}

const PAYS=["Algérie","Allemagne","France","Italie","Espagne","Suisse","Belgique","Pays-Bas","Royaume-Uni","Suède","Danemark","Autriche","Turquie","Chine","Inde","Japon","Corée du Sud","Taïwan","États-Unis","Canada","Tunisie","Maroc","Égypte","Émirats arabes unis"];
const moneyIn=(v,c)=>Number(v).toLocaleString("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2})+" "+(c==="DZD"?"DA":c==="USD"?"$":"€");
// Prix : en DA, ou en dollar / euro converti automatiquement en DA au taux du jour (figé à l'enregistrement).
function PriceFields({d,set,rates,initial}){
  const foreign=d.devise!=="DZD",r=rates?.taux?.[d.devise];
  const same=initial.devise===d.devise&&String(initial.prix_devise??"")===String(d.prix_devise??"")&&initial.taux_change!=null;
  const rate=same&&!d.reconvertir?{taux:Number(initial.taux_change),maj_le:initial.taux_date,source:"enregistré"}:r;
  const pd=Number(String(d.prix_devise??"").replace(",","."));
  const conv=foreign&&rate&&d.prix_devise!==""&&pd>=0?Math.round(pd*rate.taux*100)/100:null;
  const when=x=>x?new Date(x).toLocaleString("fr-FR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}):"";
  return <>
    <Field label="Devise du prix"><select value={d.devise} onChange={e=>set("devise",e.target.value)}>
      <option value="DZD">Dinar algérien (DA)</option><option value="USD">Dollar américain ($)</option><option value="EUR">Euro (€)</option></select></Field>
    {!foreign?<Field label="Prix unitaire (DA, facultatif)" hint="Sert au calcul du coût de maintenance des sorties WO, PM et bons.">
        <input type="number" min="0" step="0.01" inputMode="decimal" value={d.prix_unitaire??""} onChange={e=>set("prix_unitaire",e.target.value)} placeholder="Non renseigné"/></Field>
      :<Field label={"Prix unitaire en "+(d.devise==="USD"?"dollars ($)":"euros (€)")} hint="Le prix en DA est calculé automatiquement et figé à l'enregistrement.">
        <input type="number" min="0" step="0.01" inputMode="decimal" value={d.prix_devise??""} onChange={e=>set("prix_devise",e.target.value)} placeholder="ex. 18.50"/></Field>}
    {foreign&&<div className="stk-field full"><div className="stk-fx" aria-live="polite">
      {!rates?<span>Chargement du taux de change…</span>
        :!rate?<span className="stk-fxErr">Taux {d.devise} → DA indisponible pour le moment. Un administrateur peut le fixer dans Stock › Paramètres › Taux de change.</span>
        :<><span className="stk-fxRate">1 {d.devise==="USD"?"$":"€"} = <strong>{moneyIn(rate.taux,"DZD")}</strong>
            <small>{rate.source==="manuel"?"taux fixé à la main":rate.source==="enregistré"?"taux enregistré avec la pièce":"taux automatique"}{rate.maj_le?" · "+when(rate.maj_le):""}</small></span>
          <span className="stk-fxResult">{conv!=null?<>Prix en DA : <strong>{moneyIn(conv,"DZD")}</strong></>:"Saisissez le prix pour voir sa valeur en DA."}</span></>}
      {same&&r&&Number(initial.taux_change)!==Number(r.taux)&&<label className="stk-check"><input type="checkbox" checked={Boolean(d.reconvertir)} onChange={e=>set("reconvertir",e.target.checked)}/>
        Recalculer au taux du jour (1 {d.devise==="USD"?"$":"€"} = {moneyIn(r.taux,"DZD")})</label>}
    </div></div>}
  </>;
}
