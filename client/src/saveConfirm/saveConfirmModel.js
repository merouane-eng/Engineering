// Règles pures (testables sans navigateur) : quelles requêtes API sont un enregistrement,
// à quel module elles appartiennent et quel message afficher.
const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const IGNORED = [
  /^\/api\/auth\/(login|logout)$/,           // connexion / déconnexion
  /^\/api\/notifications(\/|$)/,             // cloche : lu, abonnement push
  /^\/api\/control-center\/presence$/,       // présence en arrière-plan
  /^\/api\/impression\/details$/,            // lecture pour impression
  /\/preview$/,                              // aperçus (Excel, restauration)
  /^\/api\/ai\/assistant$/,                  // questions à l'IA (pas d'enregistrement)
  /^\/api\/ai\/ouverture$/,
  /^\/api\/ai\/copilot\/chat$/,
  // Import d'un manuel : étapes intermédiaires, seule la fin (« terminer ») est une vraie confirmation.
  /^\/api\/ai\/copilot\/manuels\/(preparer|\d+\/pages)$/,
  /^\/api\/ai\/causes\/ia$/,
  /^\/api\/projets\/\d+\/documents\/preparer$/, // préparation d'envoi d'un document (l'enregistrement suit)
  /^\/api\/stock\/documents\/(preparer|abandonner)$/, // envoi d'un document de pièce (l'enregistrement suit)
  /^\/api\/ai\/rapport$/,
  /^\/api\/ai\/analyses$/,
  /^\/api\/ai\/parametres\/test$/,
  /^\/api\/ai\/copilot\/diagnostics(\/[^/]+\/(continuer|checklist|rapport))?$/
];

// Module : nom affiché, couleurs (mêmes teintes que le menu latéral), icône et son.
export const MODULES = {
  wo:         { fr: "Work order",            en: "Work order",          c1: "#f5b25c", c2: "#d9861f", icon: "wrench",   sound: "wo" },
  pm:         { fr: "Maintenance préventive", en: "Preventive maintenance", c1: "#5fd49b", c2: "#22a26a", icon: "calendar", sound: "pm" },
  machines:   { fr: "Machines",              en: "Machines",            c1: "#9aa6ff", c2: "#6470e0", icon: "factory",  sound: "machines" },
  effectif:   { fr: "Effectif RH",           en: "Workforce",           c1: "#4fd1c1", c2: "#1f9e8f", icon: "users",    sound: "effectif" },
  operating:  { fr: "Operating Time",        en: "Operating Time",      c1: "#ecc95f", c2: "#c79a1c", icon: "gauge",    sound: "operating" },
  production: { fr: "Production",            en: "Production",          c1: "#b5d66b", c2: "#7fa32e", icon: "gauge",    sound: "operating" },
  stock:      { fr: "Stock",                 en: "Stock",               c1: "#c29af5", c2: "#8b5bd6", icon: "package",  sound: "stock" },
  pieces:     { fr: "Pièces de rechange",    en: "Spare parts",         c1: "#c29af5", c2: "#8b5bd6", icon: "package",  sound: "stock" },
  projets:    { fr: "Gestion de projets",    en: "Project management",  c1: "#ffa98a", c2: "#e2694a", icon: "check",    sound: "projets" },
  skills:     { fr: "Skill matrix",          en: "Skill matrix",        c1: "#f39bc0", c2: "#cf5d8d", icon: "award",    sound: "skills" },
  parametres: { fr: "Paramètres",            en: "Settings",            c1: "#b3c0d3", c2: "#7d8ca3", icon: "sliders",  sound: "parametres" },
  ia:         { fr: "Intelligence maintenance", en: "Maintenance intelligence", c1: "#63c3f2", c2: "#2a8fc7", icon: "sparkles", sound: "ia" },
  excel:      { fr: "Import Excel",          en: "Excel import",        c1: "#4cc38a", c2: "#1d7a46", icon: "sheet",    sound: "excel" },
  general:    { fr: "SOPHAL GMAO",           en: "SOPHAL GMAO",         c1: "#7db4f7", c2: "#245b9e", icon: "check",    sound: "general" }
};

