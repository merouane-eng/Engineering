// Catalogue des pièces de rechange, fiche pièce (stock, compatibilité machines, historique, QR).
import React,{useEffect,useMemo,useState} from "react";
import {Search,Plus,Package,Pencil,QrCode,Printer,Download,Trash2,Link2,FileText,Wrench,MapPin,Users,ClipboardList} from "lucide-react";
import {localisationName} from "../locationModel.js";
import {UnitPicker} from "./UnitPicker.jsx";
import {fmt,money,dateTime,matches,Modal,Badge,Notice,Field,ExcelTools} from "./stockShared.jsx";
import {partQrDataUrl,partUrl} from "../qr/qrModel.js";
import "../qr/qr.css";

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
export const PART_LABEL_SIZES={small:"Petite · 24 par page",medium:"Moyenne · 12 par page",large:"Grande · 6 par page"};
// Planche A4 d'étiquettes QR (même mécanisme d'impression que les QR machines).
export async function printPartLabels(list,ctx,size="small"){
  const codes=await Promise.all(list.map(p=>qrCache.get(p.reference)||partQrDataUrl(p.reference)));
  document.getElementById("qr-print-root")?.remove();
  const root=document.createElement("div");root.id="qr-print-root";root.className="qr-sheet qr-"+size;
  root.innerHTML=list.map((p,i)=>`<div class="qr-label"><img src="${codes[i]}" alt=""/><div class="qr-tag">${esc(p.reference)}</div><div class="qr-name">${esc(p.designation)}</div><div class="qr-loc">${esc([p.categorie,placeLabel(p,ctx)].filter(Boolean).join(" · "))}</div></div>`).join("");
  document.body.appendChild(root);document.body.classList.add("qr-printing");
  await Promise.all([...root.querySelectorAll("img")].map(img=>img.decode().catch(()=>{})));
  const cleanup=()=>{document.body.classList.remove("qr-printing");root.remove();window.removeEventListener("afterprint",cleanup);};
  window.addEventListener("afterprint",cleanup);window.print();
  setTimeout(()=>{if(!window.matchMedia("print").matches)cleanup();},1500);
}
const TONE={Rupture:"bad","Sous le minimum":"warn",Disponible:"ok"};

