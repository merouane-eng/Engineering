// Dictionnaire FR → EN et recherche d'un libellé, sans React : partagé par les écrans, les impressions et les tests.
import { EXTRA_EN } from "./i18nExtra.js";
import { PROJECT_NOTIF_EN, PROJECT_NOTIF_PATTERNS } from "./projects/projectI18n.js";
import { STOCK_EN, STOCK_PATTERNS } from "./stock/stockI18n.js";
import { STOCK_EN_MORE, STOCK_PATTERNS_MORE } from "./stock/stockI18nMore.js";

import { UI_EN, UI_PATTERNS } from "./i18nUi.js";
import { PRODUCTION_EN } from "./production/productionI18n.js";

const EN = {
  "Accueil":"Home",
  "Machines":"Machines",
  "Effectif":"Staff",
  "Liste des pannes":"Breakdown list",
  "Maintenance préventive":"Preventive maintenance",
  "Statistiques":"Statistics",
  "Paramètres":"Settings",
  "Gestion de maintenance industrielle":"Industrial maintenance management",
  "Nom d'utilisateur":"Username",
  "Se connecter":"Sign in",
  "Déconnexion":"Sign out",
  "Centre de pilotage":"Control center",
  "Indicateurs clés":"Key indicators",
  "Actualiser":"Refresh",
  "Réessayer":"Try again",
  "Bonjour":"Hello",
  "Voici la situation de votre maintenance aujourd'hui.":"Here is your maintenance overview for today.",
  "CENTRE DE PILOTAGE · SOPHAL GMAO":"SOPHAL GMAO · CONTROL CENTER",
  "VUE GÉNÉRALE":"OVERVIEW",
  "Machines en service":"Machines in service",
  "Techniciens actifs":"Active technicians",
  "PM à réaliser":"PM due",
  "PM réalisées":"PM completed",
  "Parc autorisé":"Authorized equipment",
  "Effectif disponible":"Available staff",
  "À traiter":"To be handled",
  "Ce mois-ci":"This month",
  "En retard ou ce mois":"Overdue or due this month",
  "Base de données connectée":"Database connected",
  "Connexion à vérifier":"Connection needs checking",
  "SUIVI OPÉRATIONNEL":"OPERATIONAL MONITORING",
  "Dernières pannes":"Latest breakdowns",
  "Tout voir":"View all",
  "Machine non précisée":"Unspecified machine",
  "Intervention de maintenance":"Maintenance intervention",
  "Aucune panne récente à afficher":"No recent breakdowns to display",
  "Les nouvelles déclarations apparaîtront ici.":"New reports will appear here.",
  "ANTICIPER LES ARRÊTS":"PREVENT DOWNTIME",
  "Planning":"Schedule",
  "Aucune PM à venir":"No upcoming PM",
  "Le planning préventif est à jour.":"The preventive schedule is up to date.",
  "ACCÈS RAPIDE":"QUICK ACCESS",
  "Que souhaitez-vous faire ?":"What would you like to do?",
  "Déclarer une panne":"Report a breakdown",
  "Créer un nouvel ordre de travail":"Create a new work order",
  "Consulter les machines":"Browse machines",
  "Voir le parc et ses équipements":"View equipment and assets",
  "Planifier une PM":"Schedule preventive maintenance",
  "Organiser la maintenance préventive":"Organize preventive maintenance",
  "Voir les statistiques":"View statistics",
  "Analyser les indicateurs maintenance":"Analyze maintenance indicators",
  "Données actualisées à la demande":"Data refreshed on demand",
  "Performance & fiabilité":"Performance & reliability",
  "Analyse opérationnelle":"Operational analysis",
  "Période":"Period",
  "Unité":"Unit",
  "7 jours":"7 days",
  "30 jours":"30 days",
  "90 jours":"90 days",
  "12 mois":"12 months",
  "Tout":"All",
  "Toutes les périodes":"All periods",
  "12 derniers mois":"Last 12 months",
  "Derniers":"Last",
  "Chargement…":"Loading…",
  "Synthèse de performance":"PERFORMANCE SUMMARY",
  "TENDANCE":"TREND",
  "Évolution des pannes":"Breakdown trend",
  "Nombre de WO déclarés par mois · 6 derniers mois":"Work orders reported per month · last 6 months",
  "ÉTAT DES INTERVENTIONS":"WORK ORDER STATUS",
  "Répartition des pannes":"Breakdown distribution",
  "Ouvertes vs clôturées":"Open vs closed",
  "Ouvertes":"Open",
  "Clôturées":"Closed",
  "Taux de clôture":"Closure rate",
  "ANALYSE ÉQUIPEMENT":"EQUIPMENT ANALYSIS",
  "Machines les plus en panne":"Machines with most breakdowns",
  "Top 6 sur la période sélectionnée":"Top 6 for selected period",
  "Aucune panne sur cette sélection.":"No breakdowns for this selection.",
  "Respect du planning PM":"PM schedule compliance",
  "État des interventions préventives":"Preventive maintenance status",
  "PM planifiées":"PM scheduled",
  "Réalisées":"Completed",
  "En retard":"Overdue",
  "Taux de réalisation":"Completion rate",
  "À suivre":"To follow",
  "FIABILITÉ & DISPONIBILITÉ":"RELIABILITY & AVAILABILITY",
  "Lecture des indicateurs":"Understanding the indicators",
  "Rechercher...":"Search...",
  "Ajouter":"Add",
  "Modifier":"Edit",
  "Supprimer":"Delete",
  "Enregistrer":"Save",
  "Annuler":"Cancel",
  "Fermer":"Close",
  "Oui":"Yes",
  "Non":"No",
  "Actif":"Active",
  "Inactif":"Inactive",
  "Statut":"Status",
  "Date":"Date",
  "Machine":"Machine",
  "Désignation":"Description",
  "Tag":"Tag",
  "Groupe":"Group",
  "Marque":"Brand",
  "Modèle":"Model",
  "Matricule":"Employee ID",
  "Prénom":"First name",
  "Service":"Department",
  "Fonction":"Job title",
  "Téléphone":"Phone",
  "Email":"Email",
  "Commentaire":"Comment",
  "Commentaires":"Comments",
  "Techniciens":"Technicians",
  "Fréquence":"Frequency",
  "Date panne":"Breakdown date",
  "Problème":"Problem",
  "Pièces consommées":"Parts used",
  "WO":"WO",
  "Marche":"Running",
  "Arrêt":"Stopped",
  "Heures":"Hours",
  "Minutes":"Minutes",
  "Unités":"Units",
  "Réaliser":"Complete",
  "Programmer une PM":"Schedule preventive maintenance",
  "Réaliser la PM":"Complete preventive maintenance",
  "Date début":"Start date",
  "Date fin":"End date",
  "Sélectionner":"Select",
  "Sélectionner...":"Select...",
  "Sélectionner…":"Select…",
  "Aucune maintenance préventive":"No preventive maintenance",
  "Ajouter Operating Time":"Add Operating Time",
  "Saisie panne":"Breakdown report",
  "Toutes les unités":"All units",
  "Valider la réalisation":"Confirm completion",
  "Impossible de charger les statistiques. Vérifiez la connexion puis réessayez.":"Unable to load statistics. Check your connection and try again.",
  "Certaines données ne sont pas accessibles. Les indicateurs concernés peuvent être incomplets.":"Some data is unavailable. Related indicators may be incomplete.",
  "Chargement impossible":"Unable to load",
  "Erreur serveur":"Server error",
  "Aucun résultat":"No results",
  "Déclaration d'une intervention":"Intervention report",
  "Panne enregistrée avec succès.":"Breakdown saved successfully.",
  "Impossible de charger les unités autorisées":"Unable to load authorized units",
  "Identification":"Identification",
  "N° WO":"WO No.",
  "Date et heure de la panne":"Breakdown date and time",
  "Zone":"Area",
  "Zone de la machine ou saisir une zone":"Machine area or enter an area",
  "Description":"Description",
  "Intervention":"Intervention",
  "Début":"Start",
  "Fin":"End",
  "Downtime (minutes)":"Downtime (minutes)",
  "Pièces de rechange":"Spare parts",
  "Ajouter une pièce de rechange":"Add a spare part",
  "Pièce référencielle":"Reference part",
  "Saisir ou choisir une pièce...":"Enter or select a part...",
  "Quantité":"Quantity",
  "Référence":"Reference",
  "Référentiel de cette machine":"Machine parts reference",
  "Sans référence":"No reference",
  "Aucune pièce référentielle associée à cette machine pour le moment.":"No reference parts are linked to this machine yet.",
  "Associer cette pièce au référentiel de la machine":"Link this part to the machine reference",
  "Utiliser":"Use",
  "Retirer":"Remove",
  "Historique des pièces utilisées":"Used parts history",
  "Sélectionnez une machine pour afficher son historique.":"Select a machine to view its history.",
  "Aucun historique de pièce pour cette machine.":"No parts history for this machine.",
  "Enregistrer la panne":"Save breakdown",
  "Nouvelle pièce de rechange":"New spare part",
  "Ajouter la pièce":"Add part",
  "Nom":"Name",
  "Matricule, nom, service et fonction sont obligatoires.":"Employee ID, last name, department and job title are required.",
  "Nouvel élément":"New item",
  "Paramètres & accès":"Settings & access",
  "Gestion des rôles et comptes":"Manage roles and accounts",
  "Utilisateur":"Username",
  "Rôle":"Role",
  "Mot de passe":"Password",
  "Nouveau mot de passe (10 caractères minimum), ou le matricule pour le réinitialiser":"New password (at least 10 characters), or the employee ID to reset it",
  "Mot de passe mis à jour.":"Password updated.",
  "Technicien":"Technician",
  "Superviseur":"Supervisor",
  "Administrateur":"Administrator",
  "saisie(s)":"entry/entries",
  "PM programmée(s)":"scheduled PM",
  "Ajouter une PM":"Add PM",
  "Date prévue":"Scheduled date",
  "Tolérance (jours)":"Tolerance (days)",
  "Responsable":"Responsible",
  "Planifiée":"Scheduled",
  "Aucune saisie Operating Time":"No Operating Time entries",
  "Heures planifiées":"Planned hours",
  "Heures marche":"Running hours",
  "Heures arrêt":"Downtime hours",
  "Operating Time enregistré":"Operating Time recorded",
  "Temps d’arrêt panne":"Breakdown downtime",
  "Disponibilité":"Availability",
  "Total des pannes":"Total breakdowns",
  "Pannes ouvertes":"Open breakdowns",
  "Pannes clôturées":"Closed breakdowns",
  "PM en retard":"Overdue PM",
  "Modifier l'effectif":"Edit staff",
  "Ajouter un technicien":"Add technician",
  "Date de recrutement":"Hire date",
  "Date de départ":"Departure date",
  "Saisi par":"Entered by",
  "Nom / Saisi par":"Name / Entered by",
  "Sélectionner une machine pour afficher son historique.":"Select a machine to view its history."
};

