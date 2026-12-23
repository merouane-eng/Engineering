// Paramètres > Informations de la société : coordonnées, identifiants légaux et logo
// affichés sur tous les documents imprimés (WO, PM, rapports, bons de sortie).
import React,{useEffect,useRef,useState} from "react";
import {Building2,Upload,Trash2,Save,ImageIcon,RotateCcw} from "lucide-react";
import {loadCompany,saveCompany} from "./printDocs.js";
import {uiLocale} from "../projects/projectI18n.js";
import "./print.css";

const EMPTY={nom:"",activite:"",adresse:"",ville:"",pays:"",telephone:"",email:"",site_web:"",registre_commerce:"",nif:"",nis:"",article_imposition:"",pied_de_page:"",couleur:"#0f4c81",logo:""};
const MAX_SIDE=600;

// Réduit le logo (PNG/JPG/WEBP) à 600 px maximum, fond transparent conservé (PNG). Le SVG est gardé tel quel.
function readLogo(file){
  return new Promise((resolve,reject)=>{
    if(!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type))return reject(new Error("Format non pris en charge : utilisez PNG, JPG, WEBP ou SVG."));
    if(file.size>8*1024*1024)return reject(new Error("Fichier trop volumineux (8 Mo maximum)."));
    const reader=new FileReader();
    reader.onerror=()=>reject(new Error("Lecture du fichier impossible."));
    reader.onload=()=>{
      const url=String(reader.result||"");
      if(file.type==="image/svg+xml"){if(url.length>500000)return reject(new Error("SVG trop volumineux (350 Ko maximum)."));return resolve(url);}
      const img=new Image();
      img.onerror=()=>reject(new Error("Image illisible."));
      img.onload=()=>{
        const r=Math.min(1,MAX_SIDE/Math.max(img.width,img.height));
        const c=document.createElement("canvas");c.width=Math.max(1,Math.round(img.width*r));c.height=Math.max(1,Math.round(img.height*r));
        c.getContext("2d").drawImage(img,0,0,c.width,c.height);
        let out=c.toDataURL("image/png");
        if(out.length>500000)out=c.toDataURL("image/webp",0.9);
        if(out.length>500000)return reject(new Error("Logo trop lourd même après réduction : utilisez une image plus simple."));
        resolve(out);
      };
      img.src=url;
    };
    reader.readAsDataURL(file);
  });
}

