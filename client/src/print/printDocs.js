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
export const L=(fr,en)=>isEn()?en:fr;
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
  const contact2=[c.telephone&&(L("Tél. ","Tel. ")+c.telephone),c.email,c.site_web].filter(Boolean).join(" · ");
  return `<header class="hd">
    <div class="hd-brand">${c.logo?`<img class="hd-logo" src="${esc(c.logo)}" alt=""/>`:`<div class="hd-mono">${esc((c.nom||"SOPHAL APEX").slice(0,1).toUpperCase())}</div>`}
      <div class="hd-co"><strong>${esc(c.nom||"SOPHAL APEX")}</strong>${c.activite?`<span>${esc(c.activite)}</span>`:`<span>${L("Gestion de maintenance","Maintenance management")}</span>`}
      ${contact?`<small>${esc(contact)}</small>`:""}${contact2?`<small>${esc(contact2)}</small>`:""}</div></div>
    <div class="hd-doc"><span class="hd-kind">${esc(kind)}</span>${number?`<b class="hd-num ${String(number).length>16?"long":""}">${esc(number)}</b>`:""}
      ${badge?`<span class="pill ${badge.tone||""}">${esc(badge.text)}</span>`:""}</div>
  </header><div class="hd-meta">${meta.filter(m=>m[1]).map(([k,v])=>`<span>${esc(k)} <b>${esc(v)}</b></span>`).join("")}</div>`;
}
export function companyFooter(company,extra=""){
  const c=company||{};
  const legal=[c.registre_commerce&&("RC : "+c.registre_commerce),c.nif&&("NIF : "+c.nif),c.nis&&("NIS : "+c.nis),c.article_imposition&&("AI : "+c.article_imposition)].filter(Boolean).join("   ·   ");
  return `<footer class="ft">${c.pied_de_page?`<div class="ft-note">${esc(c.pied_de_page)}</div>`:""}
    <div class="ft-row"><span>${esc(legal||c.nom||"SOPHAL APEX")}</span><span>${esc(extra)}</span></div></footer>`;
}

