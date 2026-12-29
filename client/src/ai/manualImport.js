// Import d'un manuel PDF : tout le travail lourd se fait dans le navigateur (empreinte, lecture du texte),
// puis le fichier part directement vers le stockage privé. Le serveur ne reçoit que le texte des pages.
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

const hex=buf=>[...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,"0")).join("");
export const fmtSize=o=>o>=1048576?(o/1048576).toFixed(o>=10485760?0:1).replace(".",",")+" Mo":Math.max(1,Math.round(o/1024))+" Ko";

/** Machines citées dans le nom du fichier (« DSC-0003 Ohaus MB25.pdf »). */
export function tagsFromName(name,machines){
  const n=String(name).toUpperCase().replace(/[_\s]+/g," ");
  return machines.filter(m=>new RegExp("(^|[^A-Z0-9])"+m.tag.toUpperCase().replace(/[^A-Z0-9-]/g,".")+"([^A-Z0-9]|$)").test(n)).map(m=>m.tag);
}
export function titleFromName(name,tags=[]){
  let s=String(name).replace(/\.pdf$/i,"").replace(/_+/g," ");for(const t of tags)s=s.split(t).join(" ");
  return s.replace(/\s+/g," ").replace(/^[\s,–-]+|[\s,–-]+$/g,"").slice(0,160)||String(name);
}

async function readPages(buffer,onPage){
  const pdfjs=await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc=workerUrl;
  const task=pdfjs.getDocument({data:new Uint8Array(buffer),useSystemFonts:true,disableFontFace:true,isEvalSupported:false});
  const doc=await task.promise;
  try{
    const out=[];
    for(let i=1;i<=Math.min(doc.numPages,3000);i++){
      const page=await doc.getPage(i);const c=await page.getTextContent();
      const texte=c.items.map(x=>x.str+(x.hasEOL?"\n":" ")).join("").replace(/[ \t]+/g," ").replace(/ ?\n ?/g,"\n").replace(/\n{2,}/g,"\n").trim().slice(0,8000);
      if(texte.length>=15)out.push({page:i,texte});
      page.cleanup();onPage(i/doc.numPages);
    }
    return {total:doc.numPages,pages:out};
  }finally{await task.destroy();}
}
const send=(url,file,onProgress)=>new Promise((resolve,reject)=>{
  const x=new XMLHttpRequest();x.open("PUT",url);x.setRequestHeader("Content-Type","application/pdf");x.setRequestHeader("x-upsert","false");
  x.upload.onprogress=e=>e.lengthComputable&&onProgress(e.loaded/e.total);
  x.onerror=()=>reject(new Error("Envoi interrompu : vérifiez la connexion puis relancez."));
  // Fichier déjà arrivé lors d'un essai précédent : le serveur contrôle sa taille à la fin.
  x.onload=()=>x.status<300||/exists|duplicate/i.test(x.responseText)?resolve():reject(new Error("Envoi refusé par le stockage (HTTP "+x.status+")."));
  x.send(file);
});

/** étapes : lecture → texte → envoi → fin. onStep(étape, avancement 0..1). */
export async function importManual({api,file,titre,machines,max,onStep}){
  const post=(url,body)=>api(url,{method:"POST",body:JSON.stringify(body)});
  if(file.size>max)throw new Error("Fichier trop volumineux ("+fmtSize(file.size)+", maximum "+fmtSize(max)+").");
  onStep("lecture",0);
  const buffer=await file.arrayBuffer();
  if(!/%PDF-/.test(new TextDecoder("latin1").decode(buffer.slice(0,1024))))throw new Error("Ce fichier n'est pas un PDF.");
  const sha256=hex(await crypto.subtle.digest("SHA-256",buffer));
  const prep=await post("/api/ai/copilot/manuels/preparer",{nom:file.name,taille:file.size,sha256,titre,machines});
  if(prep.existant)return {...prep,titre:prep.titre};
  let read;
  try{read=await readPages(buffer,p=>onStep("texte",p));}
  catch(e){throw new Error(e?.name==="PasswordException"?"PDF protégé par un mot de passe : retirez la protection puis relancez.":"PDF illisible ou endommagé.");}
  const base="/api/ai/copilot/manuels/"+prep.id;
  let lot=[],size=0;
  const flush=async()=>{if(lot.length)await post(base+"/pages",{pages:lot});lot=[];size=0;};
  for(const p of read.pages){lot.push(p);size+=p.texte.length;if(size>250000||lot.length>=150)await flush();}
  await flush();
  onStep("envoi",0);
  await send(prep.upload,file,p=>onStep("envoi",p));
  onStep("fin",1);
  return post(base+"/terminer",{titre,machines,pages:read.total,pages_texte:read.pages.length});
}
