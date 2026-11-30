const field = (key, label, type = "text", options = {}) => ({key, label, type, ...options});
const optional = (key, label) => field(key, label, "text", {optional: true});
const relation = (key, label, source) => field(key, label, "relation", {source});
const choice = (key, label, values) => field(key, label, "choice", {values});
const quantity = field("qty", "Quantité", "number", {min: 0.001});
const amount = field("amount", "Montant", "number", {min: 0.01, step: 0.01});
const warehouse = relation("warehouse", "Magasin", "warehouses");
const item = relation("item", "Article", "items");
const site = relation("site", "Site", "sites");
const equipment = relation("equipment", "Équipement", "equipment");
const date = field("date", "Date", "date");
const due = field("due", "Échéance", "date");
const code = field("code", "Code");
const name = field("name", "Nom");
const ref = optional("reference", "Référence");
const note = optional("note", "Note");
const project = relation("project", "Projet", "projects");
const assignee = relation("assignee", "Responsable d’essai", "members");
const status = choice("status", "Statut", ["Actif", "Archivé"]);
const price = field("price", "Prix unitaire", "number", {min: 0, step: 0.01});
const itemLines = [item, quantity];
const pricedLines = [...itemLines, price];

export const recordPages = {
  items: {
    fields: [code, name, optional("barcode", "Code-barres"), relation("category", "Catégorie", "categories"),
      choice("unit", "Unité", ["pièce", "kg", "m", "l", "carton"]),
      field("min", "Stock minimum", "number", {min: 0}), field("cost", "Coût unitaire", "number", {min: 0, step: 0.01}),
      field("price", "Prix de vente", "number", {min: 0, step: 0.01}), status, note],
    columns: ["code", "name", "category", "unit", "min", "available", "status"], edit: true
  },
  categories: {fields: [name, note], columns: ["name", "note"], edit: true},
  warehouses: {fields: [code, name, site, note], columns: ["code", "name", "site", "note"], edit: true},
  locations: {fields: [warehouse, code, name, optional("aisle", "Allée"), note], columns: ["warehouse", "code", "name", "aisle"], edit: true},
  movements: {
    fields: [choice("type", "Type", ["Entrée", "Sortie"]), warehouse, item, quantity, date, ref],
    columns: ["date", "type", "reference", "item", "warehouse", "qty"]
  },
  transfers: {
    fields: [warehouse, relation("destination", "Magasin destinataire", "warehouses"), date, ref, note],
    lines: itemLines, columns: ["reference", "warehouse", "destination", "date", "status", "lines"]
  },
  counts: {
    fields: [warehouse, date, ref, note], lines: [item, field("counted", "Quantité comptée", "number", {min: 0})],
    columns: ["reference", "warehouse", "date", "status", "lines"]
  },
  lots: {
    fields: [field("reference", "N° de lot"), item, warehouse, relation("location", "Emplacement", "locations"),
      field("expiry", "Date d’expiration", "date"), quantity],
    columns: ["reference", "item", "warehouse", "location", "expiry", "qty"], edit: true
  },
  serials: {
    fields: [field("reference", "N° de série"), item, warehouse, relation("location", "Emplacement", "locations"), status],
    columns: ["reference", "item", "warehouse", "location", "status"], edit: true
  },
  requests: {
    fields: [equipment, item, warehouse, quantity, date, choice("priority", "Priorité", ["Normale", "Urgente"]), ref, note],
    columns: ["reference", "date", "equipment", "item", "warehouse", "qty", "priority", "status"]
  },
  reservations: {fields: [item, warehouse, quantity, date, ref, note], columns: ["reference", "date", "item", "warehouse", "qty", "status"]},
  suppliers: {fields: [code, name, optional("email", "E-mail"), optional("phone", "Téléphone"), note], columns: ["code", "name", "email", "phone"], edit: true},
  customers: {fields: [code, name, optional("email", "E-mail"), optional("phone", "Téléphone"), note], columns: ["code", "name", "email", "phone"], edit: true},
  quotes: {
    fields: [relation("supplier", "Fournisseur", "suppliers"), item, price, date, ref, note],
    columns: ["date", "supplier", "item", "price", "reference", "note"]
  },
  purchases: {
    fields: [relation("supplier", "Fournisseur", "suppliers"), warehouse, date, ref, note], lines: pricedLines,
    columns: ["reference", "date", "supplier", "warehouse", "total", "remaining", "status"], print: true
  },
  sales: {
    fields: [relation("customer", "Client", "customers"), warehouse, date, ref, note], lines: pricedLines,
    columns: ["reference", "date", "customer", "warehouse", "total", "remaining", "status"], print: true
  },
  returns: {
    fields: [choice("type", "Type", ["Retour client", "Retour fournisseur"]), field("document", "Document d’origine", "document"),
      warehouse, item, quantity, date, ref, note],
    columns: ["reference", "date", "type", "document", "warehouse", "item", "qty", "status"]
  },
  expenses: {
    fields: [name, choice("classification", "Catégorie de dépense", ["Transport", "Maintenance", "Fournitures", "Autre"]), amount, date,
      choice("method", "Mode de paiement", ["Virement", "Espèces", "Chèque"]), ref, note],
    columns: ["date", "name", "classification", "amount", "method", "reference"]
  },
  payments: {
    fields: [choice("documentType", "Type de document", [["purchases", "Bon d’achat"], ["sales", "Facture de vente"]]),
      field("document", "Document", "document"), amount, date, choice("method", "Mode de paiement", ["Virement", "Espèces", "Chèque"]), ref, note],
    columns: ["date", "documentType", "document", "amount", "method", "reference"]
  },
  equipment: {fields: [code, name, site, status, note], columns: ["code", "name", "site", "status"], edit: true},
  compatibility: {fields: [equipment, item, note], columns: ["equipment", "item", "note"]},
  repairs: {
    fields: [equipment, item, choice("status", "Statut", ["En réparation", "Retournée", "Réformée"]), date, ref, note],
    columns: ["date", "reference", "equipment", "item", "status", "note"]
  },
  projects: {
    fields: [code, name, due, choice("status", "Statut", ["À faire", "En cours", "Terminé"]), note],
    columns: ["code", "name", "due", "progress", "status"], edit: true
  },
  tasks: {
    fields: [project, name, {...assignee, optional: true}, field("start", "Début", "date"), due, choice("status", "Statut", ["À faire", "En cours", "Terminé"]), note],
    columns: ["project", "name", "assignee", "start", "due", "status"], edit: true
  },
  milestones: {fields: [project, name, due, choice("status", "Statut", ["Prévu", "Atteint"]), note], columns: ["project", "name", "due", "status"], edit: true},
  risks: {fields: [project, name, choice("severity", "Impact", ["Faible", "Modéré", "Fort"]), choice("status", "Statut", ["Ouvert", "Maîtrisé"]), note],
    columns: ["project", "name", "severity", "status", "note"], edit: true},
  issues: {fields: [project, name, assignee, due, choice("status", "Statut", ["Ouvert", "Résolu"]), note], columns: ["project", "name", "assignee", "due", "status"], edit: true},
  meetings: {fields: [project, name, date, note], columns: ["project", "name", "date", "note"], edit: true},
  projectDocuments: {fields: [project, name, code, choice("status", "Statut", ["Brouillon", "Diffusé"]), note], columns: ["project", "code", "name", "status", "note"], edit: true},
  changeRequests: {fields: [project, name, due, choice("status", "Statut", ["Soumise", "Approuvée", "Refusée"]), note], columns: ["project", "name", "due", "status", "note"], edit: true},
  projectRoles: {fields: [project, assignee, choice("responsibility", "Responsabilité", ["Réalise", "Approuve", "Consulté", "Informé"]), note], columns: ["project", "assignee", "responsibility", "note"], edit: true},
  comments: {fields: [relation("task", "Tâche", "tasks"), field("note", "Commentaire"), date], columns: ["task", "date", "note"]},
  dependencies: {fields: [project, relation("predecessor", "Tâche précédente", "tasks"), relation("successor", "Tâche suivante", "tasks")], columns: ["project", "predecessor", "successor"]},
  sites: {fields: [code, name, note], columns: ["code", "name", "note"], edit: true},
  teams: {fields: [name, site, note], columns: ["name", "site", "note"], edit: true},
  members: {
    fields: [name, choice("role", "Rôle d’essai", ["Magasinier", "Responsable", "Lecture"]), status],
    columns: ["name", "role", "status"], edit: true
  },
  assignments: {
    fields: [relation("member", "Utilisateur d’essai", "members"), relation("team", "Service", "teams"), warehouse],
    columns: ["member", "team", "warehouse"]
  },
  settings: {
    fields: [field("company", "Nom de l’espace d’essai"), choice("currency", "Devise", ["DZD", "EUR", "USD"]),
      choice("notifications", "Alertes dans le centre de contrôle", ["Oui", "Non"])]
  }
};