export const DOC_CSS=accent=>`
  @page{size:A4;margin:11mm 12mm 10mm}
  *{box-sizing:border-box}
  :root{--ac:${accent};--ink:#101828;--mut:#5d6b7e;--line:#dfe4ec;--soft:#f6f8fb;--tint:color-mix(in srgb,${accent} 8%,#fff)}
  html,body{margin:0;background:#e8ecf2;color:var(--ink);font:9.6pt/1.45 Inter,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;font-variant-numeric:tabular-nums;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .toolbar{position:sticky;top:0;z-index:5;display:flex;gap:10px;align-items:center;justify-content:center;padding:12px;background:#101828;color:#fff;font-size:15px}
  .toolbar span{margin-right:10px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .toolbar button{border:0;border-radius:10px;padding:10px 20px;font:inherit;font-weight:700;cursor:pointer;background:var(--ac);color:#fff;white-space:nowrap}
  .toolbar button.alt{background:#fff;color:#101828}
  .sheet{position:relative;width:210mm;min-height:297mm;margin:16px auto;padding:12mm;background:#fff;border-radius:2mm;box-shadow:0 10px 40px rgba(16,24,40,.14);display:flex;flex-direction:column}
  .sheet.land{width:297mm;min-height:210mm}
  .hd{position:relative;display:flex;justify-content:space-between;align-items:center;gap:20px;padding-bottom:4.5mm;border-bottom:1px solid var(--line)}
  .hd::after{content:"";position:absolute;left:0;bottom:-1.5px;width:34mm;height:3px;border-radius:3px;background:var(--ac)}
  .hd-brand{display:flex;gap:4mm;align-items:center;min-width:0}
  .hd-logo{max-height:17mm;max-width:46mm;object-fit:contain}
  .hd-mono{width:14mm;height:14mm;border-radius:4mm;background:var(--ac);color:#fff;display:grid;place-items:center;font-size:19pt;font-weight:800;flex:none}
  .hd-co{display:flex;flex-direction:column;min-width:0}.hd-co strong{font-size:12.5pt;line-height:1.25}.hd-co span{color:var(--mut);font-weight:600;font-size:8.6pt}
  .hd-co small{color:var(--mut);font-size:7.4pt;line-height:1.4}
  .hd-doc{display:flex;flex-direction:column;align-items:flex-end;text-align:right;gap:1mm;max-width:52%}
  .hd-kind{font-size:8.4pt;font-weight:700;color:var(--ac)}
  .hd-num{font-size:18pt;line-height:1.1;font-weight:800;letter-spacing:-.3px;overflow-wrap:anywhere}
  .hd-num.long{font-size:13.5pt}
  .hd-meta{display:flex;flex-wrap:wrap;gap:1mm 7mm;margin:3mm 0 4mm;font-size:8.2pt;color:var(--mut)}
  .hd-meta b{color:var(--ink);font-weight:650}
  .pill{display:inline-block;padding:.6mm 2.6mm;border-radius:20px;font-size:7.6pt;font-weight:700;line-height:1.45;white-space:nowrap}
  .pill.ok{color:#0f6b3a;background:#e3f5ea}.pill.warn{color:#96480a;background:#fff0d9}.pill.info,.pill.accent{color:#1b4f91;background:#e5effb}.pill.bad{color:#b02318;background:#fde7e4}.pill.mut,.pill.muted{color:#526072;background:#eef1f5}.pill.violet{color:#5b3aa6;background:#efe9fb}
  .title{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin:0 0 3.5mm}
  .title h1{margin:0;font-size:14pt;line-height:1.25;letter-spacing:-.2px}.title span{color:var(--mut);font-size:8.6pt;text-align:right}
  .cards{display:grid;grid-template-columns:repeat(4,1fr);border:1px solid var(--line);border-radius:3mm;overflow:hidden;margin-bottom:4mm;break-inside:avoid}
  .card{padding:2.4mm 3mm;min-width:0;box-shadow:.5px .5px 0 .5px var(--line)}
  .card i,.tl i,.sig i{display:block;font-style:normal;font-size:7.4pt;font-weight:600;color:var(--mut);margin-bottom:.4mm}
  .card b{display:block;font-size:9.8pt;font-weight:700;line-height:1.35;overflow-wrap:anywhere}.card small{display:block;color:var(--mut);font-size:8pt;line-height:1.35}
  .card.wide{grid-column:span 2}
  .cards>.card.wide:first-child{background:var(--tint)}.cards>.card.wide:first-child b{font-size:11.5pt}
  .sec{margin-top:4.5mm}
  .sec+.cards,table+table{margin-top:4mm}
  .sec h2,h2{display:flex;align-items:center;gap:2mm;margin:0 0 2mm;font-size:10.4pt;font-weight:750;line-height:1.3;color:var(--ink);break-after:avoid}
  .sec h2::before,h2::before{content:"";width:1mm;height:4mm;border-radius:1mm;background:var(--ac);flex:none}
  .sec h2 em{font-style:normal;font-weight:600;font-size:8.4pt;color:var(--mut)}
  .box{border-radius:2.5mm;padding:3mm 3.5mm;background:var(--soft);min-height:12mm;white-space:pre-wrap;overflow-wrap:anywhere;break-inside:avoid}
  .box.empty{min-height:0;color:#7c8899}
  .box.alert{background:#fff5e4;color:#6d3907;white-space:normal}
  .lines div{height:8.5mm;border-bottom:1px solid #cdd5df}
  .tl{display:grid;grid-template-columns:repeat(4,1fr);gap:0;padding-top:1mm;break-inside:avoid}
  .tl div{position:relative;padding:4.5mm 3mm 0 0}
  .tl div::before{content:"";position:absolute;left:0;top:0;width:2.6mm;height:2.6mm;border-radius:50%;background:#fff;border:.7mm solid var(--ac);z-index:1}
  .tl div::after{content:"";position:absolute;left:2.6mm;right:0;top:1.1mm;height:.4mm;background:var(--line)}
  .tl div:last-child::after{display:none}
  .tl b{font-size:9.8pt;font-weight:700}
  .tl .hl::before{background:var(--ac)}.tl .hl b{color:var(--ac);font-size:11.5pt}
  table{width:100%;border-collapse:collapse;font-size:8.5pt}
  th{background:var(--tint);color:var(--ink);text-align:left;font-size:7.8pt;font-weight:700;padding:2mm;border-bottom:.4mm solid var(--ac)}
  th:first-child{border-top-left-radius:2mm}th:last-child{border-top-right-radius:2mm}
  td{padding:1.8mm 2mm;border-bottom:1px solid var(--line);vertical-align:top;overflow-wrap:anywhere}
  tr.total td{font-weight:750;background:var(--soft);border-bottom:0}
  .n{text-align:right;white-space:nowrap}.nw{white-space:nowrap}
  .muted{color:var(--mut)}.late{color:#b02318;font-weight:700}
  .sigs{display:grid;grid-template-columns:repeat(3,1fr);gap:3mm;margin-top:6mm;break-inside:avoid}
  .sig{border:1px solid var(--line);border-radius:3mm;padding:2.6mm 3mm;min-height:31mm;display:flex;flex-direction:column}
  .sig b{font-size:9pt}.sig small{color:var(--mut);font-size:7.8pt}
  .sig em{margin-top:auto;border-top:1px solid #b8c2cf;padding-top:1mm;font-size:7.2pt;color:#7c8899;font-style:normal}
  .kpis{display:grid;grid-template-columns:repeat(var(--n,5),1fr);gap:2.5mm;margin-bottom:4mm;break-inside:avoid}
  .kpi{border-radius:3mm;padding:2.8mm 3.2mm;background:var(--soft);min-width:0}
  .kpi i{display:block;font-style:normal;font-size:7.6pt;font-weight:600;color:var(--mut)}.kpi b{display:block;font-size:14.5pt;font-weight:800;line-height:1.3;letter-spacing:-.3px;overflow-wrap:anywhere}
  .kpi b.sm{font-size:11pt}
  .kpi.ok b{color:#0f6b3a}.kpi.warn b{color:#96480a}.kpi.bad b{color:#b02318}
  .charts{display:grid;grid-template-columns:1fr 1fr;gap:4mm;margin-bottom:4.5mm;break-inside:avoid}.charts.one{grid-template-columns:1fr}
  .chart{border:1px solid var(--line);border-radius:3mm;padding:3mm 3.5mm;min-width:0;break-inside:avoid}
  .chart h3{margin:0 0 2.4mm;font-size:8.8pt;font-weight:700}
  .stack{display:flex;gap:.5mm;height:5mm;border-radius:1.5mm;overflow:hidden}.stack i{display:block;min-width:1mm}
  .legend{display:flex;flex-wrap:wrap;gap:1mm 5mm;margin-top:2.4mm;font-size:8pt;color:var(--mut)}.legend i{display:inline-block;width:2.4mm;height:2.4mm;border-radius:.7mm;margin-right:1.4mm}.legend b{color:var(--ink)}
  .bar{display:grid;grid-template-columns:36% 1fr auto;align-items:center;gap:2.5mm;font-size:8pt;margin:1.1mm 0}
  .bar span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bar u{display:block;height:2.8mm;border-radius:1.4mm;background:#e9edf3;overflow:hidden}.bar u i{display:block;height:100%;border-radius:1.4mm;background:var(--ac)}.bar b{min-width:11mm;text-align:right}
  .note{margin-top:4mm;border-radius:2.5mm;padding:2.6mm 3.5mm;background:#fff5e4;color:#6d3907;font-size:8pt;break-inside:avoid}
  .list{margin:0;padding-left:5mm}.list li{margin:1mm 0}
  .ft{margin-top:auto;padding-top:6mm}
  .ft-note{font-size:7.6pt;color:var(--mut);text-align:center;margin-bottom:1.5mm}
  .ft-row{display:flex;justify-content:space-between;gap:10px;border-top:1px solid var(--line);padding-top:1.6mm;font-size:7.2pt;color:var(--mut)}
  .grow{flex:1}
  @media print{
    html,body{background:#fff}
    .toolbar{display:none}
    .sheet{width:auto;min-height:274mm;margin:0;padding:0;border-radius:0;box-shadow:none;break-after:page;page-break-after:always}
    .sheet:last-of-type{break-after:auto;page-break-after:auto}
    .sheet.land{min-height:187mm}
    .paged .sheet{display:block;min-height:0}
    thead{display:table-header-group}tr{break-inside:avoid}
  }`;
