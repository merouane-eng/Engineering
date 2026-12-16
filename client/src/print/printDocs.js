// Documents imprimables (work orders, PM, bons) avec l'en-tête et le logo de la société.
// Chaque impression s'ouvre dans une nouvelle fenêtre A4 prête pour « Imprimer / Enregistrer en PDF ».
import {isClosedPanne,canonicalPanneStatus} from "../panneStatus.js";
import {localisationName} from "../locationModel.js";
import {isPMDone,pmNeedsValidation,pmValidatedBeforeRule} from "../pmCalendarModel.js";

const token=()=>localStorage.getItem("engineering_token");
async function request(url,options={}){
  const res=await fetch(url,{...options,headers:{"Content-Type":"application/json",Authorization:"Bearer "+token(),...(options.headers||{})}});
  const data=await res.json().catch(()=>({error:"Réponse serveur invalide."}));
  if(!res.ok)throw new Error(data.error||"Opération impossible.");
  return data;
}

// ---------- Informations société (cache partagé) ----------
let companyCache=null;
export function loadCompany(force=false){
  if(!companyCache||force)companyCache=request("/api/societe").catch(()=>({}));
  return companyCache;
}
export function setCompanyCache(data){companyCache=Promise.resolve(data||{});
  window.dispatchEvent(new CustomEvent("engineering:societe",{detail:data}));}
export async function saveCompany(data){const saved=await request("/api/societe",{method:"PUT",body:JSON.stringify(data)});setCompanyCache(saved);return saved;}
export const fetchPrintDetails=(type,ids)=>request("/api/impression/details",{method:"POST",body:JSON.stringify({type,ids})});

