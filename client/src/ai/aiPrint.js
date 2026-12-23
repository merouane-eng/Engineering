// AI Maintenance Intelligence : rapports imprimables (Imprimer / Enregistrer en PDF) avec l'en-tête société.
import {openPrintWindow,writeDocument,companyHeader,companyFooter,loadCompany,esc,fmtDate,kpiRow,docTable,charts,barChart,box,card as docCard} from "../print/printDocs.js";

const L=(lang,fr,en)=>lang==="en"?en:fr;
const table=(cols,rows)=>docTable(cols.map(c=>[c]),rows.map(r=>r.map(v=>esc(v??""))));
const sec=(title,html)=>`<div class="sec"><h2>${esc(title)}</h2>${html}</div>`;
const list=items=>`<ul class="list">${items.map(i=>`<li>${esc(i)}</li>`).join("")}</ul>`;

export async function printReport(report,lang="fr"){
  const w=openPrintWindow(report.titre);if(!w)return false;
  const company=await loadCompany();
  const body=`<section class="sheet">${companyHeader(company,{kind:"AI Maintenance Intelligence",number:report.titre,meta:[[L(lang,"Période","Period"),report.periode.debut?fmtDate(report.periode.debut,false)+" → "+fmtDate(report.periode.fin,false):""],[L(lang,"Périmètre","Scope"),report.perimetre],[L(lang,"Demandeur","Requested by"),report.demandeur],[L(lang,"Généré le","Generated on"),fmtDate(report.genereLe)]]})}
    <div class="title"><h1>${esc(report.sousTitre)}</h1></div>
    ${report.indicateurs.length?kpiRow(report.indicateurs):""}
    ${charts(...report.graphiques.map(g=>barChart(g.titre,g.donnees.map(d=>[d.label,d.valeur]),{limit:15})))}
    ${report.ia?sec(L(lang,"Synthèse IA","AI summary"),`<div class="box" style="white-space:normal">${esc(report.ia.synthese)}${list(report.ia.points_cles)}</div>`):""}
    ${report.analyse.length?sec(L(lang,"Analyse technique","Technical analysis"),list(report.analyse)):""}
    ${report.sections.map(s=>sec(s.titre,table(s.colonnes,s.lignes.slice(0,120))+(s.lignes.length>120?`<p class="muted">${L(lang,"120 premières lignes sur ","First 120 rows of ")}${s.lignes.length}</p>`:""))).join("")}
    ${(report.recommandations.length||report.ia?.recommandations?.length)?sec(L(lang,"Recommandations (validation humaine requise)","Recommendations (human validation required)"),
      table([L(lang,"Action","Action"),L(lang,"Priorité","Priority"),L(lang,"Justification","Justification"),L(lang,"Résultat attendu","Expected result")],[...(report.ia?.recommandations||[]).map(r=>[r.action,r.priorite,r.justification,r.resultat]),...report.recommandations.map(r=>[r.action,r.priorite,r.justification,r.resultat])])):""}
    <div class="note">${L(lang,"Les causes citées sont des hypothèses non confirmées et les risques des estimations statistiques. Aucune date de panne n'est prédite. Document généré à partir des données SOPHAL GMAO réelles.","Causes listed are unconfirmed hypotheses and risks are statistical estimates. No failure date is predicted. Generated from real SOPHAL GMAO data.")}<br>${L(lang,"Sources","Sources")} : ${report.sources.map(s=>esc(s.table+" ("+s.lignes+")")).join(", ")}</div>
    <div class="grow"></div>${companyFooter(company,"AI Maintenance Intelligence · "+fmtDate(report.genereLe))}</section>`;
  writeDocument(w,{title:report.titre,company,body,landscape:true,paged:true});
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

// ---------------------------------------------------------------- AI Technician Copilot : rapport d'intervention
const card=(label,value,cls="")=>docCard(label,value,"",cls);
const sig=(label,name="",sub="")=>`<div class="sig"><i>${esc(label)}</i><b>${esc(name)}</b><small>${esc(sub)}</small><em>${L(localStorage.getItem("engineering_language"),"Date et signature","Date and signature")}</em></div>`;
const RES_TONE={"Réussie":"ok","Partiellement réussie":"warn","Échec":"bad","En attente de vérification":"info"};
export async function printInterventionReport(d,{panne=null,lang="fr"}={}){
  const title=L(lang,"Rapport d'intervention","Intervention report")+" "+d.reference;
  const w=openPrintWindow(title);if(!w)return false;
  const company=await loadCompany();
  const a=d.etat?.analyse||{};const v=d.verification||{};const obs=d.etat?.observations||[];const list=d.checklist||[];
  const body=`<section class="sheet">${companyHeader(company,{kind:L(lang,"Rapport d'intervention · AI Copilot","Intervention report · AI Copilot"),number:d.reference,
      badge:d.resultat?{text:d.resultat,tone:RES_TONE[d.resultat]||"mut"}:{text:d.statut,tone:"mut"},meta:[[L(lang,"Créé le","Created"),fmtDate(d.cree_le)],[L(lang,"Imprimé le","Printed"),fmtDate(new Date().toISOString())]]})}
    <div class="cards">${card(L(lang,"Équipement","Equipment"),d.machine_tag,"wide")}${card(L(lang,"Unité","Unit"),d.unite)}${card("WO",panne?.wo||"")}
      ${card(L(lang,"Technicien","Technician"),d.technicien_nom)}${card(L(lang,"Statut","Status"),d.statut)}${card(L(lang,"Date panne WO","WO date"),panne?.date?fmtDate(panne.date)+(panne.heure?" "+panne.heure:""):"")}${card(L(lang,"Arrêt WO (min)","WO downtime (min)"),panne?.arret_min??"")}</div>
    <div class="sec"><h2>${L(lang,"Problème signalé","Reported problem")}</h2>${box([d.probleme,d.symptomes&&(L(lang,"Symptômes : ","Symptoms: ")+d.symptomes),d.alarmes&&(L(lang,"Alarmes : ","Alarms: ")+d.alarmes)].filter(Boolean).join("\n"),"—")}</div>
    <div class="sec"><h2>${L(lang,"Diagnostic (hypothèses IA, non confirmées)","Diagnosis (AI hypotheses, unconfirmed)")}</h2>
      ${a.resume?`<p class="muted">${esc(a.resume)}</p>`:""}
      ${(a.hypotheses||[]).length?table([L(lang,"Hypothèse","Hypothesis"),L(lang,"Confiance","Confidence"),L(lang,"Vérification","Check"),L(lang,"Preuves","Evidence")],a.hypotheses.map(h=>[h.cause,h.confiance,h.verification,(h.preuves||[]).join(", ")])):`<p class="muted">—</p>`}</div>
    ${obs.length?`<div class="sec"><h2>${L(lang,"Observations du technicien","Technician observations")}</h2>${table([L(lang,"Date","Date"),L(lang,"Question","Question"),L(lang,"Observation","Observation")],obs.map(o=>[fmtDate(o.date),o.question||"",o.reponse]))}</div>`:""}
    ${list.length?`<div class="sec"><h2>${L(lang,"Checklist de dépannage","Troubleshooting checklist")} · ${d.checklist_approuvee_par?L(lang,"approuvée par ","approved by ")+esc(d.checklist_approuvee_par):L(lang,"suggestion IA non approuvée","AI suggestion, not approved")}</h2>
      ${table(["#",L(lang,"Contrôle","Check"),L(lang,"Statut","Status"),L(lang,"Note","Note")],list.map(x=>[x.id,x.texte,x.statut,x.note||""]))}</div>`:""}
    <div class="sec"><h2>${L(lang,"Cause confirmée par le technicien","Cause confirmed by the technician")}</h2>${box(v.cause_confirmee,L(lang,"Non établie","Not established"))}</div>
    <div class="sec"><h2>${L(lang,"Actions correctives réalisées","Corrective actions performed")}</h2>${box(v.actions,"—")}</div>
    <div class="cards">${card(L(lang,"Composants inspectés","Components inspected"),v.composants_inspectes,"wide")}${card(L(lang,"Pièces remplacées","Parts replaced"),v.pieces_remplacees,"wide")}
      ${card(L(lang,"Tests réalisés","Tests performed"),v.tests,"wide")}${card(L(lang,"Résultats des tests","Test results"),v.resultats_tests,"wide")}
      ${card(L(lang,"Anomalies restantes","Remaining anomalies"),v.anomalies_restantes,"wide")}${card(L(lang,"État de l'équipement (déclaré)","Equipment state (declared)"),v.etat_equipement)}${card(L(lang,"Résultat","Result"),d.resultat)}</div>
    ${v.suivi?`<div class="sec"><h2>${L(lang,"Suivi recommandé","Recommended follow-up")}</h2>${box(v.suivi)}</div>`:""}
    <div class="note">${L(lang,"Les hypothèses proviennent de l'analyse IA et de l'historique SOPHAL GMAO ; seule la cause et le résultat déclarés et validés par le technicien et le superviseur font foi. L'IA ne déclare jamais un équipement opérationnel.","Hypotheses come from AI analysis and SOPHAL GMAO history; only the cause and result declared and validated by the technician and supervisor are authoritative. The AI never declares equipment operational.")}</div>
    <div class="sigs">${sig(L(lang,"Technicien","Technician"),d.technicien_nom||"",d.valide_par_technicien_le?L(lang,"Validé le ","Validated ")+fmtDate(d.valide_par_technicien_le):"")}${sig(L(lang,"Superviseur","Supervisor"),d.superviseur_nom||"",d.superviseur_valide_le?L(lang,"Validé le ","Validated ")+fmtDate(d.superviseur_valide_le):"")}${sig(L(lang,"Réception production","Production acceptance"))}</div>
    <div class="grow"></div>${companyFooter(company,"AI Technician Copilot · "+d.reference)}</section>`;
  writeDocument(w,{title,company,body,paged:true});
  return true;
}