// Numéros de page automatiques des rapports de plusieurs pages (marges de page CSS).
const cssText=v=>String(v||"").replace(/["\\\n\r<]/g," ");
const pagedCss=text=>`@page{margin:11mm 12mm 15mm;@bottom-left{content:"${cssText(text)}";font:7pt Arial,sans-serif;color:#5d6b7e}@bottom-right{content:"${L("Page","Page")} " counter(page) " / " counter(pages);font:7pt Arial,sans-serif;color:#5d6b7e}}`;

// ---------- Blocs partagés par tous les rapports ----------
// kpis : [[libellé, valeur, ton?]] ; cols : [[libellé, classe?]] ; cellules déjà échappées.
export const kpiRow=list=>`<div class="kpis" style="--n:${list.length>6?4:list.length}">${list.map(([l,v,tone])=>`<div class="kpi ${tone||""}"><i>${esc(l)}</i><b class="${String(v).length>9?"sm":""}">${esc(v)}</b></div>`).join("")}</div>`;
export const docTable=(cols,rows,empty=L("Aucun élément.","No items."))=>rows.length?`<table><thead><tr>${cols.map(c=>`<th class="${c[1]||""}">${esc(c[0])}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((v,i)=>`<td class="${cols[i]?.[1]||""}">${v}</td>`).join("")}</tr>`).join("")}</tbody></table>`:`<div class="box empty">${esc(empty)}</div>`;
export const pill=(text,tone="")=>text?`<span class="pill ${tone}">${esc(text)}</span>`:"";
const TONE_COLORS={ok:"#2f9e63",warn:"#e79a2b",info:"#3f7fd0",accent:"#3f7fd0",bad:"#d64536",mut:"#a9b4c2",muted:"#a9b4c2",violet:"#7d5bd0"};
export function stackChart(title,items){
  const list=items.filter(i=>i[1]>0),total=list.reduce((s,i)=>s+i[1],0);if(!total)return "";
  return `<div class="chart"><h3>${esc(title)}</h3><div class="stack">${list.map(([,n,t])=>`<i style="flex:${n};background:${TONE_COLORS[t]||"var(--ac)"}"></i>`).join("")}</div>
    <div class="legend">${list.map(([l,n,t])=>`<span><i style="background:${TONE_COLORS[t]||"var(--ac)"}"></i>${esc(l)} <b>${n}</b> (${Math.round(n/total*100)} %)</span>`).join("")}</div></div>`;
}
export function barChart(title,items,{format=v=>v,max=0,limit=6}={}){
  const list=items.filter(i=>Number(i[1])>0).slice(0,limit),top=max||Math.max(...list.map(i=>Number(i[1])),1);if(!list.length)return "";
  return `<div class="chart"><h3>${esc(title)}</h3>${list.map(([l,v])=>`<div class="bar"><span>${esc(l)}</span><u><i style="width:${Math.min(100,Math.max(1,Number(v)/top*100))}%"></i></u><b>${esc(format(v))}</b></div>`).join("")}</div>`;
}
export const charts=(...list)=>{const c=list.filter(Boolean);return c.length?`<div class="charts ${c.length===1?"one":""}">${c.join("")}</div>`:"";};
export const countBy=(rows,key,value=()=>1)=>{const m=new Map();for(const r of rows){const k=key(r);if(k)m.set(k,(m.get(k)||0)+value(r));}return [...m].sort((a,b)=>b[1]-a[1]);};

// Ouvre la fenêtre tout de suite (avant tout appel réseau) pour éviter le blocage des pop-ups.
export function openPrintWindow(title){
  const w=window.open("","_blank");
  if(!w)return null;
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title></head><body style="font-family:Arial;padding:40px;color:#334">${L("Préparation du document…","Preparing document…")}</body></html>`);
  w.document.close();
  return w;
}
export function writeDocument(w,{title,company,body,landscape=false,autoPrint=true,paged=false}){
  const accent=accentOf(company);
  const html=`<!doctype html><html lang="${isEn()?"en":"fr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=${landscape?1180:850}">
    <title>${esc(title)}</title><style>${DOC_CSS(accent)}${landscape?"@page{size:A4 landscape}":""}${paged?pagedCss((company?.nom||"SOPHAL APEX")+"  ·  "+title):""}</style></head><body${paged?' class="paged"':""}>
    <div class="toolbar"><span>${esc(title)}</span><button type="button" onclick="window.print()">${L("Imprimer / PDF","Print / PDF")}</button><button type="button" class="alt" onclick="window.close()">${L("Fermer","Close")}</button></div>
    ${body}
    <script>${autoPrint?`window.addEventListener("load",function(){var imgs=[].slice.call(document.images);Promise.all(imgs.map(function(i){return i.complete?0:new Promise(function(r){i.onload=i.onerror=r;});})).then(function(){setTimeout(function(){window.print();},250);});});`:""}</`+`script></body></html>`;
  w.document.open();w.document.write(html);w.document.close();
}
const fail=(w,err)=>{if(w&&!w.closed){w.document.open();w.document.write(`<body style="font-family:Arial;padding:40px;color:#b42318">${esc(err?.message||err)}</body>`);w.document.close();}};

// ---------- Blocs communs ----------
export const card=(label,value,sub="",cls="")=>`<div class="card ${cls}"><i>${esc(label)}</i><b>${esc(value||"—")}</b>${sub?`<small>${esc(sub)}</small>`:""}</div>`;
export const box=(text,empty)=>text&&String(text).trim()?`<div class="box">${esc(text)}</div>`:`<div class="box empty">${esc(empty)}</div>`;
const writeLines=n=>`<div class="lines">${"<div></div>".repeat(n)}</div>`;
export const sig=(label,name="",sub="")=>`<div class="sig"><i>${esc(label)}</i><b>${esc(name)}</b><small>${esc(sub)}</small><em>${L("Date et signature","Date and signature")}</em></div>`;
function partsTable(parts){
  if(!parts?.length)return `<div class="box empty">${L("Aucune pièce de rechange enregistrée.","No spare parts recorded.")}</div>`;
  return `<table><thead><tr><th style="width:8mm">#</th><th>${L("Référence","Reference")}</th><th>${L("Désignation","Description")}</th><th>${L("Origine","Origin")}</th><th class="n">${L("Qté","Qty")}</th></tr></thead><tbody>
    ${parts.map((p,i)=>`<tr><td class="muted">${i+1}</td><td><b>${esc(p.reference||"—")}</b></td><td>${esc(p.nom)}</td><td class="muted">${esc(p.source)}</td><td class="n">${esc(p.quantite)}</td></tr>`).join("")}</tbody></table>`;
}
const pages=(company,sheets,label)=>sheets.map((html,i)=>`<section class="sheet">${html}${companyFooter(company,`${label} · ${L("Imprimé le","Printed on")} ${now()} · ${i+1} / ${sheets.length}`)}</section>`).join("");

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
    <div class="grow"></div><div class="sigs">${sig(L("Technicien intervenant","Technician"),row.technicien||"")}${sig(L("Superviseur / shift leader","Supervisor / shift leader"))}${sig(L("Réception production","Production acceptance"))}</div>`;
}
function woSummary(rows,company){
  const open=rows.filter(r=>!isClosedPanne(r.statut)).length;
  const down=r=>Number(r.downtime)||minutesBetween(r.date_debut,r.date_fin);
  const total=rows.reduce((a,r)=>a+down(r),0);
  const machines=new Set(rows.map(r=>r.machine).filter(Boolean)).size;
  const dates=rows.map(r=>String(r.date_panne||"").slice(0,10)).filter(Boolean).sort();
  const period=dates.length?`${fmtDate(dates[0],false)} → ${fmtDate(dates[dates.length-1],false)}`:"—";
  return companyHeader(company,{kind:L("Rapport · Work orders","Report · Work orders"),number:L(`${rows.length} WO`,`${rows.length} WO`),meta:[[L("Période","Period"),period]]})+
    kpiRow([["Work orders",rows.length],[L("Ouverts","Open"),open,open?"warn":""],[L("Clôturés","Closed"),rows.length-open,"ok"],[L("Arrêt cumulé","Total downtime"),fmtMinutes(total)||"0 min"],["Machines",machines]])+
    charts(stackChart(L("Répartition par statut","Breakdown by status"),countBy(rows,r=>woStatus(r.statut).text).map(([t,n])=>[t,n,woStatus(rows.find(r=>woStatus(r.statut).text===t).statut).tone])),
      barChart(L("Machines les plus arrêtées","Machines with the most downtime"),countBy(rows,r=>r.machine,down),{format:fmtMinutes,limit:5}))+
    `    <table><thead><tr><th>WO</th><th>${L("Date","Date")}</th><th>${L("Localisation","Location")}</th><th>${L("Machine","Machine")}</th><th>${L("Problème","Problem")}</th><th>${L("Technicien","Technician")}</th><th class="n">${L("Arrêt","Downtime")}</th><th>${L("Statut","Status")}</th></tr></thead><tbody>
    ${rows.map(r=>{const st=woStatus(r.statut);return `<tr><td class="nw"><b>${esc(r.wo??r.id)}</b></td><td class="nw">${esc(fmtDate(r.date_panne,false))}</td><td>${esc(loc(r.unite))}</td><td class="nw">${esc(r.machine)}</td><td>${esc(r.probleme)}</td><td>${esc(r.technicien)}</td><td class="n">${esc(fmtMinutes(down(r)))}</td><td><span class="pill ${st.tone}">${esc(st.text)}</span></td></tr>`;}).join("")}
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
    <div class="grow"></div><div class="sigs">${sig(L("Technicien intervenant","Technician"),row.realisation_technicien||"")}${sig(L("Responsable · validation","Owner · validation"),row.valide_par||row.responsable||"",row.date_validation?fmtDate(row.date_validation):"")}${sig(L("Réception production","Production acceptance"))}</div>`;
}
function pmSummary(rows,company){
  const done=rows.filter(isPMDone).length,validated=rows.filter(r=>r.date_validation||pmValidatedBeforeRule(r)).length,toValidate=rows.filter(pmNeedsValidation).length;
  const late=rows.filter(r=>!isPMDone(r)&&String(r.date_prevue||"").slice(0,10)<new Date().toISOString().slice(0,10)).length;
  const dates=rows.map(r=>String(r.date_prevue||"").slice(0,10)).filter(Boolean).sort();
  const period=dates.length?`${fmtDate(dates[0],false)} → ${fmtDate(dates[dates.length-1],false)}`:"—";
  return companyHeader(company,{kind:L("Rapport · Maintenance préventive","Report · Preventive maintenance"),number:`${rows.length} PM`,meta:[[L("Période","Period"),period]]})+
    kpiRow([["PM",rows.length],[L("Réalisées","Completed"),done,"ok"],[L("Taux de réalisation","Completion rate"),(rows.length?Math.round(done/rows.length*100):0)+" %"],[L("Validées","Validated"),validated],[L("À valider","To validate"),toValidate,toValidate?"warn":""],[L("En retard","Overdue"),late,late?"bad":""]])+
    charts(stackChart(L("Répartition par statut","Breakdown by status"),countBy(rows,r=>pmStatus(r).text).map(([t,n])=>[t,n,pmStatus(rows.find(r=>pmStatus(r).text===t)).tone])),
      barChart(L("PM par localisation","PM by location"),countBy(rows,r=>loc(r.unite)),{limit:5}))+
    `<table><thead><tr><th>N°</th><th>${L("Date prévue","Due date")}</th><th>${L("Localisation","Location")}</th><th>${L("Machine","Machine")}</th><th>${L("Fréquence","Frequency")}</th><th>${L("Service","Department")}</th><th>${L("Responsable","Owner")}</th><th>${L("Réalisée par","Done by")}</th><th>${L("Statut","Status")}</th></tr></thead><tbody>
    ${rows.map(r=>{const st=pmStatus(r);return `<tr><td class="nw muted">${esc(docNumber("PM",r.id))}</td><td class="nw">${esc(fmtDate(r.date_prevue,false))}</td><td>${esc(loc(r.unite))}</td><td><b>${esc(r.machine_tag)}</b><br><span class="muted">${esc(r.machine_designation||"")}</span></td><td>${esc(r.frequence)}</td><td>${esc(r.service_intervenant)}</td><td>${esc(r.responsable)}</td><td>${esc(r.realisation_technicien)}${r.realisation_date?`<br><span class="muted">${esc(fmtDate(r.realisation_date,false))}</span>`:""}</td><td><span class="pill ${st.tone}">${esc(st.text)}</span></td></tr>`;}).join("")}
    </tbody></table>`;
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
      writeDocument(w,{title,company,landscape:true,paged:true,body:`<section class="sheet land">${html}<div class="grow"></div>${companyFooter(company,`${L("Imprimé le","Printed on")} ${now()}`)}</section>`});
      return;
    }
    const details=await fetchPrintDetails(isPm?"pm":"wo",list.map(r=>r.id)).catch(()=>({pieces:{},machines:{}}));
    const sheets=list.map(r=>isPm?pmSheet(r,company,details):woSheet(r,company,details));
    writeDocument(w,{title,company,body:pages(company,sheets,isPm?"PM":"WO")});
  }catch(err){fail(w,err);throw err;}
}
