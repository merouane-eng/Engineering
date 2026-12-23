// Rapport machine imprimable (A4, « Imprimer / Enregistrer en PDF ») : fiche, indicateurs,
// alertes, pièces compatibles, PM prévues et réalisées, historique des pannes et des pièces.
import {openPrintWindow,writeDocument,loadCompany,companyHeader,companyFooter,esc,fmtDate,fmtMinutes,L,card,kpiRow,docTable,pill,charts,barChart,countBy} from "../print/printDocs.js";
import {localisationName} from "../locationModel.js";
import {isClosedPanne,canonicalPanneStatus} from "../panneStatus.js";
import {pmToleranceEnd} from "../pmCalendarModel.js";

const day=v=>String(v||"").slice(0,10);
export const PERIODS=[["3","3 derniers mois"],["12","12 derniers mois"],["all","Tout l'historique"]];
export function inPeriod(value,period,today){
  if(period==="all")return true;
  const d=day(value);if(!d)return false;
  const ref=new Date(today+"T12:00:00");ref.setMonth(ref.getMonth()-Number(period));
  return d>=ref.toISOString().slice(0,10);
}
const PERIODS_EN={"3":"Last 3 months","12":"Last 12 months",all:"Full history"};
const hours=h=>h==null?"—":h>=48?Math.round(h/24)+L(" j"," d"):h+" h";

