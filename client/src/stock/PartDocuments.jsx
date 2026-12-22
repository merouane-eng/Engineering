// Documents d'une pièce : fichier importé (rangé dans Supabase) ou lien vers un document déjà en ligne.
import React,{useState} from "react";
import {FileText,Link2,Trash2,Upload} from "lucide-react";
import {compressImage} from "../compressImage.js";

const ACCEPT=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx";
const MAX=10*1024*1024,MAX_DOCS=20;
// Fichier importé : adresse privée du bucket « pieces ».
export const isStoredFile=doc=>/\/storage\/v1\/object\/pieces\//.test(doc?.url||"");
const size=n=>n>=1048576?(n/1048576).toFixed(1).replace(".",",")+" Mo":Math.max(1,Math.round(n/1024))+" Ko";
const fileName=doc=>doc.file?.name||decodeURIComponent((doc.url||"").split("/").pop());
const baseName=name=>name.replace(/\.[^.]+$/,"").slice(0,120);

export function DocumentsField({value,onChange}){
  const [err,setErr]=useState("");
  const change=(i,patch)=>onChange(value.map((x,j)=>j===i?{...x,...patch}:x));
  const addFiles=list=>{
    setErr("");const ok=[];
    for(const file of list){
      if(!ACCEPT.split(",").some(ext=>file.name.toLowerCase().endsWith(ext))){setErr("Type de fichier non accepté (PDF, image, Word ou Excel).");continue;}
      if(!file.size){setErr("Fichier vide.");continue;}
      if(file.size>MAX&&!file.type.startsWith("image/")){setErr("Fichier trop volumineux (10 Mo maximum).");continue;}
      ok.push({nom:baseName(file.name),url:"",file});
    }
    if(value.length+ok.length>MAX_DOCS)setErr("20 documents maximum par pièce.");
    onChange([...value,...ok].slice(0,MAX_DOCS));
  };
  const remove=i=>{
    if(isStoredFile(value[i])&&!window.confirm("Retirer ce document ?\nLe fichier sera supprimé définitivement de Supabase quand vous enregistrerez la pièce."))return;
    onChange(value.filter((_,j)=>j!==i));
  };
  const full=value.length>=MAX_DOCS;
  return <div className="stk-docs">
    {value.map((doc,i)=>{const file=Boolean(doc.file||isStoredFile(doc));return <div key={i} className="stk-doc">
      <span className="stk-docIcon">{file?<FileText/>:<Link2/>}</span>
      <label className="stk-docName"><span>Nom du document</span><input value={doc.nom} onChange={e=>change(i,{nom:e.target.value})} placeholder="Fiche technique" maxLength={120}/></label>
      {file?<div className="stk-docFile"><span>{doc.file?"Fichier à envoyer":"Fichier importé"}</span><p data-i18n-skip=""><b>{fileName(doc)}</b>{(doc.file?.size||doc.taille)?<small>{size(doc.file?.size||doc.taille)}</small>:null}</p></div>
        :<label className="stk-docFile"><span>Lien</span><input type="url" value={doc.url} onChange={e=>change(i,{url:e.target.value})} placeholder="https://…" pattern="[Hh][Tt][Tt][Pp][Ss]?://.+" title="Le lien doit commencer par https://" maxLength={600} required/></label>}
      <button type="button" className="stk-icon" aria-label="Retirer" onClick={()=>remove(i)}><Trash2/></button>
    </div>;})}
    <div className="stk-docAdd">
      <label className={"stk-ghost"+(full?" off":"")}><Upload/> Importer un fichier<input type="file" multiple accept={ACCEPT} disabled={full} onChange={e=>{addFiles([...e.target.files]);e.target.value="";}}/></label>
      <button type="button" className="stk-ghost" disabled={full} onClick={()=>onChange([...value,{nom:"",url:""}])}><Link2/> Ajouter un lien</button>
    </div>
    {err&&<p className="stk-docErr" role="alert">{err}</p>}
    <small className="stk-meta">PDF, image, Word ou Excel, 10 Mo maximum par fichier.</small>
  </div>;
}

// Envoie les fichiers choisis directement dans Supabase. onUploaded est appelé après chaque envoi,
// pour ne pas renvoyer un fichier si l'enregistrement de la pièce échoue ensuite.
export async function uploadDocuments(api,docs,onUploaded){
  const out=[...docs];
  for(let i=0;i<out.length;i++){
    if(!out[i].file)continue;
    const file=await compressImage(out[i].file);
    const prep=await api("/api/stock/documents/preparer",{method:"POST",body:JSON.stringify({nom:file.name,taille:file.size})});
    let up;
    try{up=await fetch(prep.upload,{method:"PUT",headers:{"Content-Type":prep.mime,"x-upsert":"false"},body:file});}catch{up=null;}
    if(!up?.ok)throw new Error("Envoi du fichier « "+out[i].file.name+" » impossible. Vérifiez la connexion et réessayez.");
    out[i]={nom:out[i].nom,url:prep.url,taille:file.size};
    onUploaded(prep.url,[...out]);
  }
  return out;
}
export const abandonDocuments=(api,urls)=>{if(urls.length)api("/api/stock/documents/abandonner",{method:"POST",body:JSON.stringify({urls})}).catch(()=>{});};

export function DocumentChips({api,piece,onError}){
  const open=async doc=>{
    // Onglet ouvert pendant le clic : sinon le navigateur du téléphone le bloque.
    const tab=window.open("","_blank");if(tab)tab.opener=null;
    try{const r=await api("/api/stock/pieces/"+piece.id+"/documents/lien?url="+encodeURIComponent(doc.url));
      if(tab)tab.location.replace(r.url);else window.location.assign(r.url);}
    catch(e){tab?.close();onError(e.message);}
  };
  if(!piece.documents?.length)return null;
  return <div className="stk-chips">{piece.documents.map((d,i)=>isStoredFile(d)
    ?<button type="button" key={i} className="stk-chip" onClick={()=>open(d)}><FileText/>{d.nom||"Document"}</button>
    :<a key={i} className="stk-chip" href={d.url} target="_blank" rel="noreferrer"><Link2/>{d.nom||"Document"}</a>)}</div>;
}