// Titres d'action [français, anglais].
const T = {
  saved: ["Enregistrement effectué", "Saved successfully"],
  updated: ["Modifications enregistrées", "Changes saved"],
  deleted: ["Suppression effectuée", "Deleted"],
  woCreated: ["Work order enregistré", "Work order saved"],
  woUpdated: ["Work order mis à jour", "Work order updated"],
  woDeleted: ["Work order supprimé", "Work order deleted"],
  pmCreated: ["PM planifiée", "PM scheduled"],
  pmUpdated: ["PM mise à jour", "PM updated"],
  pmDone: ["PM réalisée", "PM completed"],
  pmValidated: ["PM validée", "PM validated"],
  pmService: ["Service intervenant affecté", "Service assigned"],
  pmUndone: ["Réalisation annulée", "Completion cancelled"],
  pmDeleted: ["PM supprimée", "PM deleted"],
  machineSaved: ["Machine enregistrée", "Machine saved"],
  machineDeleted: ["Machine supprimée", "Machine deleted"],
  personSaved: ["Fiche employé enregistrée", "Employee record saved"],
  personDeleted: ["Employé supprimé", "Employee deleted"],
  loginActivated: ["Identifiant activé", "Login activated"],
  operatingSaved: ["Relevé enregistré", "Reading saved"],
  productionSaved: ["Production enregistrée", "Production saved"],
  rateSaved: ["Cadence enregistrée", "Rate saved"],
  targetSaved: ["Objectif TRS enregistré", "OEE target saved"],
  criticalSaved: ["Machines critiques enregistrées", "Critical machines saved"],
  stockRequest: ["Demande de pièces envoyée", "Parts request sent"],
  projectCreated: ["Projet créé", "Project created"],
  taskCreated: ["Tâche créée", "Task created"],
  taskUpdated: ["Tâche mise à jour", "Task updated"],
  stockMove: ["Mouvement de stock enregistré", "Stock movement saved"],
  stockTransfer: ["Transfert enregistré", "Transfer saved"],
  stockInventory: ["Inventaire enregistré", "Inventory saved"],
  voucherRequested: ["Demande envoyée", "Requested"],
  voucherApproved: ["Demande approuvée", "Request approved"],
  voucherIssued: ["Sortie validée", "Request issued"],
  voucherRejected: ["Demande refusée", "Request refused"],
  voucherCancelled: ["Demande annulée", "Request cancelled"],
  voucherDeleted: ["Demande supprimée", "Request deleted"],
  partSaved: ["Pièce enregistrée", "Part saved"],
  partLinked: ["Pièce associée à la machine", "Part linked to machine"],
  skillSaved: ["Niveau de compétence enregistré", "Skill level saved"],
  accessSaved: ["Permissions enregistrées", "Permissions saved"],
  accountSaved: ["Compte mis à jour", "Account updated"],
  passwordSaved: ["Mot de passe modifié", "Password changed"],
  companySaved: ["Informations société enregistrées", "Company details saved"],
  restoreDone: ["Restauration terminée", "Restore completed"],
  importDone: ["Import terminé", "Import completed"],
  aiSaved: ["Réglage IA enregistré", "AI setting saved"],
  logCleared: ["Journal vidé", "Log cleared"]
};

const TABLE_MODULE = { pannes: "wo", machines: "machines", pm_programmees: "pm", operating_time: "operating", ref_listes: "parametres", techniciens: "effectif", effectif: "effectif" };