// All current UI strings and newer modules. Stored business values are unchanged.
const TRANSLATIONS={...PRODUCTION_EN,...UI_EN,...PROJECT_NOTIF_EN,...STOCK_EN_MORE,...STOCK_EN,...EN,...EXTRA_EN};
export const DISPLAY_FR = {
  "Open":"Ouverte", "Close":"Clôturée", "Closed":"Clôturée",
  "WEEKLY":"Hebdomadaire", "MONTHLY":"Mensuelle",
  "QUARTERLY":"Trimestrielle", "HALF YEARLY":"Semestrielle",
  "YEARLY":"Annuelle",
  "admin":"Administrateur", "superviseur":"Superviseur", "technicien":"Technicien", "magasinier":"Magasinier",
  "Active":"Actif", "Inactive":"Inactif",
  "SOPHAL GMAO ANALYTICS":"ANALYSES SOPHAL GMAO",
  "COMMAND CENTER":"CENTRE DE PILOTAGE",
  "EXECUTIVE SUMMARY":"SYNTHÈSE DE PERFORMANCE",
  "RELIABILITY ENGINEERING":"INGÉNIERIE DE FIABILITÉ",
  "PREVENTIVE MAINTENANCE":"MAINTENANCE PRÉVENTIVE",
  "PERFORMANCE INDIVIDUELLE":"PERFORMANCE INDIVIDUELLE",
  "SOPHAL GMAO · INDUSTRIAL INTELLIGENCE":"SOPHAL GMAO · ANALYSE INDUSTRIELLE",
  "SOPHAL GMAO · ASSET MANAGEMENT":"SOPHAL GMAO · GESTION DES ÉQUIPEMENTS",
  "SOPHAL GMAO · WORK ORDER MANAGEMENT":"SOPHAL GMAO · GESTION DES INTERVENTIONS",
  "SOPHAL GMAO · PEOPLE & OPERATIONS":"SOPHAL GMAO · ÉQUIPES ET OPÉRATIONS",
  "ANALYSE • PERFORMANCE":"ANALYSE • PERFORMANCE",
  "WORK ORDER STATUS":"STATUT DES INTERVENTIONS",
  "TOTAL PM":"TOTAL PM",
  "Accept Recommendation":"Accepter la recommandation", "Edit Recommendation":"Modifier la recommandation", "Reject Recommendation":"Rejeter la recommandation",
  "Save Recommendation":"Enregistrer la recommandation", "Generate PDF Report":"Générer le rapport PDF", "Corrective Action Recommendations":"Recommandations d'actions correctives",
  "VIEW SOURCE":"VOIR LA SOURCE", "VIEW FAILURE HISTORY":"VOIR L'HISTORIQUE DES PANNES", "INSUFFICIENT DATA":"DONNÉES INSUFFISANTES",
  "INSUFFICIENT DATA FOR RELIABLE PREDICTION":"DONNÉES INSUFFISANTES POUR UNE PRÉVISION FIABLE", "Repeated Failure Detection":"Détection des pannes répétitives",
  "SOPHAL GMAO · HUMAN RESOURCES":"SOPHAL GMAO · RESSOURCES HUMAINES"
};