export const navigation = [
  ["Pilotage", [
    ["dashboard", "Tableau de bord"], ["control", "Centre de contrôle"], ["reports", "Rapports"],
    ["mobile", "Assistant magasin mobile"], ["scanner", "Scanner"], ["assistant", "Guide stock"]
  ]],
  ["Référentiels", [
    ["items", "Articles et pièces de rechange"], ["categories", "Catégories"], ["equipment", "Équipements"],
    ["suppliers", "Fournisseurs"], ["customers", "Clients"], ["quotes", "Offres fournisseurs"], ["repairs", "Réparations"]
  ]],
  ["Magasin", [
    ["warehouses", "Magasins"], ["locations", "Emplacements"], ["map", "Plan des magasins"], ["movements", "Mouvements de stock"],
    ["requests", "Demandes de pièces"], ["reservations", "Réservations"], ["transfers", "Transferts"], ["counts", "Inventaires"],
    ["lots", "Lots et péremption"], ["serials", "Numéros de série"]
  ]],
  ["Achats et ventes", [
    ["purchases", "Achats"], ["sales", "Ventes"], ["returns", "Retours"], ["expenses", "Dépenses"], ["payments", "Paiements"]
  ]],
  ["Organisation", [
    ["projects", "Projets"], ["organization", "Organisation et affectations"], ["members", "Utilisateurs"],
    ["files", "Import / export"], ["settings", "Paramètres"], ["owner", "Centre administrateur"]
  ]]
];
export const pageTitles = Object.fromEntries(navigation.flatMap(([, pages]) => pages));
export const columnTitles = {
  ...Object.fromEntries(Object.values(recordPages).flatMap(page => page.fields.concat(page.lines || []).map(field => [field.key, field.label]))),
  name: "Nom", qty: "Quantité", classification: "Catégorie de dépense", reference: "Référence", price: "Prix unitaire",
  available: "Disponible", remaining: "Solde", lines: "Lignes", total: "Montant total", progress: "Avancement"
};