export default function CompanySettings(){
  const [form,setForm]=useState(EMPTY),[saved,setSaved]=useState(EMPTY),[meta,setMeta]=useState(null),[busy,setBusy]=useState(false),[msg,setMsg]=useState(null),[drag,setDrag]=useState(false);
  const fileRef=useRef(null);
  useEffect(()=>{loadCompany(true).then(d=>{const v={...EMPTY,...Object.fromEntries(Object.entries(d||{}).filter(([k,x])=>k in EMPTY&&x!=null)),couleur:d?.couleur||EMPTY.couleur};setForm(v);setSaved(v);setMeta(d?.modifie_le?{le:d.modifie_le,par:d.modifie_par}:null);});},[]);
  const set=k=>e=>setForm(f=>({...f,[k]:e.target.value}));
  const dirty=JSON.stringify(form)!==JSON.stringify(saved);
  const pick=async file=>{if(!file)return;setMsg(null);try{const logo=await readLogo(file);setForm(f=>({...f,logo}));}catch(e){setMsg({err:e.message});}};
  const submit=async e=>{e.preventDefault();setBusy(true);setMsg(null);
    try{const d=await saveCompany(form);const v={...EMPTY,...Object.fromEntries(Object.entries(d||{}).filter(([k,x])=>k in EMPTY&&x!=null)),couleur:d?.couleur||EMPTY.couleur};setForm(v);setSaved(v);setMeta({le:d.modifie_le,par:d.modifie_par});setMsg({ok:"Informations enregistrées. Elles apparaissent sur tous les documents imprimés."});}
    catch(err){setMsg({err:err.message});}finally{setBusy(false);}};
  const field=(k,label,props={})=><label className={props.full?"full":""}>{label}{props.area?<textarea value={form[k]} maxLength={600} onChange={set(k)} placeholder={props.placeholder}/>:<input value={form[k]} maxLength={400} onChange={set(k)} placeholder={props.placeholder} type={props.type||"text"}/>}</label>;
  const contact=[form.adresse,[form.ville,form.pays].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
  const legal=[form.registre_commerce&&"RC : "+form.registre_commerce,form.nif&&"NIF : "+form.nif,form.nis&&"NIS : "+form.nis].filter(Boolean).join(" · ");
  return <form className="co-settings" onSubmit={submit}>
    <div className="co-head"><span className="co-badge"><Building2 size={20}/></span><div><h3>Informations de la société</h3><p>Logo et coordonnées imprimés en en-tête de tous les documents : work orders, PM, rapports et bons de sortie.</p></div></div>
    <div className="co-layout">
      <div className="co-grid">
        {field("nom","Nom de la société",{placeholder:"Nom de votre société"})}
        {field("activite","Activité / slogan",{placeholder:"Ex. : Maintenance industrielle"})}
        {field("adresse","Adresse",{full:true})}
        {field("ville","Ville")}{field("pays","Pays")}
        {field("telephone","Téléphone",{type:"tel"})}{field("email","E-mail",{type:"email"})}
        {field("site_web","Site web",{full:true,placeholder:"www.exemple.com"})}
        <h4>Identifiants légaux</h4>
        {field("registre_commerce","Registre du commerce (RC)")}{field("nif","NIF")}
        {field("nis","NIS")}{field("article_imposition","Article d'imposition (AI)")}
        <h4>Mise en page</h4>
        <label>Couleur des documents<span className="co-color"><input type="color" value={form.couleur||"#0f4c81"} onChange={set("couleur")} aria-label="Couleur des documents"/><input value={form.couleur} onChange={set("couleur")} maxLength={7}/></span></label>
        {field("pied_de_page","Mention en pied de page",{full:true,area:true,placeholder:"Ex. : Document interne — ne pas diffuser"})}
      </div>
      <div>
        <div className={"co-logoBox"+(drag?" drag":"")} onDragOver={e=>{e.preventDefault();setDrag(true);}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);pick(e.dataTransfer.files?.[0]);}}>
          {form.logo?<img src={form.logo} alt="Logo de la société"/>:<ImageIcon size={40} opacity={.5}/>}
          <small>{form.logo?"Logo actuel":"Aucun logo. Glissez une image ici ou importez un fichier."}<br/>PNG, JPG, WEBP ou SVG. Fond transparent conseillé.</small>
          <div className="co-logoActions">
            <button type="button" onClick={()=>fileRef.current?.click()}><Upload/> {form.logo?"Remplacer le logo":"Importer un logo"}</button>
            {form.logo&&<button type="button" onClick={()=>setForm(f=>({...f,logo:""}))}><Trash2/> Retirer</button>}
          </div>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={e=>{pick(e.target.files?.[0]);e.target.value="";}}/>
        </div>
        <div className="co-preview" style={{"--co-ac":/^#[0-9a-fA-F]{6}$/.test(form.couleur)?form.couleur:"#0f4c81"}}>
          <span className="co-pvLabel">Aperçu de l'en-tête</span>
          <div className="co-pv"><div className="co-pvBrand">{form.logo?<img src={form.logo} alt=""/>:<span className="co-pvMono">{(form.nom||"E").slice(0,1).toUpperCase()}</span>}
            <div><strong>{form.nom||"SOPHAL GMAO"}</strong><span>{form.activite||"Gestion de maintenance"}</span>{contact&&<small>{contact}</small>}</div></div>
            <div className="co-pvDoc"><i>Ordre de travail</i><b>WO 1024</b></div></div>
          <div className="co-pvFoot"><span>{legal||form.nom||"SOPHAL GMAO"}</span><span>{form.pied_de_page}</span></div>
        </div>
      </div>
    </div>
    {msg&&<div className={"co-msg"+(msg.err?" err":"")} role="status">{msg.err||msg.ok}</div>}
    <div className="co-actions">
      {meta?.le&&<span className="co-meta">Dernière modification : {new Date(meta.le).toLocaleString(uiLocale())}{meta.par?" · "+meta.par:""}</span>}
      <button type="button" disabled={!dirty||busy} onClick={()=>{setForm(saved);setMsg(null);}}><RotateCcw/> Annuler les changements</button>
      <button type="submit" className="primary" disabled={!dirty||busy}><Save size={16}/> {busy?"Enregistrement…":"Enregistrer"}</button>
    </div>
  </form>;
}

// En-tête société visible uniquement à l'impression des pages de l'application (window.print()).
export function CompanyPrintBand(){
  const [c,setC]=useState(null);
  useEffect(()=>{let alive=true;loadCompany().then(d=>alive&&setC(d));const on=e=>setC(e.detail||{});window.addEventListener("engineering:societe",on);return ()=>{alive=false;window.removeEventListener("engineering:societe",on);};},[]);
  if(!c||(!c.nom&&!c.logo))return null;
  const contact=[c.adresse,c.ville,c.telephone,c.email].filter(Boolean).join(" · ");
  return <div className="co-printBand" aria-hidden="true" style={{"--co-ac":/^#[0-9a-fA-F]{6}$/.test(c.couleur||"")?c.couleur:"#0f4c81"}}>
    <div className="co-pbBrand">{c.logo&&<img src={c.logo} alt=""/>}<div><strong>{c.nom}</strong>{c.activite&&<span>{c.activite}</span>}{contact&&<small>{contact}</small>}</div></div>
    <small>{new Date().toLocaleString(uiLocale())}</small>
  </div>;
}
