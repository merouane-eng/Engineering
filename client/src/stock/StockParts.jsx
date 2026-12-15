// Catalogue des pièces de rechange, fiche pièce (stock, compatibilité machines, historique, QR).
import React,{useEffect,useMemo,useState} from "react";
import {Search,Plus,Package,Pencil,QrCode,Printer,Download,Trash2,Link2,FileText,Wrench,MapPin,Users} from "lucide-react";
import {localisationName} from "../locationModel.js";
import {fmt,dateTime,matches,Modal,Badge,Notice,Field} from "./stockShared.jsx";
import {partQrDataUrl,partUrl} from "../qr/qrModel.js";

const status=p=>Number(p.disponible)<=0?["Rupture","bad"]:Number(p.stock_min)>0&&p.disponible<p.stock_min?["Sous le minimum","warn"]:["Disponible","ok"];
const unitName=u=>u?(localisationName(u)||u):"";
const unitsOf=p=>Array.isArray(p.unites_affectees)&&p.unites_affectees.length?p.unites_affectees:p.unite_affectee?[p.unite_affectee]:[];
// Libellé d'affectation : unité et magasin / emplacement dédiés.
export function placeLabel(p,ctx){
  const m=ctx.magasins.find(x=>x.id===Number(p.magasin_id)),e=m?.emplacements.find(x=>x.id===Number(p.emplacement_id));
  return [m?.code,e?.code].filter(Boolean).join(" · ");
}

