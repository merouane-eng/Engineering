// Rapports du Stock imprimables (A4 paysage) : même modèle que les autres documents de l'application.
import {openPrintWindow,writeDocument,loadCompany,companyHeader,companyFooter,esc,L,kpiRow,charts,barChart,countBy,fmtDate} from "../print/printDocs.js";
import {translateText as T} from "../i18n.jsx";
import {fmt} from "./stockShared.jsx";

const MAX=3000;
const GROUPED=["magasin","categorie","equipement","unite"];
export async function printStockReport(type,data){
  const period=data.titre.match(/^(.*) du (\S+) au (\S+)$/),name=T(period?period[1]:data.titre);
  const w=openPrintWindow(name);
  if(!w)throw new Error(L("Le navigateur a bloqué la fenêtre d'impression : autorisez les fenêtres pop-up pour ce site.","The browser blocked the print window: allow pop-ups for this site."));
  const company=await loadCompany(),cols=data.colonnes,rows=data.lignes;
  const num=cols.map((c,j)=>!["WO","PM"].includes(c)&&rows.some(r=>typeof r[j]==="number")&&rows.every(r=>r[j]==null||r[j]===""||typeof r[j]==="number"));
  const at=label=>cols.indexOf(label),ref=at("Pièce")>=0?at("Pièce"):at("Référence"),cost=cols.findIndex(c=>/^Coût/.test(c));
  const total=cost<0?0:rows.reduce((s,r)=>s+(Number(r[cost])||0),0);
  const cell=(v,j)=>typeof v==="number"?(num[j]?fmt(v):esc(v)):j===ref?`<b>${esc(v)}</b>`:/^\d{4}-\d{2}-\d{2}/.test(String(v??""))?esc(fmtDate(v,false)):esc(T(String(v??"")));
  const body=`<section class="sheet land">${companyHeader(company,{kind:L("Rapport de stock","Stock report"),number:name,
      meta:[[L("Période","Period"),period?`${fmtDate(period[2],false)} → ${fmtDate(period[3],false)}`:""],[L("Édité le","Issued on"),new Date().toLocaleString(L("fr-FR","en-GB"),{dateStyle:"short",timeStyle:"short"})]]})}
    ${kpiRow([[L("Lignes","Rows"),fmt(rows.length)],...(ref>=0?[[L("Références différentes","Distinct references"),fmt(new Set(rows.map(r=>r[ref])).size)]]:[]),...(GROUPED.includes(type)?[[T(cols[0]),fmt(new Set(rows.map(r=>r[0])).size)]]:[]),...(cost>=0?[[L("Coût total (DA)","Total cost (DA)"),fmt(Math.round(total))]]:[])])}
    ${GROUPED.includes(type)?charts(barChart(L("Références par ","References by ")+T(cols[0]).toLowerCase(),countBy(rows,r=>r[0]),{format:fmt})):""}
    ${rows.length?`<table><thead><tr>${cols.map((c,j)=>`<th class="${num[j]?"n":""}">${esc(T(c))}</th>`).join("")}</tr></thead><tbody>
      ${rows.slice(0,MAX).map(r=>`<tr>${r.map((v,j)=>`<td class="${num[j]?"n":""}">${cell(v,j)}</td>`).join("")}</tr>`).join("")}
      ${cost>=0&&rows.length<=MAX?`<tr class="total">${cols.map((_,j)=>`<td class="${num[j]?"n":""}">${j===0?"Total":j===cost?fmt(Math.round(total*100)/100):""}</td>`).join("")}</tr>`:""}</tbody></table>
      ${rows.length>MAX?`<div class="note">${L(`Les ${fmt(MAX)} premières lignes sur ${fmt(rows.length)} sont imprimées. L'export Excel contient toutes les lignes.`,`The first ${fmt(MAX)} of ${fmt(rows.length)} rows are printed. The Excel export contains all rows.`)}</div>`:""}`
      :`<div class="box empty">${L("Aucune donnée pour ce rapport.","No data for this report.")}</div>`}
    ${companyFooter(company,name)}</section>`;
  writeDocument(w,{title:name,company,body,landscape:true,paged:true});
}
