// Précision du Copilot sur des WO RÉELS (copie en lecture seule, tests/fixtures/copilot-real-records.json) :
// les 7 cas demandés + contrôle qualité des réponses du modèle (sources, équipement, nombres, sécurité).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {prepare,buildIndex} from "../server/ai/engines.js";
import {detectLanguage} from "../server/ai/copilot.js";
import {buildEvidence,deterministicAnswer,clarificationAnswer,validateAnswer,validationContext,resolveEquipment,INSUFFICIENT} from "../server/ai/evidence.js";
import {conceptsOf} from "../server/ai/text.js";

const TODAY="2026-12-16";
const fx=JSON.parse(fs.readFileSync(new URL("./fixtures/copilot-real-records.json",import.meta.url),"utf8"));
const data=prepare({machines:fx.machines,pannes:fx.pannes,operating:[],pm:[],pmReal:[],parts:[],critical:[]});
const index=buildIndex(data);
const original=wo=>fx.pannes.find(p=>"WO-"+p.wo===wo);
function ask(text,memory={}){
  const lang=detectLanguage(text);
  const ev=buildEvidence(data,index,{text,memory,today:TODAY,lang});
  const ctx=validationContext(data,ev,{lang,safety:"SECURITE"});
  const raw=ev.equipement.statut==="ambigu"?clarificationAnswer(ev,lang,"SECURITE"):deterministicAnswer(ev,{lang,safety:"SECURITE"});
  return {lang,ev,ctx,answer:validateAnswer(raw,ctx)};
}
// Chaque WO cité doit exister et appartenir à l'équipement annoncé.
function checkAgainstOriginal(answer,machine){
  for(const h of answer.historique)for(const k of h.sources){const o=original(k);assert.ok(o,"WO réel : "+k);
    if(!h.texte.includes(o.machine))assert.equal(o.machine,machine,k+" doit être sur "+machine);}
}

test("vocabulaire réel : fautes et termes du terrain reconnus",()=>{
  assert.ok(conceptsOf("La boulon de Mécanisme selling est cassé").includes("scellage"));
  assert.ok(conceptsOf("Boulons au niveau de station schellage endommagés").includes("scellage"));
  assert.ok(conceptsOf("changement un guppy au niveau de station de notice").includes("mecanique"));
  assert.ok(conceptsOf("Le tondeur est cassé").includes("transmission"));
  assert.ok(conceptsOf("Teste étenchiti").includes("joint"));
  assert.ok(!conceptsOf("Do a screw change").includes("convoyage"),"une vis n'est pas un convoyeur");
});

test("cas 1 — preuves suffisantes : tendeur cassé sur BLS-0007",()=>{
  const {ev,answer}=ask("BLS-0007 tendeur de chaîne cassé encore une fois, que faire ?");
  assert.equal(ev.equipement.machine,"BLS-0007");
  assert.equal(answer.niveau_preuve,"suffisant");
  assert.ok(ev.pertinents.length>=5);
  // Toutes les pannes retenues parlent bien du tendeur / de la chaîne, pas du scellage ou de la caméra.
  for(const p of ev.pertinents)assert.ok(p.a.components.includes("transmission"),p.wo+" "+p.probleme);
  assert.ok(answer.causes_possibles.every(c=>!/scellage|cam[ée]ra/i.test(c.cause)),"pas d'hypothèse sans rapport");
  checkAgainstOriginal(answer,"BLS-0007");
  const calc=answer.informations_verifiees.find(f=>/panne\(s\) similaire\(s\)/.test(f.texte));
  assert.ok(calc.texte.startsWith(ev.pertinents.length+" "),"le nombre affiché est celui calculé");
});

test("cas 2 — preuves incomplètes : 2 WO seulement, confiance plafonnée à faible",()=>{
  const {ev,answer}=ask("PRM-0002 arrêt d'urgence, la machine ne démarre pas");
  assert.equal(ev.equipement.machine,"PRM-0002");
  assert.equal(answer.niveau_preuve,"partiel");
  assert.equal(ev.plafond_confiance,"faible");
  assert.ok(answer.causes_possibles.every(c=>c.confiance==="faible"));
  assert.ok(answer.informations_manquantes.some(x=>/alarme/i.test(x)));
});

test("cas 3 — équipement ambigu : on demande lequel, puis la réponse « la II » est comprise",()=>{
  const {ev,answer}=ask("La blistereuse ne scelle pas bien, problème d'étanchéité");
  assert.equal(ev.equipement.statut,"ambigu");
  assert.ok(ev.equipement.candidats.some(c=>c.tag==="BLS-0006")&&ev.equipement.candidats.some(c=>c.tag==="BLS-0007"));
  assert.equal(answer.historique.length,0,"aucun historique deviné");
  assert.ok(answer.reponse.startsWith(INSUFFICIENT.fr));
  assert.ok(answer.questions[0].includes("BLS-0007"));
  const next=resolveEquipment("la II",data,{candidats:ev.equipement.candidats.map(c=>c.tag)});
  assert.equal(next.machine,"BLS-0007");
  // « Blister machine II » désigne BLS-0007 et pas BLS-0006 (« I »).
  assert.equal(resolveEquipment("blister machine II",data,{}).machine,"BLS-0007");
  assert.equal(resolveEquipment("blister machine I U2",data,{}).machine,"BLS-0006");
  // TAG inexistant ou hors périmètre : signalé, jamais remplacé par une autre machine.
  const unknown=resolveEquipment("BLS-0099 tendeur cassé",data,{machine:"BLS-0007"});
  assert.equal(unknown.statut,"tag_inconnu");assert.equal(unknown.machine,null);
});