const REVERSE=Object.entries(TRANSLATIONS).reduce((map,[source,destination])=>{
  if(!map.has(destination))map.set(destination,source);
  return map;
},new Map());
export const normalize=value=>String(value||"").replace(/\s+/g," ").trim();
const patterns=[
  [/^(\S+) : (\d+) recrutement\(s\)$/i,(m,n)=>translateText(m)+": "+n+" active"],
  [/^(\S+) : (\d+) départ\(s\)$/i,(m,n)=>translateText(m)+": "+n+" inactive"],
  [/^(\d+)\s*\/\s*(\d+)\s+PM affichée\(s\)$/i,(a,b)=>a+" / "+b+" PM displayed"],
  [/^(\d+)\s*\/\s*(\d+)\s+collaborateur\(s\) affiché\(s\)$/i,(a,b)=>a+" / "+b+" employees displayed"],
  [/^(\d+)\s*\/\s*(\d+)\s+panne\(s\) affichée\(s\)$/i,(a,b)=>a+" / "+b+" breakdowns displayed"],
  [/^(\d+)\s+collaborateur\(s\)$/i,n=>n+" employee(s)"],
  [/^(\d+)\s+intervention\(s\)$/i,n=>n+" intervention(s)"],
  [/^(\d+)\s+erreur\(s\)/i,n=>n+" error(s)"],
  [/^(\d+)\s+ligne\(s\)/i,n=>n+" row(s)"],
  [/^Derniers\s+(\d+)\s+jours$/i,n=>"Last "+n+" days"],
  [/^(\d+)\s+derniers mois$/i,n=>"Last "+n+" months"],
  [/^Mois\s+(\d{4}-\d{2})$/i,n=>"Month "+n],
  [/^Unités?\s*:\s*(.+)$/i,v=>"Unit(s): "+v],
  [/^Machine\s*:\s*(.+)$/i,v=>"Machine: "+v],
  [/^Site\s*:\s*(.+)$/i,v=>"Site: "+v],
  [/^(\d+)\s+équipements? dans le périmètre$/i,n=>n+" assets in scope"],
  [/^Taux\s*:\s*(.+)$/i,v=>"Rate: "+v],
  ...STOCK_PATTERNS,
  ...STOCK_PATTERNS_MORE,
  ...PROJECT_NOTIF_PATTERNS,
  ...UI_PATTERNS
];
const reversePatterns=[
  [/^(\d+)\s*\/\s*(\d+)\s+PM displayed$/i,(a,b)=>a+" / "+b+" PM affichée(s)"],
  [/^(\d+)\s*\/\s*(\d+)\s+employees displayed$/i,(a,b)=>a+" / "+b+" collaborateur(s) affiché(s)"],
  [/^(\d+)\s*\/\s*(\d+)\s+breakdowns displayed$/i,(a,b)=>a+" / "+b+" panne(s) affichée(s)"],
  [/^(\d+)\s+employee\(s\)$/i,n=>n+" collaborateur(s)"],
  [/^(\d+)\s+intervention\(s\)$/i,n=>n+" intervention(s)"],
  [/^(\d+)\s+error\(s\)$/i,n=>n+" erreur(s)"],
  [/^(\d+)\s+row\(s\)$/i,n=>n+" ligne(s)"],
  [/^Last\s+(\d+)\s+days$/i,n=>"Derniers "+n+" jours"],
  [/^Last\s+(\d+)\s+months$/i,n=>n+" derniers mois"],
  [/^Month\s+(\d{4}-\d{2})$/i,n=>"Mois "+n],
  [/^Unit\(s\):\s*(.+)$/i,v=>"Unités : "+v],
  [/^Machine:\s*(.+)$/i,v=>"Machine : "+v],
  [/^Site:\s*(.+)$/i,v=>"Site : "+v],
  [/^(\d+)\s+assets in scope$/i,n=>n+" équipements dans le périmètre"],
  [/^Rate:\s*(.+)$/i,v=>"Taux : "+v]
];
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
// Traduit un morceau capturé par un modèle s'il est connu (statut, localisation, service…).
const say=value=>lookupEnglish(normalize(value))??value;
const FRENCH_LEFT=/(^|[\s(])(le|la|les|des|du|un|une|et|ou|cet|cette|ce|définitivement|jusqu[’']à)(?=\s)|(^|[\s(])[ld][’']/i;
function lookup(key,language){
  const mapped=language==="en"?(own(TRANSLATIONS,key)?TRANSLATIONS[key]:undefined):REVERSE.get(key);
  if(mapped)return mapped;
  let mixed=null;
  for(const [regex,fn] of (language==="en"?patterns:reversePatterns)){
    const match=key.match(regex);
    if(!match)continue;
    const text=fn(...match.slice(1),say);
    // « Supprimer (.+) » donnerait « Delete les notifications » : on cherche d'abord un modèle plus précis.
    if(language!=="en"||!FRENCH_LEFT.test(text))return text;
    mixed??=text;
  }
  return mixed;
}
// « · 3 en retard », « Statut : », « Zone * » : la ponctuation autour du libellé est gardée telle quelle.
const EDGE_BEFORE=new Set(" ·—,:(★/"),EDGE_AFTER=new Set(" ·—,:(*)/");
const MAX_LABEL=600;
function searchEnglish(key){
  const whole=lookup(key,"en");
  if(whole!==null)return whole;
  let start=0;
  while(start<key.length&&EDGE_BEFORE.has(key[start]))start++;
  // Un caractère à la fois : « panne(s) · » doit garder sa parenthèse.
  for(let end=key.length;end>start;end--){
    if(start>0||end<key.length){
      const inner=lookup(key.slice(start,end),"en");
      if(inner!==null)return key.slice(0,start)+inner+key.slice(end).replace(/^ :/,":");
    }
    if(!EDGE_AFTER.has(key[end-1]))break;
  }
  // « Libellé : valeur » : la valeur (nom, message technique) n'est traduite que si elle est connue.
  const colon=key.match(/^([^:]+?) ?: (.+)$/);
  if(colon){
    const label=lookup(colon[1],"en");
    if(label!==null)return label+": "+say(colon[2]);
  }
  // Libellés assemblés : « Électricité · Site 02 / Toutes les machines », « TAG — Réalisée »
  for(const joint of [" / "," + "," — "," · "]){
    if(!key.includes(joint))continue;
    let known=false;
    const parts=key.split(joint).map(part=>{const value=lookupEnglish(part);if(value===null)return part;known=true;return value;});
    return known?parts.join(joint):null;
  }
  return null;
}
// Les mêmes libellés reviennent à chaque mise à jour de l'écran : résultat gardé en mémoire.
const memo=new Map();
function lookupEnglish(key){
  if(key.length>MAX_LABEL||!/\p{L}/u.test(key))return null;
  if(memo.has(key))return memo.get(key);
  if(memo.size>8000)memo.clear();
  const found=searchEnglish(key);
  memo.set(key,found);
  return found;
}
export function translateValue(value,language){
  const key=normalize(value);
  if(!key)return value;
  const mapped=language==="en"?lookupEnglish(key):lookup(key,language);
  if(mapped===null||mapped===key)return value;
  const text=String(value);
  return text.match(/^\s*/)[0]+mapped+text.match(/\s*$/)[0];
}
// Boîtes du navigateur (confirm, prompt, alert) : elles ne sont pas dans la page,
// on traduit donc le message lui-même, phrase par phrase si besoin.
function translateMessage(message){
  if(typeof message!=="string"||!message)return message;
  try{if(localStorage.getItem("engineering_language")!=="en")return message;}catch{return message;}
  return message.split("\n").map(line=>{
    const whole=translateValue(line,"en");
    if(whole!==line)return whole;
    return line.split(/(?<=[?.!])\s+/).map(part=>translateValue(part,"en")).join(" ");
  }).join("\n");
}
// Textes imprimés dans une nouvelle fenêtre (rapports du Stock…) : même dictionnaire que les écrans.
export const translateText=translateMessage;