export function PartsCatalogue({api,ctx,pieces,reloadPieces,openPiece}){
  const [q,setQ]=useState(""),[cat,setCat]=useState(""),[crit,setCrit]=useState(""),[etat,setEtat]=useState(""),[actifs,setActifs]=useState("1"),[unit,setUnit]=useState(""),[mag,setMag]=useState(""),[edit,setEdit]=useState(null),[msg,setMsg]=useState(null);
  const units=[...new Set(pieces.flatMap(unitsOf))].sort();
  const list=pieces.filter(p=>matches(q,p.reference,p.designation,p.fabricant,p.ref_fabricant,p.modele,p.sous_categorie,p.machines.join(" "))&&(!cat||String(p.categorie_id)===cat||String(ctx.categories.find(c=>c.id===p.categorie_id)?.parent_id)===cat)&&(!crit||p.criticite===crit)
    &&(!etat||status(p)[0]===etat)&&(actifs!=="1"||p.actif!==false)&&(!unit||(unit==="-"?!unitsOf(p).length:unitsOf(p).includes(unit)))&&(!mag||String(p.magasin_id)===mag)).sort((a,b)=>a.reference.localeCompare(b.reference));
  return <section className="stk-panel">
    <div className="stk-toolbar wrap">
      <div className="stk-search"><Search/><input placeholder="Référence, désignation, fabricant, machine…" value={q} onChange={e=>setQ(e.target.value)}/></div>
      <select value={cat} onChange={e=>setCat(e.target.value)}><option value="">Toutes catégories</option>{ctx.categories.map(c=><option key={c.id} value={c.id}>{c.nom}</option>)}</select>
      <select value={crit} onChange={e=>setCrit(e.target.value)}><option value="">Toute criticité</option><option>Haute</option><option>Moyenne</option><option>Basse</option></select>
      <select value={etat} onChange={e=>setEtat(e.target.value)}><option value="">Tous les états</option><option>Disponible</option><option>Sous le minimum</option><option>Rupture</option></select>
      <select value={unit} onChange={e=>setUnit(e.target.value)} aria-label="Unité"><option value="">Toutes unités</option><option value="-">Pièces communes</option>{units.map(u=><option key={u} value={u}>{unitName(u)}</option>)}</select>
      <select value={mag} onChange={e=>setMag(e.target.value)} aria-label="Magasin"><option value="">Tous magasins</option>{ctx.magasins.map(m=><option key={m.id} value={m.id}>{m.code}</option>)}</select>
      <select value={actifs} onChange={e=>setActifs(e.target.value)}><option value="1">Actives</option><option value="">Toutes</option></select>
      {ctx.droits.stock.edit&&<button className="primary" type="button" onClick={()=>setEdit({criticite:"Moyenne",unite:"Pièce",actif:true,machines:[],stock_min:0,qte_initiale:"",unites_affectees:!ctx.admin&&ctx.unites.length===1?[ctx.unites[0]]:[],magasin_id:ctx.mes_magasins.length===1?ctx.mes_magasins[0]:""})}><Plus/> Nouvelle pièce</button>}
    </div>
    <Notice message={msg} onClose={()=>setMsg(null)}/>
    <p className="stk-count">{list.length} pièce(s)</p>
    {!list.length?<div className="stk-empty"><Package/>{pieces.length?"Aucune pièce pour ces filtres.":"Le catalogue est vide. Ajoutez la première pièce."}</div>:
    <div className="stk-partGrid">{list.map(p=>{const [s,tone]=status(p);return <button type="button" key={p.id} className={"stk-part"+(p.actif===false?" off":"")} onClick={()=>openPiece(p.id)}>
      <div className="stk-partTop">{p.image_url?<img src={p.image_url} alt="" loading="lazy"/>:<span className="stk-partIcon"><Package/></span>}
        <div><span className="stk-code">{p.reference}</span><strong>{p.designation}</strong><small>{[p.categorie,p.sous_categorie,p.fabricant,p.ref_fabricant].filter(Boolean).join(" · ")||"—"}</small></div></div>
      <div className="stk-partNums"><div><span>Disponible</span><strong>{fmt(p.disponible)}</strong></div><div><span>Réservé</span><strong>{fmt(p.reservee)}</strong></div><div><span>Min</span><strong>{fmt(p.stock_min)}</strong></div></div>
      <div className="stk-partFoot"><span className={"stk-badge "+tone}>{s}</span><Badge value={p.criticite}/>{unitsOf(p).length>0&&<span className="stk-chip" title={"Unités : "+unitsOf(p).join(", ")}><Users/>{unitsOf(p).length>2?unitsOf(p).slice(0,2).join(", ")+" +"+(unitsOf(p).length-2):unitsOf(p).join(", ")}</span>}{placeLabel(p,ctx)&&<span className="stk-chip" title="Magasin dédié"><MapPin/>{placeLabel(p,ctx)}</span>}{p.machines.length>0&&<span className="stk-chip"><Wrench/>{p.machines.length} machine(s)</span>}{p.actif===false&&<span className="stk-badge muted">Inactive</span>}</div>
    </button>;})}</div>}
    {edit&&<PartForm api={api} ctx={ctx} initial={edit} onClose={()=>setEdit(null)} onDone={t=>{setEdit(null);setMsg(t);reloadPieces();}}/>}
  </section>;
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
  const canQty=!d.id&&ctx.droits.stock_mouvements.create;
  const submit=async()=>{setBusy(true);setErr("");try{
    const out=await api(d.id?"/api/stock/pieces/"+d.id:"/api/stock/pieces",{method:d.id?"PUT":"POST",body:JSON.stringify(d)});
    onDone(out?.avertissement?{err:out.avertissement}:{ok:d.id?"Pièce "+d.reference+" modifiée.":"Pièce "+(d.reference||"")+" créée"+(Number(d.qte_initiale)>0?" avec "+d.qte_initiale+" en stock dans "+(mag?.code||"le magasin")+".":".")});}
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
      <div className="stk-field full"><span>Unités ({d.unites_affectees.length?d.unites_affectees.length+" choisie(s)":"aucune : commune à toutes"})</span>
        <div className="stk-unitGrid">{[...new Set([...units,...d.unites_affectees])].map(u=>{const on=d.unites_affectees.includes(u);
          return <label key={u} className={on?"on":""}><input type="checkbox" checked={on} onChange={()=>setD(x=>({...x,unites_affectees:on?x.unites_affectees.filter(y=>y!==u):[...x.unites_affectees,u]}))}/>{localisationName(u,{withSite:true})||u}</label>;})}</div></div>
      <Field label="Magasin (entrepôt) dédié"><select value={d.magasin_id||""} onChange={e=>setD(x=>({...x,magasin_id:e.target.value,emplacement_id:""}))}><option value="">Aucun magasin dédié</option>
        {mags.map(m=><option key={m.id} value={m.id}>{m.code} — {m.nom}</option>)}{mag&&!mags.includes(mag)&&<option value={mag.id}>{mag.code} — {mag.nom}</option>}</select></Field>
      <Field label="Emplacement"><select value={d.emplacement_id||""} onChange={e=>set("emplacement_id",e.target.value)} disabled={!mag}><option value="">{mag?"—":"Choisissez d'abord un magasin"}</option>
        {(mag?.emplacements||[]).filter(e=>e.actif!==false||e.id===Number(d.emplacement_id)).map(e=><option key={e.id} value={e.id}>{e.code}{e.nom?" — "+e.nom:""}</option>)}</select></Field>
    </div>
    <h4 className="stk-formTitle">Stock</h4>
    <div className="stk-form">
      <Field label="Stock minimum" hint="En dessous, la pièce passe en alerte."><input type="number" min="0" step="any" value={d.stock_min??""} onChange={e=>set("stock_min",e.target.value)}/></Field>
      {d.id?<Field label="Stock physique (quantité disponible)" hint="Pour corriger la quantité, faites un mouvement (entrée, sortie ou ajustement)."><input value={fmt(d.physique)+" (disponible "+fmt(d.disponible)+")"} disabled/></Field>
        :<Field label="Stock physique (quantité disponible)" hint={!canQty?"Saisie réservée aux utilisateurs autorisés à faire des mouvements.":!mag?"Choisissez le magasin dédié pour enregistrer la quantité.":"Enregistrée comme stock initial dans "+mag.code+"."}>
          <input type="number" min="0" step="any" value={d.qte_initiale??""} disabled={!canQty||!mag} onChange={e=>set("qte_initiale",e.target.value)} placeholder="0"/></Field>}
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

export function PartDetail({api,ctx,id,reference,onClose,reloadPieces,onNavigate,onLocate}){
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
      {ctx.droits.stock.create&&onNavigate&&<button type="button" onClick={()=>{onClose();onNavigate("stock",{tab:"demandes",nouvelle:true,piece_id:p.id});}}>Demander pour un WO</button>}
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
      <div><span>Stock minimum</span><strong>{fmt(p.stock_min)}</strong></div></div>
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