export async function printMachineReport({dossier,compat=[],lignes=[],period="12",user}){
  const title=L("Rapport machine ","Machine report ")+dossier.machine.tag;
  const w=openPrintWindow(title);
  if(!w){window.alert("Autorisez les fenêtres pop-up pour imprimer le rapport.");return;}
  try{
    const company=await loadCompany();
    const {machine:m,kpis:k,alertes,aujourdhui:today}=dossier;
    const label=L(PERIODS.find(p=>p[0]===period)?.[1]||"",PERIODS_EN[period]||"");
    const pannes=dossier.pannes.filter(p=>inPeriod(p.date_debut,period,today));
    const pmDone=dossier.pm.realisees.filter(p=>inPeriod(p.realisation?.date_debut||p.date_prevue,period,today));
    const parts=lignes.filter(l=>inPeriod(l.date_utilisation,period,today));
    const arret=pannes.reduce((s,p)=>s+Math.max(0,Number(p.downtime)||0),0);
    const place=localisationName(m.unite,{withSite:true})||m.unite||"";
    const d=(v,t=false)=>esc(fmtDate(v,t));
    // Section avec le nombre d'éléments ; précise quand seules les premières lignes sont imprimées.
    const sec=(name,list,limit,cols,row,empty)=>`<div class="sec"><h2>${esc(name)} <em>${list.length>limit?L(`${limit} sur ${list.length}`,`${limit} of ${list.length}`):list.length}</em></h2>${docTable(cols,list.slice(0,limit).map(row),empty)}</div>`;
    const months=countBy(pannes,p=>day(p.date_debut).slice(0,7)).sort((a,b)=>b[0].localeCompare(a[0])).slice(0,6).reverse();
    const conf=k.conformite_pm;
    const body=`<section class="sheet">
      ${companyHeader(company,{kind:L("Rapport machine","Machine report"),number:m.tag,meta:[[L("Période","Period"),label],[L("Édité le","Issued on"),fmtDate(new Date().toISOString().slice(0,16).replace("T"," "))],[L("Par","By"),[user?.prenom,user?.nom].filter(Boolean).join(" ")||user?.username||""]],
        badge:m.actif===false||m.actif===0?{text:"Inactive",tone:"warn"}:{text:L("En service","In service"),tone:"ok"}})}
      <div class="cards">${card(L("Désignation","Description"),m.designation||m.tag,"","wide")}${card(L("Localisation","Location"),place,m.zone||"")}${card(L("Département","Department"),m.departement)}
        ${card("TAG",m.tag)}${card(L("Marque / modèle","Make / model"),[m.marque,m.modele].filter(Boolean).join(" · "))}${card(L("Dernière panne","Last breakdown"),k.derniere_panne?fmtDate(k.derniere_panne.date,false)+(k.derniere_panne.wo?" · WO "+k.derniere_panne.wo:""):"","","wide")}</div>
      ${kpiRow([[L("Pannes","Breakdowns"),pannes.length],[L("Arrêt cumulé","Total downtime"),fmtMinutes(arret)||"0 min"],[L("MTTR (12 mois)","MTTR (12 months)"),fmtMinutes(k.mttr_minutes)||"—"],[L("MTBF (12 mois)","MTBF (12 months)"),hours(k.mtbf_heures)],[L("Conformité PM","PM compliance"),conf==null?"—":conf+" %",conf==null?"":conf>=90?"ok":conf>=70?"warn":"bad"]])}
      ${alertes.length?`<div class="sec"><h2>${L("Points d'attention","Points of attention")}</h2><div class="box alert"><ul class="list">${alertes.map(a=>"<li>"+esc(a.texte)+"</li>").join("")}</ul></div></div><div style="height:4mm"></div>`:""}
      ${dossier.droits.pannes?charts(barChart(L("Pannes par mois","Breakdowns per month"),months.map(([ym,n])=>[ym.slice(5)+"/"+ym.slice(0,4),n])),barChart(L("Arrêt par mois","Downtime per month"),months.map(([ym])=>[ym.slice(5)+"/"+ym.slice(0,4),pannes.filter(p=>day(p.date_debut).startsWith(ym)).reduce((s,p)=>s+Math.max(0,Number(p.downtime)||0),0)]),{format:fmtMinutes})):""}
      ${dossier.droits.pm?sec(L("PM prévues","Planned PM"),dossier.pm.prevues,30,[[L("Date prévue","Due date"),"nw"],[L("Fréquence","Frequency")],[L("Service","Department")],[L("Responsable","Owner")],[L("État","Status")]],
        p=>[d(p.date_prevue),esc(p.frequence||""),esc(p.service_intervenant||""),esc(p.responsable||""),pmToleranceEnd(p)<today?pill(L("En retard","Overdue"),"bad"):p.date_prevue<=today?pill(L("Dans la tolérance","Within tolerance"),"warn"):pill(L("Planifiée","Planned"),"info")],L("Aucune PM planifiée.","No planned PM."))
      +sec(L("PM réalisées","Completed PM"),pmDone,60,[[L("Prévue","Due"),"nw"],[L("Réalisée","Completed"),"nw"],[L("Fréquence","Frequency")],[L("Technicien","Technician")],[L("Durée","Duration"),"n"],[L("Validée par","Validated by")]],
        p=>[d(p.date_prevue),d(p.realisation?.date_debut||"",true),esc(p.frequence||""),esc(p.realisation?.technicien||""),esc(fmtMinutes(p.realisation?.downtime)||""),esc(p.valide_par||"")],L("Aucune PM réalisée sur la période.","No PM completed in this period.")):""}
      ${dossier.droits.pannes?sec(L("Historique des pannes","Breakdown history"),pannes,120,[[L("Date","Date"),"nw"],["WO","nw"],[L("Problème","Problem")],[L("Technicien","Technician")],[L("Arrêt","Downtime"),"n"],[L("Statut","Status")]],
        p=>[d(p.date_debut,true),`<b>${esc(p.wo||"")}</b>`,esc(p.probleme||"")+(p.pieces_consommees?`<br><small class="muted">${L("Pièces","Parts")} : ${esc(p.pieces_consommees)}</small>`:""),esc(p.technicien||""),esc(fmtMinutes(p.downtime)||""),isClosedPanne(p.statut)?pill(L("Clôturé","Closed"),"ok"):canonicalPanneStatus(p.statut)==="Open"?pill(L("Ouvert","Open"),"warn"):pill(p.statut||"","info")],L("Aucune panne sur la période.","No breakdown in this period.")):""}
      ${compat.length?sec(L("Pièces compatibles","Compatible parts"),compat,200,[[L("Référence","Reference"),"nw"],[L("Désignation","Description")],[L("Qté / machine","Qty / machine"),"n"],[L("Disponible","Available"),"n"],[L("Critique","Critical")]],
        p=>[`<b>${esc(p.reference||"")}</b>`,esc(p.designation||""),esc(p.quantite_par_machine??""),esc([p.disponible,p.unite].filter(v=>v!=null&&v!=="").join(" ")),p.critique?pill(L("Oui","Yes"),"bad"):""]):""}
      ${parts.length?sec(L("Pièces consommées","Parts used"),parts,80,[[L("Date","Date"),"nw"],[L("Origine","Origin")],[L("Référence","Reference")],[L("Pièce","Part")],[L("Qté","Qty"),"n"],["WO / PM"]],
        l=>[d(l.date_utilisation),esc(l.source||""),esc(l.reference||""),esc(l.nom||""),esc(l.quantite||""),esc(l.wo||"")]):""}
      ${companyFooter(company,title)}</section>`;
    writeDocument(w,{title,company,body,paged:true});
  }catch(e){if(!w.closed){w.document.open();w.document.write(`<body style="font-family:Arial;padding:40px;color:#b42318">${esc(e.message||e)}</body>`);w.document.close();}}
}
