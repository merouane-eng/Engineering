// Rapport machine imprimable (A4, « Imprimer / Enregistrer en PDF ») : fiche, indicateurs,
// alertes, pièces compatibles, PM prévues et réalisées, historique des pannes et des pièces.
import {openPrintWindow,writeDocument,loadCompany,companyHeader,companyFooter,esc,fmtDate,fmtMinutes} from "../print/printDocs.js";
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
const hours=h=>h==null?"—":h>=48?Math.round(h/24)+" j":h+" h";

export async function printMachineReport({dossier,compat=[],lignes=[],period="12",user}){
  const w=openPrintWindow("Rapport machine "+dossier.machine.tag);
  if(!w){window.alert("Autorisez les fenêtres pop-up pour imprimer le rapport.");return;}
  try{
    const company=await loadCompany();
    const {machine:m,kpis:k,alertes,aujourdhui:today}=dossier;
    const label=PERIODS.find(p=>p[0]===period)?.[1]||"";
    const pannes=dossier.pannes.filter(p=>inPeriod(p.date_debut,period,today));
    const pmDone=dossier.pm.realisees.filter(p=>inPeriod(p.realisation?.date_debut||p.date_prevue,period,today));
    const parts=lignes.filter(l=>inPeriod(l.date_utilisation,period,today));
    const arret=pannes.reduce((s,p)=>s+Math.max(0,Number(p.downtime)||0),0);
    const card=(l,v,s="")=>`<div class="card"><i>${esc(l)}</i><b>${esc(v)}</b>${s?`<small>${esc(s)}</small>`:""}</div>`;
    const kpi=(l,v)=>`<div class="kpi"><i>${esc(l)}</i><b>${esc(v)}</b></div>`;
    const table=(head,rows,empty)=>rows.length?`<table><thead><tr>${head.map(h=>`<th class="${h[1]||""}">${esc(h[0])}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table>`:`<div class="box empty">${esc(empty)}</div>`;
    const body=`<section class="sheet">
      ${companyHeader(company,{kind:"Rapport machine",number:m.tag,meta:[["Période",label],["Édité le",fmtDate(new Date().toISOString().slice(0,16).replace("T"," "))],["Par",[user?.prenom,user?.nom].filter(Boolean).join(" ")||user?.username||""]],
        badge:m.actif===false||m.actif===0?{text:"Inactive",tone:"warn"}:{text:"En service",tone:"ok"}})}
      <div class="title"><h1>${esc(m.designation||m.tag)}</h1><span>${esc([localisationName(m.unite,{withSite:true})||m.unite,m.zone,m.departement].filter(Boolean).join(" · "))}</span></div>
      <div class="cards">${card("TAG",m.tag)}${card("Localisation",localisationName(m.unite,{withSite:true})||m.unite||"—")}${card("Département",m.departement||"—")}${card("Dernière panne",k.derniere_panne?fmtDate(k.derniere_panne.date,false):"—",k.derniere_panne?.wo||"")}</div>
      <div class="kpis">${kpi("Pannes ("+label.toLowerCase()+")",pannes.length)}${kpi("Arrêt cumulé",fmtMinutes(arret)||"0 min")}${kpi("MTTR (12 mois)",fmtMinutes(k.mttr_minutes)||"—")}${kpi("MTBF (12 mois)",hours(k.mtbf_heures))}${kpi("Conformité PM",k.conformite_pm==null?"—":k.conformite_pm+" %")}</div>
      ${alertes.length?`<div class="sec"><h2>Points d'attention</h2><div class="box">${alertes.map(a=>"• "+esc(a.texte)).join("<br>")}</div></div>`:""}
      ${dossier.droits.pm?`<div class="sec"><h2>PM prévues (${dossier.pm.prevues.length})</h2>${table([["Date prévue","nw"],["Fréquence"],["Service"],["Responsable"],["État"]],
        dossier.pm.prevues.slice(0,30).map(p=>`<tr><td class="nw">${esc(fmtDate(p.date_prevue,false))}</td><td>${esc(p.frequence||"")}</td><td>${esc(p.service_intervenant||"")}</td><td>${esc(p.responsable||"")}</td><td>${pmToleranceEnd(p)<today?'<b style="color:#b42318">En retard</b>':p.date_prevue<=today?"Dans la tolérance":"Planifiée"}</td></tr>`),"Aucune PM planifiée.")}</div>
      <div class="sec"><h2>PM réalisées (${pmDone.length})</h2>${table([["Prévue","nw"],["Réalisée","nw"],["Fréquence"],["Technicien"],["Durée","n"],["Validation"]],
        pmDone.slice(0,60).map(p=>`<tr><td class="nw">${esc(fmtDate(p.date_prevue,false))}</td><td class="nw">${esc(fmtDate(p.realisation?.date_debut||"",true))}</td><td>${esc(p.frequence||"")}</td><td>${esc(p.realisation?.technicien||"")}</td><td class="n">${esc(fmtMinutes(p.realisation?.downtime)||"")}</td><td>${esc(p.valide_par?("Validée — "+p.valide_par):"")}</td></tr>`),"Aucune PM réalisée sur la période.")}</div>`:""}
      ${dossier.droits.pannes?`<div class="sec"><h2>Historique des pannes (${pannes.length})</h2>${table([["Date","nw"],["WO","nw"],["Problème"],["Technicien"],["Arrêt","n"],["Statut"]],
        pannes.slice(0,120).map(p=>`<tr><td class="nw">${esc(fmtDate(p.date_debut))}</td><td class="nw">${esc(p.wo||"")}</td><td>${esc(p.probleme||"")}${p.pieces_consommees?`<br><small class="muted">Pièces : ${esc(p.pieces_consommees)}</small>`:""}</td><td>${esc(p.technicien||"")}</td><td class="n">${esc(fmtMinutes(p.downtime)||"")}</td><td>${esc(isClosedPanne(p.statut)?"Clôturé":canonicalPanneStatus(p.statut)==="Open"?"Ouvert":p.statut||"")}</td></tr>`),"Aucune panne sur la période.")}</div>`:""}
      ${compat.length?`<div class="sec"><h2>Pièces compatibles (${compat.length})</h2>${table([["Référence","nw"],["Désignation"],["Qté / machine","n"],["Disponible","n"],["Critique"]],
        compat.map(p=>`<tr><td class="nw">${esc(p.reference||"")}</td><td>${esc(p.designation||"")}</td><td class="n">${esc(p.quantite_par_machine??"")}</td><td class="n">${esc(p.disponible??"")} ${esc(p.unite||"")}</td><td>${p.critique?"Oui":""}</td></tr>`),"")}</div>`:""}
      ${parts.length?`<div class="sec"><h2>Pièces consommées (${parts.length})</h2>${table([["Date","nw"],["Origine"],["Référence"],["Pièce"],["Qté","n"],["WO / PM"]],
        parts.slice(0,80).map(l=>`<tr><td class="nw">${esc(fmtDate(l.date_utilisation,false))}</td><td>${esc(l.source||"")}</td><td>${esc(l.reference||"")}</td><td>${esc(l.nom||"")}</td><td class="n">${esc(l.quantite||"")}</td><td>${esc(l.wo||"")}</td></tr>`),"")}</div>`:""}
      <div class="grow"></div>${companyFooter(company,"Rapport machine "+m.tag)}</section>`;
    writeDocument(w,{title:"Rapport machine "+m.tag,company,body});
  }catch(e){if(!w.closed){w.document.open();w.document.write(`<body style="font-family:Arial;padding:40px;color:#b42318">${esc(e.message||e)}</body>`);w.document.close();}}
}