test("cas 4 — deux enregistrements contradictoires : WO-7247 signalé, jamais présenté comme réussi",()=>{
  const {answer}=ask("CAM-0008 décalage notice");
  const c=answer.contradictions.find(x=>x.sources.includes("WO-7247"));
  assert.ok(c,"contradiction WO-7247 détectée");
  assert.match(original("WO-7247").probleme,/pas résolu/);assert.match(original("WO-7247").commentaire,/solved/);
  assert.ok(answer.contradictions.some(x=>x.sources.includes("WO-8997")),"arrêt de 36 060 min signalé comme anomalie");
});

test("cas 5 — panne répétitive : boulons de la station de scellage BLS-0007",()=>{
  const {ev,answer}=ask("BLS-0007 boulons de la station sealing cassés");
  assert.equal(answer.niveau_preuve,"suffisant");
  const wos=ev.pertinents.map(p=>"WO-"+p.wo);
  for(const w of ["WO-7716","WO-7824","WO-9144"])assert.ok(wos.includes(w),w+" retrouvé malgré « selling », « bolon », « schellage »");
  assert.ok(ev.pertinents.every(p=>p.a.components.includes("scellage")));
  assert.ok(answer.informations_verifiees.some(f=>/Intervalle médian/.test(f.texte)));
  checkAgainstOriginal(answer,"BLS-0007");
});

test("cas 6 — aucun enregistrement correspondant : « Informations vérifiées insuffisantes »",()=>{
  const {ev,answer}=ask("MTD-0002 alarme E45 du détecteur de métaux");
  assert.equal(ev.equipement.machine,"MTD-0002");
  assert.equal(answer.niveau_preuve,"insuffisant");
  assert.ok(answer.reponse.startsWith(INSUFFICIENT.fr));
  assert.equal(answer.historique.length,0,"pas de WO de scellage d'une blistereuse");
  assert.equal(answer.causes_possibles.length,0);
});

test("cas 7 — darija / français mélangés : bonne machine, bonne langue",()=>{
  const {lang,ev,answer}=ask("Rahi la blister machine II t7bes, l camera dir rejet bezaf");
  assert.equal(lang,"darija_latin");
  assert.equal(ev.equipement.machine,"BLS-0007");
  assert.ok(ev.pertinents.every(p=>p.a.components.includes("vision")));
  assert.match(answer.reponse,/ykfi|lazem|ma kafyinch/);
  checkAgainstOriginal(answer,"BLS-0007");
});

test("contrôle qualité : sources inventées, mauvais équipement, nombres faux et contournement retirés",()=>{
  const {ev,ctx}=ask("BLS-0007 tendeur de chaîne cassé");
  const real=ev.meme_equipement[0].cle;
  const llm={reponse:"Il y a eu 99 pannes de tendeur. Voir WO-123456. Le tendeur a été changé.",comprehension:"Tendeur cassé sur BLS-0007.",equipement:"BLS-0006",
    informations_verifiees:[{texte:"Tendeur changé",sources:[real]},{texte:"Selon le manuel page 12",sources:[]},{texte:"Cas sur ABC-0001",sources:[real]}],
    historique:[{texte:"WO inventé",sources:["WO-999999"]}],analyse:"Le tendeur casse souvent sur BLS-0006 aussi.",
    causes_possibles:[{cause:"Tension incorrecte",confiance:"elevee",pourquoi:"historique",preuves:["WO-424242"],verification:"Mesurer la tension"}],
    verifications:[{etape:"Shunter l'arrêt d'urgence pour tester en marche",attendu:""},{etape:"Contrôler la tension de chaîne, machine consignée",attendu:"tension correcte"}],
    actions_correctives:[{action:"Remplacer le tendeur",sources:[]},{action:"Ponter la sécurité porte",sources:[]}],
    securite:"",informations_manquantes:[],contradictions:[],questions:[],niveau_preuve:"suffisant",memoire:{}};
  const v=validateAnswer(llm,ctx);
  assert.equal(v.informations_verifiees.length,1);
  assert.equal(v.historique.length,0);
  assert.ok(!/99 pannes|WO-123456/.test(v.reponse));
  assert.ok(!/BLS-0006/.test(v.analyse));
  assert.equal(v.equipement.split(" · ")[0],"BLS-0007","l'équipement est imposé par l'analyse");
  assert.equal(v.causes_possibles[0].confiance,"faible","sans preuve réelle : faible");
  assert.equal(v.verifications.length,1);assert.equal(v.actions_correctives.length,1);
  assert.equal(v.actions_correctives[0].statut,"suggestion_a_verifier");
  assert.equal(v.securite,"SECURITE");
  assert.ok(v.controle.retires>=8);
});