// [méthode ou "*", motif, module, action enregistrement, action suppression]
const RULES = [
  ["*", /^\/api\/excel\//, "excel", "importDone"],
  ["*", /\/import$/, "excel", "importDone"],
  ["POST", /^\/api\/pannes$/, "wo", "woCreated"],
  ["*", /^\/api\/pannes\/supprimer$/, "wo", "woDeleted"],
  ["*", /^\/api\/tables\/pannes(\/|$)/, "wo", "woUpdated", "woDeleted"],
  ["POST", /^\/api\/pm$/, "pm", "pmCreated"],
  ["*", /^\/api\/pm\/[^/]+\/realiser$/, "pm", "pmDone"],
  ["*", /^\/api\/pm\/[^/]+\/realisation\/supprimer$/, "pm", "pmUndone"],
  ["*", /^\/api\/pm\/[^/]+\/realisation$/, "pm", "pmUpdated"],
  ["*", /^\/api\/pm\/[^/]+\/valider$/, "pm", "pmValidated"],
  ["*", /^\/api\/pm\/[^/]+\/service$/, "pm", "pmService"],
  ["*", /^\/api\/pm\/supprimer$/, "pm", "pmDeleted"],
  ["*", /^\/api\/pm(\/|$)/, "pm", "pmUpdated", "pmDeleted"],
  ["*", /^\/api\/tables\/machines(\/|$)/, "machines", "machineSaved", "machineDeleted"],
  ["*", /^\/api\/machine-pieces\//, "pieces", "partSaved"],
  ["*", /^\/api\/users\/[^/]+\/activate-login$/, "effectif", "loginActivated"],
  ["*", /^\/api\/effectif(\/|$)/, "effectif", "personSaved", "personDeleted"],
  ["*", /^\/api\/operating\/critiques$/, "operating", "criticalSaved"],
  ["*", /^\/api\/operating(\/|$)/, "operating", "operatingSaved"],
  ["*", /^\/api\/production\/saisies/, "production", "productionSaved", "deleted"],
  ["*", /^\/api\/production\/cadences/, "production", "rateSaved", "deleted"],
  ["*", /^\/api\/production\/acces\//, "production", "accessSaved", "deleted"],
  ["*", /^\/api\/production\/reglages$/, "production", "saved"],
  ["*", /^\/api\/production\/objectif$/, "production", "targetSaved"],
  ["*", /^\/api\/stock\/(pieces|piece-machines)\/[^/]+\/machines$|^\/api\/stock\/piece-machines\//, "stock", "partLinked", "deleted"],
  ["*", /^\/api\/stock\/demandes/, "stock", "stockRequest"],
  ["*", /^\/api\/stock\/mouvements/, "stock", "stockMove"],
  ["*", /^\/api\/stock\/transferts/, "stock", "stockTransfer"],
  ["*", /^\/api\/stock\/inventaires/, "stock", "stockInventory"],
  ["*", /^\/api\/stock\/bons\/[^/]+\/approuver$/, "stock", "voucherApproved"],
  ["*", /^\/api\/stock\/bons\/[^/]+\/servir$/, "stock", "voucherIssued"],
  ["*", /^\/api\/stock\/bons\/[^/]+\/refuser$/, "stock", "voucherRejected"],
  ["*", /^\/api\/stock\/bons\/[^/]+\/annuler$/, "stock", "voucherCancelled"],
  ["*", /^\/api\/stock\/bons/, "stock", "voucherRequested", "voucherDeleted"],
  ["*", /^\/api\/stock\/pieces/, "stock", "partSaved"],
  ["*", /^\/api\/stock\//, "stock", "saved"],
  ["*", /^\/api\/pieces\/[^/]+\/machines$/, "pieces", "partLinked"],
  ["*", /^\/api\/pieces/, "pieces", "partSaved"],
  ["*", /^\/api\/projets\/\d+\/taches$/, "projets", "taskCreated"],
  ["*", /^\/api\/projets\/taches\//, "projets", "taskUpdated"],
  ["POST", /^\/api\/projets$/, "projets", "projectCreated"],
  ["*", /^\/api\/projets/, "projets", "saved", "deleted"],
  ["PUT", /^\/api\/skills\/evaluation$/, "skills", "skillSaved"],
  ["*", /^\/api\/skills\//, "skills", "saved"],
  ["*", /^\/api\/settings\/access$/, "parametres", "accessSaved"],
  ["*", /^\/api\/settings\/restore\//, "parametres", "restoreDone"],
  ["*", /^\/api\/settings\//, "parametres", "saved"],
  ["*", /^\/api\/users\/[^/]+\/password$/, "parametres", "passwordSaved"],
  ["*", /^\/api\/auth\/change-password$/, "parametres", "passwordSaved"],
  ["*", /^\/api\/users\//, "parametres", "accountSaved"],
  ["*", /^\/api\/societe$/, "parametres", "companySaved"],
  ["*", /^\/api\/admin\/control-center\/events/, "parametres", "saved", "logCleared"],
  ["*", /^\/api\/ai\/parametres/, "ia", "aiSaved"],
  ["*", /^\/api\/ai\//, "ia", "saved"]
];

export function requestPath(input) {
  try {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input?.url || "";
    const base = typeof window !== "undefined" && window.location ? window.location.origin : "http://localhost";
    const url = new URL(raw, base);
    if (typeof window !== "undefined" && window.location && url.origin !== window.location.origin) return "";
    return url.pathname;
  } catch { return ""; }
}

// Renvoie null (pas de confirmation), "save" ou "delete".
export function confirmationKind(method, path, body) {
  const verb = String(method || "GET").toUpperCase();
  if (!WRITE_METHODS.has(verb)) return null;
  if (!path || !path.startsWith("/api/")) return null;
  if (IGNORED.some(rule => rule.test(path))) return null;
  // Analyse d'un fichier sans l'appliquer (ex. import Skill matrix apply:false).
  if (typeof body === "string" && /"apply"\s*:\s*false/.test(body)) return null;
  if (verb === "DELETE" || /\/supprimer$/.test(path)) return "delete";
  return "save";
}

// Décrit la confirmation à afficher : { kind, module, action, title, moduleLabel, ...couleurs }.
export function describeConfirmation(method, path, body, lang = "fr") {
  const kind = confirmationKind(method, path, body);
  if (!kind) return null;
  const verb = String(method).toUpperCase();
  let module = "general", action = kind === "delete" ? "deleted" : verb === "PUT" || verb === "PATCH" ? "updated" : "saved";
  const table = path.match(/^\/api\/tables\/([^/]+)/)?.[1];
  const rule = RULES.find(([m, re]) => (m === "*" || m === verb) && re.test(path));
  if (rule) {
    module = rule[2];
    action = kind === "delete" ? (rule[4] || (/\/supprimer$/.test(path) ? rule[3] : "deleted")) : rule[3];
  } else if (table && TABLE_MODULE[table]) {
    module = TABLE_MODULE[table];
  }
  if (action === "pmUndone") return build("delete", module, action, lang);
  return build(kind, module, action, lang);
}

function build(kind, module, action, lang) {
  const profile = MODULES[module] || MODULES.general;
  const i = lang === "en" ? 1 : 0;
  return { kind, module, action, title: (T[action] || T.saved)[i], moduleLabel: profile[lang === "en" ? "en" : "fr"], c1: profile.c1, c2: profile.c2, icon: profile.icon, sound: kind === "delete" ? "deleted" : profile.sound };
}