// ---------- Outils ----------
export const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const isEn=()=>localStorage.getItem("engineering_language")==="en";
const L=(fr,en)=>isEn()?en:fr;
const pad=n=>String(n).padStart(2,"0");
export function fmtDate(value,withTime=true){
  const s=String(value??"").trim();if(!s)return "";
  const m=s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if(!m)return s;
  const d=`${m[3]}/${m[2]}/${m[1]}`;
  return withTime&&m[4]?`${d} ${m[4]}:${m[5]}`:d;
}
const now=()=>{const d=new Date();return `${pad(d.getDate())}/${pad(d.getMonth()+1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;};
export function fmtMinutes(min){
  const n=Number(min);if(!Number.isFinite(n)||n<=0)return "";
  const h=Math.floor(n/60),m=Math.round(n%60);
  return h?`${h} h${m?" "+pad(m)+" min":""}`:`${m} min`;
}
const minutesBetween=(a,b)=>{const x=Date.parse(String(a||"").replace(" ","T")),y=Date.parse(String(b||"").replace(" ","T"));return Number.isFinite(x)&&Number.isFinite(y)&&y>x?Math.round((y-x)/60000):0;};
const loc=code=>code?localisationName(code,{withSite:true})||code:"";
const accentOf=c=>/^#[0-9a-fA-F]{6}$/.test(c?.couleur||"")?c.couleur:"#0f4c81";
const docNumber=(prefix,id)=>prefix+"-"+String(id??"").padStart(5,"0");

// ---------- En-tête / pied de page société ----------
export function companyHeader(company,{kind,number,meta=[],badge}){
  const c=company||{};
  const contact=[c.adresse,[c.ville,c.pays].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
  const contact2=[c.telephone&&("Tél. "+c.telephone),c.email,c.site_web].filter(Boolean).join(" · ");
  return `<header class="hd">
    <div class="hd-brand">${c.logo?`<img class="hd-logo" src="${esc(c.logo)}" alt=""/>`:`<div class="hd-mono">${esc((c.nom||"E").slice(0,1).toUpperCase())}</div>`}
      <div class="hd-co"><strong>${esc(c.nom||"Engineering")}</strong>${c.activite?`<span>${esc(c.activite)}</span>`:`<span>${L("Gestion de maintenance","Maintenance management")}</span>`}
      ${contact?`<small>${esc(contact)}</small>`:""}${contact2?`<small>${esc(contact2)}</small>`:""}</div></div>
    <div class="hd-doc"><span class="hd-kind">${esc(kind)}</span>${number?`<b class="hd-num">${esc(number)}</b>`:""}
      ${badge?`<span class="pill ${badge.tone||""}">${esc(badge.text)}</span>`:""}
      ${meta.map(([k,v])=>`<small><i>${esc(k)}</i> ${esc(v)}</small>`).join("")}</div>
  </header>`;
}
export function companyFooter(company,extra=""){
  const c=company||{};
  const legal=[c.registre_commerce&&("RC : "+c.registre_commerce),c.nif&&("NIF : "+c.nif),c.nis&&("NIS : "+c.nis),c.article_imposition&&("AI : "+c.article_imposition)].filter(Boolean).join("   ·   ");
  return `<footer class="ft">${c.pied_de_page?`<div class="ft-note">${esc(c.pied_de_page)}</div>`:""}
    <div class="ft-row"><span>${esc(legal||c.nom||"Engineering")}</span><span>${esc(extra)}</span></div></footer>`;
}

export const DOC_CSS=accent=>`
  @page{size:A4;margin:11mm 11mm 10mm}
  *{box-sizing:border-box}
  :root{--ac:${accent};--ink:#0f1b2d;--mut:#5b6b80;--line:#d9e0e8;--soft:#f4f7fa}
  html,body{margin:0;background:#e9edf2;color:var(--ink);font:10pt/1.42 "Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .toolbar{position:sticky;top:0;z-index:5;display:flex;gap:10px;align-items:center;justify-content:center;padding:10px;background:#0f1b2d;color:#fff;font-size:13px}
  .toolbar button{border:0;border-radius:8px;padding:8px 16px;font-weight:600;cursor:pointer;background:var(--ac);color:#fff}
  .toolbar button.alt{background:#fff;color:#0f1b2d}
  .sheet{width:210mm;min-height:297mm;margin:12px auto;padding:11mm;background:#fff;box-shadow:0 4px 24px rgba(15,27,45,.12);display:flex;flex-direction:column}
  .sheet.land{width:297mm;min-height:210mm}
  .hd{display:flex;justify-content:space-between;align-items:stretch;gap:16px;padding-bottom:10px;border-bottom:2.4px solid var(--ac);margin-bottom:12px}
  .hd-brand{display:flex;gap:12px;align-items:center;min-width:0}
  .hd-logo{max-height:20mm;max-width:46mm;object-fit:contain}
  .hd-mono{width:15mm;height:15mm;border-radius:4mm;background:var(--ac);color:#fff;display:grid;place-items:center;font-size:20pt;font-weight:800}
  .hd-co{display:flex;flex-direction:column;min-width:0}.hd-co strong{font-size:14pt;letter-spacing:.2px}.hd-co span{color:var(--ac);font-weight:600;font-size:9pt}
  .hd-co small{color:var(--mut);font-size:8pt}
  .hd-doc{display:flex;flex-direction:column;align-items:flex-end;justify-content:center;text-align:right;gap:2px;flex-shrink:0}
  .hd-kind{font-size:8pt;font-weight:800;letter-spacing:1.6px;text-transform:uppercase;color:var(--mut)}
  .hd-num{font-size:17pt;line-height:1.1;color:var(--ac)}
  .hd-doc small{font-size:8pt;color:var(--mut)}.hd-doc small i{font-style:normal;color:#8795a6}
  .pill{display:inline-block;margin:2px 0;padding:2px 10px;border-radius:20px;font-size:8pt;font-weight:700;border:1px solid currentColor}
  .pill.ok{color:#14803c;background:#eaf7ef}.pill.warn{color:#b45309;background:#fff5e6}.pill.info{color:#1d5fa8;background:#eaf2fc}.pill.bad{color:#b42318;background:#fdecea}.pill.mut{color:#5b6b80;background:#f1f4f7}
  .title{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin:2px 0 10px}
  .title h1{margin:0;font-size:13pt}.title span{color:var(--mut);font-size:9pt}
  .cards{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:10px}
  .card{background:var(--soft);border:1px solid var(--line);border-left:3px solid var(--ac);border-radius:6px;padding:6px 8px;min-width:0}
  .card i{display:block;font-style:normal;font-size:7pt;font-weight:700;letter-spacing:.8px;text-transform:uppercase;color:var(--mut)}
  .card b{display:block;font-size:10pt;overflow-wrap:anywhere}.card small{display:block;color:var(--mut);font-size:8pt}
  .card.wide{grid-column:span 2}
  .sec{margin-top:10px;break-inside:avoid}
  .sec h2{display:flex;align-items:center;gap:6px;margin:0 0 5px;font-size:8.5pt;letter-spacing:1.2px;text-transform:uppercase;color:var(--ac)}
  .sec h2::before{content:"";width:9px;height:9px;border-radius:2px;background:var(--ac)}
  .box{border:1px solid var(--line);border-radius:6px;padding:8px 10px;min-height:14mm;white-space:pre-wrap;overflow-wrap:anywhere}
  .box.empty{color:#9aa6b4;font-style:italic}
  .lines{border:1px solid var(--line);border-radius:6px;padding:0 10px}
  .lines div{height:8.5mm;border-bottom:1px dotted #b9c3cf}.lines div:last-child{border-bottom:0}
  .tl{display:grid;grid-template-columns:repeat(4,1fr);border:1px solid var(--line);border-radius:6px;overflow:hidden}
  .tl div{padding:6px 8px;border-right:1px solid var(--line)}.tl div:last-child{border-right:0}
  .tl i{display:block;font-style:normal;font-size:7pt;font-weight:700;letter-spacing:.8px;text-transform:uppercase;color:var(--mut)}.tl b{font-size:10pt}
  .tl .hl{background:var(--soft)}.tl .hl b{color:var(--ac)}
  table{width:100%;border-collapse:collapse;font-size:8.8pt}
  th{background:var(--ac);color:#fff;text-align:left;font-size:7.6pt;letter-spacing:.6px;text-transform:uppercase;padding:5px 6px}
  td{padding:5px 6px;border-bottom:1px solid var(--line);vertical-align:top;overflow-wrap:anywhere}
  tbody tr:nth-child(even) td{background:#f8fafc}
  .n{text-align:right;white-space:nowrap}.nw{white-space:nowrap}
  .muted{color:var(--mut)}
  .sigs{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:12px;break-inside:avoid}
  .sig{border:1px solid var(--line);border-radius:6px;padding:6px 8px;min-height:27mm;display:flex;flex-direction:column}
  .sig i{font-style:normal;font-size:7pt;font-weight:700;letter-spacing:.8px;text-transform:uppercase;color:var(--mut)}
  .sig b{font-size:9pt}.sig small{color:var(--mut);font-size:8pt}
  .sig em{margin-top:auto;border-top:1px dashed #b9c3cf;padding-top:3px;font-size:7pt;color:#9aa6b4;font-style:normal}
  .kpis{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-bottom:10px}
  .kpi{border:1px solid var(--line);border-radius:6px;padding:6px 8px;background:var(--soft)}
  .kpi i{display:block;font-style:normal;font-size:7pt;font-weight:700;letter-spacing:.8px;text-transform:uppercase;color:var(--mut)}.kpi b{font-size:14pt;color:var(--ac)}
  .ft{margin-top:auto;padding-top:8px}
  .ft-note{font-size:7.6pt;color:var(--mut);text-align:center;margin-bottom:3px}
  .ft-row{display:flex;justify-content:space-between;gap:10px;border-top:1px solid var(--line);padding-top:4px;font-size:7.4pt;color:var(--mut)}
  .grow{flex:1}
  @media print{
    html,body{background:#fff}
    .toolbar{display:none}
    .sheet{width:auto;min-height:275mm;margin:0;padding:0;box-shadow:none;break-after:page;page-break-after:always}
    .sheet:last-of-type{break-after:auto;page-break-after:auto}
    .sheet.land{min-height:188mm}
    thead{display:table-header-group}tr{break-inside:avoid}
  }`;

// Ouvre la fenêtre tout de suite (avant tout appel réseau) pour éviter le blocage des pop-ups.
export function openPrintWindow(title){
  const w=window.open("","_blank");
  if(!w)return null;
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title></head><body style="font-family:Arial;padding:40px;color:#334">${L("Préparation du document…","Preparing document…")}</body></html>`);
  w.document.close();
  return w;
}
export function writeDocument(w,{title,company,body,landscape=false,autoPrint=true}){
  const accent=accentOf(company);
  const html=`<!doctype html><html lang="${isEn()?"en":"fr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${esc(title)}</title><style>${DOC_CSS(accent)}${landscape?"@page{size:A4 landscape}":""}</style></head><body>
    <div class="toolbar"><span>${esc(title)}</span><button type="button" onclick="window.print()">${L("Imprimer / PDF","Print / PDF")}</button><button type="button" class="alt" onclick="window.close()">${L("Fermer","Close")}</button></div>
    ${body}
    <script>${autoPrint?`window.addEventListener("load",function(){var imgs=[].slice.call(document.images);Promise.all(imgs.map(function(i){return i.complete?0:new Promise(function(r){i.onload=i.onerror=r;});})).then(function(){setTimeout(function(){window.print();},250);});});`:""}</`+`script></body></html>`;
  w.document.open();w.document.write(html);w.document.close();
}
const fail=(w,err)=>{if(w&&!w.closed){w.document.open();w.document.write(`<body style="font-family:Arial;padding:40px;color:#b42318">${esc(err?.message||err)}</body>`);w.document.close();}};

// ---------- Blocs communs ----------
const card=(label,value,sub="",cls="")=>`<div class="card ${cls}"><i>${esc(label)}</i><b>${esc(value||"—")}</b>${sub?`<small>${esc(sub)}</small>`:""}</div>`;
const box=(text,empty)=>text&&String(text).trim()?`<div class="box">${esc(text)}</div>`:`<div class="box empty">${esc(empty)}</div>`;
const writeLines=n=>`<div class="lines">${"<div></div>".repeat(n)}</div>`;
const sig=(label,name="",sub="")=>`<div class="sig"><i>${esc(label)}</i><b>${esc(name)}</b><small>${esc(sub)}</small><em>${L("Date et signature","Date and signature")}</em></div>`;
function partsTable(parts){
  if(!parts?.length)return `<div class="box empty">${L("Aucune pièce de rechange enregistrée.","No spare parts recorded.")}</div>`;
  return `<table><thead><tr><th style="width:8mm">#</th><th>${L("Référence","Reference")}</th><th>${L("Désignation","Description")}</th><th>${L("Origine","Origin")}</th><th class="n">${L("Qté","Qty")}</th></tr></thead><tbody>
    ${parts.map((p,i)=>`<tr><td class="muted">${i+1}</td><td><b>${esc(p.reference||"—")}</b></td><td>${esc(p.nom)}</td><td class="muted">${esc(p.source)}</td><td class="n">${esc(p.quantite)}</td></tr>`).join("")}</tbody></table>`;
}
const pages=(company,sheets,label)=>sheets.map((html,i)=>`<section class="sheet">${html}<div class="grow"></div>${companyFooter(company,`${label} · ${L("Imprimé le","Printed on")} ${now()} · ${i+1} / ${sheets.length}`)}</section>`).join("");

// ---------- Work orders ----------
const woStatus=s=>isClosedPanne(s)?{text:L("Clôturé","Closed"),tone:"ok"}:canonicalPanneStatus(s)==="Open"?{text:L("Ouvert","Open"),tone:"warn"}:{text:String(s||L("Ouvert","Open")),tone:"info"};
function woSheet(row,company,details){
  const m=details.machines?.[row.machine]||{};
  const parts=details.pieces?.[row.id]||[];
  const minutes=Number(row.downtime)||minutesBetween(row.date_debut,row.date_fin);
  const declared=[fmtDate(row.date_panne,false),row.heure_panne].filter(Boolean).join(" ");
  return companyHeader(company,{kind:L("Ordre de travail · Maintenance corrective","Work order · Corrective maintenance"),number:"WO "+(row.wo??row.id),
      badge:woStatus(row.statut),meta:[[L("Déclaré le","Reported on"),declared||"—"]]})+
    `<div class="cards">
      ${card(L("Machine","Machine"),row.machine,m.designation||"","wide")}
      ${card(L("Localisation","Location"),loc(row.unite))}
      ${card(L("Département","Department"),row.service)}
      ${card(L("Area / zone","Area / zone"),row.area||m.zone)}
      ${card(L("Marque / modèle","Make / model"),[m.marque,m.modele].filter(Boolean).join(" · "))}
      ${card(L("Technicien","Technician"),row.technicien)}
      ${card(L("Statut","Status"),woStatus(row.statut).text)}
    </div>
    <div class="sec"><h2>${L("Chronologie de l'intervention","Intervention timeline")}</h2><div class="tl">
      <div><i>${L("Panne déclarée","Failure reported")}</i><b>${esc(declared||"—")}</b></div>
      <div><i>${L("Début d'intervention","Start")}</i><b>${esc(fmtDate(row.date_debut)||"—")}</b></div>
      <div><i>${L("Fin d'intervention","End")}</i><b>${esc(fmtDate(row.date_fin)||"—")}</b></div>
      <div class="hl"><i>${L("Durée d'arrêt","Downtime")}</i><b>${esc(fmtMinutes(minutes)||"—")}</b></div></div></div>
    <div class="sec"><h2>${L("Problème constaté","Reported problem")}</h2>${box(row.probleme,L("Non renseigné","Not provided"))}</div>
    <div class="sec"><h2>${L("Travaux réalisés · commentaire","Work performed · comments")}</h2>${row.commentaire&&String(row.commentaire).trim()?box(row.commentaire):writeLines(4)}</div>
    <div class="sec"><h2>${L("Pièces de rechange","Spare parts")}</h2>${parts.length||!row.pieces_consommees?partsTable(parts):box(row.pieces_consommees)}</div>
    <div class="sigs">${sig(L("Technicien intervenant","Technician"),row.technicien||"")}${sig(L("Superviseur / shift leader","Supervisor / shift leader"))}${sig(L("Réception production","Production acceptance"))}</div>`;
}
function woSummary(rows,company){
  const open=rows.filter(r=>!isClosedPanne(r.statut)).length;
  const total=rows.reduce((a,r)=>a+(Number(r.downtime)||minutesBetween(r.date_debut,r.date_fin)),0);
  const machines=new Set(rows.map(r=>r.machine).filter(Boolean)).size;
  const dates=rows.map(r=>String(r.date_panne||"").slice(0,10)).filter(Boolean).sort();
  const period=dates.length?`${fmtDate(dates[0],false)} → ${fmtDate(dates[dates.length-1],false)}`:"—";
  return companyHeader(company,{kind:L("Rapport · Work orders","Report · Work orders"),number:L(`${rows.length} WO`,`${rows.length} WO`),meta:[[L("Période","Period"),period]]})+
    `<div class="kpis"><div class="kpi"><i>${L("Work orders","Work orders")}</i><b>${rows.length}</b></div><div class="kpi"><i>${L("Ouverts","Open")}</i><b>${open}</b></div>
      <div class="kpi"><i>${L("Clôturés","Closed")}</i><b>${rows.length-open}</b></div><div class="kpi"><i>${L("Arrêt cumulé","Total downtime")}</i><b>${esc(fmtMinutes(total)||"0 min")}</b></div><div class="kpi"><i>${L("Machines","Machines")}</i><b>${machines}</b></div></div>
    <table><thead><tr><th>WO</th><th>${L("Date","Date")}</th><th>${L("Localisation","Location")}</th><th>${L("Machine","Machine")}</th><th>${L("Problème","Problem")}</th><th>${L("Technicien","Technician")}</th><th class="n">${L("Arrêt","Downtime")}</th><th>${L("Statut","Status")}</th></tr></thead><tbody>
    ${rows.map(r=>{const st=woStatus(r.statut);return `<tr><td class="nw"><b>${esc(r.wo??r.id)}</b></td><td class="nw">${esc(fmtDate(r.date_panne,false))}</td><td>${esc(loc(r.unite))}</td><td class="nw">${esc(r.machine)}</td><td>${esc(r.probleme)}</td><td>${esc(r.technicien)}</td><td class="n">${esc(fmtMinutes(Number(r.downtime)||minutesBetween(r.date_debut,r.date_fin)))}</td><td><span class="pill ${st.tone}">${esc(st.text)}</span></td></tr>`;}).join("")}
    </tbody></table>`;
}

// ---------- PM ----------
function pmStatus(row){
  if(isPMDone(row)){
    if(row.date_validation)return {text:L("Réalisée · validée","Completed · validated"),tone:"ok"};
    if(pmNeedsValidation(row))return {text:L("Réalisée · à valider","Completed · to validate"),tone:"info"};
    if(pmValidatedBeforeRule(row))return {text:L("Réalisée","Completed"),tone:"ok"};
    return {text:L("Réalisée","Completed"),tone:"ok"};
  }
  const st=String(row.statut||"Planifiée");
  if(/annul|cancel/i.test(st))return {text:st,tone:"mut"};
  if(/report|postpon/i.test(st))return {text:st,tone:"warn"};
  const late=row.date_prevue&&String(row.date_prevue).slice(0,10)<new Date().toISOString().slice(0,10);
  return late?{text:L("Planifiée · en retard","Planned · overdue"),tone:"bad"}:{text:L("Planifiée","Planned"),tone:"warn"};
}
function pmSheet(row,company,details){
  const m=details.machines?.[row.machine_tag]||{};
  const parts=details.pieces?.[row.id]||[];
  const done=isPMDone(row);
  const minutes=minutesBetween(row.realisation_debut,row.realisation_fin);
  return companyHeader(company,{kind:L("Ordre de travail · Maintenance préventive","Work order · Preventive maintenance"),number:docNumber("PM",row.id),
      badge:pmStatus(row),meta:[[L("Date prévue","Due date"),fmtDate(row.date_prevue,false)||"—"]]})+
    `<div class="cards">
      ${card(L("Machine","Machine"),row.machine_tag,row.machine_designation||m.designation||"","wide")}
      ${card(L("Localisation","Location"),loc(row.unite))}
      ${card(L("Fréquence","Frequency"),row.frequence)}
      ${card(L("Service intervenant","Assigned department"),row.service_intervenant||L("Non attribué","Not assigned"))}
      ${card(L("Responsable (validation)","Owner (validation)"),row.responsable)}
      ${card(L("Tolérance","Tolerance"),row.tolerance_jours!=null&&row.tolerance_jours!==""?`± ${row.tolerance_jours} ${L("jours","days")}`:"")}
      ${card(L("Marque / modèle","Make / model"),[m.marque,m.modele].filter(Boolean).join(" · "))}
    </div>
    <div class="sec"><h2>${L("Réalisation","Execution")}</h2><div class="tl">
      <div><i>${L("Technicien","Technician")}</i><b>${esc(row.realisation_technicien||(done?"—":""))||"&nbsp;"}</b></div>
      <div><i>${L("Début","Start")}</i><b>${esc(fmtDate(row.realisation_debut))||"&nbsp;"}</b></div>
      <div><i>${L("Fin","End")}</i><b>${esc(fmtDate(row.realisation_fin))||"&nbsp;"}</b></div>
      <div class="hl"><i>${L("Durée","Duration")}</i><b>${esc(fmtMinutes(minutes))||"&nbsp;"}</b></div></div></div>
    ${row.commentaire&&String(row.commentaire).trim()?`<div class="sec"><h2>${L("Instructions de planification","Planning instructions")}</h2>${box(row.commentaire)}</div>`:""}
    <div class="sec"><h2>${L("Opérations réalisées · observations","Work performed · observations")}</h2>${done&&row.realisation_commentaire?box(row.realisation_commentaire):writeLines(done?3:7)}</div>
    <div class="sec"><h2>${L("Pièces de rechange","Spare parts")}</h2>${parts.length||done?partsTable(parts):writeLines(3)}</div>
    ${row.date_validation?`<div class="sec"><h2>${L("Validation","Validation")}</h2><div class="box">${esc(L("Validée par ","Validated by ")+(row.valide_par||row.responsable||"—")+L(" le "," on ")+fmtDate(row.date_validation))}</div></div>`:""}
    <div class="sigs">${sig(L("Technicien intervenant","Technician"),row.realisation_technicien||"")}${sig(L("Responsable · validation","Owner · validation"),row.valide_par||row.responsable||"",row.date_validation?fmtDate(row.date_validation):"")}${sig(L("Réception production","Production acceptance"))}</div>`;
}
function pmSummary(rows,company){
  const done=rows.filter(isPMDone).length,validated=rows.filter(r=>r.date_validation||pmValidatedBeforeRule(r)).length,toValidate=rows.filter(pmNeedsValidation).length;
  const late=rows.filter(r=>!isPMDone(r)&&String(r.date_prevue||"").slice(0,10)<new Date().toISOString().slice(0,10)).length;
  const dates=rows.map(r=>String(r.date_prevue||"").slice(0,10)).filter(Boolean).sort();
  const period=dates.length?`${fmtDate(dates[0],false)} → ${fmtDate(dates[dates.length-1],false)}`:"—";
  return companyHeader(company,{kind:L("Rapport · Maintenance préventive","Report · Preventive maintenance"),number:`${rows.length} PM`,meta:[[L("Période","Period"),period]]})+
    `<div class="kpis"><div class="kpi"><i>PM</i><b>${rows.length}</b></div><div class="kpi"><i>${L("Réalisées","Completed")}</i><b>${done}</b></div>
      <div class="kpi"><i>${L("Taux de réalisation","Completion rate")}</i><b>${rows.length?Math.round(done/rows.length*100):0} %</b></div><div class="kpi"><i>${L("À valider","To validate")}</i><b>${toValidate}</b></div><div class="kpi"><i>${L("En retard","Overdue")}</i><b>${late}</b></div></div>
    <table><thead><tr><th>N°</th><th>${L("Date prévue","Due date")}</th><th>${L("Localisation","Location")}</th><th>${L("Machine","Machine")}</th><th>${L("Fréquence","Frequency")}</th><th>${L("Service","Department")}</th><th>${L("Responsable","Owner")}</th><th>${L("Réalisée par","Done by")}</th><th>${L("Statut","Status")}</th></tr></thead><tbody>
    ${rows.map(r=>{const st=pmStatus(r);return `<tr><td class="nw muted">${esc(docNumber("PM",r.id))}</td><td class="nw">${esc(fmtDate(r.date_prevue,false))}</td><td>${esc(loc(r.unite))}</td><td><b>${esc(r.machine_tag)}</b><br><span class="muted">${esc(r.machine_designation||"")}</span></td><td>${esc(r.frequence)}</td><td>${esc(r.service_intervenant)}</td><td>${esc(r.responsable)}</td><td>${esc(r.realisation_technicien)}${r.realisation_date?`<br><span class="muted">${esc(fmtDate(r.realisation_date,false))}</span>`:""}</td><td><span class="pill ${st.tone}">${esc(st.text)}</span></td></tr>`;}).join("")}
    </tbody></table><div class="muted" style="margin-top:6px;font-size:8pt">${L("Validées","Validated")} : ${validated}</div>`;
}

// ---------- Points d'entrée ----------
// mode : "fiches" (une fiche par page) ou "rapport" (tableau récapitulatif paysage).
export async function printRecords(type,rows,mode="fiches"){
  const list=(rows||[]).filter(Boolean);
  if(!list.length)return;
  const isPm=type==="pm";
  const title=isPm?(list.length===1?docNumber("PM",list[0].id):L(`PM (${list.length})`,`PM (${list.length})`))
    :(list.length===1?"WO "+(list[0].wo??list[0].id):L(`Work orders (${list.length})`,`Work orders (${list.length})`));
  const w=openPrintWindow(title);
  if(!w)throw new Error(L("Le navigateur a bloqué la fenêtre d'impression : autorisez les fenêtres pop-up pour ce site.","The browser blocked the print window: allow pop-ups for this site."));
  try{
    const company=await loadCompany();
    if(mode==="rapport"){
      const html=isPm?pmSummary(list,company):woSummary(list,company);
      writeDocument(w,{title,company,landscape:true,body:`<section class="sheet land">${html}<div class="grow"></div>${companyFooter(company,`${L("Imprimé le","Printed on")} ${now()}`)}</section>`});
      return;
    }
    const details=await fetchPrintDetails(isPm?"pm":"wo",list.map(r=>r.id)).catch(()=>({pieces:{},machines:{}}));
    const sheets=list.map(r=>isPm?pmSheet(r,company,details):woSheet(r,company,details));
    writeDocument(w,{title,company,body:pages(company,sheets,isPm?"PM":"WO")});
  }catch(err){fail(w,err);throw err;}
}