export function PartsCatalogue({api,ctx,pieces,reloadPieces,openPiece}){
  const [q,setQ]=useState(""),[cat,setCat]=useState(""),[crit,setCrit]=useState(""),[etat,setEtat]=useState(""),[actifs,setActifs]=useState("1"),[unit,setUnit]=useState(""),[mag,setMag]=useState(""),[edit,setEdit]=useState(null),[msg,setMsg]=useState(null);
  const [sel,setSel]=useState(()=>new Set()),[size,setSize]=useState("small"),[busy,setBusy]=useState(false),[grouped,setGrouped]=useState(()=>localStorage.getItem("stk_cat_group")!=="0");
  const units=[...new Set(pieces.flatMap(unitsOf))].sort();
  const topOf=p=>{const c=ctx.categories.find(x=>x.id===p.categorie_id);return c?.parent_id?ctx.categories.find(x=>x.id===c.parent_id):c;};
  const list=pieces.filter(p=>matches(q,p.reference,p.designation,p.fabricant,p.ref_fabricant,p.modele,p.sous_categorie,p.machines.join(" "))&&(!cat||String(p.categorie_id)===cat||String(ctx.categories.find(c=>c.id===p.categorie_id)?.parent_id)===cat)&&(!crit||p.criticite===crit)
    &&(!etat||status(p)[0]===etat)&&(actifs!=="1"||p.actif!==false)&&(!unit||(unit==="-"?!unitsOf(p).length:unitsOf(p).includes(unit)))&&(!mag||String(p.magasin_id)===mag)).sort((a,b)=>a.reference.localeCompare(b.reference));
  const qr=usePartQrs(list.map(p=>p.reference));
  const groups=useMemo(()=>{if(!grouped)return [["",null,list]];const m=new Map();
    for(const p of list){const c=topOf(p),k=c?.nom||"Sans catégorie";if(!m.has(k))m.set(k,[]);m.get(k).push(p);}
    return [...m].sort((a,b)=>a[0]==="Sans catégorie"?1:b[0]==="Sans catégorie"?-1:a[0].localeCompare(b[0])).map(([k,v])=>[k,k,v]);},[list,grouped]);
  const toggle=id=>setSel(s=>{const n=new Set(s);n.has(id)?n.delete(id):n.add(id);return n;});
  const setMany=(items,on)=>setSel(s=>{const n=new Set(s);for(const p of items)on?n.add(p.id):n.delete(p.id);return n;});
  const chosen=pieces.filter(p=>sel.has(p.id)).sort((a,b)=>a.reference.localeCompare(b.reference));
  const print=async()=>{setBusy(true);try{await printPartLabels(chosen,ctx,size);}finally{setBusy(false);}};
  const pickCategory=id=>{if(!id)return;const items=pieces.filter(p=>(p.actif!==false)&&(String(p.categorie_id)===id||String(ctx.categories.find(c=>c.id===p.categorie_id)?.parent_id)===id));setMany(items,true);
    setMsg({ok:items.length+" pièce(s) de « "+(ctx.categories.find(c=>String(c.id)===id)?.nom||"")+" » ajoutée(s) à la sélection."});};
  const allOn=list.length>0&&list.every(p=>sel.has(p.id));
  return <section className="stk-panel">
    <div className="stk-toolbar wrap">
      <div className="stk-search"><Search/><input placeholder="Référence, désignation, fabricant, machine…" value={q} onChange={e=>setQ(e.target.value)}/></div>
      <select value={cat} onChange={e=>setCat(e.target.value)}><option value="">Toutes catégories</option>{ctx.categories.filter(c=>!c.parent_id).map(c=><React.Fragment key={c.id}><option value={c.id}>{c.nom}</option>
        {ctx.categories.filter(x=>Number(x.parent_id)===c.id).map(x=><option key={x.id} value={x.id}>   └ {x.nom}</option>)}</React.Fragment>)}</select>
      <select value={crit} onChange={e=>setCrit(e.target.value)}><option value="">Toute criticité</option><option>Haute</option><option>Moyenne</option><option>Basse</option></select>
      <select value={etat} onChange={e=>setEtat(e.target.value)}><option value="">Tous les états</option><option>Disponible</option><option>Sous le minimum</option><option>Rupture</option></select>
      <select value={unit} onChange={e=>setUnit(e.target.value)} aria-label="Unité"><option value="">Toutes unités</option><option value="-">Pièces communes</option>{units.map(u=><option key={u} value={u}>{unitName(u)}</option>)}</select>
      <select value={mag} onChange={e=>setMag(e.target.value)} aria-label="Magasin"><option value="">Tous magasins</option>{ctx.magasins.map(m=><option key={m.id} value={m.id}>{m.code}</option>)}</select>
      <select value={actifs} onChange={e=>setActifs(e.target.value)}><option value="1">Actives</option><option value="">Toutes</option></select>
      <ExcelTools api={api} sheet="pieces" canImport={ctx.droits.stock.edit} onImported={reloadPieces}/>
      {ctx.droits.stock.edit&&<button className="primary" type="button" onClick={()=>setEdit({criticite:"Moyenne",unite:"Pièce",actif:true,machines:[],stock_min:0,qte_initiale:"",unites_affectees:!ctx.admin&&ctx.unites.length===1?[ctx.unites[0]]:[],magasin_id:ctx.mes_magasins.length===1?ctx.mes_magasins[0]:""})}><Plus/> Nouvelle pièce</button>}
    </div>
    <div className={"stk-qrBar"+(sel.size?" active":"")}>
      <label className="stk-qrAll"><input type="checkbox" checked={allOn} onChange={e=>setMany(list,e.target.checked)}/> Tout le filtre ({list.length})</label>
      <select value="" onChange={e=>pickCategory(e.target.value)} aria-label="Sélectionner une catégorie"><option value="">+ Sélectionner une catégorie…</option>
        {ctx.categories.filter(c=>!c.parent_id&&c.actif!==false).map(c=><React.Fragment key={c.id}><option value={c.id}>{c.nom}</option>
          {ctx.categories.filter(x=>Number(x.parent_id)===c.id&&x.actif!==false).map(x=><option key={x.id} value={x.id}>   └ {x.nom}</option>)}</React.Fragment>)}</select>
      <span className="stk-qrCount"><QrCode/><b>{sel.size}</b> pièce(s) sélectionnée(s)</span>
      {sel.size>0&&<button type="button" className="stk-mini" onClick={()=>setSel(new Set())}>Vider</button>}
      <label className="stk-qrGroup"><input type="checkbox" checked={grouped} onChange={e=>{setGrouped(e.target.checked);localStorage.setItem("stk_cat_group",e.target.checked?"1":"0");}}/> Regrouper par catégorie</label>
      <select value={size} onChange={e=>setSize(e.target.value)} aria-label="Taille des étiquettes">{Object.entries(PART_LABEL_SIZES).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select>
      <button type="button" className="primary" disabled={!sel.size||busy} onClick={print}><Printer/> {busy?"Préparation…":"Imprimer les QR"}</button>
    </div>
    <Notice message={msg} onClose={()=>setMsg(null)}/>
    {!list.length?<div className="stk-empty"><Package/>{pieces.length?"Aucune pièce pour ces filtres.":"Le catalogue est vide. Ajoutez la première pièce."}</div>:
    groups.map(([key,label,items])=>{const gOn=items.every(p=>sel.has(p.id));return <div key={key||"all"} className="stk-partSection">
      {label!=null&&<div className="stk-partSectionHead"><h3>{label}</h3><span>{items.length} pièce(s)</span>
        <button type="button" className="stk-mini" onClick={()=>setMany(items,!gOn)}><QrCode/> {gOn?"Désélectionner":"Sélectionner"} la catégorie</button></div>}
      {label==null&&<p className="stk-count">{list.length} pièce(s)</p>}
      <div className="stk-partGrid">{items.map(p=><PartCard key={p.id} p={p} ctx={ctx} qr={qr(p.reference)} selected={sel.has(p.id)} onToggle={()=>toggle(p.id)} onOpen={()=>openPiece(p.id)}/>)}</div>
    </div>;})}
    {edit&&<PartForm api={api} ctx={ctx} initial={edit} onClose={()=>setEdit(null)} onDone={t=>{setEdit(null);setMsg(t);reloadPieces();}}/>}
  </section>;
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
      <div className="stk-pcardMeta"><span>Min <b>{fmt(min)}</b></span><span>Réservé <b>{fmt(p.reservee)}</b></span></div>
      <div className="stk-pcardBar" aria-hidden="true"><i style={{width:pct+"%"}}/>{min>0&&<em style={{left:Math.min(100,min/scale*100)+"%"}}/>}</div>
    </div>
    <footer className="stk-pcardFoot">
      <span className={"stk-crit c-"+(p.criticite||"Moyenne")}>{p.criticite||"Moyenne"}</span>
      {u.length>0&&<span className="stk-chip" title={"Unités : "+u.join(", ")}><Users/>{u.length>2?u.slice(0,2).join(", ")+" +"+(u.length-2):u.join(", ")}</span>}
      {place&&<span className="stk-chip" title="Magasin dédié"><MapPin/>{place}</span>}
      {p.machines.length>0&&<span className="stk-chip"><Wrench/>{p.machines.length}</span>}
      {p.actif===false&&<span className="stk-badge muted">Inactive</span>}
    </footer>
  </article>;
}

export function PartForm({api,ctx,initial,onClose,onDone}){
  const [d,setD]=useState({...initial,documents:initial.documents||[],unites_affectees:unitsOf(initial)}),[busy,setBusy]=useState(false),[err,setErr]=useState("");
  const set=(k,v)=>setD(x=>({...x,[k]:v}));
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
  const submit=async()=>{setBusy(true);setErr("");try{
    const changed=d.id&&canFix&&d.qte_physique!==undefined&&d.qte_physique!==""&&Number(d.qte_physique)!==qCur;
    const {stock,mouvements,qte_physique,...rest}=d;
    const payload=changed?{...rest,qte_physique:Number(d.qte_physique),qte_magasin_id:qMag}:rest;
    const out=await api(d.id?"/api/stock/pieces/"+d.id:"/api/stock/pieces",{method:d.id?"PUT":"POST",body:JSON.stringify(payload)});
    onDone(out?.avertissement?{err:out.avertissement}:{ok:d.id?"Pièce "+d.reference+" modifiée"+(changed?" : stock physique dans "+(qMagInfo?.code||"le magasin")+" passé de "+fmt(qCur)+" à "+fmt(d.qte_physique)+".":"."):"Pièce "+(d.reference||"")+" créée"+(Number(d.qte_initiale)>0?" avec "+d.qte_initiale+" en stock dans "+(mag?.code||"le magasin")+".":".")});}
    catch(e){setErr(e.message);}finally{setBusy(false);}};
  return <Modal title={d.id?"Modifier "+d.reference:"Nouvelle pièce de rechange"} onClose={onClose} onSubmit={submit} busy={busy} wide>
    {err&&<Notice message={{err}}/>}
    <h4 className="stk-formTitle">Identification</h4>
    <div className="stk-form">
      <Field label="Référence interne (unique)"><input value={d.reference||""} disabled={Boolean(d.id)} onChange={e=>set("reference",e.target.value.toUpperCase())} required maxLength={60}/></Field>
      <Field label="Désignation"><input value={d.designation||""} onChange={e=>set("designation",e.target.value)} required maxLength={200}/></Field>
      <Field label="Catégorie"><select value={d.categorie_id||""} onChange={e=>setD(x=>({...x,categorie_id:e.target.value,sous_categorie:""}))}><option value="">—</option>{tops.map(c=><option key={c.id} value={c.id}>{c.nom}</option>)}</select></Field>
      <Field label="Sous-catégorie" hint={d.categorie_id&&!subs.length?"Aucune sous-catégorie : créez-en dans Configuration › Catégories.":undefined}>
        <select value={d.sous_categorie||""} onChange={e=>set("sous_categorie",e.target.value)} disabled={!d.categorie_id||(!subs.length&&!d.sous_categorie)}><option value="">—</option>
          {subs.map(c=><option key={c.id} value={c.nom}>{c.nom}</option>)}{d.sous_categorie&&!subs.some(c=>c.nom===d.sous_categorie)&&<option value={d.sous_categorie}>{d.sous_categorie}</option>}</select></Field>
      <Field label="Fabricant"><input value={d.fabricant||""} onChange={e=>set("fabricant",e.target.value)}/></Field>
      <Field label="Référence fabricant"><input value={d.ref_fabricant||""} onChange={e=>set("ref_fabricant",e.target.value)}/></Field>
      <Field label="Modèle"><input value={d.modele||""} onChange={e=>set("modele",e.target.value)}/></Field>
      <Field label="Unité de mesure"><select value={d.unite||"Pièce"} onChange={e=>set("unite",e.target.value)}>{ctx.unites_mesure.filter(u=>u.actif!==false||u.code===d.unite).map(u=><option key={u.code} value={u.code}>{u.libelle}</option>)}</select></Field>
      <Field label="N° de série (facultatif)"><input value={d.numero_serie||""} onChange={e=>set("numero_serie",e.target.value)}/></Field>
      <Field label="Criticité"><select value={d.criticite} onChange={e=>set("criticite",e.target.value)}><option>Haute</option><option>Moyenne</option><option>Basse</option></select></Field>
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
    <h4 className="stk-formTitle">Stock</h4>
    <div className="stk-form">
      <Field label="Stock minimum" hint="En dessous, la pièce passe en alerte."><input type="number" min="0" step="any" value={d.stock_min??""} onChange={e=>set("stock_min",e.target.value)}/></Field>
      {d.id?<Field label={"Stock physique"+(qMagInfo?" dans "+qMagInfo.code:"")} hint={!canMove?"Modification réservée aux utilisateurs autorisés à faire des mouvements.":!qMag?"Choisissez le magasin dédié pour saisir la quantité.":!canFix?"Ce magasin n'est pas affecté à vos unités.":qRes>0?fmt(qRes)+" réservé(s) : minimum "+fmt(qRes)+".":"La modification est enregistrée dans l'historique des mouvements."}>
          <input type="number" min={qRes||0} step="any" value={qVal} disabled={!canFix} onChange={e=>set("qte_physique",e.target.value)}/></Field>
        :<Field label="Stock physique (quantité disponible)" hint={!canQty?"Saisie réservée aux utilisateurs autorisés à faire des mouvements.":!mag?"Choisissez le magasin dédié pour enregistrer la quantité.":"Enregistrée comme stock initial dans "+mag.code+"."}>
          <input type="number" min="0" step="any" value={d.qte_initiale??""} disabled={!canQty||!mag} onChange={e=>set("qte_initiale",e.target.value)} placeholder="0"/></Field>}
      {ctx.droits.stock_couts?.edit&&<Field label="Prix unitaire (DA, facultatif)" hint="Sert au calcul du coût de maintenance des sorties WO, PM et bons."><input type="number" min="0" step="0.01" inputMode="decimal" value={d.prix_unitaire??""} onChange={e=>set("prix_unitaire",e.target.value)} placeholder="Non renseigné"/></Field>}
    </div>
    <h4 className="stk-formTitle">Documents</h4>
    <div className="stk-form">
      {d.documents.map((doc,i)=><React.Fragment key={i}><Field label={"Document "+(i+1)}><input value={doc.nom} onChange={e=>set("documents",d.documents.map((x,j)=>j===i?{...x,nom:e.target.value}:x))} placeholder="Fiche technique"/></Field>
        <Field label="Lien"><div className="stk-inline"><input type="url" value={doc.url} onChange={e=>set("documents",d.documents.map((x,j)=>j===i?{...x,url:e.target.value}:x))} placeholder="https://…"/><button type="button" className="stk-icon" aria-label="Retirer" onClick={()=>set("documents",d.documents.filter((_,j)=>j!==i))}><Trash2/></button></div></Field></React.Fragment>)}
      <div className="stk-field full"><button type="button" className="stk-ghost" onClick={()=>set("documents",[...d.documents,{nom:"",url:""}])}><FileText/> Ajouter un document</button></div>
    </div>
    {!d.id&&<><h4 className="stk-formTitle">Machines compatibles</h4>
      <MachinesPicker machines={ctx.machines} value={d.machines||[]} onChange={v=>set("machines",v)}/></>}
    {d.id&&<label className="stk-check"><input type="checkbox" checked={d.actif!==false} onChange={e=>set("actif",e.target.checked)}/> Pièce active</label>}
  </Modal>;
}

function MachinesPicker({machines,value,onChange}){
  const [q,setQ]=useState("");
  const hits=q.length<1?[]:machines.filter(m=>!value.includes(m.tag)&&matches(q,m.tag,m.designation)).slice(0,8);
  return <div className="stk-machinePick">
    <div className="stk-chips">{value.map(t=><span key={t} className="stk-chip">{t}<button type="button" aria-label={"Retirer "+t} onClick={()=>onChange(value.filter(x=>x!==t))}>×</button></span>)}</div>
    <input placeholder="Tapez un TAG ou une désignation de machine…" value={q} onChange={e=>setQ(e.target.value)}/>
    {hits.length>0&&<div className="stk-hits">{hits.map(m=><button type="button" key={m.tag} onClick={()=>{onChange([...value,m.tag]);setQ("");}}><strong>{m.tag}</strong> {m.designation}<small>{m.unite}</small></button>)}</div>}
  </div>;
}

export function PartDetail({api,ctx,id,reference,onClose,reloadPieces,onNavigate,onLocate,onRequest}){
  const [p,setP]=useState(null),[err,setErr]=useState(""),[tab,setTab]=useState("stock"),[edit,setEdit]=useState(false),[qr,setQr]=useState(""),[link,setLink]=useState({machine_tag:"",quantite_par_machine:1,critique:false}),[msg,setMsg]=useState(null);
  const load=()=>api(reference?"/api/stock/scan/"+encodeURIComponent(reference):"/api/stock/pieces/"+(p?.id||id)).then(setP).catch(e=>setErr(e.message));
  useEffect(()=>{load();},[id,reference]);
  useEffect(()=>{if(p?.reference)partQrDataUrl(p.reference).then(setQr).catch(()=>{});},[p?.reference]);
  const addLink=async()=>{try{await api("/api/stock/pieces/"+p.id+"/machines",{method:"POST",body:JSON.stringify(link)});setLink({machine_tag:"",quantite_par_machine:1,critique:false});setMsg({ok:"Machine associée."});load();reloadPieces?.();}catch(e){setMsg({err:e.message});}};
  const removeLink=async l=>{if(!window.confirm("Retirer "+l.machine_tag+" des machines compatibles ?"))return;try{await api("/api/stock/piece-machines/"+l.id,{method:"DELETE"});load();reloadPieces?.();}catch(e){setMsg({err:e.message});}};
  const printQr=()=>{const w=window.open("","_blank","width=420,height=560");if(!w)return;
    w.document.write(`<html><head><title>QR ${p.reference}</title><style>body{font-family:Arial;text-align:center;margin:24px}img{width:62mm;height:62mm}h2{margin:8px 0 2px;font-size:18px}p{margin:0;font-size:12px}</style></head><body><img src="${qr}"/><h2>${p.reference.replace(/</g,"&lt;")}</h2><p>${String(p.designation).replace(/</g,"&lt;")}</p><script>window.onload=()=>{window.print();}</`+`script></body></html>`);w.document.close();};
  if(err)return <Modal title="Pièce" onClose={onClose}><Notice message={{err}}/></Modal>;
  if(!p)return <Modal title="Chargement…" onClose={onClose}><div className="stk-skel"/></Modal>;
  if(edit)return <PartForm api={api} ctx={ctx} initial={p} onClose={()=>setEdit(false)} onDone={m=>{setEdit(false);setMsg(m);load();reloadPieces?.();}}/>;
  const [s,tone]=status(p);
  return <Modal title={p.reference+" — "+p.designation} onClose={onClose} wide footer={<>
      {onLocate&&<button type="button" onClick={()=>{onClose();onLocate(p);}}><MapPin/> Voir sur le plan</button>}
      {ctx.droits.stock_bons?.create&&(onRequest||onNavigate)&&<button type="button" onClick={()=>{onClose();onRequest?onRequest(p):onNavigate("stock",{tab:"bons",nouvelle:true,piece_id:p.id});}}><ClipboardList/> Demander cette pièce</button>}
      {ctx.droits.stock.edit&&<button type="button" className="primary" onClick={()=>setEdit(true)}><Pencil/> Modifier</button>}</>}>
    <Notice message={msg} onClose={()=>setMsg(null)}/>
    <div className="stk-detailHead">
      {p.image_url?<img className="stk-detailImg" src={p.image_url} alt=""/>:<span className="stk-partIcon big"><Package/></span>}
      <div className="stk-detailInfo">
        <div className="stk-chips"><span className={"stk-badge "+tone}>{s}</span><Badge value={p.criticite}/>{p.actif===false&&<span className="stk-badge muted">Inactive</span>}</div>
        <dl><dt>Catégorie</dt><dd>{[p.categorie,p.sous_categorie].filter(Boolean).join(" / ")||"—"}</dd><dt>Fabricant</dt><dd>{p.fabricant||"—"}</dd>
          <dt>Réf. fabricant</dt><dd>{p.ref_fabricant||"—"}</dd><dt>Modèle</dt><dd>{p.modele||"—"}</dd><dt>Unité de mesure</dt><dd>{p.unite}</dd>
          <dt>Unités dédiées</dt><dd>{unitsOf(p).length?unitsOf(p).map(u=>localisationName(u)||u).join(", "):"Commune à toutes"}</dd><dt>Magasin dédié</dt><dd>{placeLabel(p,ctx)||"—"}</dd>{p.numero_serie&&<><dt>N° série</dt><dd>{p.numero_serie}</dd></>}</dl>
        {p.description&&<p className="stk-desc">{p.description}</p>}
        {p.documents?.length>0&&<div className="stk-chips">{p.documents.map((d,i)=><a key={i} className="stk-chip" href={d.url} target="_blank" rel="noreferrer"><FileText/>{d.nom||"Document"}</a>)}</div>}
      </div>
      {qr&&<div className="stk-qr"><img src={qr} alt={"QR code "+p.reference}/><div><button type="button" className="stk-mini" onClick={printQr}><Printer/> Imprimer</button>
        <a className="stk-mini" href={qr} download={"QR_"+p.reference+".png"}><Download/> PNG</a></div><small>{partUrl(p.reference).replace(/^https?:\/\//,"")}</small></div>}
    </div>
    <div className="stk-kpiRow"><div><span>Physique</span><strong>{fmt(p.physique)}</strong></div><div><span>Réservé</span><strong>{fmt(p.reservee)}</strong></div><div><span>Disponible</span><strong>{fmt(p.disponible)}</strong></div>
      <div><span>Stock minimum</span><strong>{fmt(p.stock_min)}</strong></div>{ctx.droits.stock_couts?.view&&<div><span>Prix unitaire</span><strong>{p.prix_unitaire!=null?money(p.prix_unitaire):"—"}</strong></div>}</div>
    <div className="stk-subtabs" role="tablist">{[["stock","Stock par magasin"],["machines","Machines ("+p.machines.length+")"],["historique","Historique ("+p.mouvements.length+")"]].map(([k,l])=><button key={k} type="button" className={tab===k?"active":""} onClick={()=>setTab(k)}>{l}</button>)}</div>
    {tab==="stock"&&(p.stock.length?<div className="tableWrap stk-table"><table><thead><tr><th>Magasin</th><th>Emplacements</th><th className="num">Physique</th><th className="num">Réservé</th><th className="num">Disponible</th></tr></thead>
      <tbody>{p.stock.map(s=><tr key={s.magasin_id}><td><strong>{s.code}</strong><small>{s.nom}</small></td><td>{s.emplacements.map((e,i)=><span key={i} className="stk-chip">{e.code} · {fmt(e.qte)}</span>)}</td><td className="num">{fmt(s.physique)}</td><td className="num">{fmt(s.reservee)}</td><td className="num strong">{fmt(s.disponible)}</td></tr>)}</tbody></table></div>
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
      <tbody>{p.mouvements.map(m=>{const res=m.type==="RESERVATION"||m.type==="LIBERATION";const q=res?m.variation_reservee:m.quantite;return <tr key={m.id}><td className="nowrap">{dateTime(m.cree_le)}</td><td><span className={"stk-type t-"+m.type}>{ctx.types[m.type]}</span></td><td>{ctx.magasins.find(x=>x.id===m.magasin_id)?.code}</td>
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
