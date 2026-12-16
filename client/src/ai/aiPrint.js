// AI Maintenance Intelligence : rapports imprimables (Imprimer / Enregistrer en PDF) avec l'en-tête société.
import {openPrintWindow,writeDocument,companyHeader,companyFooter,loadCompany,esc,fmtDate} from "../print/printDocs.js";

const L=(lang,fr,en)=>lang==="en"?en:fr;
const CSS=`<style>
.ai-kpis{display:grid;grid-template-columns:repeat(auto-fill,minmax(36mm,1fr));gap:3mm;margin:4mm 0}
.ai-kpis div{border:1px solid #d6dde8;border-radius:2mm;padding:2.5mm 3mm}.ai-kpis i{display:block;font-style:normal;font-size:8pt;color:#5b6778}.ai-kpis b{font-size:13pt}
.ai-chart{margin:3mm 0 5mm}.ai-chart h3,.ai-sec h3{font-size:10.5pt;margin:4mm 0 2mm;color:#0d1b33}
.ai-bar{display:grid;grid-template-columns:38mm 1fr 14mm;align-items:center;gap:2mm;font-size:8pt;margin:.8mm 0}
.ai-bar span:first-child{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.ai-bar i{display:block;height:3.2mm;background:#2f6bff;border-radius:1mm}.ai-bar b{text-align:right}
.ai-note{font-size:8pt;color:#5b6778}.ai-analyse li{margin:1mm 0;font-size:9pt}.ai-warn{border-left:3px solid #f59e0b;background:#fff8eb;padding:2mm 3mm;font-size:8.5pt;margin:3mm 0}
table td,table th{font-size:7.5pt}
</style>`;

function bars(chart){
  const max=Math.max(1,...chart.donnees.map(d=>Number(d.valeur)||0));
  return `<div class="ai-chart"><h3>${esc(chart.titre)}</h3>${chart.donnees.map(d=>`<div class="ai-bar"><span>${esc(d.label)}</span><i style="width:${Math.max(1,(Number(d.valeur)||0)/max*100)}%"></i><b>${esc(d.valeur)}</b></div>`).join("")}</div>`;
}
const table=(cols,rows)=>`<table><thead><tr>${cols.map(c=>`<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${esc(v??"")}</td>`).join("")}</tr>`).join("")}</tbody></table>`;

export async function printReport(report,lang="fr"){
  const w=openPrintWindow(report.titre);if(!w)return false;
  const company=await loadCompany();
  const body=`<section class="sheet">${companyHeader(company,{kind:"AI Maintenance Intelligence",number:report.titre,meta:[[L(lang,"Période","Period"),fmtDate(report.periode.debut,false)+" → "+fmtDate(report.periode.fin,false)],[L(lang,"Périmètre","Scope"),report.perimetre],[L(lang,"Demandeur","Requested by"),report.demandeur],[L(lang,"Généré le","Generated on"),fmtDate(report.genereLe)]]})}
    ${CSS}<p class="ai-note">${esc(report.sousTitre)} · ${L(lang,"Sources","Sources")} : ${report.sources.map(s=>esc(s.table+" ("+s.lignes+")")).join(", ")}</p>
    ${report.indicateurs.length?`<div class="ai-kpis">${report.indicateurs.map(([k,v])=>`<div><i>${esc(k)}</i><b>${esc(v)}</b></div>`).join("")}</div>`:""}
    ${report.graphiques.filter(g=>g.donnees.length).map(bars).join("")}
    ${report.ia?`<div class="ai-sec"><h3>${L(lang,"Synthèse IA","AI summary")}</h3><p>${esc(report.ia.synthese)}</p><ul class="ai-analyse">${report.ia.points_cles.map(p=>`<li>${esc(p)}</li>`).join("")}</ul></div>`:""}
    ${report.analyse.length?`<div class="ai-sec"><h3>${L(lang,"Analyse technique","Technical analysis")}</h3><ul class="ai-analyse">${report.analyse.map(a=>`<li>${esc(a)}</li>`).join("")}</ul></div>`:""}
    ${report.sections.map(s=>`<div class="ai-sec"><h3>${esc(s.titre)}</h3>${s.lignes.length?table(s.colonnes,s.lignes.slice(0,120)):`<p class="ai-note">—</p>`}</div>`).join("")}
    ${(report.recommandations.length||report.ia?.recommandations?.length)?`<div class="ai-sec"><h3>${L(lang,"Recommandations (validation humaine requise)","Recommendations (human validation required)")}</h3>
      ${table([L(lang,"Action","Action"),L(lang,"Priorité","Priority"),L(lang,"Justification","Justification"),L(lang,"Résultat attendu","Expected result")],[...(report.ia?.recommandations||[]).map(r=>[r.action,r.priorite,r.justification,r.resultat]),...report.recommandations.map(r=>[r.action,r.priorite,r.justification,r.resultat])])}</div>`:""}
    <div class="ai-warn">${L(lang,"Les causes citées sont des hypothèses non confirmées et les risques des estimations statistiques. Aucune date de panne n'est prédite. Document généré à partir des données Engineering réelles.","Causes listed are unconfirmed hypotheses and risks are statistical estimates. No failure date is predicted. Generated from real Engineering data.")}</div>
    <div class="grow"></div>${companyFooter(company,"AI Maintenance Intelligence · "+fmtDate(report.genereLe))}</section>`;
  writeDocument(w,{title:report.titre,company,body,landscape:true});
  return true;
}

export async function printRecommendations({sujet,rows,lang="fr",saved=false}){
  const status={proposee:L(lang,"À valider","Pending"),acceptee:L(lang,"Acceptée","Accepted"),modifiee:L(lang,"Modifiée","Edited"),rejetee:L(lang,"Rejetée","Rejected")};
  return printReport({titre:"Corrective Actions Report",sousTitre:L(lang,"Recommandations d'actions correctives et préventives","Corrective and preventive action recommendations"),
    periode:{debut:"",fin:""},perimetre:[sujet.machine,sujet.designation,sujet.libelle].filter(Boolean).join(" · "),demandeur:"",genereLe:new Date().toISOString(),sources:[{table:saved?"ai_recommandations":"pannes",lignes:rows.length}],
    indicateurs:[[L(lang,"Recommandations","Recommendations"),rows.length],[L(lang,"Acceptées","Accepted"),rows.filter(r=>r.statut==="acceptee").length],[L(lang,"Rejetées","Rejected"),rows.filter(r=>r.statut==="rejetee").length]],
    graphiques:[],analyse:[],sections:[{titre:L(lang,"Tableau des actions","Action table"),colonnes:["Action",L(lang,"Priorité","Priority"),"Justification",L(lang,"Résultat attendu","Expected result"),L(lang,"Statut","Status")],
      lignes:rows.map(r=>[r.action,r.priorite,r.justification,r.resultat??r.resultat_attendu,status[r.statut||"proposee"]])}],recommandations:[]},lang);
}
