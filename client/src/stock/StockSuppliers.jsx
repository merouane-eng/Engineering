// Fournisseurs : fiches (coordonnées, contact, délai, devise, NIF / RC, évaluation) et pièces fournies.
import { Paged } from "../table/Pager.jsx";
import React,{useEffect,useState} from "react";
import {Search,Plus,Pencil,Truck,Phone,Mail,Globe,MapPin,Package,Star,Ban,RotateCcw,Trash2,Clock,User} from "lucide-react";
import {matches,Modal,Badge,Notice,Field,ExcelTools,critLabel} from "./stockShared.jsx";

const EMPTY={nom:"",code:"",origine:"Local",pays:"Algérie",ville:"",adresse:"",contact_nom:"",contact_fonction:"",telephone:"",email:"",site_web:"",
  devise:"DZD",delai_jours:"",conditions_paiement:"",nif:"",rc:"",specialites:"",evaluation:"",notes:"",actif:true};

export function StockSuppliers({api,ctx,reloadCtx}){
  const [rows,setRows]=useState(null),[q,setQ]=useState(""),[orig,setOrig]=useState(""),[actifs,setActifs]=useState("1"),[edit,setEdit]=useState(null),[parts,setParts]=useState(null),[msg,setMsg]=useState(null);
  const canEdit=Boolean(ctx.droits.stock?.edit);
  const load=()=>api("/api/stock/fournisseurs").then(setRows).catch(e=>setMsg({err:e.message}));
  useEffect(()=>{load();},[]);
  const done=t=>{setEdit(null);setMsg({ok:t});load();reloadCtx?.();};
  const toggle=async f=>{try{await api("/api/stock/fournisseurs/"+f.id,{method:"PUT",body:JSON.stringify({...f,actif:f.actif===false})});done(f.actif===false?"Fournisseur réactivé.":"Fournisseur désactivé.");}catch(e){setMsg({err:e.message});}};
  const remove=async f=>{if(!window.confirm("Supprimer définitivement le fournisseur « "+f.nom+" » ? Les pièces liées gardent son nom mais perdent le lien."))return;
    try{await api("/api/stock/fournisseurs/"+f.id,{method:"DELETE"});done("Fournisseur supprimé.");}catch(e){setMsg({err:e.message});}};
  const list=(rows||[]).filter(f=>(actifs!=="1"||f.actif!==false)&&(!orig||f.origine===orig)
    &&matches(q,f.nom,f.code,f.pays,f.ville,f.contact_nom,f.specialites,f.telephone,f.email));
  const total=(rows||[]).filter(f=>f.actif!==false),etr=total.filter(f=>f.origine==="Étranger").length;
  return <section className="stk-panel">
    <div className="stk-toolbar wrap">
      <div className="stk-search"><Search/><input placeholder="Nom, pays, contact, spécialité…" value={q} onChange={e=>setQ(e.target.value)}/></div>
      <select value={orig} onChange={e=>setOrig(e.target.value)} aria-label="Origine"><option value="">Locaux et étrangers</option><option value="Local">Locaux</option><option value="Étranger">Étrangers</option></select>
      <select value={actifs} onChange={e=>setActifs(e.target.value)} aria-label="État"><option value="1">Actifs</option><option value="">Tous</option></select>
      <ExcelTools api={api} sheet="fournisseurs" canImport={canEdit} onImported={load}/>
      {canEdit&&<button className="primary" type="button" onClick={()=>setEdit({...EMPTY})}><Plus/> Nouveau fournisseur</button>}
    </div>
    <Notice message={msg} onClose={()=>setMsg(null)}/>
    {rows&&rows.length>0&&<div className="stk-supSummary"><span><strong>{total.length}</strong> fournisseur(s) actif(s)</span><span><strong>{total.length-etr}</strong> local(aux)</span><span><strong>{etr}</strong> étranger(s)</span></div>}
    {!rows?<div className="stk-skel"/>:!list.length?<div className="stk-empty"><Truck/>{rows.length?"Aucun fournisseur ne correspond.":"Aucun fournisseur. Ajoutez vos fournisseurs locaux et étrangers pour les choisir dans le catalogue."}</div>:
    <Paged rows={list} resetKey={[q,orig,actifs].join("|")} unit="fournisseur(s)">{pageRows=><div className="stk-cards stk-supGrid">{pageRows.map(f=><article key={f.id} className={"stk-card stk-supCard"+(f.actif===false?" off":"")}>
      <header>{f.code&&<span className="stk-code">{f.code}</span>}<span className={"stk-badge "+(f.origine==="Étranger"?"info":"ok")}>{f.origine||"Origine ?"}</span>
        {f.actif===false&&<Badge value="Inactif"/>}{f.evaluation&&<span className="stk-stars" aria-label={f.evaluation+" sur 5"}>{[1,2,3,4,5].map(i=><Star key={i} className={i<=f.evaluation?"on":""}/>)}</span>}</header>
      <h3>{f.nom}</h3>
      {f.specialites&&<p className="stk-supSpec">{f.specialites}</p>}
      <ul className="stk-supInfo">
        {(f.ville||f.pays)&&<li><MapPin/><span>{[f.ville,f.pays].filter(Boolean).join(", ")}</span></li>}
        {f.contact_nom&&<li><User/><span>{f.contact_nom}{f.contact_fonction?" · "+f.contact_fonction:""}</span></li>}
        {f.telephone&&<li><Phone/><a href={"tel:"+f.telephone.replace(/\s/g,"")}>{f.telephone}</a></li>}
        {f.email&&<li><Mail/><a href={"mailto:"+f.email}>{f.email}</a></li>}
        {f.site_web&&<li><Globe/><a href={f.site_web} target="_blank" rel="noreferrer">{f.site_web.replace(/^https?:\/\//,"")}</a></li>}
        {(f.delai_jours!=null||f.devise)&&<li><Clock/><span>{f.delai_jours!=null?"Délai "+f.delai_jours+" j":""}{f.delai_jours!=null&&f.devise?" · ":""}{f.devise?"Devise "+f.devise:""}</span></li>}
      </ul>
      <footer>
        <button type="button" className="stk-mini" onClick={()=>setParts(f)}><Package/> {f.pieces} pièce(s)</button>
        {canEdit&&<button type="button" className="stk-mini" onClick={()=>setEdit({...EMPTY,...f})}><Pencil/> Modifier</button>}
        {canEdit&&<button type="button" className="stk-mini" onClick={()=>toggle(f)}>{f.actif===false?<><RotateCcw/> Réactiver</>:<><Ban/> Désactiver</>}</button>}
        {ctx.admin&&<button type="button" className="stk-mini danger" onClick={()=>remove(f)} aria-label={"Supprimer "+f.nom}><Trash2/></button>}
      </footer>
    </article>)}</div>}</Paged>}
    {edit&&<SupplierForm api={api} initial={edit} onClose={()=>setEdit(null)} onDone={done}/>}
    {parts&&<SupplierParts api={api} supplier={parts} onClose={()=>setParts(null)}/>}
  </section>;
}

function SupplierForm({api,initial,onClose,onDone}){
  const [d,setD]=useState(Object.fromEntries(Object.entries(initial).map(([k,v])=>[k,v??""]))),[busy,setBusy]=useState(false),[err,setErr]=useState("");
  const set=(k,v)=>setD(x=>({...x,[k]:v}));
  const submit=async()=>{setBusy(true);setErr("");try{
    await api(d.id?"/api/stock/fournisseurs/"+d.id:"/api/stock/fournisseurs",{method:d.id?"PUT":"POST",body:JSON.stringify(d)});
    onDone(d.id?"Fournisseur modifié.":"Fournisseur « "+d.nom+" » ajouté.");}catch(e){setErr(e.message);}finally{setBusy(false);}};
  return <Modal title={d.id?"Modifier "+initial.nom:"Nouveau fournisseur"} onClose={onClose} onSubmit={submit} busy={busy} wide>
    {err&&<Notice message={{err}}/>}
    <h4 className="stk-formTitle">Identité</h4>
    <div className="stk-form">
      <Field label="Nom du fournisseur"><input value={d.nom} onChange={e=>set("nom",e.target.value)} required maxLength={160}/></Field>
      <Field label="Code (facultatif)"><input value={d.code} onChange={e=>set("code",e.target.value.toUpperCase())} maxLength={30} placeholder="ex. SKF"/></Field>
      <div className="stk-field"><span>Origine</span><div className="stk-seg" role="radiogroup" aria-label="Origine">
        {["Local","Étranger"].map(o=><button type="button" key={o} role="radio" aria-checked={d.origine===o} className={d.origine===o?"on":""}
          onClick={()=>setD(x=>({...x,origine:o,pays:o==="Local"&&!x.pays?"Algérie":o==="Étranger"&&x.pays==="Algérie"?"":x.pays,devise:o==="Local"?"DZD":x.devise==="DZD"?"USD":x.devise}))}>{o}</button>)}</div></div>
      <Field label="Spécialités" hint="Familles de pièces fournies."><input value={d.specialites} onChange={e=>set("specialites",e.target.value)} maxLength={300} placeholder="ex. Roulements, pneumatique"/></Field>
    </div>
    <h4 className="stk-formTitle">Adresse et contact</h4>
    <div className="stk-form">
      <Field label="Pays"><input value={d.pays} onChange={e=>set("pays",e.target.value)} maxLength={80}/></Field>
      <Field label="Ville"><input value={d.ville} onChange={e=>set("ville",e.target.value)} maxLength={80}/></Field>
      <Field label="Adresse" full><input value={d.adresse} onChange={e=>set("adresse",e.target.value)} maxLength={300}/></Field>
      <Field label="Personne à contacter"><input value={d.contact_nom} onChange={e=>set("contact_nom",e.target.value)} maxLength={120}/></Field>
      <Field label="Fonction du contact"><input value={d.contact_fonction} onChange={e=>set("contact_fonction",e.target.value)} maxLength={120}/></Field>
      <Field label="Téléphone"><input type="tel" value={d.telephone} onChange={e=>set("telephone",e.target.value)} maxLength={60}/></Field>
      <Field label="E-mail"><input type="email" value={d.email} onChange={e=>set("email",e.target.value)} maxLength={160}/></Field>
      <Field label="Site web" full><input value={d.site_web} onChange={e=>set("site_web",e.target.value)} maxLength={200} placeholder="https://…"/></Field>
    </div>
    <h4 className="stk-formTitle">Conditions commerciales</h4>
    <div className="stk-form">
      <Field label="Devise habituelle"><select value={d.devise} onChange={e=>set("devise",e.target.value)}><option value="DZD">Dinar algérien (DA)</option><option value="USD">Dollar américain ($)</option><option value="EUR">Euro (€)</option></select></Field>
      <Field label="Délai de livraison habituel (jours)"><input type="number" min="0" max="3650" step="1" inputMode="numeric" value={d.delai_jours} onChange={e=>set("delai_jours",e.target.value)}/></Field>
      <Field label="Conditions de paiement"><input value={d.conditions_paiement} onChange={e=>set("conditions_paiement",e.target.value)} maxLength={200} placeholder="ex. 30 jours fin de mois"/></Field>
      <div className="stk-field"><span>Évaluation</span><div className="stk-starPick" role="radiogroup" aria-label="Évaluation">
        {[1,2,3,4,5].map(i=><button type="button" key={i} role="radio" aria-checked={Number(d.evaluation)===i} aria-label={i+" sur 5"} className={i<=Number(d.evaluation||0)?"on":""}
          onClick={()=>set("evaluation",Number(d.evaluation)===i?"":i)}><Star/></button>)}</div></div>
      <Field label="NIF"><input value={d.nif} onChange={e=>set("nif",e.target.value)} maxLength={40}/></Field>
      <Field label="RC (registre de commerce)"><input value={d.rc} onChange={e=>set("rc",e.target.value)} maxLength={40}/></Field>
      <Field label="Notes" full><textarea rows={2} value={d.notes} onChange={e=>set("notes",e.target.value)} maxLength={1000}/></Field>
    </div>
  </Modal>;
}

function SupplierParts({api,supplier,onClose}){
  const [rows,setRows]=useState(null),[err,setErr]=useState("");
  useEffect(()=>{api("/api/stock/fournisseurs/"+supplier.id+"/pieces").then(setRows).catch(e=>setErr(e.message));},[supplier.id]);
  return <Modal title={"Pièces fournies par "+supplier.nom} onClose={onClose}>
    {err&&<Notice message={{err}}/>}
    {!rows?<div className="stk-skel"/>:!rows.length?<div className="stk-empty"><Package/>Aucune pièce liée. Choisissez ce fournisseur dans le formulaire d'une pièce du catalogue.</div>:
      <Paged rows={rows} unit="pièce(s)">{pageRows=><div className="tableWrap stk-table compact"><table><thead><tr><th>Référence</th><th>Désignation</th><th>Criticité</th><th>Origine</th></tr></thead>
        <tbody>{pageRows.map(p=><tr key={p.id} className={p.actif===false?"off":""}><td><strong>{p.reference}</strong></td><td>{p.designation}</td><td>{critLabel(p.criticite)}</td><td>{p.origine||"—"}</td></tr>)}</tbody></table></div>}</Paged>}
  </Modal>;
}
